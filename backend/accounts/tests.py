import json
from django.test import TestCase
from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from societies.models import Society, Tower, Flat
from accounts.models import (
    ResidentProfile,
    GuardianProfile,
    StaffProfile,
    VolunteerProfile,
    EmergencyContact,
)

User = get_user_model()


class CustomUserModelTests(TestCase):
    def setUp(self):
        self.society = Society.objects.create(
            name="Palm Meadows Estates",
            registration_code="SOC-BLR-001",
            address_line1="Outer Ring Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919876543210"
        )
        self.tower = Tower.objects.create(
            society=self.society,
            name="Tower 1",
            floors_count=10
        )
        self.flat = Flat.objects.create(
            society=self.society,
            tower=self.tower,
            flat_number="402",
            floor=4
        )

    def test_create_custom_user_with_role(self):
        user = User.objects.create_user(
            username="anita.rao",
            email="anita@example.com",
            password="StrongPassword123!",
            phone_number="+919811223344",
            primary_role=User.Role.RESIDENT
        )
        self.assertEqual(user.primary_role, User.Role.RESIDENT)
        self.assertTrue(user.check_password("StrongPassword123!"))
        self.assertFalse(user.is_phone_verified)

    def test_phone_number_uniqueness(self):
        User.objects.create_user(
            username="user1",
            email="u1@example.com",
            password="pass",
            phone_number="+919999999999"
        )
        with self.assertRaises(IntegrityError):
            User.objects.create_user(
                username="user2",
                email="u2@example.com",
                password="pass",
                phone_number="+919999999999"
            )

    def test_resident_profile_one_to_one(self):
        user = User.objects.create_user(
            username="resident1",
            email="res1@example.com",
            password="pass",
            phone_number="+919123456780",
            primary_role=User.Role.RESIDENT
        )
        profile = ResidentProfile.objects.create(
            user=user,
            society=self.society,
            current_flat=self.flat,
            blood_group=ResidentProfile.BloodGroup.O_POS,
            critical_medical_notes="Asthma inhaler required",
            is_senior_citizen=True
        )
        self.assertEqual(user.resident_profile, profile)
        self.assertEqual(profile.society.name, "Palm Meadows Estates")
        self.assertEqual(profile.current_flat.flat_number, "402")

    def test_guardian_profile_one_to_one(self):
        guardian_user = User.objects.create_user(
            username="guardian.rajesh",
            email="rajesh@example.com",
            password="pass",
            phone_number="+919123456781",
            primary_role=User.Role.GUARDIAN
        )
        guardian_profile = GuardianProfile.objects.create(
            user=guardian_user,
            alternative_phone="+919123456789",
            preferred_channel=GuardianProfile.ChannelPreference.ALL
        )
        self.assertEqual(guardian_user.guardian_profile, guardian_profile)
        self.assertTrue(guardian_profile.can_view_medical_info)

    def test_staff_profile_one_to_one(self):
        guard_user = User.objects.create_user(
            username="guard.vikram",
            email="guard@example.com",
            password="pass",
            phone_number="+919123456782",
            primary_role=User.Role.SECURITY_STAFF
        )
        staff_profile = StaffProfile.objects.create(
            user=guard_user,
            society=self.society,
            staff_role=StaffProfile.StaffRole.SECURITY_GUARD,
            employee_id="SEC-042",
            shift_type=StaffProfile.ShiftType.DAY,
            is_on_duty=True
        )
        self.assertEqual(guard_user.staff_profile, staff_profile)
        self.assertTrue(staff_profile.is_on_duty)


class AuthenticationAPITests(APITestCase):
    def setUp(self):
        self.society = Society.objects.create(
            name="Palm Meadows Estates",
            registration_code="SOC-BLR-001",
            address_line1="Outer Ring Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919876543210",
            is_active=True
        )
        self.tower = Tower.objects.create(
            society=self.society,
            name="Tower 1",
            floors_count=10
        )
        self.flat = Flat.objects.create(
            society=self.society,
            tower=self.tower,
            flat_number="402",
            floor=4
        )

        # Existing resident account for login and contact tests
        self.resident_user = User.objects.create_user(
            username="resident.test",
            email="resident.test@palmmeadows.test",
            password="TestPassword123!",
            first_name="Resident",
            last_name="Test",
            phone_number="+919811223344",
            primary_role=User.Role.RESIDENT,
            is_phone_verified=True
        )
        self.resident_profile = ResidentProfile.objects.create(
            user=self.resident_user,
            society=self.society,
            current_flat=self.flat,
            blood_group="O+",
            critical_medical_notes="Cardiac history.",
            is_senior_citizen=True
        )

        # Second user to test access control isolation
        self.other_user = User.objects.create_user(
            username="other.resident",
            email="other@palmmeadows.test",
            password="TestPassword123!",
            phone_number="+919899887766",
            primary_role=User.Role.RESIDENT
        )
        ResidentProfile.objects.create(
            user=self.other_user,
            society=self.society,
            current_flat=self.flat
        )

    # 1. Valid user registration (Resident)
    def test_valid_resident_registration(self):
        payload = {
            "username": "new.resident",
            "email": "new.resident@example.com",
            "password": "StrongPassword123!",
            "first_name": "New",
            "last_name": "Resident",
            "phone_number": "+91 98765 11111",
            "primary_role": "RESIDENT",
            "society_id": self.society.id,
            "flat_number": "501"
        }
        res = self.client.post("/api/v1/auth/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(username="new.resident")
        self.assertEqual(user.primary_role, User.Role.RESIDENT)
        self.assertEqual(user.phone_number, "+919876511111")
        self.assertTrue(user.check_password("StrongPassword123!"))
        self.assertTrue(hasattr(user, 'resident_profile'))
        self.assertEqual(user.resident_profile.society, self.society)

    # 2. Valid user registration (Volunteer)
    def test_valid_volunteer_registration(self):
        payload = {
            "username": "new.volunteer",
            "email": "new.volunteer@example.com",
            "password": "StrongPassword123!",
            "first_name": "Dr. Vol",
            "last_name": "Doctor",
            "phone_number": "+919876522222",
            "primary_role": "VOLUNTEER",
            "society_id": self.society.id
        }
        res = self.client.post("/api/v1/auth/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(username="new.volunteer")
        self.assertEqual(user.primary_role, User.Role.VOLUNTEER)
        self.assertTrue(hasattr(user, 'volunteer_profile'))
        self.assertEqual(user.volunteer_profile.society, self.society)

    # 3. Registration with missing required fields
    def test_registration_missing_fields(self):
        payload = {
            "username": "",
            "email": "",
            "password": "",
            "primary_role": "RESIDENT"
        }
        res = self.client.post("/api/v1/auth/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    # 4. Registration with invalid email
    def test_registration_invalid_email(self):
        payload = {
            "username": "bad.email.user",
            "email": "not-a-valid-email",
            "password": "StrongPassword123!",
            "phone_number": "+919876533333",
            "primary_role": "RESIDENT",
            "society_id": self.society.id,
            "flat_number": "101"
        }
        res = self.client.post("/api/v1/auth/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', res.data)

    # 5. Duplicate username or email
    def test_registration_duplicate_username_or_email(self):
        payload = {
            "username": "resident.test",  # Already exists
            "email": "fresh.email@example.com",
            "password": "StrongPassword123!",
            "phone_number": "+919876544444",
            "primary_role": "RESIDENT",
            "society_id": self.society.id,
            "flat_number": "102"
        }
        res = self.client.post("/api/v1/auth/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('username', res.data)

        # Same test for duplicate email
        payload["username"] = "distinct.username"
        payload["email"] = "resident.test@palmmeadows.test"  # Already exists
        res = self.client.post("/api/v1/auth/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', res.data)

    # 6. Password complexity & hashing verification
    def test_password_validation_and_hashing(self):
        payload = {
            "username": "short.pass.user",
            "email": "short@example.com",
            "password": "short",  # Less than 8 chars
            "phone_number": "+919876555555",
            "primary_role": "RESIDENT",
            "society_id": self.society.id,
            "flat_number": "103"
        }
        res = self.client.post("/api/v1/auth/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('password', res.data)

        # Plain text password is never saved
        self.assertFalse(User.objects.filter(username="short.pass.user").exists())

    # 7. Prevent self-assignment of privileged roles (SECURITY_STAFF, SOCIETY_ADMIN, PLATFORM_ADMIN)
    def test_prevent_privileged_role_registration(self):
        for priv_role in ["SECURITY_STAFF", "SOCIETY_ADMIN", "PLATFORM_ADMIN"]:
            payload = {
                "username": f"hacker.{priv_role.lower()}",
                "email": f"hacker.{priv_role.lower()}@example.com",
                "password": "StrongPassword123!",
                "phone_number": "+919876566666",
                "primary_role": priv_role,
                "society_id": self.society.id,
                "flat_number": "104"
            }
            res = self.client.post("/api/v1/auth/register/", payload, format='json')
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn('primary_role', res.data)

    # 8. Successful login via username
    def test_login_by_username(self):
        res = self.client.post("/api/v1/auth/login/", {
            "username": "resident.test",
            "password": "TestPassword123!"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('access', res.data)
        self.assertIn('refresh', res.data)
        self.assertEqual(res.data['user']['username'], 'resident.test')

    # 9. Successful login via email
    def test_login_by_email(self):
        res = self.client.post("/api/v1/auth/login/", {
            "username": "resident.test@palmmeadows.test",
            "password": "TestPassword123!"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('access', res.data)
        self.assertIn('refresh', res.data)
        self.assertEqual(res.data['user']['username'], 'resident.test')

    # 10. Successful login via phone number
    def test_login_by_phone(self):
        res = self.client.post("/api/v1/auth/login/", {
            "username": "+919811223344",
            "password": "TestPassword123!"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('access', res.data)
        self.assertIn('refresh', res.data)

    # 11. Login with incorrect password (no account leak)
    def test_login_incorrect_password(self):
        res = self.client.post("/api/v1/auth/login/", {
            "username": "resident.test",
            "password": "WrongPassword999!"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn('No active account found with the given credentials.', str(res.data))

    # 12. Login with nonexistent account (generic message)
    def test_login_nonexistent_account(self):
        res = self.client.post("/api/v1/auth/login/", {
            "username": "nonexistent.user.123",
            "password": "RandomPassword!"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn('No active account found with the given credentials.', str(res.data))

    # 13. Inactive account login handling
    def test_login_inactive_account(self):
        self.resident_user.is_active = False
        self.resident_user.save()
        res = self.client.post("/api/v1/auth/login/", {
            "username": "resident.test",
            "password": "TestPassword123!"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn('inactive', str(res.data).lower())

    # 14. Token refresh handling
    def test_token_refresh(self):
        refresh = RefreshToken.for_user(self.resident_user)
        res = self.client.post("/api/v1/auth/token/refresh/", {
            "refresh": str(refresh)
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('access', res.data)

    # 15. Protected endpoint without token
    def test_protected_endpoint_without_token(self):
        res = self.client.get("/api/v1/auth/me/")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    # 16. Protected endpoint with invalid token
    def test_protected_endpoint_invalid_token(self):
        self.client.credentials(HTTP_AUTHORIZATION='Bearer invalid.token.payload')
        res = self.client.get("/api/v1/auth/me/")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    # 17. Retrieve current user profile
    def test_current_user_profile(self):
        refresh = RefreshToken.for_user(self.resident_user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')
        res = self.client.get("/api/v1/auth/me/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['username'], 'resident.test')
        self.assertEqual(res.data['primary_role'], 'RESIDENT')
        self.assertIn('resident_profile', res.data)
        self.assertEqual(res.data['resident_profile']['blood_group'], 'O+')

    # 18. Privilege escalation protection: cannot alter primary_role via PATCH /me/
    def test_prevent_role_tampering_via_profile_patch(self):
        refresh = RefreshToken.for_user(self.resident_user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')
        res = self.client.patch("/api/v1/auth/me/", {
            "primary_role": "SOCIETY_ADMIN"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.resident_user.refresh_from_db()
        self.assertEqual(self.resident_user.primary_role, User.Role.RESIDENT)

    # 19. Emergency contact isolation: User cannot access other user's contacts
    def test_emergency_contact_isolation(self):
        contact1 = EmergencyContact.objects.create(
            resident=self.resident_user,
            name="Guardian Anita",
            relationship="Spouse",
            phone_number="+919822334455",
            priority_tier="PRIMARY"
        )
        # Authenticate as other_user
        refresh_other = RefreshToken.for_user(self.other_user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh_other.access_token}')

        # Attempt to list contacts: should not see contact1
        res = self.client.get("/api/v1/auth/contacts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        contact_ids = [c['id'] for c in (res.data if isinstance(res.data, list) else res.data.get('results', []))]
        self.assertNotIn(contact1.id, contact_ids)

        # Attempt to retrieve contact1 directly: should return 404
        res = self.client.get(f"/api/v1/auth/contacts/{contact1.id}/")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

        # Attempt to delete contact1 directly: should return 404
        res = self.client.delete(f"/api/v1/auth/contacts/{contact1.id}/")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(EmergencyContact.objects.filter(id=contact1.id).exists())

    # 20. Emergency contact verification challenge
    def test_emergency_contact_verification_challenge(self):
        contact = EmergencyContact.objects.create(
            resident=self.resident_user,
            name="Son Rahul",
            relationship="Son",
            phone_number="+919833445566",
            priority_tier="PRIMARY"
        )
        refresh = RefreshToken.for_user(self.resident_user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

        # Request verification code
        res_code = self.client.post(f"/api/v1/auth/contacts/{contact.id}/request_code/")
        self.assertEqual(res_code.status_code, status.HTTP_200_OK)
        code = res_code.data.get('dev_mode_code')
        self.assertTrue(bool(code))

        # Incorrect code fails
        res_fail = self.client.post(f"/api/v1/auth/contacts/{contact.id}/verify/", {"code": "000000"})
        self.assertEqual(res_fail.status_code, status.HTTP_400_BAD_REQUEST)
        contact.refresh_from_db()
        self.assertFalse(contact.is_verified)

        # Correct code succeeds
        res_ok = self.client.post(f"/api/v1/auth/contacts/{contact.id}/verify/", {"code": code})
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        contact.refresh_from_db()
        self.assertTrue(contact.is_verified)

    # 20b. Guardian contact editing, tier protection, and invitation sync
    def test_guardian_contact_edit_and_escalation_tier_protection(self):
        from incidents.models import GuardianInvitation
        contact = EmergencyContact.objects.create(
            resident=self.resident_user,
            name="Varun Sharma",
            relationship="Primary Caregiver",
            phone_number="+919876500111",
            priority_tier="PRIMARY",
            is_verified=True
        )
        invitation = GuardianInvitation.objects.create(
            resident=self.resident_user,
            guardian_name="Varun Sharma",
            guardian_phone="+919876500111",
            priority_tier="PRIMARY",
            status="ACCEPTED"
        )
        refresh = RefreshToken.for_user(self.resident_user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

        # 1. Edit details (name, relationship, email)
        res_edit = self.client.patch(f"/api/v1/auth/contacts/{contact.id}/", {
            "name": "Varun S.",
            "relationship": "Spouse & Caregiver",
            "email": "varun.s@example.com"
        }, format='json')
        self.assertEqual(res_edit.status_code, status.HTTP_200_OK)
        contact.refresh_from_db()
        self.assertEqual(contact.name, "Varun S.")
        self.assertEqual(contact.relationship, "Spouse & Caregiver")
        self.assertTrue(contact.is_verified)

        # Syncs to GuardianInvitation
        invitation.refresh_from_db()
        self.assertEqual(invitation.guardian_name, "Varun S.")
        self.assertEqual(invitation.guardian_email, "varun.s@example.com")

        # 2. Attempt to change priority_tier is rejected (protects escalation tier assignments)
        res_tier = self.client.patch(f"/api/v1/auth/contacts/{contact.id}/", {
            "priority_tier": "EMERGENCY"
        }, format='json')
        self.assertEqual(res_tier.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Escalation tier assignment cannot be modified directly", str(res_tier.data))

        # 3. Attempt to delete primary guardian is rejected
        res_del = self.client.delete(f"/api/v1/auth/contacts/{contact.id}/")
        self.assertEqual(res_del.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Updating phone number resets verification in both API response and database
        res_phone = self.client.patch(f"/api/v1/auth/contacts/{contact.id}/", {
            "phone_number": "+919876500222"
        }, format='json')
        self.assertEqual(res_phone.status_code, status.HTTP_200_OK)
        self.assertFalse(res_phone.data['is_verified'])
        self.assertIsNone(res_phone.data['verified_at'])
        contact.refresh_from_db()
        self.assertEqual(contact.phone_number, "+919876500222")
        self.assertFalse(contact.is_verified)
        self.assertIsNone(contact.verified_at)
        self.assertEqual(contact.verification_code, '')
        self.assertEqual(contact.verification_attempts, 0)
        invitation.refresh_from_db()
        self.assertEqual(invitation.guardian_phone, "+919876500222")

        # 5. A new OTP is required and successfully verifies the new phone number
        res_new_code = self.client.post(f"/api/v1/auth/contacts/{contact.id}/request_code/")
        self.assertEqual(res_new_code.status_code, status.HTTP_200_OK)
        new_otp = res_new_code.data.get('dev_mode_code')
        self.assertTrue(bool(new_otp))

        res_new_verify = self.client.post(f"/api/v1/auth/contacts/{contact.id}/verify/", {"code": new_otp})
        self.assertEqual(res_new_verify.status_code, status.HTTP_200_OK)
        contact.refresh_from_db()
        self.assertTrue(contact.is_verified)
        self.assertIsNotNone(contact.verified_at)

    # 20c. Comprehensive OTP verification lifecycle: generation, expiry, attempts, and resend
    def test_otp_verification_comprehensive_workflow(self):
        from django.utils import timezone
        from datetime import timedelta

        contact = EmergencyContact.objects.create(
            resident=self.resident_user,
            name="Backup Contact Priya",
            relationship="Neighbor",
            phone_number="+919876599888",
            priority_tier="EMERGENCY"
        )
        refresh = RefreshToken.for_user(self.resident_user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh.access_token}')

        # 1. Attempting verification before code generation fails safely
        res_uninit = self.client.post(f"/api/v1/auth/contacts/{contact.id}/verify/", {"code": "123456"})
        self.assertEqual(res_uninit.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Request OTP code (Dev Mode returns code without dispatching external SMS)
        res_code1 = self.client.post(f"/api/v1/auth/contacts/{contact.id}/request_code/")
        self.assertEqual(res_code1.status_code, status.HTTP_200_OK)
        code1 = res_code1.data.get('dev_mode_code')
        self.assertEqual(len(code1), 6)
        self.assertEqual(res_code1.data.get('expires_in_seconds'), 600)

        # 3. Expiration: Fast-forward code_generated_at past 600s
        contact.refresh_from_db()
        contact.code_generated_at = timezone.now() - timedelta(seconds=601)
        contact.save(update_fields=['code_generated_at'])

        res_expired = self.client.post(f"/api/v1/auth/contacts/{contact.id}/verify/", {"code": code1})
        self.assertEqual(res_expired.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("expired", res_expired.data.get('error', '').lower())

        # 4. Resend OTP code generates fresh code and resets attempts & expiry
        res_code2 = self.client.post(f"/api/v1/auth/contacts/{contact.id}/request_code/")
        self.assertEqual(res_code2.status_code, status.HTTP_200_OK)
        code2 = res_code2.data.get('dev_mode_code')
        self.assertTrue(bool(code2))

        # 5. Failed attempts limit: 3 wrong attempts triggers max attempts exceeded
        for _ in range(3):
            res_wrong = self.client.post(f"/api/v1/auth/contacts/{contact.id}/verify/", {"code": "999999"})
            self.assertEqual(res_wrong.status_code, status.HTTP_400_BAD_REQUEST)

        # 4th attempt is blocked due to exceeded attempts
        res_blocked = self.client.post(f"/api/v1/auth/contacts/{contact.id}/verify/", {"code": code2})
        self.assertEqual(res_blocked.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Maximum verification attempts exceeded", res_blocked.data.get('error', ''))

        # 6. Resending OTP resets the attempts counter
        res_code3 = self.client.post(f"/api/v1/auth/contacts/{contact.id}/request_code/")
        self.assertEqual(res_code3.status_code, status.HTTP_200_OK)
        code3 = res_code3.data.get('dev_mode_code')

        # 7. Successful verification with fresh code
        res_success = self.client.post(f"/api/v1/auth/contacts/{contact.id}/verify/", {"code": code3})
        self.assertEqual(res_success.status_code, status.HTTP_200_OK)
        contact.refresh_from_db()
        self.assertTrue(contact.is_verified)
        self.assertIsNotNone(contact.verified_at)
        self.assertEqual(contact.verification_code, '')

        # 8. Re-submitting code fails (already consumed)
        res_reuse = self.client.post(f"/api/v1/auth/contacts/{contact.id}/verify/", {"code": code3})
        self.assertEqual(res_reuse.status_code, status.HTTP_400_BAD_REQUEST)

    # 21. Registration response does not return JWT tokens (Decoupled auto-login)
    def test_registration_does_not_return_tokens(self):
        res = self.client.post("/api/v1/auth/register/", {
            "username": "new.resident",
            "email": "new.resident@example.com",
            "phone_number": "+919811223399",
            "first_name": "New",
            "last_name": "Resident",
            "primary_role": "RESIDENT",
            "password": "StrongPassword123!",
            "society_id": self.society.id,
            "flat_number": "101"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertNotIn("access", res.data)
        self.assertNotIn("refresh", res.data)
        self.assertTrue(User.objects.filter(username="new.resident").exists())

    # 22. Firebase Auth Bridge requires valid id_token
    def test_firebase_bridge_missing_token(self):
        res = self.client.post("/api/v1/auth/firebase/", {
            "email": "attacker@example.com"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("error", res.data)

    # 23. Firebase Auth Bridge rejects invalid id_token
    def test_firebase_bridge_invalid_token(self):
        res = self.client.post("/api/v1/auth/firebase/", {
            "id_token": "forged_or_invalid_jwt_token_xyz"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn("error", res.data)

    # 24. Firebase Auth Bridge prevents role privilege escalation
    def test_firebase_bridge_verified_token_prevents_privilege_escalation(self):
        from unittest.mock import patch
        mock_claims = {
            'uid': 'mock_google_sub_99999',
            'email': 'google.user@example.com',
            'name': 'Google User',
            'picture': 'https://example.com/photo.jpg',
            'email_verified': True,
            'provider': 'google'
        }
        with patch('accounts.views.verify_google_or_firebase_token', return_value=mock_claims):
            res = self.client.post("/api/v1/auth/firebase/", {
                "id_token": "valid_mock_token_for_test",
                "role": "SOCIETY_ADMIN"  # Attempt to escalate to admin
            }, format='json')
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertIn("access", res.data)
            self.assertIn("refresh", res.data)

            # Check that role was restricted to RESIDENT, not escalated to SOCIETY_ADMIN
            user = User.objects.get(email="google.user@example.com")
            self.assertEqual(user.primary_role, User.Role.RESIDENT)


class SecurityPersonnelRegistrationAPITests(APITestCase):
    """
    Automated test suite for Security Personnel Registration API.
    Verifies role assignment, society association, input validation,
    badge uniqueness, privilege protection, and role-based access control.
    """
    def setUp(self):
        self.society1 = Society.objects.create(
            name="Palm Meadows Estates",
            registration_code="SOC-BLR-001",
            address_line1="Outer Ring Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919876543210",
            is_active=True
        )
        self.society2 = Society.objects.create(
            name="Sobha Silicon Oasis",
            registration_code="SOC-BLR-002",
            address_line1="Electronic City Phase 1",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560100",
            emergency_desk_phone="+919876543211",
            is_active=True
        )

        # Authorized Society Administrator in society1
        self.society_admin = User.objects.create_user(
            username="admin.society",
            email="admin.society@palmmeadows.test",
            password="AdminPassword123!",
            phone_number="+919811001122",
            primary_role=User.Role.SOCIETY_ADMIN
        )
        self.admin_profile = StaffProfile.objects.create(
            user=self.society_admin,
            society=self.society1,
            staff_role=StaffProfile.StaffRole.SOCIETY_ADMIN,
            employee_id="ADM-001"
        )

        # Platform Administrator
        self.platform_admin = User.objects.create_user(
            username="admin.platform",
            email="admin.platform@platform.test",
            password="PlatformPassword123!",
            phone_number="+919811001133",
            primary_role=User.Role.PLATFORM_ADMIN
        )

        # Standard Resident User (unauthorized for staff registration)
        self.resident_user = User.objects.create_user(
            username="resident.regular",
            email="resident.regular@palmmeadows.test",
            password="ResidentPassword123!",
            phone_number="+919811001144",
            primary_role=User.Role.RESIDENT
        )
        self.resident_profile = ResidentProfile.objects.create(
            user=self.resident_user,
            society=self.society1
        )

        self.valid_security_payload = {
            "username": "guard.ramesh",
            "email": "ramesh.guard@palmmeadows.test",
            "password": "GuardPassword123!",
            "first_name": "Ramesh",
            "last_name": "Kumar",
            "phone_number": "+91 98450 12345",
            "society_id": self.society1.id,
            "staff_role": "SECURITY_GUARD",
            "employee_id": "SEC-001",
            "shift_type": "DAY",
            "radio_channel": "Channel 4",
            "is_on_duty": True,
        }

    def test_authorized_society_admin_can_register_security_personnel(self):
        """Authenticated society admin can register security personnel with SECURITY_STAFF role (HTTP 201)."""
        self.client.force_authenticate(user=self.society_admin)
        res = self.client.post("/api/v1/auth/security/register/", self.valid_security_payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['username'], "guard.ramesh")
        self.assertEqual(res.data['primary_role'], "SECURITY_STAFF")

        # Verify database model instances
        user = User.objects.get(username="guard.ramesh")
        self.assertEqual(user.primary_role, User.Role.SECURITY_STAFF)
        self.assertEqual(user.phone_number, "+919845012345")
        self.assertTrue(user.is_phone_verified)
        self.assertTrue(user.check_password("GuardPassword123!"))

        # Verify StaffProfile provisioning
        self.assertTrue(hasattr(user, 'staff_profile'))
        profile = user.staff_profile
        self.assertEqual(profile.society, self.society1)
        self.assertEqual(profile.staff_role, StaffProfile.StaffRole.SECURITY_GUARD)
        self.assertEqual(profile.employee_id, "SEC-001")
        self.assertEqual(profile.shift_type, StaffProfile.ShiftType.DAY)
        self.assertEqual(profile.radio_channel, "Channel 4")
        self.assertTrue(profile.is_on_duty)

    def test_authorized_platform_admin_can_register_security_personnel(self):
        """Platform admin can register security personnel for any society (HTTP 201)."""
        self.client.force_authenticate(user=self.platform_admin)
        payload = dict(self.valid_security_payload)
        payload["username"] = "guard.platform.soc2"
        payload["email"] = "guard.soc2@example.com"
        payload["phone_number"] = "+919845055555"
        payload["society_id"] = self.society2.id
        payload["employee_id"] = "SEC-SOC2-001"

        res = self.client.post("/api/v1/auth/security/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(username="guard.platform.soc2")
        self.assertEqual(user.staff_profile.society, self.society2)

    def test_society_admin_auto_infers_society_if_omitted(self):
        """When society_id is omitted by society admin, it automatically infers admin's society (HTTP 201)."""
        self.client.force_authenticate(user=self.society_admin)
        payload = dict(self.valid_security_payload)
        del payload["society_id"]
        payload["username"] = "guard.auto.society"
        payload["email"] = "guard.auto@example.com"
        payload["phone_number"] = "+919845066666"
        payload["employee_id"] = "SEC-002"

        res = self.client.post("/api/v1/auth/security/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(username="guard.auto.society")
        self.assertEqual(user.staff_profile.society, self.society1)

    def test_security_registration_unauthorized_for_residents(self):
        """Users with RESIDENT role cannot register security personnel (HTTP 403 Forbidden)."""
        self.client.force_authenticate(user=self.resident_user)
        res = self.client.post("/api/v1/auth/security/register/", self.valid_security_payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(User.objects.filter(username="guard.ramesh").exists())

    def test_security_registration_unauthenticated_rejected(self):
        """Unauthenticated requests cannot register security personnel (HTTP 401 Unauthorized)."""
        self.client.logout()
        res = self.client.post("/api/v1/auth/security/register/", self.valid_security_payload, format='json')
        self.assertIn(res.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])
        self.assertFalse(User.objects.filter(username="guard.ramesh").exists())

    def test_security_registration_duplicate_username_rejected(self):
        """Duplicate username is rejected with HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.society_admin)
        # Create first guard
        self.client.post("/api/v1/auth/security/register/", self.valid_security_payload, format='json')

        # Attempt to create second guard with same username
        payload = dict(self.valid_security_payload)
        payload["email"] = "different@example.com"
        payload["phone_number"] = "+919845099999"
        payload["employee_id"] = "SEC-003"
        res = self.client.post("/api/v1/auth/security/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("username", res.data)

    def test_security_registration_duplicate_email_rejected(self):
        """Duplicate email address is rejected with HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.society_admin)
        self.client.post("/api/v1/auth/security/register/", self.valid_security_payload, format='json')

        payload = dict(self.valid_security_payload)
        payload["username"] = "guard.different"
        payload["phone_number"] = "+919845099999"
        payload["employee_id"] = "SEC-004"
        res = self.client.post("/api/v1/auth/security/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", res.data)

    def test_security_registration_duplicate_phone_rejected(self):
        """Duplicate phone number is rejected with HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.society_admin)
        self.client.post("/api/v1/auth/security/register/", self.valid_security_payload, format='json')

        payload = dict(self.valid_security_payload)
        payload["username"] = "guard.diff2"
        payload["email"] = "diff2@example.com"
        payload["employee_id"] = "SEC-005"
        res = self.client.post("/api/v1/auth/security/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone_number", res.data)

    def test_duplicate_employee_id_in_same_society_rejected(self):
        """Duplicate employee ID in the same society is rejected with HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.society_admin)
        self.client.post("/api/v1/auth/security/register/", self.valid_security_payload, format='json')

        payload = dict(self.valid_security_payload)
        payload["username"] = "guard.diff3"
        payload["email"] = "diff3@example.com"
        payload["phone_number"] = "+919845099888"
        # Same employee_id "SEC-001" in society1
        res = self.client.post("/api/v1/auth/security/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("employee_id", res.data)

    def test_same_employee_id_in_different_society_allowed(self):
        """Same employee ID in a different society is allowed (HTTP 201)."""
        self.client.force_authenticate(user=self.society_admin)
        self.client.post("/api/v1/auth/security/register/", self.valid_security_payload, format='json')

        self.client.force_authenticate(user=self.platform_admin)
        payload = dict(self.valid_security_payload)
        payload["username"] = "guard.soc2"
        payload["email"] = "guard.soc2@example.com"
        payload["phone_number"] = "+919845077777"
        payload["society_id"] = self.society2.id
        # Same employee_id "SEC-001" but in society2
        payload["employee_id"] = "SEC-001"
        res = self.client.post("/api/v1/auth/security/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

    def test_invalid_phone_number_format_rejected(self):
        """Invalid phone number format is rejected with HTTP 400."""
        self.client.force_authenticate(user=self.society_admin)
        payload = dict(self.valid_security_payload)
        payload["phone_number"] = "invalid-phone"
        res = self.client.post("/api/v1/auth/security/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone_number", res.data)

    def test_short_password_rejected(self):
        """Password less than 8 characters is rejected with HTTP 400."""
        self.client.force_authenticate(user=self.society_admin)
        payload = dict(self.valid_security_payload)
        payload["password"] = "short"
        res = self.client.post("/api/v1/auth/security/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", res.data)

    def test_society_admin_role_escalation_rejected(self):
        """Passing SOCIETY_ADMIN as staff_role in security registration is rejected (HTTP 400)."""
        self.client.force_authenticate(user=self.society_admin)
        payload = dict(self.valid_security_payload)
        payload["staff_role"] = "SOCIETY_ADMIN"
        res = self.client.post("/api/v1/auth/security/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("staff_role", res.data)

    def test_cross_society_registration_by_society_admin_rejected(self):
        """Society admin cannot register staff for a society they do not administer (HTTP 400)."""
        self.client.force_authenticate(user=self.society_admin)
        payload = dict(self.valid_security_payload)
        payload["society_id"] = self.society2.id  # Society 2 mismatch with admin's Society 1
        res = self.client.post("/api/v1/auth/security/register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("society_id", res.data)

    def test_security_staff_list_endpoint_and_authorization(self):
        """Authorized admin can list security staff; unauthorized users are rejected."""
        # Create a security guard
        self.client.force_authenticate(user=self.society_admin)
        self.client.post("/api/v1/auth/security/register/", self.valid_security_payload, format='json')

        # List as society admin
        res_admin = self.client.get(f"/api/v1/auth/security-staff/?society={self.society1.id}")
        self.assertEqual(res_admin.status_code, status.HTTP_200_OK)
        results = res_admin.data['results'] if 'results' in res_admin.data else res_admin.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['username'], "guard.ramesh")

        # List via societies action endpoint
        res_soc = self.client.get(f"/api/v1/societies/{self.society1.id}/security_staff/")
        self.assertEqual(res_soc.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_soc.data), 1)
        self.assertEqual(res_soc.data[0]['employee_id'], "SEC-001")

        # Resident cannot list staff
        self.client.force_authenticate(user=self.resident_user)
        res_res = self.client.get(f"/api/v1/auth/security-staff/?society={self.society1.id}")
        self.assertEqual(res_res.status_code, status.HTTP_403_FORBIDDEN)

        # Unauthenticated cannot list staff
        self.client.logout()
        res_anon = self.client.get(f"/api/v1/auth/security-staff/?society={self.society1.id}")
        self.assertIn(res_anon.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])


class SocietyAdminProvisioningTests(APITestCase):
    """
    Comprehensive tests for management-authorized Society Admin provisioning workflow.
    Ensures:
      - Authenticated PLATFORM_ADMIN can provision Society Admin accounts (HTTP 201).
      - Society Admin accounts receive primary_role=SOCIETY_ADMIN and StaffProfile with staff_role=SOCIETY_ADMIN.
      - Regular Society Admins CANNOT provision other Society Admins (HTTP 403).
      - Residents, volunteers, and unauthenticated users are strictly rejected (HTTP 401 / 403).
      - Field validations (unique username, email, phone, valid active society, min 8 char password) enforced.
    """

    def setUp(self):
        self.society = Society.objects.create(
            name="Palm Meadows Estates",
            registration_code="SOC-ADM-001",
            address_line1="Outer Ring Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919876543210",
            is_active=True
        )
        self.inactive_society = Society.objects.create(
            name="Inactive Residency",
            registration_code="SOC-INACT-001",
            address_line1="Test Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560100",
            emergency_desk_phone="+919876543200",
            is_active=False
        )

        self.platform_admin = User.objects.create_user(
            username="platform.manager",
            email="platform@cerp.gov",
            password="PlatformPassword123!",
            primary_role=User.Role.PLATFORM_ADMIN,
            phone_number="+919845010001"
        )

        self.society_admin = User.objects.create_user(
            username="existing.admin",
            email="existing.admin@example.com",
            password="AdminPassword123!",
            primary_role=User.Role.SOCIETY_ADMIN,
            phone_number="+919845010002"
        )
        StaffProfile.objects.create(
            user=self.society_admin,
            society=self.society,
            staff_role=StaffProfile.StaffRole.SOCIETY_ADMIN,
            employee_id="ADM-EXISTING",
            is_on_duty=True
        )

        self.resident = User.objects.create_user(
            username="resident.user",
            email="resident@example.com",
            password="ResidentPass123!",
            primary_role=User.Role.RESIDENT,
            phone_number="+919845010003"
        )

        self.valid_payload = {
            "username": "new.society.admin",
            "email": "new.admin@example.com",
            "password": "SecureAdminPassword123!",
            "first_name": "Suresh",
            "last_name": "Nair",
            "phone_number": "+919845011111",
            "society_id": self.society.id,
            "employee_id": "ADM-001",
        }

    def test_authorized_platform_admin_can_provision_society_admin(self):
        """Platform Admin can provision a new Society Admin account (HTTP 201)."""
        self.client.force_authenticate(user=self.platform_admin)
        res = self.client.post("/api/v1/auth/society-admin-register/", self.valid_payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['username'], "new.society.admin")
        self.assertEqual(res.data['primary_role'], "SOCIETY_ADMIN")

        # Verify User model
        user = User.objects.get(username="new.society.admin")
        self.assertEqual(user.primary_role, User.Role.SOCIETY_ADMIN)
        self.assertTrue(user.is_phone_verified)
        self.assertTrue(user.check_password("SecureAdminPassword123!"))

        # Verify StaffProfile model
        self.assertTrue(hasattr(user, 'staff_profile'))
        profile = user.staff_profile
        self.assertEqual(profile.society, self.society)
        self.assertEqual(profile.staff_role, StaffProfile.StaffRole.SOCIETY_ADMIN)
        self.assertEqual(profile.employee_id, "ADM-001")
        self.assertTrue(profile.is_on_duty)

    def test_society_admin_cannot_provision_another_society_admin(self):
        """Regular Society Admin cannot provision Society Admin accounts (HTTP 403 Forbidden)."""
        self.client.force_authenticate(user=self.society_admin)
        res = self.client.post("/api/v1/auth/society-admin-register/", self.valid_payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_resident_cannot_provision_society_admin(self):
        """Resident accounts cannot access Society Admin provisioning (HTTP 403 Forbidden)."""
        self.client.force_authenticate(user=self.resident)
        res = self.client.post("/api/v1/auth/society-admin-register/", self.valid_payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_unauthenticated_request_rejected(self):
        """Unauthenticated requests are rejected (HTTP 401 Unauthorized)."""
        self.client.logout()
        res = self.client.post("/api/v1/auth/society-admin-register/", self.valid_payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_provision_with_inactive_society_rejected(self):
        """Provisioning for an inactive society is rejected with HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.platform_admin)
        payload = dict(self.valid_payload)
        payload["society_id"] = self.inactive_society.id
        res = self.client.post("/api/v1/auth/society-admin-register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("society_id", res.data)

    def test_provision_duplicate_username_rejected(self):
        """Duplicate username is rejected with HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.platform_admin)
        payload = dict(self.valid_payload)
        payload["username"] = "existing.admin"  # Already exists
        res = self.client.post("/api/v1/auth/society-admin-register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("username", res.data)

    def test_provision_short_password_rejected(self):
        """Password less than 8 characters is rejected with HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.platform_admin)
        payload = dict(self.valid_payload)
        payload["password"] = "short"
        res = self.client.post("/api/v1/auth/society-admin-register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", res.data)

    def test_provision_auto_generates_employee_id_if_blank(self):
        """When employee_id is blank, an administrative badge ID is auto-generated."""
        self.client.force_authenticate(user=self.platform_admin)
        payload = dict(self.valid_payload)
        payload["username"] = "admin.auto.emp"
        payload["email"] = "admin.auto@example.com"
        payload["phone_number"] = "+919845022222"
        del payload["employee_id"]

        res = self.client.post("/api/v1/auth/society-admin-register/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(username="admin.auto.emp")
        self.assertTrue(user.staff_profile.employee_id.startswith("ADM-SOC-ADM-001"))


class ResidentialUnitManagementTests(APITestCase):
    """Tests for flat_number, flat_display serialization and residential unit configuration via PATCH /api/v1/auth/me/."""

    def setUp(self):
        self.society = Society.objects.create(
            name="Palm Meadows Estates",
            registration_code="SOC-UNIT-001",
            address_line1="Outer Ring Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919876543210",
            is_active=True
        )
        self.other_society = Society.objects.create(
            name="Green Glen Society",
            registration_code="SOC-UNIT-002",
            address_line1="Bellandur",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919876543211",
            is_active=True
        )
        self.tower = Tower.objects.create(
            society=self.society,
            name="Tower 1",
            floors_count=10
        )
        self.other_tower = Tower.objects.create(
            society=self.other_society,
            name="Tower A",
            floors_count=10
        )
        self.placeholder_flat = Flat.objects.create(
            society=self.society,
            tower=self.tower,
            flat_number="--",
            floor=1
        )
        self.valid_flat = Flat.objects.create(
            society=self.society,
            tower=self.tower,
            flat_number="402",
            floor=4
        )
        self.other_flat = Flat.objects.create(
            society=self.other_society,
            tower=self.other_tower,
            flat_number="101",
            floor=1
        )

        # Resident with placeholder unit '--' (simulating onboarded user Santhosh12)
        self.user_with_placeholder = User.objects.create_user(
            username="santhosh.test",
            email="santhosh@example.com",
            password="TestPassword123!",
            phone_number="+919876500001",
            primary_role=User.Role.RESIDENT,
            is_phone_verified=True
        )
        self.profile_with_placeholder = ResidentProfile.objects.create(
            user=self.user_with_placeholder,
            society=self.society,
            current_flat=self.placeholder_flat,
            blood_group="A+"
        )

        # Resident with valid flat '402'
        self.user_with_flat = User.objects.create_user(
            username="resident.valid",
            email="resident.valid@example.com",
            password="TestPassword123!",
            phone_number="+919876500002",
            primary_role=User.Role.RESIDENT,
            is_phone_verified=True
        )
        self.profile_with_flat = ResidentProfile.objects.create(
            user=self.user_with_flat,
            society=self.society,
            current_flat=self.valid_flat,
            blood_group="O+"
        )

    def test_flat_display_and_flat_number_serialization(self):
        """User with valid flat gets flat_number and flat_display; placeholder returns None."""
        self.client.force_authenticate(user=self.user_with_flat)
        res = self.client.get("/api/v1/auth/me/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data.get("flat_number"), "402")
        self.assertEqual(res.data.get("flat_display"), "Tower 1 - Flat 402")
        self.assertEqual(res.data["resident_profile"].get("flat_display"), "Tower 1 - Flat 402")

        # Now test user with placeholder '--'
        self.client.force_authenticate(user=self.user_with_placeholder)
        res_placeholder = self.client.get("/api/v1/auth/me/")
        self.assertEqual(res_placeholder.status_code, status.HTTP_200_OK)
        self.assertIsNone(res_placeholder.data.get("flat_number"))
        self.assertIsNone(res_placeholder.data.get("flat_display"))
        self.assertIsNone(res_placeholder.data["resident_profile"].get("flat_display"))

    def test_update_residential_unit_with_valid_flat_number(self):
        """Resident with placeholder unit updates flat_number and tower_id via PATCH /api/v1/auth/me/."""
        self.client.force_authenticate(user=self.user_with_placeholder)
        res = self.client.patch("/api/v1/auth/me/", {
            "flat_number": "505",
            "tower_id": self.tower.id
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data.get("flat_number"), "505")
        self.assertEqual(res.data.get("flat_display"), "Tower 1 - Flat 505")
        self.user_with_placeholder.refresh_from_db()
        self.assertEqual(self.user_with_placeholder.resident_profile.current_flat.flat_number, "505")

    def test_update_residential_unit_with_existing_flat_id(self):
        """Resident can associate with an existing valid flat in the same society."""
        self.client.force_authenticate(user=self.user_with_placeholder)
        res = self.client.patch("/api/v1/auth/me/", {
            "flat_id": self.valid_flat.id
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data.get("flat_number"), "402")
        self.assertEqual(res.data.get("flat_display"), "Tower 1 - Flat 402")
        self.user_with_placeholder.refresh_from_db()
        self.assertEqual(self.user_with_placeholder.resident_profile.current_flat, self.valid_flat)

    def test_update_residential_unit_rejects_placeholder(self):
        """Attempting to update flat_number to '--' is rejected with HTTP 400."""
        self.client.force_authenticate(user=self.user_with_placeholder)
        res = self.client.patch("/api/v1/auth/me/", {
            "flat_number": "--"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("flat_number", res.data)

    def test_update_residential_unit_rejects_empty_string(self):
        """Attempting to update flat_number to empty string is rejected with HTTP 400."""
        self.client.force_authenticate(user=self.user_with_placeholder)
        res = self.client.patch("/api/v1/auth/me/", {
            "flat_number": "   "
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("flat_number", res.data)

    def test_update_residential_unit_cross_society_rejection(self):
        """Selecting a flat belonging to a different society is rejected with HTTP 400."""
        self.client.force_authenticate(user=self.user_with_placeholder)
        res = self.client.patch("/api/v1/auth/me/", {
            "flat_id": self.other_flat.id
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue("current_flat" in res.data or "flat_id" in res.data)

    def test_society_immutable_during_profile_update(self):
        """Society ID cannot be modified through the profile patch endpoint."""
        self.client.force_authenticate(user=self.user_with_placeholder)
        res = self.client.patch("/api/v1/auth/me/", {
            "society_id": self.other_society.id,
            "flat_number": "601",
            "tower_id": self.tower.id
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.user_with_placeholder.refresh_from_db()
        self.assertEqual(self.user_with_placeholder.resident_profile.society_id, self.society.id)

    def test_medical_profile_update_alongside_unit_preserved(self):
        """Medical details can be updated alongside the residential unit."""
        self.client.force_authenticate(user=self.user_with_placeholder)
        res = self.client.patch("/api/v1/auth/me/", {
            "flat_number": "802",
            "tower_id": self.tower.id,
            "blood_group": "AB+",
            "critical_medical_notes": "Diabetic, carries insulin.",
            "is_senior_citizen": True
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data.get("flat_number"), "802")
        self.assertEqual(res.data["resident_profile"]["blood_group"], "AB+")
        self.assertEqual(res.data["resident_profile"]["critical_medical_notes"], "Diabetic, carries insulin.")
        self.assertTrue(res.data["resident_profile"]["is_senior_citizen"])

    def test_update_unit_when_payload_contains_existing_placeholder_current_flat(self):
        """When resident profile payload echoes the existing placeholder current_flat ID,
        providing a valid flat_number and tower_id must update the unit and not fail on the placeholder."""
        self.client.force_authenticate(user=self.user_with_placeholder)
        res = self.client.patch("/api/v1/auth/me/", {
            "resident_profile": {
                "current_flat": self.placeholder_flat.id,
                "flat_number": "402",
                "tower_id": self.tower.id,
            }
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data.get("flat_number"), "402")
        self.assertEqual(res.data.get("flat_display"), "Tower 1 - Flat 402")
        self.user_with_placeholder.refresh_from_db()
        self.assertEqual(self.user_with_placeholder.resident_profile.current_flat.flat_number, "402")

    def test_update_medical_notes_when_profile_has_placeholder_flat(self):
        """Updating medical notes while resident has placeholder flat must not fail on current_flat."""
        self.client.force_authenticate(user=self.user_with_placeholder)
        res = self.client.patch("/api/v1/auth/me/", {
            "resident_profile": {
                "current_flat": self.placeholder_flat.id,
                "critical_medical_notes": "Needs assistance during evacuation.",
                "blood_group": "O+"
            }
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.user_with_placeholder.refresh_from_db()
        self.assertEqual(self.user_with_placeholder.resident_profile.critical_medical_notes, "Needs assistance during evacuation.")

    def test_assign_existing_placeholder_flat_by_id_rejected(self):
        """Explicitly trying to switch to a flat whose flat_number is '--' must be rejected."""
        self.client.force_authenticate(user=self.user_with_flat)
        res = self.client.patch("/api/v1/auth/me/", {
            "flat_id": self.placeholder_flat.id,
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue("current_flat" in res.data or "flat_id" in res.data)


class PrimaryGuardianOnboardingTests(APITestCase):
    """Automated verification tests for Primary Guardian (Tier 1) onboarding feature."""

    def setUp(self):
        self.society = Society.objects.create(
            name="Palm Meadows Estates",
            registration_code="SOC-GUARD-001",
            address_line1="Outer Ring Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919876543210",
            is_active=True
        )
        self.tower = Tower.objects.create(
            society=self.society,
            name="Tower 1",
            floors_count=10
        )
        self.flat = Flat.objects.create(
            society=self.society,
            tower=self.tower,
            flat_number="402",
            floor=4
        )
        self.resident = User.objects.create_user(
            username="santhosh.resident",
            email="santhosh.res@example.com",
            password="StrongPassword123!",
            phone_number="+919876543200",
            primary_role=User.Role.RESIDENT,
            is_phone_verified=True
        )
        self.profile = ResidentProfile.objects.create(
            user=self.resident,
            society=self.society,
            current_flat=self.flat,
            blood_group="O+"
        )

    def test_add_primary_guardian_via_contacts_endpoint(self):
        """Resident can successfully save a primary guardian via /api/v1/auth/contacts/."""
        self.client.force_authenticate(user=self.resident)
        payload = {
            "name": "Anita Sharma",
            "relationship": "Spouse",
            "phone_number": "+91 98765 43210",
            "email": "anita.sharma@example.com",
            "priority_tier": "PRIMARY"
        }
        res = self.client.post("/api/v1/auth/contacts/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['name'], "Anita Sharma")
        self.assertEqual(res.data['priority_tier'], "PRIMARY")
        self.assertEqual(res.data['phone_number'], "+919876543210")

        # Verify saved in database
        contact = EmergencyContact.objects.get(resident=self.resident, priority_tier="PRIMARY")
        self.assertEqual(contact.name, "Anita Sharma")
        self.assertEqual(contact.relationship, "Spouse")

    def test_validate_primary_guardian_required_fields_and_phone(self):
        """Blank name and invalid phone numbers are rejected with HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.resident)

        # Blank name rejected
        res1 = self.client.post("/api/v1/auth/contacts/", {
            "name": "   ",
            "phone_number": "+919876543210",
            "priority_tier": "PRIMARY"
        }, format='json')
        self.assertEqual(res1.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", res1.data)

        # Invalid phone format rejected
        res2 = self.client.post("/api/v1/auth/contacts/", {
            "name": "Anita Sharma",
            "phone_number": "invalid-phone",
            "priority_tier": "PRIMARY"
        }, format='json')
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone_number", res2.data)

        # Too short phone rejected
        res3 = self.client.post("/api/v1/auth/contacts/", {
            "name": "Anita Sharma",
            "phone_number": "12345",
            "priority_tier": "PRIMARY"
        }, format='json')
        self.assertEqual(res3.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone_number", res3.data)

    def test_add_or_update_primary_guardian_via_profile_patch(self):
        """Resident can save or update primary guardian via PATCH /api/v1/auth/me/."""
        self.client.force_authenticate(user=self.resident)
        res = self.client.patch("/api/v1/auth/me/", {
            "resident_profile": {
                "primary_guardian": {
                    "name": "Dr. Rajesh Rao",
                    "relationship": "Father",
                    "phone_number": "+91 98112 23344",
                    "email": "rajesh.rao@example.com"
                }
            }
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(res.data.get("primary_guardian"))
        self.assertEqual(res.data["primary_guardian"]["name"], "Dr. Rajesh Rao")
        self.assertEqual(res.data["primary_guardian"]["phone_number"], "+919811223344")

        # Verify database record exists
        contact = EmergencyContact.objects.get(resident=self.resident, priority_tier="PRIMARY")
        self.assertEqual(contact.name, "Dr. Rajesh Rao")
        self.assertEqual(contact.relationship, "Father")

    def test_primary_guardian_retrieved_on_login_and_me(self):
        """Primary guardian details are returned in user profile and contacts roster upon re-fetch."""
        EmergencyContact.objects.create(
            resident=self.resident,
            name="Suresh Kumar",
            relationship="Son",
            phone_number="+919822334455",
            email="suresh@example.com",
            priority_tier="PRIMARY",
            is_verified=True
        )

        self.client.force_authenticate(user=self.resident)
        res_me = self.client.get("/api/v1/auth/me/")
        self.assertEqual(res_me.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(res_me.data.get("primary_guardian"))
        self.assertEqual(res_me.data["primary_guardian"]["name"], "Suresh Kumar")
        self.assertEqual(res_me.data["primary_guardian"]["phone_number"], "+919822334455")
        self.assertEqual(res_me.data["primary_guardian"]["relationship"], "Son")

        res_contacts = self.client.get("/api/v1/auth/contacts/")
        self.assertEqual(res_contacts.status_code, status.HTTP_200_OK)
        results = res_contacts.data if isinstance(res_contacts.data, list) else res_contacts.data.get("results", [])
        self.assertTrue(any(c["name"] == "Suresh Kumar" and c["priority_tier"] == "PRIMARY" for c in results))

    def test_update_existing_primary_guardian_in_place(self):
        """Updating existing primary guardian modifies the record rather than creating a duplicate."""
        contact = EmergencyContact.objects.create(
            resident=self.resident,
            name="Initial Guardian",
            relationship="Caregiver",
            phone_number="+919877777777",
            priority_tier="PRIMARY"
        )
        self.client.force_authenticate(user=self.resident)
        res = self.client.patch(f"/api/v1/auth/contacts/{contact.id}/", {
            "name": "Updated Guardian",
            "phone_number": "+919888888888"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['name'], "Updated Guardian")
        self.assertEqual(res.data['phone_number'], "+919888888888")

        # Total primary contacts for user must still be exactly 1
        primary_count = EmergencyContact.objects.filter(resident=self.resident, priority_tier="PRIMARY").count()
        self.assertEqual(primary_count, 1)


class SecondaryGuardianOnboardingTests(APITestCase):
    def setUp(self):
        self.society = Society.objects.create(
            name="Palm Meadows Estates",
            registration_code="SOC-BLR-001",
            address_line1="Outer Ring Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919876543210",
            is_active=True
        )
        self.tower = Tower.objects.create(
            society=self.society,
            name="Tower 1",
            floors_count=10
        )
        self.flat = Flat.objects.create(
            society=self.society,
            tower=self.tower,
            flat_number="402",
            floor=4
        )
        self.resident = User.objects.create_user(
            username="santhosh.resident",
            email="santhosh.res@example.com",
            password="StrongPassword123!",
            phone_number="+919876543200",
            primary_role=User.Role.RESIDENT,
            is_phone_verified=True
        )
        self.profile = ResidentProfile.objects.create(
            user=self.resident,
            society=self.society,
            current_flat=self.flat,
            blood_group="O+"
        )

    def test_add_secondary_guardian_via_contacts_endpoint(self):
        """Resident can successfully save a secondary guardian via /api/v1/auth/contacts/."""
        self.client.force_authenticate(user=self.resident)
        payload = {
            "name": "Rahul Verma",
            "relationship": "Son",
            "phone_number": "+91 98765 43211",
            "email": "rahul.verma@example.com",
            "priority_tier": "SECONDARY"
        }
        res = self.client.post("/api/v1/auth/contacts/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['name'], "Rahul Verma")
        self.assertEqual(res.data['priority_tier'], "SECONDARY")
        self.assertEqual(res.data['phone_number'], "+919876543211")

        # Verify saved in database
        contact = EmergencyContact.objects.get(resident=self.resident, priority_tier="SECONDARY")
        self.assertEqual(contact.name, "Rahul Verma")
        self.assertEqual(contact.relationship, "Son")

    def test_validate_secondary_guardian_required_fields_and_phone(self):
        """Blank name and invalid phone numbers are rejected with HTTP 400 Bad Request."""
        self.client.force_authenticate(user=self.resident)

        # Blank name rejected
        res1 = self.client.post("/api/v1/auth/contacts/", {
            "name": "   ",
            "phone_number": "+919876543211",
            "priority_tier": "SECONDARY"
        }, format='json')
        self.assertEqual(res1.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", res1.data)

        # Invalid phone format rejected
        res2 = self.client.post("/api/v1/auth/contacts/", {
            "name": "Rahul Verma",
            "phone_number": "invalid-phone",
            "priority_tier": "SECONDARY"
        }, format='json')
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone_number", res2.data)

    def test_add_or_update_secondary_guardian_via_profile_patch(self):
        """Resident can save or update secondary guardian via PATCH /api/v1/auth/me/."""
        self.client.force_authenticate(user=self.resident)
        res = self.client.patch("/api/v1/auth/me/", {
            "resident_profile": {
                "secondary_guardian": {
                    "name": "Maya Patel",
                    "relationship": "Daughter",
                    "phone_number": "+91 98112 23355",
                    "email": "maya.patel@example.com"
                }
            }
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(res.data.get("secondary_guardian"))
        self.assertEqual(res.data["secondary_guardian"]["name"], "Maya Patel")
        self.assertEqual(res.data["secondary_guardian"]["phone_number"], "+919811223355")

        # Verify database record exists
        contact = EmergencyContact.objects.get(resident=self.resident, priority_tier="SECONDARY")
        self.assertEqual(contact.name, "Maya Patel")
        self.assertEqual(contact.relationship, "Daughter")

    def test_secondary_guardian_retrieved_on_login_and_me(self):
        """Secondary guardian details are returned in user profile and contacts roster upon re-fetch."""
        EmergencyContact.objects.create(
            resident=self.resident,
            name="Maya Patel",
            relationship="Daughter",
            phone_number="+919822334466",
            email="maya@example.com",
            priority_tier="SECONDARY",
            is_verified=True
        )

        self.client.force_authenticate(user=self.resident)
        res_me = self.client.get("/api/v1/auth/me/")
        self.assertEqual(res_me.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(res_me.data.get("secondary_guardian"))
        self.assertEqual(res_me.data["secondary_guardian"]["name"], "Maya Patel")
        self.assertEqual(res_me.data["secondary_guardian"]["phone_number"], "+919822334466")
        self.assertEqual(res_me.data["secondary_guardian"]["relationship"], "Daughter")

        res_contacts = self.client.get("/api/v1/auth/contacts/")
        self.assertEqual(res_contacts.status_code, status.HTTP_200_OK)
        results = res_contacts.data if isinstance(res_contacts.data, list) else res_contacts.data.get("results", [])
        self.assertTrue(any(c["name"] == "Maya Patel" and c["priority_tier"] == "SECONDARY" for c in results))

    def test_update_existing_secondary_guardian_in_place(self):
        """Updating existing secondary guardian modifies the record rather than creating a duplicate."""
        contact = EmergencyContact.objects.create(
            resident=self.resident,
            name="Initial Sec Guardian",
            relationship="Caregiver",
            phone_number="+919877777778",
            priority_tier="SECONDARY"
        )
        self.client.force_authenticate(user=self.resident)
        res = self.client.patch(f"/api/v1/auth/contacts/{contact.id}/", {
            "name": "Updated Sec Guardian",
            "phone_number": "+919888888889"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['name'], "Updated Sec Guardian")
        self.assertEqual(res.data['phone_number'], "+919888888889")

        # Total secondary contacts for user must still be exactly 1
        sec_count = EmergencyContact.objects.filter(resident=self.resident, priority_tier="SECONDARY").count()
        self.assertEqual(sec_count, 1)

    def test_primary_and_secondary_guardians_coexist_without_overwrite(self):
        """Primary and Secondary guardians exist independently without overwriting each other."""
        # Create Primary Guardian
        primary = EmergencyContact.objects.create(
            resident=self.resident,
            name="Anita Sharma",
            relationship="Spouse",
            phone_number="+919876543210",
            priority_tier="PRIMARY",
            is_verified=True
        )

        # Create Secondary Guardian
        secondary = EmergencyContact.objects.create(
            resident=self.resident,
            name="Rahul Verma",
            relationship="Son",
            phone_number="+919876543211",
            priority_tier="SECONDARY",
            is_verified=True
        )

        self.client.force_authenticate(user=self.resident)
        res_me = self.client.get("/api/v1/auth/me/")
        self.assertEqual(res_me.status_code, status.HTTP_200_OK)
        self.assertEqual(res_me.data["primary_guardian"]["name"], "Anita Sharma")
        self.assertEqual(res_me.data["secondary_guardian"]["name"], "Rahul Verma")

        # Update Secondary Guardian via PATCH me
        res_patch = self.client.patch("/api/v1/auth/me/", {
            "secondary_guardian": {
                "name": "Rahul Verma Updated",
                "phone_number": "+919876543299",
                "relationship": "Eldest Son"
            }
        }, format='json')
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)

        # Confirm Secondary Guardian was updated
        self.assertEqual(res_patch.data["secondary_guardian"]["name"], "Rahul Verma Updated")
        self.assertEqual(res_patch.data["secondary_guardian"]["phone_number"], "+919876543299")

        # Confirm Primary Guardian remained completely intact
        self.assertEqual(res_patch.data["primary_guardian"]["name"], "Anita Sharma")
        self.assertEqual(res_patch.data["primary_guardian"]["phone_number"], "+919876543210")
        primary.refresh_from_db()
        self.assertEqual(primary.name, "Anita Sharma")
        self.assertEqual(primary.phone_number, "+919876543210")


class EmergencyContactsRosterTests(APITestCase):
    def setUp(self):
        self.society = Society.objects.create(
            name="Palm Meadows Estates",
            registration_code="SOC-BLR-001",
            address_line1="Outer Ring Road",
            city="Bengaluru",
            state="Karnataka",
            postal_code="560103",
            emergency_desk_phone="+919876543210",
            is_active=True
        )
        self.tower = Tower.objects.create(
            society=self.society,
            name="Tower 1",
            floors_count=10
        )
        self.flat = Flat.objects.create(
            society=self.society,
            tower=self.tower,
            flat_number="402",
            floor=4
        )
        self.resident = User.objects.create_user(
            username="santhosh.resident",
            email="santhosh.res@example.com",
            password="StrongPassword123!",
            phone_number="+919876543200",
            primary_role=User.Role.RESIDENT,
            is_phone_verified=True
        )
        self.profile = ResidentProfile.objects.create(
            user=self.resident,
            society=self.society,
            current_flat=self.flat,
            blood_group="O+"
        )
        # Establish existing Primary & Secondary Guardians
        self.primary_guardian = EmergencyContact.objects.create(
            resident=self.resident,
            name="Anita Sharma",
            relationship="Spouse",
            phone_number="+919876543210",
            priority_tier="PRIMARY",
            is_verified=True
        )
        self.secondary_guardian = EmergencyContact.objects.create(
            resident=self.resident,
            name="Rahul Verma",
            relationship="Son",
            phone_number="+919876543211",
            priority_tier="SECONDARY",
            is_verified=True
        )

    def test_create_roster_contact_success(self):
        """Resident can add a Tier 3 emergency contact to the roster with name, relationship, phone, and optional email."""
        self.client.force_authenticate(user=self.resident)
        payload = {
            "name": "Dr. Sanjay Sen",
            "relationship": "Family Physician",
            "phone_number": "+91 98765 43220",
            "email": "dr.sen@example.com",
            "priority_tier": "EMERGENCY"
        }
        res = self.client.post("/api/v1/auth/contacts/", payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['name'], "Dr. Sanjay Sen")
        self.assertEqual(res.data['relationship'], "Family Physician")
        self.assertEqual(res.data['phone_number'], "+919876543220")
        self.assertEqual(res.data['priority_tier'], "EMERGENCY")

        # Database persistence
        contact = EmergencyContact.objects.get(id=res.data['id'])
        self.assertEqual(contact.name, "Dr. Sanjay Sen")
        self.assertEqual(contact.email, "dr.sen@example.com")
        self.assertEqual(contact.resident, self.resident)

    def test_retrieve_roster_contacts(self):
        """Resident can retrieve emergency contacts roster and filter by tier."""
        EmergencyContact.objects.create(
            resident=self.resident,
            name="Neighbor Bob",
            relationship="Neighbor (Flat 403)",
            phone_number="+919876543221",
            priority_tier="EMERGENCY"
        )
        self.client.force_authenticate(user=self.resident)
        res_all = self.client.get("/api/v1/auth/contacts/")
        self.assertEqual(res_all.status_code, status.HTTP_200_OK)
        all_results = res_all.data if isinstance(res_all.data, list) else res_all.data.get('results', [])
        self.assertEqual(len(all_results), 3)  # Primary, Secondary, + 1 Emergency

        res_roster = self.client.get("/api/v1/auth/contacts/?tier=EMERGENCY")
        self.assertEqual(res_roster.status_code, status.HTTP_200_OK)
        roster_results = res_roster.data if isinstance(res_roster.data, list) else res_roster.data.get('results', [])
        self.assertEqual(len(roster_results), 1)
        self.assertEqual(roster_results[0]['name'], "Neighbor Bob")

    def test_edit_roster_contact(self):
        """Resident can edit an existing roster contact."""
        contact = EmergencyContact.objects.create(
            resident=self.resident,
            name="Neighbor Bob",
            relationship="Neighbor",
            phone_number="+919876543222",
            priority_tier="EMERGENCY"
        )
        self.client.force_authenticate(user=self.resident)
        res = self.client.patch(f"/api/v1/auth/contacts/{contact.id}/", {
            "name": "Robert Miller",
            "relationship": "Building Warden (Flat 403)",
            "phone_number": "+91 98765 43225"
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['name'], "Robert Miller")
        self.assertEqual(res.data['relationship'], "Building Warden (Flat 403)")
        self.assertEqual(res.data['phone_number'], "+919876543225")

        contact.refresh_from_db()
        self.assertEqual(contact.name, "Robert Miller")
        self.assertEqual(contact.phone_number, "+919876543225")

    def test_delete_roster_contact(self):
        """Resident can delete a Tier 3 emergency contact from the roster."""
        contact = EmergencyContact.objects.create(
            resident=self.resident,
            name="Temporary Contact",
            relationship="Friend",
            phone_number="+919876543223",
            priority_tier="EMERGENCY"
        )
        self.client.force_authenticate(user=self.resident)
        res = self.client.delete(f"/api/v1/auth/contacts/{contact.id}/")
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(EmergencyContact.objects.filter(id=contact.id).exists())

    def test_validation_required_fields_and_phone_format(self):
        """Blank name, blank relationship, or invalid phone numbers are rejected with HTTP 400."""
        self.client.force_authenticate(user=self.resident)

        # Blank name rejected
        res1 = self.client.post("/api/v1/auth/contacts/", {
            "name": "   ",
            "relationship": "Neighbor",
            "phone_number": "+919876543230",
            "priority_tier": "EMERGENCY"
        }, format='json')
        self.assertEqual(res1.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", res1.data)

        # Blank relationship rejected
        res2 = self.client.post("/api/v1/auth/contacts/", {
            "name": "Valid Name",
            "relationship": "   ",
            "phone_number": "+919876543230",
            "priority_tier": "EMERGENCY"
        }, format='json')
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("relationship", res2.data)

        # Invalid phone format rejected
        res3 = self.client.post("/api/v1/auth/contacts/", {
            "name": "Valid Name",
            "relationship": "Neighbor",
            "phone_number": "12345",
            "priority_tier": "EMERGENCY"
        }, format='json')
        self.assertEqual(res3.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone_number", res3.data)

    def test_prevent_duplicate_contacts(self):
        """Duplicate phone numbers against existing roster contacts or guardians are rejected."""
        self.client.force_authenticate(user=self.resident)

        # Phone matching Primary Guardian rejected
        res_primary = self.client.post("/api/v1/auth/contacts/", {
            "name": "Duplicate Primary Phone",
            "relationship": "Friend",
            "phone_number": "+919876543210",
            "priority_tier": "EMERGENCY"
        }, format='json')
        self.assertEqual(res_primary.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone_number", res_primary.data)

        # Phone matching Secondary Guardian rejected
        res_sec = self.client.post("/api/v1/auth/contacts/", {
            "name": "Duplicate Secondary Phone",
            "relationship": "Friend",
            "phone_number": "+919876543211",
            "priority_tier": "EMERGENCY"
        }, format='json')
        self.assertEqual(res_sec.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone_number", res_sec.data)

        # Phone matching another existing contact rejected
        contact1 = EmergencyContact.objects.create(
            resident=self.resident,
            name="First Contact",
            relationship="Neighbor",
            phone_number="+919876543231",
            priority_tier="EMERGENCY"
        )
        res_dup = self.client.post("/api/v1/auth/contacts/", {
            "name": "Second Contact",
            "relationship": "Friend",
            "phone_number": "+919876543231",
            "priority_tier": "EMERGENCY"
        }, format='json')
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone_number", res_dup.data)

        # Updating contact to a duplicate phone is rejected
        contact2 = EmergencyContact.objects.create(
            resident=self.resident,
            name="Second Contact",
            relationship="Friend",
            phone_number="+919876543232",
            priority_tier="EMERGENCY"
        )
        res_patch_dup = self.client.patch(f"/api/v1/auth/contacts/{contact2.id}/", {
            "phone_number": "+919876543231"
        }, format='json')
        self.assertEqual(res_patch_dup.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("phone_number", res_patch_dup.data)

    def test_guardian_isolation_protects_guardians_from_deletion(self):
        """Attempting to delete Primary or Secondary guardians via roster deletion endpoint is rejected."""
        self.client.force_authenticate(user=self.resident)

        # Attempt to delete Primary Guardian
        res_del_pri = self.client.delete(f"/api/v1/auth/contacts/{self.primary_guardian.id}/")
        self.assertEqual(res_del_pri.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(EmergencyContact.objects.filter(id=self.primary_guardian.id).exists())

        # Attempt to delete Secondary Guardian
        res_del_sec = self.client.delete(f"/api/v1/auth/contacts/{self.secondary_guardian.id}/")
        self.assertEqual(res_del_sec.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(EmergencyContact.objects.filter(id=self.secondary_guardian.id).exists())

        # Guardians remain completely intact in DB
        self.assertEqual(EmergencyContact.objects.filter(resident=self.resident, priority_tier="PRIMARY").count(), 1)
        self.assertEqual(EmergencyContact.objects.filter(resident=self.resident, priority_tier="SECONDARY").count(), 1)

    def test_guardian_phone_update_invalidates_verification(self):
        """Updating a contact's phone number resets is_verified to False and clears verification metadata."""
        self.client.force_authenticate(user=self.resident)
        self.assertTrue(self.primary_guardian.is_verified)

        patch_data = {"phone_number": "+919111222333"}
        response = self.client.patch(f"/api/v1/auth/contacts/{self.primary_guardian.id}/", patch_data)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["is_verified"])

        self.primary_guardian.refresh_from_db()
        self.assertEqual(self.primary_guardian.phone_number, "+919111222333")
        self.assertFalse(self.primary_guardian.is_verified)
        self.assertIsNone(self.primary_guardian.verified_at)

    def test_response_updates_broadcasting_and_retrieval(self):
        """Resident can broadcast operational emergency notes and retrieve recent response updates."""
        self.client.force_authenticate(user=self.resident)

        # 1. Blank message validation
        blank_res = self.client.post("/api/v1/auth/contacts/response-updates/", {"message": "   "})
        self.assertEqual(blank_res.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Successful broadcast
        broadcast_res = self.client.post("/api/v1/auth/contacts/response-updates/", {
            "message": "[Access Note]: Main gate code is #402. Resident is conscious."
        })
        self.assertEqual(broadcast_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(broadcast_res.data["success"])
        self.assertIn("update", broadcast_res.data)
        self.assertEqual(broadcast_res.data["update"]["message"], "[Access Note]: Main gate code is #402. Resident is conscious.")
        self.assertEqual(broadcast_res.data["update"]["author_role"], "RESIDENT")

        # 3. Retrieve updates list
        list_res = self.client.get("/api/v1/auth/contacts/response-updates/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        updates = list_res.data.get("updates", [])
        self.assertTrue(any("[Access Note]: Main gate code is #402." in u["message"] for u in updates))
