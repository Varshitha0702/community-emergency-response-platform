from django.test import TestCase
from django.db import IntegrityError
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase
from rest_framework import status
from accounts.models import ResidentProfile
from .models import Society, Block, Tower, Flat

User = get_user_model()

class SocietyHierarchyModelTests(TestCase):
    def setUp(self):
        self.society_a = Society.objects.create(
            name="Green Glen Heights",
            registration_code="GGH-2026-A",
            address_line1="Bellandur Main Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919800112233"
        )
        self.society_b = Society.objects.create(
            name="Silver Spring Villas",
            registration_code="SSV-2026-B",
            address_line1="Whitefield EPIP",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560066",
            emergency_desk_phone="+919800112244"
        )

    def test_society_creation(self):
        self.assertEqual(self.society_a.name, "Green Glen Heights")
        self.assertTrue(self.society_a.is_active)

    def test_block_uniqueness_within_society(self):
        Block.objects.create(society=self.society_a, name="Block 1")
        # Same block name in different society is allowed:
        Block.objects.create(society=self.society_b, name="Block 1")

        # Duplicate block name in same society must fail:
        with self.assertRaises(IntegrityError):
            Block.objects.create(society=self.society_a, name="Block 1")

    def test_tower_and_flat_partitioning(self):
        tower_a = Tower.objects.create(society=self.society_a, name="Tower Alpha", floors_count=12)
        flat_401 = Flat.objects.create(society=self.society_a, tower=tower_a, flat_number="401", floor=4)

        self.assertEqual(flat_401.society, self.society_a)
        self.assertEqual(flat_401.tower, tower_a)

        # Unique flat number per tower
        with self.assertRaises(IntegrityError):
            Flat.objects.create(society=self.society_a, tower=tower_a, flat_number="401", floor=4)

class SocietyAPITests(APITestCase):
    def setUp(self):
        self.soc1 = Society.objects.create(
            name="Sobha Silicon Oasis",
            registration_code="SSO-001",
            address_line1="Electronic City Phase 1",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560100",
            emergency_desk_phone="+919777888999"
        )
        self.soc2 = Society.objects.create(
            name="Prestige Lakeside",
            registration_code="PLS-002",
            address_line1="Varthur Lake Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560087",
            emergency_desk_phone="+919777888111"
        )
        self.tower1 = Tower.objects.create(society=self.soc1, name="Tower A")
        self.flat1 = Flat.objects.create(society=self.soc1, tower=self.tower1, flat_number="101", floor=1)

        # User accounts for role-based authorization tests
        self.society_admin = User.objects.create_user(
            username="admin.society",
            email="admin.society@example.com",
            password="AdminPassword123!",
            phone_number="+919811001122",
            primary_role=User.Role.SOCIETY_ADMIN
        )
        self.platform_admin = User.objects.create_user(
            username="platform.admin",
            email="platform.admin@example.com",
            password="PlatformPassword123!",
            phone_number="+919811001133",
            primary_role=User.Role.PLATFORM_ADMIN
        )
        self.resident_user = User.objects.create_user(
            username="resident.user",
            email="resident.user@example.com",
            password="ResidentPassword123!",
            phone_number="+919811001144",
            primary_role=User.Role.RESIDENT
        )
        self.resident_profile = ResidentProfile.objects.create(
            user=self.resident_user,
            society=self.soc1,
            blood_group=ResidentProfile.BloodGroup.O_POS
        )

        self.resident_user_2 = User.objects.create_user(
            username="resident.two",
            email="resident.two@example.com",
            password="ResidentPassword123!",
            phone_number="+919811001155",
            primary_role=User.Role.RESIDENT
        )
        self.resident_profile_2 = ResidentProfile.objects.create(
            user=self.resident_user_2,
            society=self.soc2,  # Belongs to soc2!
            blood_group=ResidentProfile.BloodGroup.A_POS
        )

        self.valid_society_payload = {
            "name": "Brigade Gateway Residencies",
            "registration_code": "BGR-2026-01",
            "address_line1": "26/1 Dr. Rajkumar Road",
            "address_line2": "Malleshwaram",
            "city": "Bengaluru",
            "state": "Karnataka",
            "postal_code": "560055",
            "emergency_desk_phone": "+918022998877",
            "latitude": "13.0112345",
            "longitude": "77.5556789",
        }

    def test_list_societies_publicly(self):
        """Publicly accessible listing of societies for registration."""
        res = self.client.get('/api/v1/societies/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.data['results'] if 'results' in res.data else res.data
        self.assertGreaterEqual(len(results), 2)

    def test_retrieve_society_publicly(self):
        """Publicly accessible single society retrieval."""
        res = self.client.get(f'/api/v1/societies/{self.soc1.id}/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['name'], "Sobha Silicon Oasis")
        self.assertEqual(res.data['registration_code'], "SSO-001")
        self.assertEqual(res.data['total_towers'], 1)
        self.assertEqual(res.data['total_flats'], 1)

    def test_filter_flats_by_society(self):
        res = self.client.get(f'/api/v1/flats/?society={self.soc1.id}')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.data['results'] if 'results' in res.data else res.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['flat_number'], '101')

    def test_authorized_society_admin_can_create_society(self):
        """An authenticated SOCIETY_ADMIN can create a new society (HTTP 201)."""
        self.client.force_authenticate(user=self.society_admin)
        res = self.client.post('/api/v1/societies/', self.valid_society_payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['name'], "Brigade Gateway Residencies")
        self.assertEqual(res.data['registration_code'], "BGR-2026-01")
        self.assertEqual(res.data['total_blocks'], 0)
        self.assertEqual(res.data['total_towers'], 0)
        self.assertEqual(res.data['total_flats'], 0)
        self.assertTrue(Society.objects.filter(registration_code="BGR-2026-01").exists())

    def test_authorized_platform_admin_can_create_society(self):
        """An authenticated PLATFORM_ADMIN can create a new society (HTTP 201)."""
        self.client.force_authenticate(user=self.platform_admin)
        payload = dict(self.valid_society_payload)
        payload['name'] = "Godrej Woodsman Estate"
        payload['registration_code'] = "GWE-2026-02"
        res = self.client.post('/api/v1/societies/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Society.objects.filter(registration_code="GWE-2026-02").exists())

    def test_resident_cannot_create_society(self):
        """A user with RESIDENT role cannot create a society (HTTP 403 Forbidden)."""
        self.client.force_authenticate(user=self.resident_user)
        payload = dict(self.valid_society_payload)
        payload['registration_code'] = "DENIED-RES-01"
        res = self.client.post('/api/v1/societies/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Society.objects.filter(registration_code="DENIED-RES-01").exists())

    def test_unauthenticated_request_cannot_create_society(self):
        """Unauthenticated requests cannot create a society (HTTP 401 Unauthorized)."""
        self.client.logout()
        payload = dict(self.valid_society_payload)
        payload['registration_code'] = "DENIED-ANON-01"
        res = self.client.post('/api/v1/societies/', payload, format='json')
        self.assertIn(res.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])
        self.assertFalse(Society.objects.filter(registration_code="DENIED-ANON-01").exists())

    def test_duplicate_registration_code_rejected(self):
        """Duplicate registration_code returns HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.society_admin)
        payload = dict(self.valid_society_payload)
        payload['registration_code'] = self.soc1.registration_code  # "SSO-001"
        res = self.client.post('/api/v1/societies/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('registration_code', res.data)

    def test_missing_required_fields_rejected(self):
        """Missing required model fields return HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.society_admin)
        res = self.client.post('/api/v1/societies/', {"name": "Incomplete Society"}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('registration_code', res.data)
        self.assertIn('address_line1', res.data)
        self.assertIn('city', res.data)
        self.assertIn('state', res.data)
        self.assertIn('postal_code', res.data)
        self.assertIn('emergency_desk_phone', res.data)

    def test_invalid_emergency_desk_phone_format(self):
        """Invalid emergency phone number format returns HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.society_admin)
        payload = dict(self.valid_society_payload)
        payload['emergency_desk_phone'] = "invalid-phone-string"
        res = self.client.post('/api/v1/societies/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('emergency_desk_phone', res.data)

    def test_unrestricted_updates_and_deletes_disallowed(self):
        """Direct PUT, PATCH, and DELETE operations on societies are not permitted (HTTP 405)."""
        self.client.force_authenticate(user=self.society_admin)
        put_res = self.client.put(f'/api/v1/societies/{self.soc1.id}/', self.valid_society_payload, format='json')
        self.assertEqual(put_res.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

        delete_res = self.client.delete(f'/api/v1/societies/{self.soc1.id}/')
        self.assertEqual(delete_res.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    # --- Block Management Tests ---

    def test_list_blocks_publicly(self):
        """Public listing of blocks within a society."""
        block = Block.objects.create(society=self.soc1, name="Phase 1")
        res = self.client.get(f'/api/v1/blocks/?society={self.soc1.id}')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.data['results'] if 'results' in res.data else res.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['name'], "Phase 1")

    def test_authorized_admin_can_create_block(self):
        """Authenticated society admin can create a block (HTTP 201)."""
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "society": self.soc1.id,
            "name": "Block Alpha",
            "description": "Residential block with park view"
        }
        res = self.client.post('/api/v1/blocks/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['name'], "Block Alpha")
        self.assertEqual(res.data['society'], self.soc1.id)
        self.assertTrue(Block.objects.filter(society=self.soc1, name="Block Alpha").exists())

    def test_duplicate_block_in_same_society_rejected(self):
        """Duplicate block name in the same society is rejected (HTTP 400)."""
        Block.objects.create(society=self.soc1, name="Block A")
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "society": self.soc1.id,
            "name": "Block A"
        }
        res = self.client.post('/api/v1/blocks/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_same_block_name_in_different_society_allowed(self):
        """Same block name in different societies is allowed (HTTP 201)."""
        Block.objects.create(society=self.soc1, name="Block Unique")
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "society": self.soc2.id,
            "name": "Block Unique"
        }
        res = self.client.post('/api/v1/blocks/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Block.objects.filter(society=self.soc2, name="Block Unique").exists())

    def test_resident_cannot_create_block(self):
        """A user with RESIDENT role cannot create a block (HTTP 403 Forbidden)."""
        self.client.force_authenticate(user=self.resident_user)
        payload = {
            "society": self.soc1.id,
            "name": "Unauthorized Block"
        }
        res = self.client.post('/api/v1/blocks/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Block.objects.filter(society=self.soc1, name="Unauthorized Block").exists())

    def test_unauthenticated_cannot_create_block(self):
        """Unauthenticated request cannot create a block (HTTP 401 Unauthorized)."""
        self.client.logout()
        payload = {
            "society": self.soc1.id,
            "name": "Anon Block"
        }
        res = self.client.post('/api/v1/blocks/', payload, format='json')
        self.assertIn(res.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])

    def test_missing_block_name_rejected(self):
        """Missing block name returns HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.society_admin)
        res = self.client.post('/api/v1/blocks/', {"society": self.soc1.id, "name": "   "}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    # --- Tower Management Tests ---

    def test_list_towers_publicly(self):
        """Public listing of towers within a society."""
        res = self.client.get(f'/api/v1/towers/?society={self.soc1.id}')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.data['results'] if 'results' in res.data else res.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['name'], "Tower A")

    def test_authorized_admin_can_create_tower_with_block(self):
        """Authenticated admin can create a tower linked to a valid block (HTTP 201)."""
        block = Block.objects.create(society=self.soc1, name="Sector 1")
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "society": self.soc1.id,
            "block": block.id,
            "name": "Tower B (Pine)",
            "floors_count": 14,
            "has_elevator": True
        }
        res = self.client.post('/api/v1/towers/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['name'], "Tower B (Pine)")
        self.assertEqual(res.data['block_name'], "Sector 1")
        self.assertEqual(res.data['floors_count'], 14)
        self.assertTrue(Tower.objects.filter(society=self.soc1, name="Tower B (Pine)").exists())

    def test_authorized_admin_can_create_tower_without_block(self):
        """Authenticated admin can create a standalone tower without block (HTTP 201)."""
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "society": self.soc1.id,
            "name": "Tower Standalone",
            "floors_count": 8,
            "has_elevator": False
        }
        res = self.client.post('/api/v1/towers/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(res.data['block'])
        self.assertEqual(res.data['floors_count'], 8)
        self.assertFalse(res.data['has_elevator'])

    def test_duplicate_tower_in_same_society_rejected(self):
        """Duplicate tower name in the same society is rejected (HTTP 400)."""
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "society": self.soc1.id,
            "name": "Tower A",  # Already exists in soc1
            "floors_count": 10
        }
        res = self.client.post('/api/v1/towers/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cross_society_block_assignment_rejected(self):
        """Assigning a block from society B to a tower in society A is rejected (HTTP 400)."""
        block_in_soc2 = Block.objects.create(society=self.soc2, name="Foreign Block")
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "society": self.soc1.id,
            "block": block_in_soc2.id,
            "name": "Invalid Linked Tower",
            "floors_count": 10
        }
        res = self.client.post('/api/v1/towers/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('block', res.data)

    def test_invalid_floors_count_rejected(self):
        """Floors count < 1 is rejected (HTTP 400)."""
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "society": self.soc1.id,
            "name": "Tower Zero Floors",
            "floors_count": 0
        }
        res = self.client.post('/api/v1/towers/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('floors_count', res.data)

    def test_resident_cannot_create_tower(self):
        """Resident cannot create a tower (HTTP 403 Forbidden)."""
        self.client.force_authenticate(user=self.resident_user)
        payload = {
            "society": self.soc1.id,
            "name": "Unauthorized Tower",
            "floors_count": 10
        }
        res = self.client.post('/api/v1/towers/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Tower.objects.filter(society=self.soc1, name="Unauthorized Tower").exists())

    def test_unauthenticated_cannot_create_tower(self):
        """Unauthenticated request cannot create a tower (HTTP 401 Unauthorized)."""
        self.client.logout()
        payload = {
            "society": self.soc1.id,
            "name": "Anon Tower",
            "floors_count": 10
        }
        res = self.client.post('/api/v1/towers/', payload, format='json')
        self.assertIn(res.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])

    def test_unrestricted_block_tower_put_delete_disallowed(self):
        """Direct PUT and DELETE on blocks and towers are not permitted (HTTP 405)."""
        block = Block.objects.create(society=self.soc1, name="Temp Block")
        self.client.force_authenticate(user=self.society_admin)

        res_put_block = self.client.put(f'/api/v1/blocks/{block.id}/', {"society": self.soc1.id, "name": "Changed"}, format='json')
        self.assertEqual(res_put_block.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

        res_del_block = self.client.delete(f'/api/v1/blocks/{block.id}/')
        self.assertEqual(res_del_block.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

        res_put_tower = self.client.put(f'/api/v1/towers/{self.tower1.id}/', {"society": self.soc1.id, "name": "Changed"}, format='json')
        self.assertEqual(res_put_tower.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

        res_del_tower = self.client.delete(f'/api/v1/towers/{self.tower1.id}/')
        self.assertEqual(res_del_tower.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    # --- Flat Management & Resident Mapping Tests ---

    def test_list_flats_with_filtering_by_society_tower_block(self):
        """Listing flats with filtering by society, tower, block, and occupancy."""
        block1 = Block.objects.create(society=self.soc1, name="Block Central")
        tower2 = Tower.objects.create(society=self.soc1, block=block1, name="Tower B", floors_count=8)
        flat_b = Flat.objects.create(
            society=self.soc1,
            tower=tower2,
            flat_number="B-101",
            floor=1,
            occupancy_status=Flat.OccupancyStatus.VACANT
        )
        # Filter by society
        res_soc = self.client.get(f'/api/v1/flats/?society={self.soc1.id}')
        self.assertEqual(res_soc.status_code, status.HTTP_200_OK)
        results = res_soc.data['results'] if 'results' in res_soc.data else res_soc.data
        self.assertEqual(len(results), 2)

        # Filter by tower
        res_tow = self.client.get(f'/api/v1/flats/?tower={tower2.id}')
        self.assertEqual(res_tow.status_code, status.HTTP_200_OK)
        results_tow = res_tow.data['results'] if 'results' in res_tow.data else res_tow.data
        self.assertEqual(len(results_tow), 1)
        self.assertEqual(results_tow[0]['flat_number'], "B-101")

        # Filter by block (via tower__block)
        res_blk = self.client.get(f'/api/v1/flats/?block={block1.id}')
        self.assertEqual(res_blk.status_code, status.HTTP_200_OK)
        results_blk = res_blk.data['results'] if 'results' in res_blk.data else res_blk.data
        self.assertEqual(len(results_blk), 1)
        self.assertEqual(results_blk[0]['block_id'], block1.id)

        # Filter by occupancy_status
        res_vac = self.client.get(f'/api/v1/flats/?society={self.soc1.id}&occupancy_status=VACANT')
        self.assertEqual(res_vac.status_code, status.HTTP_200_OK)
        results_vac = res_vac.data['results'] if 'results' in res_vac.data else res_vac.data
        self.assertEqual(len(results_vac), 1)
        self.assertEqual(results_vac[0]['flat_number'], "B-101")

    def test_authorized_admin_can_create_flat(self):
        """Authenticated society admin can create a flat (HTTP 201)."""
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "tower": self.tower1.id,
            "flat_number": "201",
            "floor": 2,
            "intercom_number": "10201",
            "occupancy_status": "VACANT"
        }
        res = self.client.post('/api/v1/flats/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['flat_number'], "201")
        self.assertEqual(res.data['society'], self.soc1.id)
        self.assertEqual(res.data['tower'], self.tower1.id)
        self.assertTrue(Flat.objects.filter(tower=self.tower1, flat_number="201").exists())

    def test_duplicate_flat_number_in_same_tower_rejected(self):
        """Duplicate flat_number in the same tower is rejected (HTTP 400)."""
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "tower": self.tower1.id,
            "flat_number": "101",  # Already exists in tower1
            "floor": 1
        }
        res = self.client.post('/api/v1/flats/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('flat_number', res.data)

    def test_same_flat_number_in_different_towers_allowed(self):
        """Same flat_number in different towers is allowed (HTTP 201)."""
        tower2 = Tower.objects.create(society=self.soc1, name="Tower B", floors_count=8)
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "tower": tower2.id,
            "flat_number": "101",  # Same number, different tower
            "floor": 1
        }
        res = self.client.post('/api/v1/flats/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Flat.objects.filter(tower=tower2, flat_number="101").exists())

    def test_cross_society_flat_creation_rejected(self):
        """Providing a society ID that does not match the tower's society is rejected (HTTP 400)."""
        self.client.force_authenticate(user=self.society_admin)
        payload = {
            "society": self.soc2.id,  # soc2 mismatch with tower1 (soc1)
            "tower": self.tower1.id,
            "flat_number": "301"
        }
        res = self.client.post('/api/v1/flats/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('society', res.data)

    def test_resident_cannot_create_flat(self):
        """Resident cannot create a flat (HTTP 403 Forbidden)."""
        self.client.force_authenticate(user=self.resident_user)
        payload = {
            "tower": self.tower1.id,
            "flat_number": "999"
        }
        res = self.client.post('/api/v1/flats/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Flat.objects.filter(tower=self.tower1, flat_number="999").exists())

    def test_unauthenticated_cannot_create_flat(self):
        """Unauthenticated request cannot create a flat (HTTP 401 Unauthorized)."""
        self.client.logout()
        payload = {
            "tower": self.tower1.id,
            "flat_number": "888"
        }
        res = self.client.post('/api/v1/flats/', payload, format='json')
        self.assertIn(res.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])

    def test_admin_can_map_resident_to_flat(self):
        """Authorized admin maps resident to flat, setting verified=True and occupancy=OCCUPIED (HTTP 200)."""
        flat = Flat.objects.create(
            society=self.soc1,
            tower=self.tower1,
            flat_number="501",
            floor=5,
            occupancy_status=Flat.OccupancyStatus.VACANT
        )
        self.client.force_authenticate(user=self.society_admin)
        res = self.client.post(f'/api/v1/flats/{flat.id}/map_resident/', {
            "resident_id": self.resident_user.id
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data['verified'])

        # Verify database state
        self.resident_profile.refresh_from_db()
        flat.refresh_from_db()
        self.assertEqual(self.resident_profile.current_flat, flat)
        self.assertTrue(self.resident_profile.verified_by_society_admin)
        self.assertEqual(flat.occupancy_status, Flat.OccupancyStatus.OCCUPIED)

    def test_cross_society_resident_mapping_rejected(self):
        """Mapping a resident belonging to society 2 to a flat in society 1 is rejected (HTTP 400)."""
        self.client.force_authenticate(user=self.society_admin)
        res = self.client.post(f'/api/v1/flats/{self.flat1.id}/map_resident/', {
            "resident_id": self.resident_user_2.id  # Belongs to soc2!
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('society', res.data['error'].lower())

    def test_occupancy_status_transitions_on_reassignment(self):
        """When a resident moves to a new flat, the old flat transitions to VACANT if empty."""
        flat_old = Flat.objects.create(
            society=self.soc1,
            tower=self.tower1,
            flat_number="Old-101",
            occupancy_status=Flat.OccupancyStatus.OCCUPIED
        )
        flat_new = Flat.objects.create(
            society=self.soc1,
            tower=self.tower1,
            flat_number="New-202",
            occupancy_status=Flat.OccupancyStatus.VACANT
        )
        # Assign to old flat first
        self.resident_profile.current_flat = flat_old
        self.resident_profile.save()

        self.client.force_authenticate(user=self.society_admin)
        # Move to new flat
        res = self.client.post(f'/api/v1/flats/{flat_new.id}/map_resident/', {
            "resident_id": self.resident_user.id
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        flat_old.refresh_from_db()
        flat_new.refresh_from_db()
        self.assertEqual(flat_new.occupancy_status, Flat.OccupancyStatus.OCCUPIED)
        self.assertEqual(flat_old.occupancy_status, Flat.OccupancyStatus.VACANT)

    def test_admin_can_unmap_resident_from_flat(self):
        """Unmapping a resident resets current_flat and sets flat to VACANT if 0 residents remain (HTTP 200)."""
        self.resident_profile.current_flat = self.flat1
        self.resident_profile.save()
        self.flat1.occupancy_status = Flat.OccupancyStatus.OCCUPIED
        self.flat1.save()

        self.client.force_authenticate(user=self.society_admin)
        res = self.client.post(f'/api/v1/flats/{self.flat1.id}/unmap_resident/', {
            "resident_id": self.resident_user.id
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.resident_profile.refresh_from_db()
        self.flat1.refresh_from_db()
        self.assertIsNone(self.resident_profile.current_flat)
        self.assertEqual(self.flat1.occupancy_status, Flat.OccupancyStatus.VACANT)

    def test_resident_cannot_map_residents(self):
        """Resident role cannot perform privileged mapping operations (HTTP 403 Forbidden)."""
        self.client.force_authenticate(user=self.resident_user)
        res = self.client.post(f'/api/v1/flats/{self.flat1.id}/map_resident/', {
            "resident_id": self.resident_user.id
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_society_residents_list_endpoint(self):
        """Admin can list all residents of a society with their flat mapping status (HTTP 200)."""
        self.client.force_authenticate(user=self.society_admin)
        res = self.client.get(f'/api/v1/societies/{self.soc1.id}/residents/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]['username'], 'resident.user')

    def test_unrestricted_flat_put_delete_disallowed(self):
        """Direct PUT and DELETE on flats are not permitted (HTTP 405 Method Not Allowed)."""
        self.client.force_authenticate(user=self.society_admin)
        res_put = self.client.put(f'/api/v1/flats/{self.flat1.id}/', {"tower": self.tower1.id, "flat_number": "Changed"}, format='json')
        self.assertEqual(res_put.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

        res_del = self.client.delete(f'/api/v1/flats/{self.flat1.id}/')
        self.assertEqual(res_del.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)



