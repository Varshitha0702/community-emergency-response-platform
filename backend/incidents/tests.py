from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase, APIClient
from rest_framework import status
from societies.models import Society, Tower, Flat
from accounts.models import ResidentProfile, StaffProfile, VolunteerProfile, EmergencyContact
from incidents.models import (
    SOSAlert,
    Incident,
    CommunityAssistanceRequest,
    GuardianInvitation,
    DeviceToken,
    NotificationDeliveryJob,
    SystemEvent,
    NotificationRecord,
)

User = get_user_model()

class EmergencyWorkflowTests(APITestCase):
    def setUp(self):
        # 1. Society Hierarchy
        self.society = Society.objects.create(
            name="Palm Meadows Estates",
            registration_code="SOC-001",
            address_line1="Outer Ring Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919876543210"
        )
        self.tower = Tower.objects.create(society=self.society, name="Tower 1")
        self.flat = Flat.objects.create(society=self.society, tower=self.tower, flat_number="402")

        # 2. Resident Account
        self.resident_user = User.objects.create_user(
            username="resident.anita",
            email="anita@example.com",
            password="Password123!",
            phone_number="+919811223344",
            first_name="Anita",
            last_name="Rao",
            primary_role="RESIDENT"
        )
        self.resident_profile = ResidentProfile.objects.create(
            user=self.resident_user,
            society=self.society,
            current_flat=self.flat,
            blood_group="O+"
        )

        # 3. Independent Guardian Account
        self.guardian_user = User.objects.create_user(
            username="guardian.rajesh",
            email="rajesh@example.com",
            password="Password123!",
            phone_number="+919123456789",
            first_name="Rajesh",
            last_name="Sharma",
            primary_role="GUARDIAN"
        )

        # 4. Security Guard Account
        self.security_user = User.objects.create_user(
            username="security.vikram",
            email="vikram@example.com",
            password="Password123!",
            phone_number="+919822033445",
            first_name="Vikram",
            last_name="Singh",
            primary_role="SECURITY_STAFF"
        )
        StaffProfile.objects.create(
            user=self.security_user,
            society=self.society,
            staff_role="SECURITY_GUARD",
            employee_id="SEC-042",
            is_on_duty=True
        )

        # 5. Volunteer Account
        self.volunteer_user = User.objects.create_user(
            username="volunteer.arvind",
            email="arvind@example.com",
            password="Password123!",
            phone_number="+919845011223",
            first_name="Arvind",
            last_name="Swaminathan",
            primary_role="VOLUNTEER"
        )
        VolunteerProfile.objects.create(
            user=self.volunteer_user,
            society=self.society,
            is_available=True,
            first_aid_certified=True
        )

        # 6. Unrelated Resident in different society
        self.other_society = Society.objects.create(
            name="Green Glen Villas",
            registration_code="SOC-002",
            address_line1="Bellandur",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919999988888"
        )
        self.unrelated_user = User.objects.create_user(
            username="unrelated.user",
            email="other@example.com",
            password="Password123!",
            phone_number="+919000011111",
            first_name="Other",
            last_name="Person",
            primary_role="RESIDENT"
        )
        ResidentProfile.objects.create(
            user=self.unrelated_user,
            society=self.other_society
        )

    def test_one_tap_sos_without_typing(self):
        """One-tap SOS creates real database incident and triggers notifications without mandatory inputs."""
        self.client.force_authenticate(user=self.resident_user)
        response = self.client.post('/api/v1/sos/trigger/', {
            'idempotency_key': 'one-tap-test-key-1'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['status'], 'OPEN')
        self.assertEqual(response.data['sos_alert']['category'], 'GENERAL_EMERGENCY')

        # Real DB incident exists
        incident = Incident.objects.get(id=response.data['id'])
        self.assertEqual(incident.society, self.society)
        self.assertEqual(incident.sos_alert.resident, self.resident_user)

    def test_location_unavailable_sos(self):
        """SOS succeeds immediately with null coordinates when location permission denied."""
        self.client.force_authenticate(user=self.resident_user)
        response = self.client.post('/api/v1/sos/trigger/', {
            'latitude': None,
            'longitude': None,
            'idempotency_key': 'no-location-key-2'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(response.data['sos_alert']['latitude'])

    def test_end_to_end_complete_emergency_flow(self):
        """
        Comprehensive Flow (User Requirements 1 - 15):
        1. Independent resident and guardian accounts.
        2. Authorized guardian relationship via invitation.
        3. Register recipient devices with test push tokens.
        4. Trigger SOS from resident session.
        5. Verify real database incident created.
        6. Verify notification delivery jobs created for correct recipients.
        7. Connect guardian session on separate client and verify real-time events.
        8. Guardian acknowledges incident.
        9. Verify resident & security receive updated status without refresh.
        10. Verify unrelated resident cannot access the incident.
        """
        # Step 1 & 2: Establish authorized guardian relationship
        EmergencyContact.objects.create(
            resident=self.resident_user,
            name="Rajesh Sharma",
            phone_number=self.guardian_user.phone_number,
            priority_tier="PRIMARY",
            is_verified=True
        )

        # Step 3: Register device push tokens
        guardian_client = APIClient()
        guardian_client.force_authenticate(user=self.guardian_user)
        reg_token_res = guardian_client.post('/api/v1/device-tokens/', {
            'token': 'test-guardian-fcm-token-999',
            'platform': 'FCM',
            'endpoint': 'https://fcm.googleapis.com/fcm/send/test'
        }, format='json')
        self.assertEqual(reg_token_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(DeviceToken.objects.filter(token='test-guardian-fcm-token-999').exists())

        # Step 4 & 5: Resident triggers SOS from independent session
        resident_client = APIClient()
        resident_client.force_authenticate(user=self.resident_user)
        sos_res = resident_client.post('/api/v1/sos/trigger/', {
            'idempotency_key': 'e2e-sos-key-888',
            'latitude': 12.9352,
            'longitude': 77.6245
        }, format='json')
        self.assertEqual(sos_res.status_code, status.HTTP_201_CREATED)
        incident_id = sos_res.data['id']

        # Confirm incident in database
        incident = Incident.objects.filter(id=incident_id).first()
        self.assertIsNotNone(incident)
        self.assertEqual(incident.status, 'OPEN')

        # Step 6: Verify notification delivery jobs created for guardian
        guardian_jobs = NotificationDeliveryJob.objects.filter(
            incident=incident,
            recipient=self.guardian_user
        )
        self.assertTrue(guardian_jobs.exists())
        # Confirmed jobs include In-App and Push
        channels = [j.channel for j in guardian_jobs]
        self.assertIn('IN_APP', channels)
        self.assertIn('FCM', channels)

        # Step 7: Guardian fetches events via real-time polling endpoint
        events_res = guardian_client.get('/api/v1/events/poll/?since_id=0')
        self.assertEqual(events_res.status_code, status.HTTP_200_OK)
        events = events_res.data['events']
        self.assertTrue(any(e['event_type'] == 'SOS_CREATED' and e['payload'].get('incident_id') == incident_id for e in events))

        # Step 8: Guardian acknowledges incident
        ack_res = guardian_client.post(f'/api/v1/incidents/{incident_id}/acknowledge/')
        self.assertEqual(ack_res.status_code, status.HTTP_200_OK)
        self.assertEqual(ack_res.data['status'], 'ACTIVE_RESPONSE')
        self.assertEqual(ack_res.data['responder_name'], 'Rajesh Sharma')

        # Verify job marked as ACKNOWLEDGED
        self.assertTrue(NotificationDeliveryJob.objects.filter(
            incident=incident,
            recipient=self.guardian_user,
            status=NotificationDeliveryJob.DeliveryStatus.ACKNOWLEDGED
        ).exists())

        # Step 9: Resident checks authoritative incident status
        res_check = resident_client.get(f'/api/v1/incidents/{incident_id}/')
        self.assertEqual(res_check.status_code, status.HTTP_200_OK)
        self.assertEqual(res_check.data['status'], 'ACTIVE_RESPONSE')
        self.assertEqual(res_check.data['responder_name'], 'Rajesh Sharma')

        # Security check incident status
        security_client = APIClient()
        security_client.force_authenticate(user=self.security_user)
        sec_check = security_client.get(f'/api/v1/incidents/{incident_id}/')
        self.assertEqual(sec_check.status_code, status.HTTP_200_OK)
        self.assertEqual(sec_check.data['status'], 'ACTIVE_RESPONSE')

        # Step 10: Unrelated resident cannot view or access this incident
        unrelated_client = APIClient()
        unrelated_client.force_authenticate(user=self.unrelated_user)
        unrelated_list = unrelated_client.get('/api/v1/incidents/')
        incident_ids = [inc['id'] for inc in (unrelated_list.data if isinstance(unrelated_list.data, list) else unrelated_list.data.get('results', []))]
        self.assertNotIn(incident_id, incident_ids)

    def test_concurrent_responder_acceptance_prevention(self):
        """Two responders attempt simultaneous acceptance; row-locking prevents second from overwriting."""
        self.client.force_authenticate(user=self.resident_user)
        sos_res = self.client.post('/api/v1/sos/trigger/', {}, format='json')
        incident_id = sos_res.data['id']

        # First responder (Security Guard) accepts
        self.client.force_authenticate(user=self.security_user)
        res1 = self.client.post(f'/api/v1/incidents/{incident_id}/acknowledge/')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)

        # Second responder (Volunteer) attempts to accept same incident
        self.client.force_authenticate(user=self.volunteer_user)
        res2 = self.client.post(f'/api/v1/incidents/{incident_id}/acknowledge/')
        self.assertEqual(res2.status_code, status.HTTP_409_CONFLICT)
        self.assertIn("already accepted", res2.data['error'])

    def test_community_assistance_distinct_from_sos(self):
        """Community assistance remains separate from SOS and does not escalate as emergency."""
        self.client.force_authenticate(user=self.resident_user)
        req_res = self.client.post('/api/v1/community-requests/', {
            'category': 'MINOR_FALL',
            'description': 'Need volunteer assistance getting up after minor trip.'
        }, format='json')
        self.assertEqual(req_res.status_code, status.HTTP_201_CREATED)
        req_id = req_res.data['id']

        # Volunteer accepts
        self.client.force_authenticate(user=self.volunteer_user)
        accept_res = self.client.post(f'/api/v1/community-requests/{req_id}/accept/')
        self.assertEqual(accept_res.status_code, status.HTTP_200_OK)
        self.assertEqual(accept_res.data['status'], 'ACCEPTED')

        # Volunteer completes
        comp_res = self.client.post(f'/api/v1/community-requests/{req_id}/complete/', {
            'notes': 'Resident helped to comfortable sofa safely.'
        }, format='json')
        self.assertEqual(comp_res.status_code, status.HTTP_200_OK)
        self.assertEqual(comp_res.data['status'], 'COMPLETED')

    def test_reconnection_and_resync(self):
        """Client disconnects, reconnects with since_id, and catches up on all missed events."""
        self.client.force_authenticate(user=self.resident_user)
        sos_res = self.client.post('/api/v1/sos/trigger/', {}, format='json')
        incident_id = sos_res.data['id']

        # Check latest event ID
        poll1 = self.client.get('/api/v1/events/poll/?since_id=0')
        latest_id = poll1.data['latest_id']

        # Simulate responder action while client is disconnected
        self.client.force_authenticate(user=self.security_user)
        self.client.post(f'/api/v1/incidents/{incident_id}/acknowledge/')

        # Client reconnects with last known since_id
        self.client.force_authenticate(user=self.resident_user)
        poll2 = self.client.get(f'/api/v1/events/poll/?since_id={latest_id}')
        missed_events = poll2.data['events']
        self.assertEqual(len(missed_events), 1)
        self.assertEqual(missed_events[0]['event_type'], 'INCIDENT_ACKNOWLEDGED')



class SOSIncidentManagementTests(APITestCase):
    """
    Week 3 SOS Incident Management Verification Tests:
    1. Valid SOS incident creation with authenticated resident identity, category, description, and GPS.
    2. Unauthenticated SOS requests rejected with 401 Unauthorized.
    3. Invalid emergency categories rejected with 400 Bad Request.
    4. Optional location handling (succeeds without GPS; rejects invalid coordinates).
    5. Incident status retrieval via GET /api/v1/incidents/{id}/status/ and GET /api/incidents/{id}/status/.
    6. Incident history retrieval via GET /api/v1/resident/incidents/ in reverse chronological order.
    7. Access restriction preventing residents from viewing other residents' private incidents.
    8. Invalid incident IDs rejected with 404 Not Found.
    9. Real-time SSE stream query parameter authentication.
    """

    def setUp(self):
        self.society = Society.objects.create(
            name="Palm Meadows Estates",
            registration_code="SOC-001",
            address_line1="Outer Ring Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919876543210"
        )
        self.tower = Tower.objects.create(society=self.society, name="Tower A")
        self.flat1 = Flat.objects.create(society=self.society, tower=self.tower, flat_number="101")
        self.flat2 = Flat.objects.create(society=self.society, tower=self.tower, flat_number="102")

        # Resident A
        self.resident_a = User.objects.create_user(
            username="resident.alice",
            email="alice@example.com",
            password="SecurePassword123!",
            phone_number="+919800011111",
            first_name="Alice",
            last_name="Johnson",
            primary_role="RESIDENT"
        )
        ResidentProfile.objects.create(
            user=self.resident_a,
            society=self.society,
            current_flat=self.flat1,
            blood_group="A+"
        )

        # Resident B (same society, but completely separate resident)
        self.resident_b = User.objects.create_user(
            username="resident.bob",
            email="bob@example.com",
            password="SecurePassword123!",
            phone_number="+919800022222",
            first_name="Bob",
            last_name="Smith",
            primary_role="RESIDENT"
        )
        ResidentProfile.objects.create(
            user=self.resident_b,
            society=self.society,
            current_flat=self.flat2,
            blood_group="B+"
        )

        # Security Staff (authorized to respond across the society)
        self.security_guard = User.objects.create_user(
            username="security.guard",
            email="guard@example.com",
            password="SecurePassword123!",
            phone_number="+919800033333",
            first_name="Suraj",
            last_name="Patil",
            primary_role="SECURITY_STAFF"
        )
        StaffProfile.objects.create(
            user=self.security_guard,
            society=self.society,
            staff_role="SECURITY_GUARD",
            employee_id="SEC-101",
            is_on_duty=True
        )

    def test_valid_sos_creation(self):
        """Authenticated resident creates SOS incident with category, description, and GPS coordinates."""
        self.client.force_authenticate(user=self.resident_a)

        payload = {
            'category': 'MEDICAL',
            'description': 'Severe chest pain, urgent medical assistance needed.',
            'latitude': 12.9715987,
            'longitude': 77.5945627,
            'accuracy_meters': 8.5,
            'location_timestamp': '2026-10-24T21:00:00Z',
            'idempotency_key': 'test-valid-sos-key-01'
        }

        # Test both /api/v1/incidents/sos/ and /api/incidents/sos/
        response = self.client.post('/api/v1/incidents/sos/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn('id', response.data)
        self.assertEqual(response.data['status'], 'OPEN')
        self.assertEqual(response.data['status_display'], 'Open')
        self.assertEqual(response.data['category'], 'MEDICAL')
        self.assertEqual(response.data['category_display'], 'Medical Emergency')
        self.assertEqual(response.data['resident_name'], 'Alice Johnson')
        self.assertIsNotNone(response.data['created_at'])

        # Verify database record
        incident = Incident.objects.get(id=response.data['id'])
        self.assertEqual(incident.status, Incident.Status.OPEN)
        self.assertEqual(incident.sos_alert.resident, self.resident_a)
        self.assertEqual(incident.sos_alert.category, 'MEDICAL')
        self.assertEqual(incident.sos_alert.message, 'Severe chest pain, urgent medical assistance needed.')
        self.assertAlmostEqual(float(incident.sos_alert.latitude), 12.9715987, places=5)
        self.assertAlmostEqual(float(incident.sos_alert.longitude), 77.5945627, places=5)
        self.assertAlmostEqual(float(incident.sos_alert.accuracy_meters), 8.5, places=1)
        self.assertIsNotNone(incident.sos_alert.location_captured_at)

    def test_unauthenticated_sos_requests(self):
        """Unauthenticated requests to SOS creation are rejected with 401 Unauthorized."""
        response = self.client.post('/api/v1/incidents/sos/', {
            'category': 'MEDICAL',
            'description': 'Attempting unauthorized SOS'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_invalid_emergency_categories(self):
        """Invalid emergency category strings are rejected with 400 Bad Request."""
        self.client.force_authenticate(user=self.resident_a)
        response = self.client.post('/api/v1/incidents/sos/', {
            'category': 'ALIEN_ABDUCTION',
            'description': 'Fake category test'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('error', response.data)
        self.assertIn('Invalid emergency category', response.data['error'])

    def test_optional_location_handling(self):
        """SOS succeeds without GPS coordinates; rejects mathematically out-of-bounds coordinates."""
        self.client.force_authenticate(user=self.resident_a)

        # 1. Successful creation with NO location provided (permission denied / GPS disabled)
        resp_no_loc = self.client.post('/api/v1/incidents/sos/', {
            'category': 'FALL_ACCIDENT',
            'description': 'Slipped in bathroom, location unavailable.',
            'latitude': None,
            'longitude': None,
            'idempotency_key': 'no-gps-key-01'
        }, format='json')
        self.assertEqual(resp_no_loc.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(resp_no_loc.data['latitude'])
        self.assertIsNone(resp_no_loc.data['longitude'])

        # 2. Reject latitude > 90
        resp_bad_lat = self.client.post('/api/v1/incidents/sos/', {
            'category': 'GENERAL_EMERGENCY',
            'latitude': 95.5,
            'longitude': 77.0
        }, format='json')
        self.assertEqual(resp_bad_lat.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Reject longitude < -180
        resp_bad_lon = self.client.post('/api/v1/incidents/sos/', {
            'category': 'GENERAL_EMERGENCY',
            'latitude': 12.0,
            'longitude': -190.0
        }, format='json')
        self.assertEqual(resp_bad_lon.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Reject negative accuracy
        resp_bad_acc = self.client.post('/api/v1/incidents/sos/', {
            'category': 'GENERAL_EMERGENCY',
            'accuracy_meters': -10
        }, format='json')
        self.assertEqual(resp_bad_acc.status_code, status.HTTP_400_BAD_REQUEST)

    def test_incident_status_retrieval(self):
        """GET /api/v1/incidents/{id}/status/ retrieves status, stage, responder, and timestamps."""
        self.client.force_authenticate(user=self.resident_a)
        sos_res = self.client.post('/api/v1/incidents/sos/', {
            'category': 'FIRE_HAZARD',
            'description': 'Smoke detector activated.'
        }, format='json')
        incident_id = sos_res.data['id']

        # Query status endpoint
        status_res = self.client.get(f'/api/v1/incidents/{incident_id}/status/')
        self.assertEqual(status_res.status_code, status.HTTP_200_OK)
        self.assertEqual(status_res.data['id'], incident_id)
        self.assertEqual(status_res.data['status'], 'OPEN')
        self.assertEqual(status_res.data['status_display'], 'Open')
        self.assertEqual(status_res.data['escalation_stage'], 'PRIMARY_GUARDIAN')
        self.assertIn('stage_display', status_res.data)
        self.assertIn('created_at', status_res.data)

        # Security staff acknowledges incident
        self.client.force_authenticate(user=self.security_guard)
        self.client.post(f'/api/v1/incidents/{incident_id}/acknowledge/')

        # Status endpoint now reflects ACTIVE_RESPONSE and assigned responder
        updated_status = self.client.get(f'/api/v1/incidents/{incident_id}/status/')
        self.assertEqual(updated_status.status_code, status.HTTP_200_OK)
        self.assertEqual(updated_status.data['status'], 'ACTIVE_RESPONSE')
        self.assertEqual(updated_status.data['responder_name'], 'Suraj Patil')
        self.assertIsNotNone(updated_status.data['acknowledged_at'])

    def test_incident_history(self):
        """GET /api/v1/resident/incidents/ returns authenticated resident's historical incidents in reverse chronological order."""
        self.client.force_authenticate(user=self.resident_a)

        # Create two distinct incidents for Resident A
        res1 = self.client.post('/api/v1/incidents/sos/', {'category': 'MEDICAL', 'idempotency_key': 'hist-key-1'}, format='json')
        res2 = self.client.post('/api/v1/incidents/sos/', {'category': 'FALL_ACCIDENT', 'idempotency_key': 'hist-key-2'}, format='json')

        # Retrieve resident incidents
        history_res = self.client.get('/api/v1/resident/incidents/')
        self.assertEqual(history_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(history_res.data), 2)

        # Most recent first
        returned_ids = [item['id'] for item in history_res.data]
        self.assertEqual(returned_ids[0], res2.data['id'])
        self.assertEqual(returned_ids[1], res1.data['id'])

    def test_access_to_another_resident_incident(self):
        """Residents cannot access other residents' private incidents in the same society."""
        # Alice creates incident
        self.client.force_authenticate(user=self.resident_a)
        sos_res = self.client.post('/api/v1/incidents/sos/', {
            'category': 'PERSONAL_SAFETY',
            'description': 'Confidential security concern at Alice unit'
        }, format='json')
        alice_incident_id = sos_res.data['id']

        # Bob logs in and attempts to access Alice's incident directly
        self.client.force_authenticate(user=self.resident_b)

        # 1. Detail endpoint returns 404 (secure record-level isolation)
        detail_res = self.client.get(f'/api/v1/incidents/{alice_incident_id}/')
        self.assertEqual(detail_res.status_code, status.HTTP_404_NOT_FOUND)

        # 2. Status endpoint returns 404
        status_res = self.client.get(f'/api/v1/incidents/{alice_incident_id}/status/')
        self.assertEqual(status_res.status_code, status.HTTP_404_NOT_FOUND)

        # 3. List incidents does NOT include Alice's incident
        list_res = self.client.get('/api/v1/incidents/')
        bob_incidents = list_res.data if isinstance(list_res.data, list) else list_res.data.get('results', [])
        self.assertNotIn(alice_incident_id, [inc['id'] for inc in bob_incidents])

        # 4. Security Guard (authorized responder) CAN access Alice's incident
        self.client.force_authenticate(user=self.security_guard)
        guard_res = self.client.get(f'/api/v1/incidents/{alice_incident_id}/')
        self.assertEqual(guard_res.status_code, status.HTTP_200_OK)
        self.assertEqual(guard_res.data['id'], alice_incident_id)

    def test_resident_forbidden_from_acknowledging_accepting_or_resolving_incidents(self):
        """Residents are strictly forbidden from executing responder-only actions (accept, acknowledge, resolve)."""
        # Resident triggers SOS
        self.client.force_authenticate(user=self.resident_a)
        sos_res = self.client.post('/api/v1/incidents/sos/', {
            'category': 'GENERAL_EMERGENCY',
            'idempotency_key': 'perm-test-resident-forbidden-01'
        }, format='json')
        self.assertEqual(sos_res.status_code, status.HTTP_201_CREATED)
        incident_id = sos_res.data['id']

        # 1. Resident attempts acknowledge -> 403 Forbidden
        ack_res = self.client.post(f'/api/v1/incidents/{incident_id}/acknowledge/')
        self.assertEqual(ack_res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("Residents are not authorized", str(ack_res.data))

        # 2. Resident attempts accept alias -> 403 Forbidden
        accept_res = self.client.post(f'/api/v1/incidents/{incident_id}/accept/')
        self.assertEqual(accept_res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("Residents are not authorized", str(accept_res.data))

        # 3. Resident attempts resolve -> 403 Forbidden
        resolve_res = self.client.post(f'/api/v1/incidents/{incident_id}/resolve/', {'notes': 'Resident trying to resolve'}, format='json')
        self.assertEqual(resolve_res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("Residents are not authorized", str(resolve_res.data))

        # 4. Resident CAN view status, notifications, and post situation updates
        status_res = self.client.get(f'/api/v1/incidents/{incident_id}/status/')
        self.assertEqual(status_res.status_code, status.HTTP_200_OK)

        update_res = self.client.post(f'/api/v1/incidents/{incident_id}/add_update/', {'message': 'Resident update: door is unlocked'}, format='json')
        self.assertEqual(update_res.status_code, status.HTTP_201_CREATED)

        # 5. Authorized responder (Security Staff) CAN accept and resolve
        self.client.force_authenticate(user=self.security_guard)
        guard_ack = self.client.post(f'/api/v1/incidents/{incident_id}/accept/')
        self.assertEqual(guard_ack.status_code, status.HTTP_200_OK)
        self.assertEqual(guard_ack.data['status'], 'ACTIVE_RESPONSE')

        guard_resolve = self.client.post(f'/api/v1/incidents/{incident_id}/resolve/', {'notes': 'Security reached flat and confirmed resident safe.'}, format='json')
        self.assertEqual(guard_resolve.status_code, status.HTTP_200_OK)
        self.assertEqual(guard_resolve.data['status'], 'RESOLVED')

    def test_invalid_incident_ids(self):
        """Invalid or non-existent incident IDs return 404 Not Found."""
        self.client.force_authenticate(user=self.resident_a)
        invalid_id = 999999

        # Detail endpoint
        res1 = self.client.get(f'/api/v1/incidents/{invalid_id}/')
        self.assertEqual(res1.status_code, status.HTTP_404_NOT_FOUND)

        # Status endpoint
        res2 = self.client.get(f'/api/v1/incidents/{invalid_id}/status/')
        self.assertEqual(res2.status_code, status.HTTP_404_NOT_FOUND)

    def test_sse_stream_token_query_param_authentication(self):
        """
        SSE stream endpoint:
        - Accepts browser EventSource Accept: text/event-stream header without 406 Not Acceptable.
        - Returns Content-Type: text/event-stream.
        - Streams initial handshake and events since since_id with event id and data.
        - Authenticates successfully when JWT is passed via query param ?token=.
        - Rejects invalid, expired, or missing tokens with 401 Unauthorized.
        - Polling fallback /api/v1/events/poll/ continues to function cleanly.
        """
        from rest_framework_simplejwt.tokens import RefreshToken
        token = str(RefreshToken.for_user(self.resident_a).access_token)

        unauth_client = APIClient()

        # 1. Native browser EventSource connection with Accept: text/event-stream
        resp_stream = unauth_client.get(
            f'/api/v1/events/stream/?since_id=0&token={token}',
            HTTP_ACCEPT='text/event-stream'
        )
        self.assertEqual(resp_stream.status_code, status.HTTP_200_OK)
        self.assertTrue(resp_stream['Content-Type'].startswith('text/event-stream'))
        self.assertIn('no-cache', resp_stream['Cache-Control'])
        self.assertEqual(resp_stream['X-Accel-Buffering'], 'no')

        # Read streamed content chunks
        stream_content = b''.join(resp_stream.streaming_content).decode('utf-8')
        self.assertIn('CONNECTED', stream_content)
        self.assertIn('data: {', stream_content)

        # 2. Rejection of invalid token with Accept: text/event-stream
        resp_invalid = unauth_client.get(
            '/api/v1/events/stream/?token=invalid-jwt-token-xyz',
            HTTP_ACCEPT='text/event-stream'
        )
        self.assertEqual(resp_invalid.status_code, status.HTTP_401_UNAUTHORIZED)

        # 3. Rejection of unauthenticated request without token
        resp_unauth = unauth_client.get(
            '/api/v1/events/stream/',
            HTTP_ACCEPT='text/event-stream'
        )
        self.assertEqual(resp_unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # 4. Polling endpoint verification (/api/v1/events/poll/)
        self.client.force_authenticate(user=self.resident_a)
        poll_res = self.client.get('/api/v1/events/poll/?since_id=0')
        self.assertEqual(poll_res.status_code, status.HTTP_200_OK)
        self.assertIn('events', poll_res.data)
        self.assertIn('latest_id', poll_res.data)
        self.assertIn('server_time', poll_res.data)

    def test_sse_stream_since_id_event_delivery(self):
        """SSE stream properly flushes new events since since_id and filters out older events."""
        from rest_framework_simplejwt.tokens import RefreshToken
        token = str(RefreshToken.for_user(self.resident_a).access_token)

        # Create two system events
        ev1 = SystemEvent.objects.create(
            event_type=SystemEvent.EventType.SOS_CREATED,
            society=self.society,
            payload={'message': 'Event One'}
        )
        ev2 = SystemEvent.objects.create(
            event_type=SystemEvent.EventType.INCIDENT_ACKNOWLEDGED,
            society=self.society,
            payload={'message': 'Event Two'}
        )

        unauth_client = APIClient()

        # Connect with since_id=0: receives both events
        res_all = unauth_client.get(
            f'/api/v1/events/stream/?since_id=0&token={token}',
            HTTP_ACCEPT='text/event-stream'
        )
        self.assertEqual(res_all.status_code, status.HTTP_200_OK)
        content_all = b''.join(res_all.streaming_content).decode('utf-8')
        self.assertIn(f'id: {ev1.id}', content_all)
        self.assertIn(f'id: {ev2.id}', content_all)
        self.assertIn('Event One', content_all)
        self.assertIn('Event Two', content_all)

        # Connect with since_id=ev1.id: receives only ev2
        res_since = unauth_client.get(
            f'/api/v1/events/stream/?since_id={ev1.id}&token={token}',
            HTTP_ACCEPT='text/event-stream'
        )
        self.assertEqual(res_since.status_code, status.HTTP_200_OK)
        content_since = b''.join(res_since.streaming_content).decode('utf-8')
        self.assertNotIn('Event One', content_since)
        self.assertIn(f'id: {ev2.id}', content_since)
        self.assertIn('Event Two', content_since)


class NotificationManagementTests(APITestCase):
    """
    Week 4 Emergency Notification Management tests:
    - Truthful status tracking (PENDING, SENT, DELIVERED, FAILED)
    - Privacy and record-level isolation
    - In-app read status and read_at timestamp
    - Incident-specific notifications retrieval
    - Retry workflow for eligible failed delivery jobs (max 3 retries)
    - User acknowledgement permissions (separate from delivery)
    - Routing verification: only verified guardians and available society volunteers receive alerts
    - Privacy protection: raw GPS coordinates omitted from notification body
    """
    def setUp(self):
        # 1. Society Hierarchy
        self.society = Society.objects.create(
            name="Green Glen Villas",
            registration_code="SOC-GGV",
            address_line1="Bellandur",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103"
        )
        self.tower = Tower.objects.create(society=self.society, name="Tower A")
        self.flat = Flat.objects.create(society=self.society, tower=self.tower, flat_number="101")

        # 2. Residents
        self.resident_1 = User.objects.create_user(
            username="res.one",
            email="res1@example.com",
            password="Password123!",
            phone_number="+919800000001",
            first_name="Anita",
            last_name="Desai",
            primary_role="RESIDENT"
        )
        ResidentProfile.objects.create(
            user=self.resident_1,
            society=self.society,
            current_flat=self.flat,
            blood_group="O+"
        )

        self.resident_2 = User.objects.create_user(
            username="res.two",
            email="res2@example.com",
            password="Password123!",
            phone_number="+919800000002",
            first_name="Rohan",
            last_name="Mehta",
            primary_role="RESIDENT"
        )
        ResidentProfile.objects.create(
            user=self.resident_2,
            society=self.society,
            current_flat=self.flat,
            blood_group="A+"
        )

        # 3. Verified Guardian & Unverified Guardian
        self.verified_guardian_user = User.objects.create_user(
            username="guard.verified",
            email="gv@example.com",
            password="Password123!",
            phone_number="+919800000010",
            first_name="Deepak",
            last_name="Verma",
            primary_role="GUARDIAN"
        )
        EmergencyContact.objects.create(
            resident=self.resident_1,
            name="Deepak Verma",
            phone_number="+919800000010",
            relationship="Father",
            priority_tier="PRIMARY",
            is_verified=True
        )

        self.unverified_guardian_user = User.objects.create_user(
            username="guard.unverified",
            email="gu@example.com",
            password="Password123!",
            phone_number="+919800000020",
            first_name="Kavita",
            last_name="Verma",
            primary_role="GUARDIAN"
        )
        EmergencyContact.objects.create(
            resident=self.resident_1,
            name="Kavita Verma",
            phone_number="+919800000020",
            relationship="Sister",
            priority_tier="SECONDARY",
            is_verified=False
        )

        # 4. Security Staff
        self.security_user = User.objects.create_user(
            username="sec.guard",
            email="sec@example.com",
            password="Password123!",
            phone_number="+919800000030",
            first_name="Ramesh",
            last_name="Kumar",
            primary_role="SECURITY_STAFF"
        )
        StaffProfile.objects.create(
            user=self.security_user,
            society=self.society,
            staff_role="SECURITY_GUARD",
            employee_id="SEC-001",
            is_on_duty=True
        )

        # 5. Volunteers (one available, one unavailable)
        self.vol_available = User.objects.create_user(
            username="vol.avail",
            email="va@example.com",
            password="Password123!",
            phone_number="+919800000040",
            first_name="Sunil",
            last_name="Nair",
            primary_role="VOLUNTEER"
        )
        VolunteerProfile.objects.create(
            user=self.vol_available,
            society=self.society,
            is_available=True
        )

        self.vol_unavailable = User.objects.create_user(
            username="vol.unavail",
            email="vu@example.com",
            password="Password123!",
            phone_number="+919800000050",
            first_name="Pooja",
            last_name="Iyer",
            primary_role="VOLUNTEER"
        )
        VolunteerProfile.objects.create(
            user=self.vol_unavailable,
            society=self.society,
            is_available=False
        )

    def test_notification_listing_and_privacy(self):
        """Users can only view their own notifications; other users get 404."""
        n1 = NotificationRecord.objects.create(
            recipient=self.resident_1,
            title="Alert for Resident 1",
            body="First resident alert message.",
            channel="IN_APP"
        )
        n2 = NotificationRecord.objects.create(
            recipient=self.resident_2,
            title="Alert for Resident 2",
            body="Second resident alert message.",
            channel="IN_APP"
        )

        # Resident 1 sees only n1
        self.client.force_authenticate(user=self.resident_1)
        res = self.client.get('/api/v1/notifications/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.data if isinstance(res.data, list) else res.data.get('results', [])
        ids = [item['id'] for item in results]
        self.assertIn(n1.id, ids)
        self.assertNotIn(n2.id, ids)

        # Direct access to n2 by Resident 1 returns 404
        direct_res = self.client.get(f'/api/v1/notifications/{n2.id}/')
        self.assertEqual(direct_res.status_code, status.HTTP_404_NOT_FOUND)

    def test_mark_notification_as_read(self):
        """Marking in-app notification sets is_read=True and populates read_at timestamp."""
        n = NotificationRecord.objects.create(
            recipient=self.resident_1,
            title="Unread Notice",
            body="Important maintenance update.",
            channel="IN_APP",
            is_read=False
        )
        self.assertIsNone(n.read_at)

        self.client.force_authenticate(user=self.resident_1)
        res = self.client.post(f'/api/v1/notifications/{n.id}/mark-read/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        n.refresh_from_db()
        self.assertTrue(n.is_read)
        self.assertIsNotNone(n.read_at)

    def test_incident_notifications_endpoint(self):
        """
        Incident notifications endpoint returns ALL dispatched notifications when the
        authenticated user is the incident's own resident (SOS creator).

        Regression test: previously this endpoint filtered to recipient=user for all
        non-admin roles, so residents could only see their own confirmation notification
        and could not verify that guardians, security, or volunteers had been notified.
        """
        self.client.force_authenticate(user=self.resident_1)
        sos_res = self.client.post('/api/v1/incidents/sos/', {
            'category': 'MEDICAL',
            'description': 'Heart distress'
        }, format='json')
        self.assertEqual(sos_res.status_code, status.HTTP_201_CREATED)
        incident_id = sos_res.data['id']

        # ── Resident (owner) sees ALL notifications for their incident ──────────
        inc_notifs_res = self.client.get(f'/api/v1/incidents/{incident_id}/notifications/')
        self.assertEqual(inc_notifs_res.status_code, status.HTTP_200_OK)
        results = inc_notifs_res.data if isinstance(inc_notifs_res.data, list) else inc_notifs_res.data.get('results', [])

        # setUp creates: resident_1, verified_guardian_user, security_user, vol_available
        # → expect 3 notifications minimum (resident + verified guardian + security guard)
        # (volunteer may add 1 more; unverified guardian must NOT appear)
        self.assertGreaterEqual(len(results), 3,
            msg=f"Resident owner expected to see ≥3 notification records (resident + guardian + security); "
                f"got {len(results)}. Possible filter regression.")

        # NOTE: NotificationRecordSerializer.recipient is a PrimaryKeyRelatedField (returns integer)
        recipient_ids = {n['recipient'] for n in results}

        # Resident themselves must be present
        self.assertIn(self.resident_1.id, recipient_ids,
            "Resident's own confirmation notification must be present.")

        # Verified guardian must be present
        self.assertIn(self.verified_guardian_user.id, recipient_ids,
            "Verified primary guardian must appear in incident notifications visible to the resident.")

        # On-duty security guard must be present
        self.assertIn(self.security_user.id, recipient_ids,
            "On-duty security guard must appear in incident notifications visible to the resident.")

        # Unverified guardian must NOT appear
        self.assertNotIn(self.unverified_guardian_user.id, recipient_ids,
            "Unverified guardian must NOT be notified at SOS creation (only at Tier 2 escalation).")

        # ── Each notification must include delivery jobs ──────────────────────
        for notif in results:
            self.assertIn('delivery_jobs', notif,
                f"Notification #{notif['id']} is missing delivery_jobs field.")
            jobs = notif['delivery_jobs']
            channels = {j['channel'] for j in jobs}
            self.assertIn('IN_APP', channels,
                f"Notification #{notif['id']} must have an IN_APP delivery job.")

        # ── Verified guardian (non-owner) sees only their OWN notification ────
        self.client.force_authenticate(user=self.verified_guardian_user)
        guardian_res = self.client.get(f'/api/v1/incidents/{incident_id}/notifications/')
        self.assertEqual(guardian_res.status_code, status.HTTP_200_OK)
        guardian_results = guardian_res.data if isinstance(guardian_res.data, list) else guardian_res.data.get('results', [])
        for notif in guardian_results:
            # recipient is serialized as a PK integer
            self.assertEqual(notif['recipient'], self.verified_guardian_user.id,
                "Guardian must only see their own notification record, not other recipients'.")

        # ── Other (unrelated) resident cannot access the incident at all ──────
        self.client.force_authenticate(user=self.resident_2)
        other_res = self.client.get(f'/api/v1/incidents/{incident_id}/notifications/')
        self.assertEqual(other_res.status_code, status.HTTP_404_NOT_FOUND,
            "Unrelated resident must receive 404 and not see any notifications.")

    def test_notification_jobs_incident_filter_shows_all_for_owner(self):
        """
        GET /notification-jobs/?incident={id} as the incident's own resident must return
        ALL delivery jobs (resident + guardian + security + volunteer), not just the
        resident's own 2 jobs.

        Regression test: previously non-admin roles were always filtered to recipient=user,
        so residents saw only their 2 delivery jobs and could not verify multi-recipient dispatch.
        """
        self.client.force_authenticate(user=self.resident_1)
        sos_res = self.client.post('/api/v1/incidents/sos/', {
            'category': 'GENERAL_EMERGENCY',
            'message': 'Routing regression test'
        }, format='json')
        self.assertEqual(sos_res.status_code, status.HTTP_201_CREATED)
        incident_id = sos_res.data['id']

        # Resident (owner) queries notification-jobs for their incident
        jobs_res = self.client.get(f'/api/v1/notification-jobs/?incident={incident_id}')
        self.assertEqual(jobs_res.status_code, status.HTTP_200_OK)
        jobs = jobs_res.data if isinstance(jobs_res.data, list) else jobs_res.data.get('results', [])

        # At minimum: resident (IN_APP + SMS) + guardian (IN_APP + SMS) + security (IN_APP + SMS) = 6
        self.assertGreaterEqual(len(jobs), 6,
            msg=f"Incident owner expected to see ≥6 delivery jobs (2 each for resident, guardian, security); "
                f"got {len(jobs)}. Possible filter regression.")

        # NOTE: NotificationDeliveryJobSerializer.recipient is a PrimaryKeyRelatedField (returns integer)
        recipient_ids = {j['recipient'] for j in jobs}

        self.assertIn(self.resident_1.id, recipient_ids,
            "Resident's own delivery jobs must be visible.")
        self.assertIn(self.verified_guardian_user.id, recipient_ids,
            "Guardian's delivery jobs must be visible to incident owner.")
        self.assertIn(self.security_user.id, recipient_ids,
            "Security guard's delivery jobs must be visible to incident owner.")

        # ── Non-owner resident querying WITHOUT incident filter sees only own jobs ──
        self.client.force_authenticate(user=self.resident_2)
        other_res = self.client.get('/api/v1/notification-jobs/')
        self.assertEqual(other_res.status_code, status.HTTP_200_OK)
        other_jobs = other_res.data if isinstance(other_res.data, list) else other_res.data.get('results', [])
        for j in other_jobs:
            # recipient is serialized as a PK integer
            self.assertEqual(j['recipient'], self.resident_2.id,
                "Non-owner must only see their own delivery jobs when not filtering by incident.")

    def test_truthful_delivery_job_statuses(self):
        """
        In-App is DELIVERED.
        Mock Push/SMS is SENT (never simulated as DELIVERED upon submission).
        Failing token starting with 'fail-' marks delivery job as FAILED.
        """
        # Register valid push token for resident 1
        DeviceToken.objects.create(
            user=self.resident_1,
            platform='FCM',
            token='valid-fcm-token-12345',
            is_active=True
        )
        # Register failing push token for resident 2
        DeviceToken.objects.create(
            user=self.resident_2,
            platform='FCM',
            token='fail-bad-token-99999',
            is_active=True
        )

        n1 = NotificationRecord.objects.create(
            recipient=self.resident_1,
            title="Alert Test",
            body="Testing honest statuses",
            channel="PUSH_AND_SMS"
        )
        from incidents.views import dispatch_notification_jobs
        dispatch_notification_jobs(n1, self.resident_1)

        jobs1 = NotificationDeliveryJob.objects.filter(notification=n1)
        in_app_job = jobs1.filter(channel='IN_APP').first()
        push_job = jobs1.filter(channel='FCM').first()
        sms_job = jobs1.filter(channel='SMS').first()

        # In-App is immediately DELIVERED to user database inbox
        self.assertIsNotNone(in_app_job)
        self.assertEqual(in_app_job.status, 'DELIVERED')
        self.assertIsNotNone(in_app_job.delivered_at)

        # Mock Push is SENT (not DELIVERED!)
        self.assertIsNotNone(push_job)
        self.assertEqual(push_job.status, 'SENT')
        self.assertIsNone(push_job.delivered_at)
        self.assertEqual(push_job.provider_name, 'DevelopmentMockPush_FCM')

        # Mock SMS is SENT (not DELIVERED!)
        self.assertIsNotNone(sms_job)
        self.assertEqual(sms_job.status, 'SENT')
        self.assertIsNone(sms_job.delivered_at)
        self.assertEqual(sms_job.provider_name, 'DevelopmentMockSMSGateway')

        # Now test failure simulation on bad token
        n2 = NotificationRecord.objects.create(
            recipient=self.resident_2,
            title="Failed Token Test",
            body="Testing failure recording",
            channel="PUSH"
        )
        dispatch_notification_jobs(n2, self.resident_2)
        failed_job = NotificationDeliveryJob.objects.filter(notification=n2, channel='FCM').first()
        self.assertIsNotNone(failed_job)
        self.assertEqual(failed_job.status, 'FAILED')
        self.assertIn('token invalid or unreachable', failed_job.error_message.lower())

    def test_delivery_job_acknowledgement_permission(self):
        """User can acknowledge their delivered/sent job; others cannot; failed jobs reject acknowledgement."""
        job = NotificationDeliveryJob.objects.create(
            notification=NotificationRecord.objects.create(
                recipient=self.resident_1,
                title="Job Ack Test",
                body="Testing acknowledgement",
                channel="IN_APP"
            ),
            recipient=self.resident_1,
            channel="IN_APP",
            status="DELIVERED"
        )

        # Resident 2 attempts acknowledge: 404
        self.client.force_authenticate(user=self.resident_2)
        res_fail = self.client.post(f'/api/v1/notification-jobs/{job.id}/acknowledge/')
        self.assertEqual(res_fail.status_code, status.HTTP_404_NOT_FOUND)

        # Resident 1 acknowledges: 200 and status=ACKNOWLEDGED
        self.client.force_authenticate(user=self.resident_1)
        res_ok = self.client.post(f'/api/v1/notification-jobs/{job.id}/acknowledge/')
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        job.refresh_from_db()
        self.assertEqual(job.status, 'ACKNOWLEDGED')
        self.assertIsNotNone(job.acknowledged_at)

        # Failed job cannot be acknowledged
        failed_job = NotificationDeliveryJob.objects.create(
            notification=NotificationRecord.objects.create(
                recipient=self.resident_1,
                title="Failed Job",
                body="Testing failed reject ack",
                channel="SMS"
            ),
            recipient=self.resident_1,
            channel="SMS",
            status="FAILED"
        )
        res_failed_ack = self.client.post(f'/api/v1/notification-jobs/{failed_job.id}/acknowledge/')
        self.assertEqual(res_failed_ack.status_code, status.HTTP_400_BAD_REQUEST)

    def test_retry_eligible_failed_notification_job(self):
        """Only FAILED jobs can be retried; increments retry_count; limits to 3 attempts."""
        job = NotificationDeliveryJob.objects.create(
            notification=NotificationRecord.objects.create(
                recipient=self.resident_1,
                title="Retry Test",
                body="Testing retry logic",
                channel="SMS"
            ),
            recipient=self.resident_1,
            channel="SMS",
            status="FAILED",
            retry_count=0,
            error_message="Gateway timeout"
        )

        self.client.force_authenticate(user=self.resident_1)

        # Retry 1: succeeds, status becomes SENT, retry_count=1
        res1 = self.client.post(f'/api/v1/notification-jobs/{job.id}/retry/')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        job.refresh_from_db()
        self.assertEqual(job.status, 'SENT')
        self.assertEqual(job.retry_count, 1)

        # Attempting retry on SENT job fails (not FAILED)
        res_non_failed = self.client.post(f'/api/v1/notification-jobs/{job.id}/retry/')
        self.assertEqual(res_non_failed.status_code, status.HTTP_400_BAD_REQUEST)

        # Simulate reaching max retries
        job.status = 'FAILED'
        job.retry_count = 3
        job.save()

        res_max = self.client.post(f'/api/v1/notification-jobs/{job.id}/retry/')
        self.assertEqual(res_max.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('maximum retry attempts', res_max.data.get('error', '').lower())

    def test_guardian_and_volunteer_routing(self):
        """
        SOS routing ensures:
        - Only verified guardians (is_verified=True) receive alerts.
        - Unverified emergency contacts are excluded.
        - Only available society volunteers (is_available=True) receive alerts.
        - Precise GPS coordinates are NOT leaked in notification body text.
        """
        self.client.force_authenticate(user=self.resident_1)
        sos_res = self.client.post('/api/v1/incidents/sos/', {
            'category': 'SECURITY_CONCERN',
            'description': 'Intruder heard near balcony',
            'latitude': 12.9715987,
            'longitude': 77.5945627,
            'location_accuracy': 5.0
        }, format='json')
        self.assertEqual(sos_res.status_code, status.HTTP_201_CREATED)
        incident_id = sos_res.data['id']

        all_notifs = NotificationRecord.objects.filter(incident_id=incident_id)
        recipient_ids = set(all_notifs.values_list('recipient_id', flat=True))

        # 1. Verified guardian received notification
        self.assertIn(self.verified_guardian_user.id, recipient_ids)

        # 2. Unverified guardian did NOT receive notification
        self.assertNotIn(self.unverified_guardian_user.id, recipient_ids)

        # 3. Available volunteer received notification
        self.assertIn(self.vol_available.id, recipient_ids)

        # 4. Unavailable volunteer did NOT receive notification
        self.assertNotIn(self.vol_unavailable.id, recipient_ids)

        # 5. On-duty security guard received notification
        self.assertIn(self.security_user.id, recipient_ids)

        # 6. Privacy: raw GPS coordinates are NOT in notification text
        for n in all_notifs:
            self.assertNotIn('12.9715987', n.body)
            self.assertNotIn('77.5945627', n.body)

    def test_device_geolocation_outcomes_sos_integration(self):
        """
        Device Geolocation outcomes integration in SOS workflow:
        - Permission Granted: SOS alert stores verified latitude, longitude, accuracy, and timestamp.
        - Permission Denied/Unavailable: SOS alert succeeds immediately with null GPS coordinates, initial status OPEN.
        """
        self.client.force_authenticate(user=self.resident_1)

        # 1. Permission Granted outcome: real device coordinates supplied
        res_granted = self.client.post('/api/v1/incidents/sos/', {
            'category': 'MEDICAL',
            'description': 'Severe chest tightness, need assistance.',
            'latitude': 12.9715987,
            'longitude': 77.5945627,
            'accuracy_meters': 4.5,
            'location_timestamp': '2026-10-25T14:30:00Z',
            'idempotency_key': 'geo-granted-test-01'
        }, format='json')
        self.assertEqual(res_granted.status_code, status.HTTP_201_CREATED)
        self.assertAlmostEqual(float(res_granted.data['latitude']), 12.9715987, places=5)
        self.assertAlmostEqual(float(res_granted.data['longitude']), 77.5945627, places=5)

        # 2. Permission Denied / Position Unavailable outcome: null coordinates
        res_denied = self.client.post('/api/v1/incidents/sos/', {
            'category': 'FALL_ACCIDENT',
            'description': 'Resident fell, GPS permission denied.',
            'latitude': None,
            'longitude': None,
            'idempotency_key': 'geo-denied-test-02'
        }, format='json')
        self.assertEqual(res_denied.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(res_denied.data['latitude'])
        self.assertIsNone(res_denied.data['longitude'])
        self.assertEqual(res_denied.data['status'], 'OPEN')

    def test_patch_notification_read_endpoint(self):
        """
        Tests PATCH /api/v1/notifications/{id}/read/ and PATCH /api/notifications/{id}/read/:
        - Unauthenticated -> 401 Unauthorized
        - Other resident -> 404 Not Found (record-level access control)
        - Recipient -> 200 OK, sets is_read=True and read_at timestamp
        - Delivery jobs status remains separate and unmodified
        """
        n = NotificationRecord.objects.create(
            recipient=self.resident_1,
            title="Maintenance Alert",
            body="Elevator inspection today.",
            channel="IN_APP",
            is_read=False
        )
        job = NotificationDeliveryJob.objects.create(
            notification=n,
            recipient=self.resident_1,
            channel=NotificationDeliveryJob.Channel.IN_APP,
            status=NotificationDeliveryJob.DeliveryStatus.DELIVERED
        )

        # 1. Unauthenticated request -> 401
        self.client.force_authenticate(user=None)
        res_unauth = self.client.patch(f'/api/v1/notifications/{n.id}/read/', {'is_read': True}, format='json')
        self.assertEqual(res_unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # 2. Other resident -> 404
        self.client.force_authenticate(user=self.resident_2)
        res_other = self.client.patch(f'/api/v1/notifications/{n.id}/read/', {'is_read': True}, format='json')
        self.assertEqual(res_other.status_code, status.HTTP_404_NOT_FOUND)

        # 3. Recipient using /api/v1/ prefix -> 200 OK
        self.client.force_authenticate(user=self.resident_1)
        res_ok = self.client.patch(f'/api/v1/notifications/{n.id}/read/', {'is_read': True}, format='json')
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.assertTrue(res_ok.data['is_read'])
        self.assertIsNotNone(res_ok.data['read_at'])

        n.refresh_from_db()
        self.assertTrue(n.is_read)
        self.assertIsNotNone(n.read_at)

        # 4. Delivery job status must remain DELIVERED (read status != delivery status)
        job.refresh_from_db()
        self.assertEqual(job.status, NotificationDeliveryJob.DeliveryStatus.DELIVERED)

        # 5. Also verify /api/ prefix route
        n2 = NotificationRecord.objects.create(
            recipient=self.resident_1,
            title="Second Alert",
            body="Power generator test.",
            channel="IN_APP",
            is_read=False
        )
        res_prefix2 = self.client.patch(f'/api/notifications/{n2.id}/read/', format='json')
        self.assertEqual(res_prefix2.status_code, status.HTTP_200_OK)
        n2.refresh_from_db()
        self.assertTrue(n2.is_read)

    def test_incident_notifications_retry_endpoint(self):
        """
        Tests POST /api/v1/incidents/{id}/notifications/retry/ and POST /api/incidents/{id}/notifications/retry/:
        - Unauthenticated -> 401 Unauthorized
        - Other resident -> 404 Not Found (unauthorized incident access)
        - Incident with no failed jobs -> 400 Bad Request
        - Eligible FAILED job -> 200 OK, retried_count=1, status becomes SENT, retry_count increments
        - Prevent duplicate dispatches: immediately retrying returns 400 Bad Request
        - Max retries (3) reached -> 400 Bad Request
        - Authorized responder (security) can retry failed notifications on incident in their society
        """
        # Create incident for resident 1
        self.client.force_authenticate(user=self.resident_1)
        sos_res = self.client.post('/api/v1/incidents/sos/', {
            'category': 'MEDICAL',
            'description': 'Asthma attack'
        }, format='json')
        self.assertEqual(sos_res.status_code, status.HTTP_201_CREATED)
        incident_id = sos_res.data['id']
        incident = Incident.objects.get(id=incident_id)

        # 1. Unauthenticated request -> 401
        self.client.force_authenticate(user=None)
        res_unauth = self.client.post(f'/api/v1/incidents/{incident_id}/notifications/retry/')
        self.assertEqual(res_unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # 2. Other resident -> 404
        self.client.force_authenticate(user=self.resident_2)
        res_other = self.client.post(f'/api/v1/incidents/{incident_id}/notifications/retry/')
        self.assertEqual(res_other.status_code, status.HTTP_404_NOT_FOUND)

        # 3. Incident owner calls retry when no jobs are failed -> 400 Bad Request
        self.client.force_authenticate(user=self.resident_1)
        res_none_failed = self.client.post(f'/api/v1/incidents/{incident_id}/notifications/retry/')
        self.assertEqual(res_none_failed.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('No eligible failed notifications', res_none_failed.data['error'])

        # Create a FAILED notification delivery job for resident 1
        notif = NotificationRecord.objects.create(
            recipient=self.resident_1,
            incident=incident,
            title="Dispatch Test",
            body="Testing retry flow.",
            channel="SMS"
        )
        failed_job = NotificationDeliveryJob.objects.create(
            notification=notif,
            recipient=self.resident_1,
            incident=incident,
            channel=NotificationDeliveryJob.Channel.SMS,
            status=NotificationDeliveryJob.DeliveryStatus.FAILED,
            retry_count=0,
            error_message="Gateway timeout"
        )

        # 4. Successful retry -> 200 OK
        res_retry = self.client.post(f'/api/v1/incidents/{incident_id}/notifications/retry/')
        self.assertEqual(res_retry.status_code, status.HTTP_200_OK)
        self.assertEqual(res_retry.data['retried_count'], 1)

        failed_job.refresh_from_db()
        self.assertEqual(failed_job.status, NotificationDeliveryJob.DeliveryStatus.SENT)
        self.assertEqual(failed_job.retry_count, 1)
        self.assertEqual(failed_job.error_message, '')
        self.assertTrue(failed_job.provider_message_id.startswith('retry_inc_'))

        # 5. Prevent duplicate dispatches: calling retry again when job is SENT -> 400 Bad Request
        res_dup = self.client.post(f'/api/v1/incidents/{incident_id}/notifications/retry/')
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)

        # 6. Max retry limit reached (retry_count = 3) -> 400 Bad Request
        failed_job.status = NotificationDeliveryJob.DeliveryStatus.FAILED
        failed_job.retry_count = 3
        failed_job.save()

        res_max = self.client.post(f'/api/v1/incidents/{incident_id}/notifications/retry/')
        self.assertEqual(res_max.status_code, status.HTTP_400_BAD_REQUEST)

        # 7. Authorized responder (Security Staff in same society) can retry
        failed_job.retry_count = 1
        failed_job.save()

        self.client.force_authenticate(user=self.security_user)
        res_sec = self.client.post(f'/api/incidents/{incident_id}/notifications/retry/')
        self.assertEqual(res_sec.status_code, status.HTTP_200_OK)
        self.assertEqual(res_sec.data['retried_count'], 1)

    def test_sos_creation_resilience_to_provider_failures(self):
        """
        Even if notification dispatch or external providers fail,
        SOS incident creation must succeed and commit (201 Created).
        """
        from unittest.mock import patch
        self.client.force_authenticate(user=self.resident_1)

        with patch('incidents.views.dispatch_notification_jobs', side_effect=RuntimeError('SMS Gateway Down')):
            res = self.client.post('/api/v1/incidents/sos/', {
                'category': 'GENERAL_EMERGENCY',
                'description': 'Provider error resilience test'
            }, format='json')

            # Incident creation must not break
            self.assertEqual(res.status_code, status.HTTP_201_CREATED)
            self.assertEqual(res.data['status'], 'OPEN')
            self.assertTrue(Incident.objects.filter(id=res.data['id']).exists())


class IncidentAutomaticEscalationTests(APITestCase):
    def setUp(self):
        from unittest.mock import patch
        self.apply_async_patcher = patch('incidents.tasks.escalate_incident_task.apply_async')
        self.mock_apply_async = self.apply_async_patcher.start()

        from datetime import timedelta
        from django.utils import timezone
        from incidents.services import escalate_incident, check_and_escalate_open_incidents

        self.society = Society.objects.create(
            name="Orchid Greens",
            registration_code="SOC-ESCALATE-1",
            emergency_desk_phone="+919876543200"
        )
        self.tower = Tower.objects.create(society=self.society, name="Tower A")
        self.flat = Flat.objects.create(society=self.society, tower=self.tower, flat_number="101")

        self.resident = User.objects.create_user(
            username="res_escalate_user",
            email="res_esc@example.com",
            phone_number="+919800000001",
            first_name="Ravi",
            last_name="Kumar",
            primary_role="RESIDENT"
        )
        ResidentProfile.objects.create(
            user=self.resident,
            society=self.society,
            current_flat=self.flat
        )

        # Primary guardian user & contact
        self.primary_guardian_user = User.objects.create_user(
            username="guard_prim_user",
            email="guard_prim@example.com",
            phone_number="+919800000002",
            first_name="Priya",
            last_name="Kumar",
            primary_role="GUARDIAN"
        )
        self.primary_contact = EmergencyContact.objects.create(
            resident=self.resident,
            name="Priya Kumar",
            phone_number="+919800000002",
            email="guard_prim@example.com",
            priority_tier="PRIMARY",
            is_verified=True
        )

        # Secondary guardian user & contact
        self.sec_guardian_user = User.objects.create_user(
            username="guard_sec_user",
            email="guard_sec@example.com",
            phone_number="+919800000003",
            first_name="Amit",
            last_name="Kumar",
            primary_role="GUARDIAN"
        )
        self.sec_contact = EmergencyContact.objects.create(
            resident=self.resident,
            name="Amit Kumar",
            phone_number="+919800000003",
            email="guard_sec@example.com",
            priority_tier="SECONDARY",
            is_verified=True
        )

        # Security staff
        self.security_user = User.objects.create_user(
            username="guard_staff_user",
            email="guard_staff@example.com",
            phone_number="+919800000004",
            primary_role="SECURITY_GUARD"
        )
        StaffProfile.objects.create(
            user=self.security_user,
            society=self.society,
            staff_role="SECURITY_GUARD",
            is_on_duty=True
        )

        # Volunteer
        self.volunteer_user = User.objects.create_user(
            username="vol_user_esc",
            email="vol_esc@example.com",
            phone_number="+919800000005",
            primary_role="VOLUNTEER"
        )
        VolunteerProfile.objects.create(
            user=self.volunteer_user,
            society=self.society,
            is_available=True
        )

        # Create base SOS & incident
        self.client.force_authenticate(user=self.resident)
        res = self.client.post('/api/v1/incidents/sos/', {
            'category': 'GENERAL_EMERGENCY',
            'idempotency_key': 'test-escalation-init-key'
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.incident_id = res.data['id']
        self.incident = Incident.objects.get(id=self.incident_id)
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.PRIMARY_GUARDIAN)
        self.assertEqual(self.incident.status, Incident.Status.OPEN)

    def tearDown(self):
        super().tearDown()
        self.apply_async_patcher.stop()

    def _shift_t2_event_created_at(self, seconds_ago):
        from datetime import timedelta
        from django.utils import timezone
        for ev in SystemEvent.objects.filter(incident=self.incident, event_type=SystemEvent.EventType.INCIDENT_UPDATED):
            if isinstance(ev.payload, dict) and ev.payload.get('escalation_stage') == 'SECONDARY_GUARDIAN':
                SystemEvent.objects.filter(id=ev.id).update(created_at=timezone.now() - timedelta(seconds=seconds_ago))

    def test_tier1_timeout_evaluation(self):
        """Tier 1 does not escalate if timeout has not elapsed; escalates once timeout expires."""
        from datetime import timedelta
        from django.utils import timezone
        from incidents.services import escalate_incident

        # 1. Timeout not elapsed (force=False, custom_t1=120)
        success, msg = escalate_incident(self.incident.id, custom_t1=120, force=False)
        self.assertFalse(success)
        self.assertIn("timeout not elapsed", msg)

        # Reload incident: stage must remain PRIMARY_GUARDIAN
        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.PRIMARY_GUARDIAN)

        # 2. Simulate elapsed timeout by shifting incident.created_at back 130s
        Incident.objects.filter(id=self.incident.id).update(
            created_at=timezone.now() - timedelta(seconds=130)
        )
        success, msg = escalate_incident(self.incident.id, custom_t1=120, force=False)
        self.assertTrue(success)
        self.assertIn("SECONDARY_GUARDIAN", msg)

        # Incident stage advanced to SECONDARY_GUARDIAN and status set to ESCALATED
        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.SECONDARY_GUARDIAN)
        self.assertEqual(self.incident.status, Incident.Status.ESCALATED)

        # Tier 2 notifications created for resident and secondary guardian
        tier2_notifs = NotificationRecord.objects.filter(
            incident=self.incident,
            title__icontains="Tier 2"
        )
        self.assertGreaterEqual(tier2_notifs.count(), 1)
        recipients = [n.recipient_id for n in tier2_notifs]
        self.assertIn(self.resident.id, recipients)
        self.assertIn(self.sec_guardian_user.id, recipients)

    def test_tier2_to_tier3_community_broadcast_escalation(self):
        """Tier 2 incident escalates to Tier 3 (COMMUNITY_BROADCAST) when Tier 2 timeout expires."""
        from datetime import timedelta
        from django.utils import timezone
        from incidents.services import escalate_incident

        # Fast-advance to Tier 2
        success1, _ = escalate_incident(self.incident.id, force=True)
        self.assertTrue(success1)
        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.SECONDARY_GUARDIAN)

        # Tier 2 timeout not elapsed
        success2, msg2 = escalate_incident(self.incident.id, custom_t2=180, force=False)
        self.assertFalse(success2)

        # Shift SystemEvent timestamp back 190s to simulate elapsed Tier 2 timeout
        self._shift_t2_event_created_at(190)

        # Advance to Tier 3
        success3, msg3 = escalate_incident(self.incident.id, custom_t2=180, force=False)
        self.assertTrue(success3)
        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.COMMUNITY_BROADCAST)

        # Check Tier 3 notifications (resident, security guard, volunteer)
        tier3_notifs = NotificationRecord.objects.filter(
            incident=self.incident,
            title__icontains="Tier 3"
        )
        self.assertGreaterEqual(tier3_notifs.count(), 2)
        recipients = [n.recipient_id for n in tier3_notifs]
        self.assertIn(self.resident.id, recipients)
        self.assertIn(self.security_user.id, recipients)
        self.assertIn(self.volunteer_user.id, recipients)

        # Terminal stage: cannot escalate further
        success4, msg4 = escalate_incident(self.incident.id, force=True)
        self.assertFalse(success4)
        self.assertIn("terminal", msg4)

    def test_acknowledged_incident_stops_escalation(self):
        """Incidents acknowledged by a responder are immediately stopped from escalating."""
        from incidents.services import escalate_incident
        from django.utils import timezone

        # Responder acknowledges incident
        Incident.objects.filter(id=self.incident.id).update(
            status=Incident.Status.ACTIVE_RESPONSE,
            assigned_responder=self.security_user,
            acknowledged_at=timezone.now()
        )

        success, msg = escalate_incident(self.incident.id, force=True)
        self.assertFalse(success)
        self.assertIn("already handled", msg)

        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.PRIMARY_GUARDIAN)
        self.assertEqual(self.incident.status, Incident.Status.ACTIVE_RESPONSE)

    def test_resolved_incident_stops_escalation(self):
        """Incidents resolved by a user/responder are stopped from escalating."""
        from incidents.services import escalate_incident
        from django.utils import timezone

        # Resolve incident
        Incident.objects.filter(id=self.incident.id).update(
            status=Incident.Status.RESOLVED,
            resolved_at=timezone.now()
        )

        success, msg = escalate_incident(self.incident.id, force=True)
        self.assertFalse(success)
        self.assertIn("already handled", msg)

        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.PRIMARY_GUARDIAN)
        self.assertEqual(self.incident.status, Incident.Status.RESOLVED)

    def test_idempotent_escalation_no_duplicate_notifications(self):
        """Executing escalation multiple times for the same stage performs the transition only once."""
        from incidents.services import escalate_incident

        # First run succeeds
        success1, _ = escalate_incident(self.incident.id, force=True)
        self.assertTrue(success1)
        initial_notifs_count = NotificationRecord.objects.filter(incident=self.incident).count()

        # Second run for same stage must be a no-op
        success2, msg2 = escalate_incident(self.incident.id, target_stage=Incident.EscalationStage.SECONDARY_GUARDIAN, force=True)
        self.assertFalse(success2)
        self.assertIn("Already escalated", msg2)

        # No duplicate notifications created
        final_notifs_count = NotificationRecord.objects.filter(incident=self.incident).count()
        self.assertEqual(initial_notifs_count, final_notifs_count)

    def test_notification_delivery_failure_resilience(self):
        """Failed delivery jobs (e.g. invalid mock phone prefix '+00') are recorded as FAILED without breaking escalation."""
        from incidents.services import escalate_incident

        # Update resident phone number to trigger simulated gateway failure
        User.objects.filter(id=self.resident.id).update(phone_number="+0012345678")

        success, _ = escalate_incident(self.incident.id, force=True)
        self.assertTrue(success)

        # Delivery job for invalid phone should be recorded as FAILED with error message
        failed_jobs = NotificationDeliveryJob.objects.filter(
            incident=self.incident,
            status=NotificationDeliveryJob.DeliveryStatus.FAILED
        )
        self.assertGreaterEqual(failed_jobs.count(), 1)
        self.assertIn("failed", failed_jobs.first().error_message)

    def test_sweeper_and_management_command_execution(self):
        """check_and_escalate_open_incidents sweeper advances eligible incidents and skips ineligible ones."""
        from datetime import timedelta
        from django.utils import timezone
        from incidents.services import check_and_escalate_open_incidents

        # Set incident created_at 150 seconds in the past
        Incident.objects.filter(id=self.incident.id).update(
            created_at=timezone.now() - timedelta(seconds=150)
        )

        # Sweeper should find and escalate this incident
        escalated_count = check_and_escalate_open_incidents(custom_t1=120)
        self.assertEqual(escalated_count, 1)

        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.SECONDARY_GUARDIAN)

        # Running sweeper again immediately does not escalate (Tier 2 timeout not met)
        repeat_count, details = check_and_escalate_open_incidents(custom_t1=120, custom_t2=180, return_details=True)
        self.assertEqual(repeat_count, 0)
        self.assertEqual(len(details), 1)
        self.assertFalse(details[0]['escalated'])
        self.assertIn("Tier 2 timeout not elapsed", details[0]['reason'])

        # Shift to Tier 3 and verify terminal diagnostic
        self._shift_t2_event_created_at(190)
        Incident.objects.filter(id=self.incident.id).update(
            created_at=timezone.now() - timedelta(seconds=320)
        )
        t3_count, t3_details = check_and_escalate_open_incidents(custom_t1=120, custom_t2=180, return_details=True)
        self.assertEqual(t3_count, 1)
        self.assertTrue(t3_details[0]['escalated'])
        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.COMMUNITY_BROADCAST)

        # Subsequent run on terminal incident returns 0 and notes terminal stage
        term_count, term_details = check_and_escalate_open_incidents(custom_t1=120, custom_t2=180, return_details=True)
        self.assertEqual(term_count, 0)
        self.assertIn("terminal", term_details[0]['reason'].lower())

        # Test management command run_escalation with fast_test and status flags
        from django.core.management import call_command
        import io
        out = io.StringIO()
        call_command('run_escalation', fast_test=True, once=True, stdout=out)
        self.assertIn("FAST-TEST MODE", out.getvalue())
        self.assertIn("terminal", out.getvalue().lower())

        status_out = io.StringIO()
        call_command('run_escalation', status=True, stdout=status_out)
        self.assertIn("ACTIVE INCIDENTS AUDIT", status_out.getvalue())

    def test_consistent_fast_test_timing_across_both_stages(self):
        """Fast-test mode applies accelerated timeouts consistently: 5s for Tier 1 and 10s for Tier 2."""
        from datetime import timedelta
        from django.utils import timezone
        from incidents.services import escalate_incident

        # At T=3s: Tier 1 (5s) not elapsed
        Incident.objects.filter(id=self.incident.id).update(
            created_at=timezone.now() - timedelta(seconds=3)
        )
        ok1, _ = escalate_incident(self.incident.id, custom_t1=5, custom_t2=10, force=False)
        self.assertFalse(ok1)

        # At T=6s: Tier 1 (5s) elapsed -> escalates to SECONDARY_GUARDIAN
        Incident.objects.filter(id=self.incident.id).update(
            created_at=timezone.now() - timedelta(seconds=6)
        )
        ok2, msg2 = escalate_incident(self.incident.id, custom_t1=5, custom_t2=10, force=False)
        self.assertTrue(ok2)
        self.assertIn("SECONDARY_GUARDIAN", msg2)
        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.SECONDARY_GUARDIAN)

        # At T=11s (5s in Tier 2): Tier 2 (10s) not elapsed
        Incident.objects.filter(id=self.incident.id).update(
            created_at=timezone.now() - timedelta(seconds=11)
        )
        self._shift_t2_event_created_at(5)
        ok3, _ = escalate_incident(self.incident.id, custom_t1=5, custom_t2=10, force=False)
        self.assertFalse(ok3)

        # At T=17s (11s in Tier 2): Tier 2 (10s) elapsed -> escalates to COMMUNITY_BROADCAST
        Incident.objects.filter(id=self.incident.id).update(
            created_at=timezone.now() - timedelta(seconds=17)
        )
        self._shift_t2_event_created_at(11)
        ok4, msg4 = escalate_incident(self.incident.id, custom_t1=5, custom_t2=10, force=False)
        self.assertTrue(ok4)
        self.assertIn("COMMUNITY_BROADCAST", msg4)
        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.COMMUNITY_BROADCAST)

    def test_consistent_normal_production_timing_across_both_stages(self):
        """Normal mode strictly preserves configured timeouts: 120s for Tier 1 and 180s for Tier 2."""
        from datetime import timedelta
        from django.utils import timezone
        from incidents.services import escalate_incident

        # At T=100s: Tier 1 (120s) not elapsed
        Incident.objects.filter(id=self.incident.id).update(
            created_at=timezone.now() - timedelta(seconds=100)
        )
        ok1, _ = escalate_incident(self.incident.id, custom_t1=120, custom_t2=180, force=False)
        self.assertFalse(ok1)

        # At T=125s: Tier 1 (120s) elapsed -> escalates to SECONDARY_GUARDIAN
        Incident.objects.filter(id=self.incident.id).update(
            created_at=timezone.now() - timedelta(seconds=125)
        )
        ok2, msg2 = escalate_incident(self.incident.id, custom_t1=120, custom_t2=180, force=False)
        self.assertTrue(ok2)
        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.SECONDARY_GUARDIAN)

        # At T=200s (75s in Tier 2): Tier 2 (180s) not elapsed
        self._shift_t2_event_created_at(75)
        ok3, _ = escalate_incident(self.incident.id, custom_t1=120, custom_t2=180, force=False)
        self.assertFalse(ok3)

        # At T=315s (190s in Tier 2): Tier 2 (180s) elapsed -> escalates to COMMUNITY_BROADCAST
        self._shift_t2_event_created_at(190)
        ok4, msg4 = escalate_incident(self.incident.id, custom_t1=120, custom_t2=180, force=False)
        self.assertTrue(ok4)
        self.incident.refresh_from_db()
        self.assertEqual(self.incident.escalation_stage, Incident.EscalationStage.COMMUNITY_BROADCAST)

    def test_fast_test_mode_environment_and_settings_resolution(self):
        """get_escalation_timeouts resolves accelerated 5/10/15s in fast-test mode and 120/180/300s in normal mode."""
        import os
        from django.conf import settings
        from incidents.services import get_escalation_timeouts

        orig_fast = getattr(settings, 'FAST_TEST_MODE', False)
        orig_env = os.environ.get('ESCALATION_FAST_TEST_MODE')

        try:
            # 1. Normal production defaults
            settings.FAST_TEST_MODE = False
            if 'ESCALATION_FAST_TEST_MODE' in os.environ:
                del os.environ['ESCALATION_FAST_TEST_MODE']
            t1, t2, t3 = get_escalation_timeouts()
            self.assertEqual((t1, t2, t3), (120, 180, 300))

            # 2. Fast-test mode activated via settings
            settings.FAST_TEST_MODE = True
            t1_fast, t2_fast, t3_fast = get_escalation_timeouts()
            self.assertEqual((t1_fast, t2_fast, t3_fast), (5, 10, 15))

            # 3. Fast-test mode activated via environment variable
            settings.FAST_TEST_MODE = False
            os.environ['ESCALATION_FAST_TEST_MODE'] = 'True'
            t1_env, t2_env, t3_env = get_escalation_timeouts()
            self.assertEqual((t1_env, t2_env, t3_env), (5, 10, 15))

            # 4. Explicit custom overrides take precedence
            t1_cust, t2_cust, t3_cust = get_escalation_timeouts(custom_t1=3, custom_t2=7, custom_t3=12)
            self.assertEqual((t1_cust, t2_cust, t3_cust), (3, 7, 12))
        finally:
            settings.FAST_TEST_MODE = orig_fast
            if orig_env is not None:
                os.environ['ESCALATION_FAST_TEST_MODE'] = orig_env
            elif 'ESCALATION_FAST_TEST_MODE' in os.environ:
                del os.environ['ESCALATION_FAST_TEST_MODE']

