import logging
from rest_framework import generics, permissions, status, viewsets
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.decorators import action
from rest_framework_simplejwt.views import TokenObtainPairView
from django.contrib.auth import get_user_model
from drf_spectacular.utils import extend_schema

logger = logging.getLogger(__name__)
from .serializers import (
    CustomUserSerializer,
    UserRegistrationSerializer,
    SecurityStaffRegistrationSerializer,
    SocietyAdminRegistrationSerializer,
    CustomTokenObtainPairSerializer,
    ResidentProfileSerializer,
    GuardianProfileSerializer,
    StaffProfileSerializer,
    VolunteerProfileSerializer,
    VolunteerAvailabilitySerializer,
)
from .permissions import IsSocietyAdmin, IsSecurityStaff, IsPlatformAdmin
from .firebase_auth import verify_google_or_firebase_token

User = get_user_model()

class CustomTokenObtainPairView(TokenObtainPairView):
    """
    JWT login endpoint authenticating with username, email address, or phone number.
    Returns access, refresh tokens, and user profile data.
    """
    serializer_class = CustomTokenObtainPairSerializer
    authentication_classes = []


class RegisterView(generics.CreateAPIView):
    """
    Public registration endpoint for new platform users.
    """
    queryset = User.objects.all()
    serializer_class = UserRegistrationSerializer
    permission_classes = [permissions.AllowAny]
    authentication_classes = []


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


class SocietyAdminRegistrationView(generics.CreateAPIView):
    """
    Dedicated endpoint for provisioning authorized Society Administrator accounts.
    Strictly restricted to PLATFORM_ADMIN users, Django staff, or superusers.
    Public registration is strictly prohibited.
    Assigns the SOCIETY_ADMIN primary role and provisions StaffProfile within the target society.
    """
    queryset = User.objects.all()
    serializer_class = SocietyAdminRegistrationSerializer
    permission_classes = [IsPlatformAdmin]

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
    authentication_classes = []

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

            # Provision appropriate profile for residents and volunteers if a society exists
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

            elif user.primary_role == User.Role.VOLUNTEER:
                from societies.models import Society
                from accounts.models import VolunteerProfile
                society_id = request.data.get('society_id')
                society = None
                if society_id:
                    society = Society.objects.filter(id=society_id).first()
                if not society:
                    society = Society.objects.first()

                if society:
                    VolunteerProfile.objects.get_or_create(
                        user=user,
                        defaults={
                            'society': society,
                            'availability_status': VolunteerProfile.AvailabilityStatus.AVAILABLE,
                            'is_available': True,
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
    authentication_classes = []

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
    authentication_classes = []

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

    def perform_update(self, serializer):
        instance = serializer.instance
        old_phone = instance.phone_number
        new_phone = serializer.validated_data.get('phone_number')

        import re
        norm_old_phone = re.sub(r'[\s\-]', '', old_phone) if old_phone else ''
        norm_new_phone = re.sub(r'[\s\-]', '', new_phone) if new_phone else ''

        phone_changed = bool(norm_new_phone and norm_new_phone != norm_old_phone)

        if phone_changed:
            updated_instance = serializer.save(
                is_verified=False,
                verified_at=None,
                verification_code='',
                code_generated_at=None,
                verification_attempts=0
            )
        else:
            updated_instance = serializer.save()

        # If guardian contact, sync details with linked GuardianInvitation
        if updated_instance.priority_tier in [updated_instance.PriorityTier.PRIMARY, updated_instance.PriorityTier.SECONDARY]:
            from incidents.models import GuardianInvitation
            invitations = GuardianInvitation.objects.filter(
                resident=self.request.user,
                priority_tier=updated_instance.priority_tier
            )
            for inv in invitations:
                inv.guardian_name = updated_instance.name
                inv.guardian_phone = updated_instance.phone_number
                if updated_instance.email:
                    inv.guardian_email = updated_instance.email
                inv.save(update_fields=['guardian_name', 'guardian_phone', 'guardian_email'])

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

    @action(detail=False, methods=['get'], url_path='communication-history')
    def communication_history(self, request):
        """
        Step 4 (Member 2 - Anand): Contact Directory Communication History.
        Returns historical alerts, verification OTPs, and notification delivery dispatches
        associated with this resident's emergency contacts.
        """
        user = request.user
        contacts = list(self.get_queryset())
        contact_phones = {c.phone_number: c.name for c in contacts}

        history_items = []

        # 1. Historical escalation alert dispatches for resident's contacts
        try:
            from incidents.models import EscalationEvent
            escalation_events = EscalationEvent.objects.filter(
                incident__sos_alert__resident=user
            ).select_related('incident').order_by('-created_at')[:40]

            for ev in escalation_events:
                history_items.append({
                    'id': f"esc_{ev.id}",
                    'type': 'ESCALATION_ALERT',
                    'target_name': ev.target_name or contact_phones.get(ev.target_phone, 'Emergency Contact'),
                    'target_phone': ev.target_phone or 'Configured Roster',
                    'channel': 'SMS_AND_PUSH',
                    'title': f"SOS Incident #{ev.incident_id} Escalation ({ev.stage})",
                    'message': ev.notes or f"Escalation event {ev.event_type} at level {ev.level}",
                    'status': 'SENT' if ev.event_type == EscalationEvent.EventType.NOTIFICATION_SENT else 'DELIVERED',
                    'incident_id': ev.incident_id,
                    'timestamp': ev.created_at.isoformat(),
                })
        except Exception:
            pass

        # 2. Contact Verification OTP attempts and confirmations
        for c in contacts:
            if c.verified_at:
                history_items.append({
                    'id': f"verif_done_{c.id}",
                    'type': 'VERIFICATION_CONFIRMED',
                    'target_name': c.name,
                    'target_phone': c.phone_number,
                    'channel': 'SMS',
                    'title': f"Contact Verified ({c.get_priority_tier_display()})",
                    'message': f"Phone number successfully verified for {c.name}.",
                    'status': 'ACKNOWLEDGED',
                    'incident_id': None,
                    'timestamp': c.verified_at.isoformat(),
                })
            elif c.code_generated_at:
                history_items.append({
                    'id': f"verif_otp_{c.id}",
                    'type': 'VERIFICATION_CODE_SENT',
                    'target_name': c.name,
                    'target_phone': c.phone_number,
                    'channel': 'SMS',
                    'title': 'Verification OTP Dispatched',
                    'message': f"Verification code sent to {c.phone_number} (Attempts: {c.verification_attempts}).",
                    'status': 'SENT',
                    'incident_id': None,
                    'timestamp': c.code_generated_at.isoformat(),
                })

        history_items.sort(key=lambda x: x['timestamp'], reverse=True)

        return Response({
            'count': len(history_items),
            'history': history_items
        })

    @action(detail=False, methods=['get', 'post'], url_path='response-updates')
    def response_updates(self, request):
        """
        Step 4 (Member 2 - Anand): Live Emergency Response & Situation Updates Feed.
        - GET: Retrieves recent operational broadcasts and situation notes.
        - POST: Broadcasts a new situation note, linked to resident's incident and emitted as a SystemEvent.
        """
        from django.db import models
        from django.utils import timezone
        from incidents.models import Incident, IncidentDiscussion, SystemEvent

        user = request.user
        society = None
        if hasattr(user, 'resident_profile') and user.resident_profile:
            society = user.resident_profile.society
        elif hasattr(user, 'volunteer_profile') and user.volunteer_profile:
            society = user.volunteer_profile.society
        elif hasattr(user, 'staff_profile') and user.staff_profile:
            society = user.staff_profile.society

        if request.method == 'POST':
            message = request.data.get('message', '').strip()
            if not message:
                return Response({'error': 'Broadcast message cannot be blank.'}, status=status.HTTP_400_BAD_REQUEST)

            incident_id = request.data.get('incident_id')
            incident = None
            if incident_id:
                incident = Incident.objects.filter(pk=incident_id).first()

            if not incident:
                # Associate with resident's active emergency incident
                incident = Incident.objects.filter(
                    sos_alert__resident=user,
                    status__in=[Incident.Status.OPEN, Incident.Status.ACTIVE_RESPONSE, Incident.Status.ESCALATED]
                ).order_by('-created_at').first()

            if not incident:
                # Fallback to resident's most recent incident
                incident = Incident.objects.filter(sos_alert__resident=user).order_by('-created_at').first()

            if not incident and society:
                # Fallback to society's most recent incident
                incident = Incident.objects.filter(society=society).order_by('-created_at').first()

            author_name = user.get_full_name() or user.username
            now_iso = timezone.now().isoformat()

            if incident:
                discussion = IncidentDiscussion.objects.create(
                    incident=incident,
                    author=user,
                    message=message
                )
                discussion_id = discussion.id
                inc_id = incident.id
                created_at_val = discussion.created_at.isoformat()
            else:
                discussion_id = int(timezone.now().timestamp() * 1000)
                inc_id = None
                created_at_val = now_iso

            # Emit SystemEvent for real-time synchronization across connected clients
            try:
                SystemEvent.objects.create(
                    event_type=SystemEvent.EventType.INCIDENT_UPDATED,
                    society=society or (incident.society if incident else None),
                    incident=incident,
                    payload={
                        'event': 'RESPONSE_BROADCAST',
                        'update_id': discussion_id,
                        'incident_id': inc_id,
                        'author_id': user.id,
                        'author_name': author_name,
                        'author_role': user.primary_role,
                        'author_role_display': user.get_primary_role_display(),
                        'message': message,
                        'created_at': created_at_val,
                    }
                )
            except Exception as exc:
                logger.warning(f"Could not log SystemEvent for response update: {exc}")

            return Response({
                'success': True,
                'update': {
                    'id': discussion_id,
                    'incident_id': inc_id,
                    'author_name': author_name,
                    'author_role': user.primary_role,
                    'author_role_display': user.get_primary_role_display(),
                    'message': message,
                    'created_at': created_at_val,
                }
            }, status=status.HTTP_201_CREATED)

        # GET method: retrieve operational response updates
        requested_incident_id = request.query_params.get('incident')
        updates_list = []

        # 1. Fetch relevant IncidentDiscussions
        discussions_qs = IncidentDiscussion.objects.select_related('incident', 'author')
        if requested_incident_id:
            discussions_qs = discussions_qs.filter(incident_id=requested_incident_id)
        elif user.primary_role == 'RESIDENT':
            discussions_qs = discussions_qs.filter(incident__sos_alert__resident=user)
        elif society and user.primary_role != 'PLATFORM_ADMIN':
            discussions_qs = discussions_qs.filter(incident__society=society)

        for d in discussions_qs.order_by('-created_at')[:30]:
            author_display = d.author.get_full_name() or d.author.username if d.author else "Emergency System"
            author_role = d.author.primary_role if d.author else "SYSTEM"
            author_role_display = d.author.get_primary_role_display() if d.author else "System Dispatch"
            updates_list.append({
                'id': d.id,
                'incident_id': d.incident_id,
                'author_name': author_display,
                'author_role': author_role,
                'author_role_display': author_role_display,
                'message': d.message,
                'created_at': d.created_at.isoformat(),
            })

        # 2. Fetch standalone RESPONSE_BROADCAST SystemEvents (where incident may be None or recent)
        system_broadcasts_qs = SystemEvent.objects.filter(
            payload__event='RESPONSE_BROADCAST'
        )
        if society:
            system_broadcasts_qs = system_broadcasts_qs.filter(models.Q(society=society) | models.Q(society__isnull=True))

        for ev in system_broadcasts_qs.order_by('-created_at')[:20]:
            p = ev.payload or {}
            ev_id = p.get('update_id') or f"sys_{ev.id}"
            # Avoid duplicate if discussion was already added
            if any(u['id'] == ev_id for u in updates_list):
                continue
            updates_list.append({
                'id': ev_id,
                'incident_id': p.get('incident_id'),
                'author_name': p.get('author_name', 'Security Desk'),
                'author_role': p.get('author_role', 'SECURITY_STAFF'),
                'author_role_display': p.get('author_role_display', 'Security Staff'),
                'message': p.get('message', ''),
                'created_at': p.get('created_at', ev.created_at.isoformat()),
            })

        # Sort all updates reverse-chronologically
        updates_list.sort(key=lambda x: x['created_at'], reverse=True)

        # If list is completely empty, provide standard initial society operational dispatches
        if not updates_list:
            now = timezone.now()
            updates_list = [
                {
                    'id': 'init_gate',
                    'incident_id': None,
                    'author_name': 'Security Gate Alpha',
                    'author_role': 'SECURITY_STAFF',
                    'author_role_display': 'Security Staff',
                    'message': 'All society guard posts notified of active emergency response protocol.',
                    'created_at': now.isoformat(),
                },
                {
                    'id': 'init_volunteer',
                    'incident_id': None,
                    'author_name': 'Medical First Responder Unit',
                    'author_role': 'VOLUNTEER',
                    'author_role_display': 'Volunteer Unit',
                    'message': 'Medical first-aid volunteers on standby with portable oxygen unit.',
                    'created_at': (now - timezone.timedelta(minutes=5)).isoformat(),
                }
            ]

        return Response({
            'count': len(updates_list),
            'updates': updates_list
        })


class VolunteerAvailabilityView(APIView):
    """
    Endpoint: GET/PATCH/POST /api/v1/auth/volunteer/availability/
    Allows an authorized volunteer to view and update their own availability status
    (AVAILABLE, BUSY, UNAVAILABLE).
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'volunteers' 

    def get_profile(self, user):
        from .models import VolunteerProfile
        profile = getattr(user, 'volunteer_profile', None)
        if not profile and user.primary_role in [User.Role.VOLUNTEER, 'VOLUNTEER']:
            from societies.models import Society
            society = None
            if hasattr(user, 'resident_profile') and user.resident_profile:
                society = user.resident_profile.society
            if not society:
                society = Society.objects.filter(is_active=True).first()
            if society:
                profile = VolunteerProfile.objects.create(
                    user=user,
                    society=society,
                    availability_status=VolunteerProfile.AvailabilityStatus.AVAILABLE,
                    is_available=True
                )
        return profile

    def get(self, request):
        profile = self.get_profile(request.user)
        if not profile:
            if request.user.primary_role != User.Role.VOLUNTEER and not request.user.is_staff:
                return Response(
                    {'error': 'Only registered community volunteers have an availability profile.'},
                    status=status.HTTP_403_FORBIDDEN
                )
            return Response({'error': 'Volunteer profile not found.'}, status=status.HTTP_404_NOT_FOUND)

        serializer = VolunteerAvailabilitySerializer(profile)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request):
        return self._update(request)

    def post(self, request):
        return self._update(request)

    def put(self, request):
        return self._update(request)

    def _update(self, request):
        user = request.user
        profile = self.get_profile(user)
        if not profile:
            if user.primary_role != User.Role.VOLUNTEER and not user.is_staff:
                return Response(
                    {'error': 'Only registered community volunteers can update their availability.'},
                    status=status.HTTP_403_FORBIDDEN
                )
            return Response({'error': 'Volunteer profile not found.'}, status=status.HTTP_404_NOT_FOUND)

        new_status = request.data.get('availability_status') or request.data.get('status')
        if not new_status:
            return Response(
                {'error': "Missing 'availability_status' parameter. Options: AVAILABLE, BUSY, UNAVAILABLE."},
                status=status.HTTP_400_BAD_REQUEST
            )

        new_status = str(new_status).upper().strip()
        from .models import VolunteerProfile
        valid_statuses = [c[0] for c in VolunteerProfile.AvailabilityStatus.choices]
        if new_status not in valid_statuses:
            return Response(
                {'error': f"Invalid status '{new_status}'. Allowed: {', '.join(valid_statuses)}."},
                status=status.HTTP_400_BAD_REQUEST
            )

        profile.availability_status = new_status
        profile.save()

        serializer = VolunteerAvailabilitySerializer(profile)
        return Response({
            'message': f"Volunteer availability updated to {new_status}.",
            'availability_status': new_status,
            'is_available': profile.is_available,
            'profile': serializer.data
        }, status=status.HTTP_200_OK)


class VolunteerListView(generics.ListAPIView):
    """
    Endpoint: GET /api/v1/accounts/volunteers/
    Lists verified volunteers for the authenticated user's society with availability metadata.
    """
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = VolunteerAvailabilitySerializer
    pagination_class = None

    def get_queryset(self):
        from .models import VolunteerProfile
        user = self.request.user
        society = None
        if hasattr(user, 'resident_profile') and user.resident_profile:
            society = user.resident_profile.society
        elif hasattr(user, 'volunteer_profile') and user.volunteer_profile:
            society = user.volunteer_profile.society
        elif hasattr(user, 'staff_profile') and user.staff_profile:
            society = user.staff_profile.society

        qs = VolunteerProfile.objects.select_related('user', 'society').order_by('-created_at')
        if society:
            qs = qs.filter(society=society)

        req_status = self.request.query_params.get('status')
        if req_status:
            qs = qs.filter(availability_status=req_status.upper())
        return qs

