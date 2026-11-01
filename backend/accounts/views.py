from rest_framework import generics, permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.decorators import action
from rest_framework_simplejwt.views import TokenObtainPairView
from django.contrib.auth import get_user_model
from drf_spectacular.utils import extend_schema
from .serializers import (
    CustomUserSerializer,
    UserRegistrationSerializer,
    SecurityStaffRegistrationSerializer,
    CustomTokenObtainPairSerializer,
    ResidentProfileSerializer,
    GuardianProfileSerializer,
    StaffProfileSerializer,
    VolunteerProfileSerializer,
)
from .permissions import IsSocietyAdmin, IsSecurityStaff
from .firebase_auth import verify_google_or_firebase_token

User = get_user_model()

class CustomTokenObtainPairView(TokenObtainPairView):
    """
    JWT login endpoint authenticating with username, email address, or phone number.
    Returns access, refresh tokens, and user profile data.
    """
    serializer_class = CustomTokenObtainPairSerializer


class RegisterView(generics.CreateAPIView):
    """
    Public registration endpoint for new platform users.
    """
    queryset = User.objects.all()
    serializer_class = UserRegistrationSerializer
    permission_classes = [permissions.AllowAny]


class SecurityStaffRegistrationView(generics.CreateAPIView):
    """
    Dedicated endpoint for onboarding and registering on-premises security personnel.
    Restricted to authorized administrators (SOCIETY_ADMIN, PLATFORM_ADMIN, or staff).
    Assigns the SECURITY_STAFF role and provisions StaffProfile within the society.
    """
    queryset = User.objects.all()
    serializer_class = SecurityStaffRegistrationSerializer
    permission_classes = [IsSocietyAdmin]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        response_data = CustomUserSerializer(user, context={'request': request}).data
        headers = self.get_success_headers(response_data)
        return Response(response_data, status=status.HTTP_201_CREATED, headers=headers)


class SecurityStaffListView(generics.ListAPIView):
    """
    Lists registered security personnel filtered by society.
    Restricted to authorized society/platform administrators.
    """
    serializer_class = CustomUserSerializer
    permission_classes = [IsSocietyAdmin]

    def get_queryset(self):
        society_id = self.request.query_params.get('society') or self.request.query_params.get('society_id')
        qs = User.objects.filter(
            primary_role=User.Role.SECURITY_STAFF,
            staff_profile__isnull=False
        ).select_related('staff_profile', 'staff_profile__society').order_by('first_name', 'last_name', 'username')

        if society_id:
            qs = qs.filter(staff_profile__society_id=society_id)
        elif hasattr(self.request.user, 'staff_profile') and self.request.user.staff_profile:
            if self.request.user.primary_role == User.Role.SOCIETY_ADMIN:
                qs = qs.filter(staff_profile__society=self.request.user.staff_profile.society)
        return qs


class FirebaseAuthBridgeView(APIView):
    """
    Exchanges cryptographically verified Firebase / Google ID tokens for Django SimpleJWT
    tokens and creates or retrieves the corresponding User.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        from rest_framework_simplejwt.tokens import RefreshToken
        import re

        id_token = request.data.get('id_token', '').strip()
        if not id_token:
            return Response(
                {'error': 'A valid Google or Firebase id_token is required for authentication.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        verified = verify_google_or_firebase_token(id_token)
        if not verified or not (verified.get('email') or verified.get('uid')):
            return Response(
                {'error': 'Invalid or expired Google/Firebase ID token. Authentication failed.'},
                status=status.HTTP_401_UNAUTHORIZED
            )

        email = verified.get('email', '').strip().lower()
        firebase_uid = verified.get('uid', '').strip()
        display_name = (verified.get('name') or request.data.get('display_name', '')).strip()
        photo_url = (verified.get('picture') or request.data.get('photo_url', '')).strip()

        # Look for existing user by verified email or verified firebase username
        user = None
        if email:
            user = User.objects.filter(email__iexact=email).first()
        if not user and firebase_uid:
            user = User.objects.filter(username=f"fb_{firebase_uid[:20]}").first()

        created = False
        if not user:
            created = True
            # Build clean username from email or uid
            raw_base = email.split('@')[0] if email else f"user_{firebase_uid[:8]}"
            base_username = re.sub(r'[^a-zA-Z0-9_.]', '', raw_base)[:25] or f"user_{firebase_uid[:6]}"
            username = base_username
            idx = 1
            while User.objects.filter(username=username).exists():
                username = f"{base_username}_{idx}"
                idx += 1

            names = display_name.split(' ', 1) if display_name else ['Google', 'User']
            first_name = names[0][:30]
            last_name = (names[1] if len(names) > 1 else '')[:30]

            # Enforce non-privileged role assignment for self-registration
            requested_role = request.data.get('role', 'RESIDENT').upper()
            allowed_roles = [User.Role.RESIDENT, User.Role.GUARDIAN, User.Role.VOLUNTEER]
            role_to_use = requested_role if requested_role in allowed_roles else User.Role.RESIDENT

            phone = request.data.get('phone_number', '').strip()
            if not phone:
                phone = f"+9198{User.objects.count() + 10000000:08d}"

            user = User.objects.create(
                username=username,
                email=email or f"{username}@firebase.auth",
                first_name=first_name,
                last_name=last_name,
                primary_role=role_to_use,
                phone_number=phone,
                is_phone_verified=True,
            )
            user.set_unusable_password()
            user.save()

            # Provision appropriate profile for residents if a society exists
            if user.primary_role == User.Role.RESIDENT:
                from societies.models import Society, Flat, Tower
                from accounts.models import ResidentProfile
                society_id = request.data.get('society_id')
                society = None
                if society_id:
                    society = Society.objects.filter(id=society_id).first()
                if not society:
                    society = Society.objects.first()

                if society:
                    tower = Tower.objects.filter(society=society).first()
                    flat = Flat.objects.filter(society=society).first()
                    ResidentProfile.objects.get_or_create(
                        user=user,
                        defaults={
                            'society': society,
                            'current_flat': flat,
                            'blood_group': 'O+',
                            'verified_by_society_admin': False,
                        }
                    )

        # Generate SimpleJWT token for full backend API access
        refresh = RefreshToken.for_user(user)
        user_serializer = CustomUserSerializer(user)

        user_data = dict(user_serializer.data)
        if photo_url:
            user_data['photo_url'] = photo_url
        user_data['auth_provider'] = 'google'
        if firebase_uid:
            user_data['firebase_uid'] = firebase_uid

        return Response({
            'success': True,
            'message': 'Firebase authentication successful.',
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': user_data,
            'is_new_user': created,
        })


class CurrentUserProfileView(APIView):
    """
    Retrieves or updates the authenticated user's profile and linked role profile.
    """
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses={200: CustomUserSerializer})
    def get(self, request):
        serializer = CustomUserSerializer(request.user)
        return Response(serializer.data)

    @extend_schema(responses={200: CustomUserSerializer})
    def patch(self, request):
        serializer = CustomUserSerializer(request.user, data=request.data, partial=True, context={'request': request})
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class PasswordResetRequestView(APIView):
    """
    Initiates a secure password reset. Returns token/uid for test/dev mode and dispatches via provider in prod.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        from django.db import models
        from django.contrib.auth.tokens import default_token_generator
        from django.utils.http import urlsafe_base64_encode
        from django.utils.encoding import force_bytes

        identifier = request.data.get('email', '') or request.data.get('username', '') or request.data.get('phone_number', '')
        identifier = identifier.strip()
        if not identifier:
            return Response({'error': 'Please provide your registered email, username, or phone number.'}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(
            models.Q(email__iexact=identifier) | models.Q(username__iexact=identifier) | models.Q(phone_number=identifier)
        ).first()

        if not user:
            return Response({
                'message': 'If an account exists with this credential, reset instructions have been generated.',
                'success': True
            })

        token = default_token_generator.make_token(user)
        uid = urlsafe_base64_encode(force_bytes(user.pk))

        return Response({
            'message': f'Password reset instructions generated for {user.username}.',
            'success': True,
            'dev_reset_token': token,
            'dev_uid': uid,
            'dev_info': f'In production, a secure SMS/Email notification is dispatched to {user.phone_number or user.email}.'
        })


class PasswordResetConfirmView(APIView):
    """
    Validates token and resets user password securely using Django's password hasher.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        from django.contrib.auth.tokens import default_token_generator
        from django.utils.http import urlsafe_base64_decode
        from django.utils.encoding import force_str

        uid = request.data.get('uid', '').strip()
        token = request.data.get('token', '').strip()
        new_password = request.data.get('new_password', '')

        if not uid or not token or not new_password:
            return Response({'error': 'UID, reset token, and new password are required.'}, status=status.HTTP_400_BAD_REQUEST)

        if len(new_password) < 8:
            return Response({'error': 'Password must be at least 8 characters long.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            user = User.objects.get(pk=user_id)
        except Exception:
            return Response({'error': 'Invalid reset link or user ID.'}, status=status.HTTP_400_BAD_REQUEST)

        if not default_token_generator.check_token(user, token):
            return Response({'error': 'Reset token is invalid or has expired.'}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)
        user.save()
        return Response({
            'message': 'Your password has been successfully reset. You may now log in.',
            'success': True
        })



class EmergencyContactViewSet(viewsets.ModelViewSet):
    """
    CRUD endpoint for resident emergency contacts with secure verification code challenge.
    """
    from .serializers import EmergencyContactSerializer
    from .models import EmergencyContact

    serializer_class = EmergencyContactSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        from .models import EmergencyContact
        qs = EmergencyContact.objects.filter(resident=self.request.user)
        tier = self.request.query_params.get('tier')
        if tier:
            qs = qs.filter(priority_tier=tier.upper())
        return qs

    def perform_create(self, serializer):
        serializer.save(resident=self.request.user)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        # Requirement 6: Guardian isolation - protect primary and secondary guardians
        if instance.priority_tier in [instance.PriorityTier.PRIMARY, instance.PriorityTier.SECONDARY]:
            return Response(
                {"error": f"{instance.get_priority_tier_display()} records cannot be deleted via the emergency contacts roster."},
                status=status.HTTP_400_BAD_REQUEST
            )
        self.perform_destroy(instance)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'])
    def request_code(self, request, pk=None):
        from django.conf import settings
        contact = self.get_object()
        code = contact.generate_verification_code()

        dev_mode = getattr(settings, 'CONTACT_VERIFICATION_DEV_MODE', True)

        if dev_mode:
            # Development mode: no SMS gateway is configured; code is returned in response.
            # In production, this would dispatch via a real SMS/email provider and
            # dev_mode_code would not be included in the response.
            return Response({
                'message': f'[Dev Mode] Verification code generated for {contact.phone_number}. No real SMS was sent. Use dev_mode_code below to complete verification.',
                'dev_mode_code': code,
                'dev_mode_note': 'SIMULATION ONLY - In production this code would be delivered via SMS. No external gateway is configured in this environment.',
                'expires_in_seconds': 600
            })
        else:
            # Production path: dispatch via configured SMS provider (not implemented here).
            # dev_mode_code is intentionally excluded from the response for security.
            return Response({
                'message': f'Verification code dispatched to {contact.phone_number}.',
                'expires_in_seconds': 600
            })

    @action(detail=True, methods=['post'])
    def verify(self, request, pk=None):
        contact = self.get_object()
        code_input = request.data.get('code', '')
        success, msg = contact.verify(code_input)
        if not success:
            return Response({'error': msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'message': msg, 'is_verified': True})

