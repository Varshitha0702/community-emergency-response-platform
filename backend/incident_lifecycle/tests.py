"""
Tests for the incident_lifecycle add-on: Milestone 3 Step 5 (Incident Lifecycle Management) and
Step 6 (Closure Documentation).
"""
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import ResidentProfile, StaffProfile, VolunteerProfile
from societies.models import Society, Tower, Flat
from incident_lifecycle import lifecycle
from incident_lifecycle.models import IncidentClosure, IncidentStatusHistory
from incidents.models import Incident, IncidentDiscussion

User = get_user_model()


class LifecycleBase(APITestCase):
    def setUp(self):
        self.society = Society.objects.create(
            name="Palm Meadows", registration_code="SOC-L1", address_line1="ORR",
            city="Bengaluru", state="KA", postal_code="560103",
            emergency_desk_phone="+919876543210",
        )
        tower = Tower.objects.create(society=self.society, name="T1")
        flat = Flat.objects.create(society=self.society, tower=tower, flat_number="101")

        self.resident = User.objects.create_user(
            username="res", password="Password123!", phone_number="+919811000001",
            first_name="Anita", last_name="Rao", primary_role="RESIDENT")
        ResidentProfile.objects.create(user=self.resident, society=self.society, current_flat=flat)

        self.guard = User.objects.create_user(
            username="sec", password="Password123!", phone_number="+919811000002",
            first_name="Vikram", last_name="Singh", primary_role="SECURITY_STAFF")
        StaffProfile.objects.create(user=self.guard, society=self.society,
                                    staff_role="SECURITY_GUARD", employee_id="S1", is_on_duty=True)

        self.volunteer = User.objects.create_user(
            username="vol", password="Password123!", phone_number="+919811000003",
            first_name="Arvind", last_name="S", primary_role="VOLUNTEER")
        VolunteerProfile.objects.create(user=self.volunteer, society=self.society, is_available=True)

        self.other_vol = User.objects.create_user(
            username="vol2", password="Password123!", phone_number="+919811000004",
            first_name="Other", last_name="Vol", primary_role="VOLUNTEER")
        VolunteerProfile.objects.create(user=self.other_vol, society=self.society, is_available=True)

        self.admin = User.objects.create_user(
            username="adm", password="Password123!", phone_number="+919811000005",
            first_name="Admin", last_name="One", primary_role="SOCIETY_ADMIN")

    def make_incident(self):
        self.client.force_authenticate(self.resident)
        r = self.client.post('/api/v1/sos/trigger/', {}, format='json')
        self.assertEqual(r.status_code, status.HTTP_201_CREATED, r.data)
        return Incident.objects.get(pk=r.data['id'])

    def accept(self, incident, user=None):
        self.client.force_authenticate(user or self.volunteer)
        r = self.client.post(f'/api/v1/incidents/{incident.id}/acknowledge/')
        self.assertEqual(r.status_code, status.HTTP_200_OK, r.data)

    def resolve(self, incident, user=None, **extra):
        self.client.force_authenticate(user or self.volunteer)
        return self.client.post(f'/api/v1/incidents/{incident.id}/resolve/', extra, format='json')


class IncidentLifecycleTests(LifecycleBase):
    def test_open_incident_is_logged_in_history(self):
        inc = self.make_incident()
        h = list(inc.status_history.all())
        self.assertEqual(len(h), 1)
        self.assertEqual(h[0].to_status, 'OPEN')
        self.assertEqual(h[0].changed_by, self.resident)

    def test_active_response_is_logged_with_responder(self):
        inc = self.make_incident()
        self.accept(inc)
        last = inc.status_history.last()
        self.assertEqual((last.from_status, last.to_status), ('OPEN', 'ACTIVE_RESPONSE'))
        self.assertEqual(last.changed_by, self.volunteer)

    def test_escalation_is_logged(self):
        from incidents.services import escalate_incident
        inc = self.make_incident()
        ok, _ = escalate_incident(inc.id, force=True)
        self.assertTrue(ok)
        inc.refresh_from_db()
        self.assertEqual(inc.status, 'ESCALATED')
        last = inc.status_history.last()
        self.assertEqual(last.to_status, 'ESCALATED')
        self.assertEqual((last.from_stage, last.to_stage), ('PRIMARY_GUARDIAN', 'SECONDARY_GUARDIAN'))

    def test_stage_change_inside_escalated_status_is_logged(self):
        inc = self.make_incident()
        inc.status = 'ESCALATED'; inc.escalation_stage = 'SECONDARY_GUARDIAN'; inc.save()
        inc.escalation_stage = 'COMMUNITY_BROADCAST'; inc.save()
        last = inc.status_history.last()
        self.assertEqual((last.from_status, last.to_status), ('ESCALATED', 'ESCALATED'))
        self.assertEqual(last.to_stage, 'COMMUNITY_BROADCAST')

    def test_unrelated_saves_do_not_add_history(self):
        inc = self.make_incident()
        before = inc.status_history.count()
        inc.closure_notes = 'x'; inc.save()
        self.assertEqual(inc.status_history.count(), before)

    def test_resolved_is_logged_and_draft_closure_created(self):
        inc = self.make_incident(); self.accept(inc)
        r = self.resolve(inc, notes='All fine')
        self.assertEqual(r.status_code, 200, r.data)
        inc.refresh_from_db()
        self.assertEqual(inc.status, 'RESOLVED')
        self.assertEqual(inc.status_history.last().to_status, 'RESOLVED')
        self.assertEqual(inc.closure.resolution_summary, 'All fine')
        self.assertEqual(inc.closure.final_status, '')

    def test_lifecycle_endpoint_phases_and_transitions(self):
        inc = self.make_incident()
        self.client.force_authenticate(self.resident)
        d = self.client.get(f'/api/v1/incidents/{inc.id}/lifecycle/').data
        self.assertEqual(d['current_phase'], 'OPEN')
        self.assertEqual([p['key'] for p in d['phases']],
                         ['OPEN', 'ACTIVE_RESPONSE', 'ESCALATED', 'RESOLVED', 'CLOSED'])
        self.assertTrue(d['phases'][0]['reached'])
        self.assertFalse(d['phases'][3]['reached'])
        self.assertIn('RESOLVED', d['allowed_transitions'])
        self.assertFalse(d['can_close'])
        self.accept(inc)
        d = self.client.get(f'/api/v1/incidents/{inc.id}/lifecycle/').data
        self.assertEqual(d['current_phase'], 'ACTIVE_RESPONSE')

    def test_transition_table_rules(self):
        S = Incident.Status
        self.assertIn(lifecycle.CLOSED, lifecycle.ALLOWED_TRANSITIONS[S.RESOLVED])
        self.assertNotIn(lifecycle.CLOSED, lifecycle.ALLOWED_TRANSITIONS[S.OPEN])
        self.assertEqual(lifecycle.ALLOWED_TRANSITIONS[S.CANCELLED], [])

    def test_history_endpoint_requires_access(self):
        inc = self.make_incident()
        outsider = User.objects.create_user(
            username="x", password="Password123!", phone_number="+919000000099", primary_role="RESIDENT")
        self.client.force_authenticate(outsider)
        self.assertEqual(self.client.get(f'/api/v1/incidents/{inc.id}/history/').status_code, 404)
        self.client.force_authenticate(self.resident)
        r = self.client.get(f'/api/v1/incidents/{inc.id}/history/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['count'], 1)
        self.assertIsNone(r.data['closure'])


class IncidentClosureTests(LifecycleBase):
    def resolved_incident(self):
        inc = self.make_incident(); self.accept(inc)
        r = self.resolve(inc, notes='Resident assisted, vitals normal.')
        self.assertEqual(r.status_code, 200, r.data)
        inc.refresh_from_db()
        return inc

    def patch(self, inc, user, **data):
        self.client.force_authenticate(user)
        return self.client.patch(f'/api/v1/incidents/{inc.id}/closure/', data, format='json')

    def close(self, inc, user=None, **data):
        self.client.force_authenticate(user or self.volunteer)
        return self.client.post(f'/api/v1/incidents/{inc.id}/close/', data, format='json')

    def test_record_resolution_details(self):
        inc = self.resolved_incident()
        r = self.patch(inc, self.volunteer, resolution_type='MEDICAL_TRANSFER', resident_condition='HOSPITALIZED',
                       actions_taken='Called ambulance', follow_up_required=True, follow_up_notes='Call family')
        self.assertEqual(r.status_code, 200, r.data)
        c = IncidentClosure.objects.get(incident=inc)
        self.assertEqual(c.resolution_type, 'MEDICAL_TRANSFER')
        self.assertEqual(c.resident_condition, 'HOSPITALIZED')
        self.assertEqual(c.actions_taken, 'Called ambulance')
        self.assertTrue(c.follow_up_required)
        self.assertEqual(c.resolved_by, self.volunteer)
        self.assertIsNotNone(c.resolved_at)

    def test_invalid_resolution_type_rejected(self):
        inc = self.resolved_incident()
        self.assertEqual(self.patch(inc, self.volunteer, resolution_type='NOPE').status_code, 400)

    def test_save_closure_notes_while_resolved(self):
        inc = self.resolved_incident()
        r = self.patch(inc, self.volunteer, closure_notes='Final write-up', actions_taken='First aid')
        self.assertEqual(r.status_code, 200, r.data)
        inc.refresh_from_db()
        self.assertEqual(inc.closure_notes, 'Final write-up')   # existing field kept in sync
        self.assertEqual(inc.closure.actions_taken, 'First aid')
        g = self.client.get(f'/api/v1/incidents/{inc.id}/closure/')
        self.assertEqual(g.data['closure_notes'], 'Final write-up')

    def test_closure_cannot_be_edited_before_resolve(self):
        inc = self.make_incident(); self.accept(inc)
        self.assertEqual(self.patch(inc, self.volunteer, closure_notes='x').status_code, 400)
        self.assertEqual(self.client.get(f'/api/v1/incidents/{inc.id}/closure/').status_code, 404)

    def test_close_sets_final_status_and_audit_fields(self):
        inc = self.resolved_incident()
        r = self.close(inc)
        self.assertEqual(r.status_code, 200, r.data)
        c = IncidentClosure.objects.get(incident=inc)
        self.assertEqual(c.final_status, 'CLOSED')
        self.assertTrue(c.is_final)
        self.assertEqual(c.closed_by, self.volunteer)
        self.assertIsNotNone(c.closed_at)
        self.assertEqual(r.data['lifecycle']['status'], 'CLOSED')
        self.assertEqual(inc.status_history.last().to_status, 'CLOSED')
        self.assertTrue(IncidentDiscussion.objects.filter(incident=inc, message__icontains='closed by').exists())
        inc.refresh_from_db()
        self.assertEqual(inc.status, 'RESOLVED')   # existing Incident.status is untouched

    def test_close_can_apply_details_in_same_call(self):
        inc = self.resolved_incident()
        r = self.close(inc, resolution_type='FALSE_ALARM', closure_notes='Button pressed by child')
        self.assertEqual(r.status_code, 200, r.data)
        inc.refresh_from_db()
        self.assertEqual(inc.closure.resolution_type, 'FALSE_ALARM')
        self.assertEqual(inc.closure_notes, 'Button pressed by child')

    def test_cannot_close_unresolved_incident(self):
        inc = self.make_incident(); self.accept(inc)
        self.assertEqual(self.close(inc).status_code, 400)
        self.assertFalse(IncidentClosure.objects.filter(incident=inc).exists())

    def test_close_requires_resolution_summary(self):
        inc = self.resolved_incident()
        IncidentClosure.objects.filter(incident=inc).update(resolution_summary='')
        self.assertEqual(self.close(inc).status_code, 400)
        self.assertEqual(IncidentClosure.objects.get(incident=inc).final_status, '')

    def test_close_twice_is_conflict(self):
        inc = self.resolved_incident()
        self.assertEqual(self.close(inc).status_code, 200)
        self.assertEqual(self.close(inc).status_code, 409)

    def test_closed_closure_is_immutable(self):
        inc = self.resolved_incident()
        self.close(inc)
        self.assertEqual(self.patch(inc, self.volunteer, closure_notes='tamper').status_code, 409)
        self.assertNotEqual(IncidentClosure.objects.get(incident=inc).closure_notes, 'tamper')

    def test_resident_cannot_close_or_edit_but_can_read(self):
        inc = self.resolved_incident()
        self.assertEqual(self.close(inc, self.resident).status_code, 403)
        self.assertEqual(self.patch(inc, self.resident, closure_notes='x').status_code, 403)
        self.assertEqual(self.client.get(f'/api/v1/incidents/{inc.id}/closure/').status_code, 200)

    def test_unassigned_volunteer_cannot_close_but_admin_can(self):
        inc = self.resolved_incident()
        self.assertEqual(self.close(inc, self.other_vol).status_code, 403)
        self.assertEqual(self.close(inc, self.admin).status_code, 200)

    def test_history_keeps_full_trail_after_close(self):
        inc = self.resolved_incident()
        self.close(inc)
        r = self.client.get(f'/api/v1/incidents/{inc.id}/history/')
        self.assertEqual([h['to_status'] for h in r.data['history']],
                         ['OPEN', 'ACTIVE_RESPONSE', 'RESOLVED', 'CLOSED'])
        self.assertEqual(r.data['closure']['final_status'], 'CLOSED')
        d = self.client.get(f'/api/v1/incidents/{inc.id}/lifecycle/').data
        self.assertEqual(d['current_phase'], 'CLOSED')
        self.assertTrue(d['is_terminal'])
        self.assertEqual(d['allowed_transitions'], [])
        self.assertTrue(all(p['reached'] for p in d['phases'] if not p['optional']))

    def test_assistance_completed_creates_closure_draft_then_close(self):
        inc = self.make_incident(); self.accept(inc)
        self.client.force_authenticate(self.volunteer)
        for st in ['ON_THE_WAY', 'ARRIVED', 'ASSISTANCE_IN_PROGRESS', 'COMPLETED']:
            r = self.client.post(f'/api/v1/incidents/{inc.id}/assistance-progress/',
                                 {'status': st, 'notes': f'{st} note'}, format='json')
            self.assertEqual(r.status_code, 200, r.data)
        inc.refresh_from_db()
        self.assertEqual(inc.status, 'RESOLVED')
        self.assertEqual(inc.closure.resolution_summary, 'COMPLETED note')
        self.assertEqual(self.close(inc).status_code, 200)
