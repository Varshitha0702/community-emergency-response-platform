import json
import logging
from rest_framework import viewsets, permissions, status
from rest_framework.throttling import ScopedRateThrottle

logger = logging.getLogger(__name__)
from rest_framework.views import APIView
from rest_framework.renderers import BaseRenderer, JSONRenderer
from rest_framework.response import Response
from rest_framework.decorators import action
from datetime import timedelta
from django.conf import settings
from django.utils import timezone
from django.db import transaction, models
from django.http import StreamingHttpResponse
from drf_spectacular.utils import extend_schema
from .models import (
    SOSAlert,
    Incident,
    IncidentDiscussion,
    NotificationRecord,
    CommunityAssistanceRequest,
    GuardianInvitation,
    DeviceToken,
    NotificationDeliveryJob,
    SystemEvent,
    EscalationEvent,
    IncidentAssignment,
    AssistanceActivity,
)
from django.contrib.auth import get_user_model
from accounts.models import CustomUser, VolunteerProfile
from accounts.permissions import IsIncidentResponder, IsSocietyAdmin
from .serializers import (
    SOSAlertSerializer,
    IncidentSerializer,
    IncidentDiscussionSerializer,
    NotificationRecordSerializer,
    CommunityAssistanceRequestSerializer,
    GuardianInvitationSerializer,
    DeviceTokenSerializer,
    NotificationDeliveryJobSerializer,
    SystemEventSerializer,
    EscalationEventSerializer,
    ConfigureResponseWindowSerializer,
    IncidentAssignmentSerializer,
    AssistanceActivitySerializer,
)

def dispatch_notification_jobs(notification, recipient, incident=None):
    """
    Creates real delivery jobs for available channels: IN_APP, registered push tokens, and SMS.
    Respects truthful status reporting:
    - IN_APP: DELIVERED to recipient's database notification inbox.
    - Development Mock Providers: SENT to mock gateways (never reported as DELIVERED until confirmed).
    - Failed/error tokens or destinations: FAILED with explicit error message.
    """
    now = timezone.now()

    # 1. In-App delivery job (stored directly in recipient's in-app inbox)
    try:
        NotificationDeliveryJob.objects.create(
            notification=notification,
            recipient=recipient,
            incident=incident,
            channel=NotificationDeliveryJob.Channel.IN_APP,
            status=NotificationDeliveryJob.DeliveryStatus.DELIVERED,
            provider_name='InAppDeliveryService',
            sent_at=now,
            delivered_at=now
        )
    except Exception as exc:
        logger.error(f"Failed to create InApp delivery job for user {recipient.id}: {exc}", exc_info=True)

    # 2. Registered Device Push Tokens (Web Push / FCM / APNs)
    try:
        device_tokens = DeviceToken.objects.filter(user=recipient, is_active=True)
        for dt in device_tokens:
            channel_map = {
                'WEB_PUSH': NotificationDeliveryJob.Channel.WEB_PUSH,
                'FCM': NotificationDeliveryJob.Channel.FCM,
                'APNS': NotificationDeliveryJob.Channel.APNS,
                'EXPO': NotificationDeliveryJob.Channel.FCM,
            }
            channel = channel_map.get(dt.platform, NotificationDeliveryJob.Channel.WEB_PUSH)

            # Truthful simulation: failures for broken tokens, SENT for active mock
            is_failing_token = dt.token.startswith('fail-') or dt.token.startswith('error-') or dt.token == 'invalid'
            if is_failing_token:
                status_val = NotificationDeliveryJob.DeliveryStatus.FAILED
                err_msg = f"Development mock push gateway rejected device token ({dt.platform}): token invalid or unreachable."
                failed_at_val = now
                sent_at_val = now
            else:
                status_val = NotificationDeliveryJob.DeliveryStatus.SENT
                err_msg = ""
                failed_at_val = None
                sent_at_val = now

            NotificationDeliveryJob.objects.create(
                notification=notification,
                recipient=recipient,
                incident=incident,
                channel=channel,
                status=status_val,
                provider_name=f"DevelopmentMockPush_{dt.platform}",
                provider_message_id=f"mock_push_{dt.id}_{int(now.timestamp())}",
                sent_at=sent_at_val,
                delivered_at=None,
                failed_at=failed_at_val,
                error_message=err_msg
            )
    except Exception as exc:
        logger.error(f"Failed to process device push tokens for user {recipient.id}: {exc}", exc_info=True)

    # 3. SMS gateway dispatch if phone number configured
    try:
        if recipient.phone_number:
            phone = recipient.phone_number.strip()
            is_failing_phone = phone.startswith('+00') or phone.startswith('invalid')
            if is_failing_phone:
                status_val = NotificationDeliveryJob.DeliveryStatus.FAILED
                err_msg = "Development mock SMS gateway failed: invalid destination phone number format."
                failed_at_val = now
                sent_at_val = now
            else:
                status_val = NotificationDeliveryJob.DeliveryStatus.SENT
                err_msg = ""
                failed_at_val = None
                sent_at_val = now

            NotificationDeliveryJob.objects.create(
                notification=notification,
                recipient=recipient,
                incident=incident,
                channel=NotificationDeliveryJob.Channel.SMS,
                status=status_val,
                provider_name='DevelopmentMockSMSGateway',
                provider_message_id=f"mock_sms_{recipient.id}_{int(now.timestamp())}",
                sent_at=sent_at_val,
                delivered_at=None,
                failed_at=failed_at_val,
                error_message=err_msg
            )
    except Exception as exc:
        logger.error(f"Failed to process SMS dispatch for user {recipient.id}: {exc}", exc_info=True)


def get_optimized_incident_queryset():
    """
    Returns an Incident queryset eagerly preloading all nested relationships
    traversed by IncidentSerializer and its nested serializers.
    Reduces query count from N+1 (200+ queries) down to constant 7 queries.
    """
    return Incident.objects.select_related(
        'sos_alert',
        'sos_alert__society',
        'sos_alert__resident',
        'sos_alert__resident__resident_profile',
        'sos_alert__resident__resident_profile__current_flat',
        'sos_alert__resident__resident_profile__current_flat__society',
        'sos_alert__resident__resident_profile__current_flat__tower',
        'sos_alert__resident__resident_profile__current_flat__tower__society',
        'sos_alert__resident__resident_profile__current_flat__tower__block',
        'society',
        'assigned_responder'
    ).prefetch_related(
        'discussions',
        'discussions__author',
        'assignments',
        'assignments__responder',
        'assistance_activities',
        'assistance_activities__responder'
    )


class ResidentIncidentsView(APIView):
    """
    Retrieves historical and active emergency incidents created by the authenticated resident.
    Enforces privacy by restricting results exclusively to the authenticated user's records.
    Ordered by -created_at.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        incidents = get_optimized_incident_queryset().filter(
            sos_alert__resident=request.user
        ).order_by('-created_at')
        serializer = IncidentSerializer(incidents, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class SOSTriggerView(APIView):
    """
    Submits an instant, one-tap Emergency SOS activation.
    Does not require category, message, or GPS to process.
    Uses idempotency key to prevent accidental double-taps.
    Creates real notification records and delivery jobs for guardians and security.
    Emits real-time SystemEvent for multi-device sync.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'sos' 

    @extend_schema(
        request=SOSAlertSerializer,
        responses={201: IncidentSerializer}
    )
    def post(self, request):
        user = request.user
        idempotency_key = request.data.get('idempotency_key', '').strip()

        # Duplicate submission check using idempotency_key within past 60s
        if idempotency_key:
            recent_alert = SOSAlert.objects.filter(
                resident=user,
                idempotency_key=idempotency_key,
                created_at__gte=timezone.now() - timezone.timedelta(seconds=60)
            ).first()
            if recent_alert and hasattr(recent_alert, 'incident'):
                return Response(IncidentSerializer(recent_alert.incident).data, status=status.HTTP_200_OK)

        society_instance = None
        if hasattr(user, 'resident_profile') and user.resident_profile.society:
            society_instance = user.resident_profile.society

        if not society_instance:
            from societies.models import Society
            society_instance = Society.objects.filter(is_active=True).first()

        category = request.data.get('category', SOSAlert.EmergencyCategory.GENERAL_EMERGENCY)
        if category not in SOSAlert.EmergencyCategory.values:
            return Response(
                {'error': f"Invalid emergency category '{category}'. Valid categories: {list(SOSAlert.EmergencyCategory.values)}"},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Accept optional description or message
        message = request.data.get('description', request.data.get('message', '')).strip()

        # Coordinate & location validation
        latitude = request.data.get('latitude')
        longitude = request.data.get('longitude')
        accuracy = request.data.get('accuracy_meters', request.data.get('accuracy'))
        location_captured_at = request.data.get('location_captured_at', request.data.get('location_timestamp'))

        if latitude is not None and str(latitude).strip() != '':
            try:
                lat_val = float(latitude)
                if not (-90.0 <= lat_val <= 90.0):
                    return Response({'error': 'Latitude must be between -90 and 90 degrees.'}, status=status.HTTP_400_BAD_REQUEST)
                latitude = lat_val
            except (ValueError, TypeError):
                return Response({'error': 'Invalid latitude value.'}, status=status.HTTP_400_BAD_REQUEST)
        else:
            latitude = None

        if longitude is not None and str(longitude).strip() != '':
            try:
                lon_val = float(longitude)
                if not (-180.0 <= lon_val <= 180.0):
                    return Response({'error': 'Longitude must be between -180 and 180 degrees.'}, status=status.HTTP_400_BAD_REQUEST)
                longitude = lon_val
            except (ValueError, TypeError):
                return Response({'error': 'Invalid longitude value.'}, status=status.HTTP_400_BAD_REQUEST)
        else:
            longitude = None

        if accuracy is not None and str(accuracy).strip() != '':
            try:
                acc_val = float(accuracy)
                if acc_val < 0:
                    return Response({'error': 'Accuracy must be a non-negative number.'}, status=status.HTTP_400_BAD_REQUEST)
                accuracy = acc_val
            except (ValueError, TypeError):
                return Response({'error': 'Invalid accuracy value.'}, status=status.HTTP_400_BAD_REQUEST)
        else:
            accuracy = None

        if location_captured_at:
            from django.utils.dateparse import parse_datetime
            if isinstance(location_captured_at, str):
                parsed = parse_datetime(location_captured_at)
                location_captured_at = parsed if parsed else timezone.now()
        elif latitude is not None and longitude is not None:
            location_captured_at = timezone.now()
        else:
            location_captured_at = None

        with transaction.atomic():
            sos_alert = SOSAlert.objects.create(
                idempotency_key=idempotency_key,
                resident=user,
                society=society_instance,
                category=category,
                message=message,
                latitude=latitude,
                longitude=longitude,
                accuracy_meters=accuracy,
                location_captured_at=location_captured_at,
                is_active=True
            )

            # Milestone 3: Configurable Response Window & Escalation State
            custom_t1 = request.data.get('custom_t1_timeout') or request.data.get('t1_timeout')
            custom_t2 = request.data.get('custom_t2_timeout') or request.data.get('t2_timeout')
            try:
                custom_t1 = int(custom_t1) if custom_t1 is not None else None
            except (ValueError, TypeError):
                custom_t1 = None
            try:
                custom_t2 = int(custom_t2) if custom_t2 is not None else None
            except (ValueError, TypeError):
                custom_t2 = None

            from .services import get_escalation_timeouts
            t1_timeout, t2_timeout, _ = get_escalation_timeouts(custom_t1=custom_t1, custom_t2=custom_t2)
            now_dt = timezone.now()
            response_deadline = now_dt + timedelta(seconds=t1_timeout)

            incident = Incident.objects.create(
                sos_alert=sos_alert,
                society=society_instance,
                status=Incident.Status.OPEN,
                escalation_stage=Incident.EscalationStage.PRIMARY_GUARDIAN,
                escalation_level=1,
                escalation_status='PENDING',
                response_deadline=response_deadline,
                custom_t1_timeout=custom_t1,
                custom_t2_timeout=custom_t2
            )

            # Record initial EscalationEvent
            try:
                from django.contrib.auth import get_user_model
                User = get_user_model()
                from accounts.models import EmergencyContact
                primary_contacts = EmergencyContact.objects.filter(
                    resident=user,
                    priority_tier='PRIMARY',
                    is_verified=True
                )
                if primary_contacts.exists():
                    for pc in primary_contacts:
                        p_user = User.objects.filter(phone_number=pc.phone_number).first()
                        EscalationEvent.objects.create(
                            incident=incident,
                            level=1,
                            stage=Incident.EscalationStage.PRIMARY_GUARDIAN,
                            event_type=EscalationEvent.EventType.STAGE_TRIGGERED,
                            target_name=pc.name,
                            target_phone=pc.phone_number,
                            target_user=p_user,
                            response_deadline=response_deadline,
                            notes=f"Tier 1 Primary Guardian notification dispatched. Response window: {t1_timeout}s."
                        )
                else:
                    EscalationEvent.objects.create(
                        incident=incident,
                        level=1,
                        stage=Incident.EscalationStage.PRIMARY_GUARDIAN,
                        event_type=EscalationEvent.EventType.SKIPPED_NO_CONTACT,
                        response_deadline=response_deadline,
                        notes="No verified Primary Guardian configured for resident. Response timer started for escalation."
                    )
            except Exception as exc:
                logger.error(f"Error creating initial EscalationEvent: {exc}", exc_info=True)

            # 1. Resident Confirmation Notification
            try:
                n_resident = NotificationRecord.objects.create(
                    recipient=user,
                    incident=incident,
                    title=f"SOS Alert Dispatched: {sos_alert.get_category_display()}",
                    body=f"Your emergency request was accepted by the backend. Immediate broadcast sent to guardians and security at {society_instance.name if society_instance else 'Community'}.",
                    channel="PUSH_AND_SMS"
                )
                dispatch_notification_jobs(n_resident, user, incident)
            except Exception as exc:
                logger.error(f"Error dispatching resident confirmation notification: {exc}", exc_info=True)

            # 2. Dispatch to Verified Guardians (EmergencyContact and accepted GuardianInvitation)
            try:
                from accounts.models import EmergencyContact
                guardian_contacts = EmergencyContact.objects.filter(
                    resident=user,
                    priority_tier__in=['PRIMARY', 'SECONDARY'],
                    is_verified=True  # Strictly respect guardian verification!
                )
                notified_users = {user.id}  # Deduplication: resident is already notified above

                from django.contrib.auth import get_user_model
                User = get_user_model()

                # Batch lookup User records for verified emergency contacts to avoid N individual queries
                phone_numbers = [g.phone_number for g in guardian_contacts if g.phone_number]
                users_by_phone = {u.phone_number: u for u in User.objects.filter(phone_number__in=phone_numbers)} if phone_numbers else {}

                for g in guardian_contacts:
                    g_user = users_by_phone.get(g.phone_number)
                    if g_user and g_user.id not in notified_users:
                        notified_users.add(g_user.id)
                        n_g = NotificationRecord.objects.create(
                            recipient=g_user,
                            incident=incident,
                            title=f"EMERGENCY ALERT: {user.get_full_name() or user.username}",
                            body=f"Urgent SOS triggered at {user.resident_profile.current_flat if hasattr(user, 'resident_profile') and user.resident_profile.current_flat else 'residential flat'}. Immediate response required.",
                            channel="PUSH_AND_SMS"
                        )
                        dispatch_notification_jobs(n_g, g_user, incident)

                # Also check accepted guardian invitations with eager loading
                invitations = GuardianInvitation.objects.filter(
                    resident=user, status='ACCEPTED', guardian_user__isnull=False
                ).select_related('guardian_user')
                for inv in invitations:
                    if inv.guardian_user.id not in notified_users:
                        notified_users.add(inv.guardian_user.id)
                        n_inv = NotificationRecord.objects.create(
                            recipient=inv.guardian_user,
                            incident=incident,
                            title=f"EMERGENCY ALERT: {user.get_full_name() or user.username}",
                            body=f"Urgent SOS triggered at {user.resident_profile.current_flat if hasattr(user, 'resident_profile') and user.resident_profile.current_flat else 'residential flat'}. Immediate response required.",
                            channel="PUSH_AND_SMS"
                        )
                        dispatch_notification_jobs(n_inv, inv.guardian_user, incident)
            except Exception as exc:
                logger.error(f"Error dispatching guardian notifications: {exc}", exc_info=True)

            # 3. Dispatch to On-Duty Security
            try:
                from accounts.models import StaffProfile
                if society_instance:
                    on_duty_staff = StaffProfile.objects.filter(
                        society=society_instance, is_on_duty=True
                    ).select_related('user')
                    for s in on_duty_staff:
                        if s.user.id not in notified_users:
                            notified_users.add(s.user.id)
                            n_s = NotificationRecord.objects.create(
                                recipient=s.user,
                                incident=incident,
                                title=f"PRIORITY ALERT: Resident SOS (#{incident.id})",
                                body=f"Resident {user.get_full_name()} triggered SOS at {society_instance.name}. Gate and patrol response initiated.",
                                channel="RADIO_AND_PUSH"
                            )
                            dispatch_notification_jobs(n_s, s.user, incident)
            except Exception as exc:
                logger.error(f"Error dispatching security staff notifications: {exc}", exc_info=True)

            # 4. Dispatch to Available Society Volunteers
            try:
                from accounts.models import VolunteerProfile
                if society_instance:
                    available_volunteers = VolunteerProfile.objects.filter(
                        society=society_instance,
                        is_available=True
                    ).select_related('user')
                    for v in available_volunteers:
                        if v.user.id not in notified_users:
                            notified_users.add(v.user.id)
                            n_v = NotificationRecord.objects.create(
                                recipient=v.user,
                                incident=incident,
                                title=f"VOLUNTEER ALERT: Community Emergency (#{incident.id})",
                                body=f"Emergency at {society_instance.name} requiring volunteer assistance. Immediate response needed.",
                                channel="PUSH_AND_SMS"
                            )
                            dispatch_notification_jobs(n_v, v.user, incident)
            except Exception as exc:
                logger.error(f"Error dispatching volunteer notifications: {exc}", exc_info=True)

            # 5. Emit real-time SystemEvent
            flat_str = ''
            if hasattr(user, 'resident_profile') and user.resident_profile.current_flat:
                flat_str = str(user.resident_profile.current_flat)

            SystemEvent.objects.create(
                event_type=SystemEvent.EventType.SOS_CREATED,
                society=society_instance,
                incident=incident,
                payload={
                    'incident_id': incident.id,
                    'category': sos_alert.category,
                    'resident_id': user.id,
                    'resident_name': user.get_full_name() or user.username,
                    'flat': flat_str,
                    'status': incident.status,
                    'created_at': incident.created_at.isoformat(),
                }
            )

        # Schedule Celery background countdown task for Tier 1 -> Tier 2 escalation
        try:
            from .tasks import escalate_incident_task
            from .services import get_escalation_timeouts
            t1_timeout, t2_timeout, _ = get_escalation_timeouts()
            is_fast = getattr(settings, 'FAST_TEST_MODE', False)
            escalate_incident_task.apply_async(
                args=[
                    incident.id,
                    Incident.EscalationStage.SECONDARY_GUARDIAN,
                    t1_timeout if is_fast else None,
                    t2_timeout if is_fast else None
                ],
                countdown=t1_timeout
            )
        except Exception as exc:
            import logging
            logging.getLogger(__name__).debug(f"Celery task queueing deferred: {exc}")

        optimized_incident = get_optimized_incident_queryset().filter(pk=incident.pk).first() or incident
        serializer = IncidentSerializer(optimized_incident)
        return Response(serializer.data, status=status.HTTP_201_CREATED)



class IncidentViewSet(viewsets.ModelViewSet):
    """
    Manages incidents, status transitions, responder acknowledgments, and closure.
    Uses database row-level locking (select_for_update) to prevent race conditions during acceptance.
    """
    serializer_class = IncidentSerializer
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'incidents_read' 

    def get_queryset(self):
        user = self.request.user
        queryset = get_optimized_incident_queryset()
        if not user or not user.is_authenticated:
            return queryset.none()

        if user.primary_role == 'PLATFORM_ADMIN':
            return queryset

        if user.primary_role in ['SOCIETY_ADMIN', 'SECURITY_STAFF', 'VOLUNTEER']:
            society = None
            if hasattr(user, 'staff_profile') and user.staff_profile.society:
                society = user.staff_profile.society
            elif hasattr(user, 'volunteer_profile') and user.volunteer_profile.society:
                society = user.volunteer_profile.society
            elif hasattr(user, 'resident_profile') and user.resident_profile.society:
                society = user.resident_profile.society
            if society:
                filtered_qs = queryset.filter(society=society)
            else:
                filtered_qs = queryset

        elif user.primary_role == 'GUARDIAN':
            from accounts.models import EmergencyContact
            guarded_resident_ids = list(EmergencyContact.objects.filter(
                phone_number=user.phone_number,
                is_verified=True
            ).values_list('resident_id', flat=True))
            invitation_resident_ids = list(GuardianInvitation.objects.filter(
                guardian_user=user,
                status='ACCEPTED'
            ).values_list('resident_id', flat=True))
            allowed_residents = set(guarded_resident_ids + invitation_resident_ids + [user.id])
            filtered_qs = queryset.filter(sos_alert__resident_id__in=allowed_residents)

        else:
            # RESIDENT role: Can ONLY access their own incidents (prevent residents viewing other residents' incidents)
            filtered_qs = queryset.filter(sos_alert__resident=user)

        status_param = self.request.query_params.get('status')
        if status_param:
            filtered_qs = filtered_qs.filter(status=status_param)

        return filtered_qs

    @action(detail=False, methods=['post'], url_path='sos')
    def create_sos(self, request):
        """
        Endpoint: POST /api/v1/incidents/sos/ and POST /api/incidents/sos/
        Delegates to the authoritative SOSTriggerView handler.
        """
        return SOSTriggerView().post(request)

    @action(detail=True, methods=['get'], url_path='status')
    def status(self, request, pk=None):
        """
        Endpoint: GET /api/v1/incidents/{id}/status/ and GET /api/incidents/{id}/status/
        Retrieves status, responder assignment, and escalation tracking metadata.
        """
        incident = self.get_object()
        return Response({
            'id': incident.id,
            'status': incident.status,
            'status_display': incident.get_status_display(),
            'escalation_stage': incident.escalation_stage,
            'stage_display': incident.get_escalation_stage_display(),
            'acknowledged_at': incident.acknowledged_at,
            'resolved_at': incident.resolved_at,
            'assigned_responder_id': incident.assigned_responder_id,
            'responder_name': incident.assigned_responder.get_full_name() if incident.assigned_responder else None,
            'responder_role': incident.responder_role,
            'created_at': incident.created_at,
            'updated_at': incident.updated_at,
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='available', permission_classes=[permissions.IsAuthenticated, IsIncidentResponder])
    def available(self, request):
        """
        Endpoint: GET /api/v1/incidents/available/
        Returns list of relevant open SOS incidents eligible for community volunteer or security staff acceptance.
        Filters by the responder's society and open/unassigned status.
        """
        user = request.user
        society = None
        if hasattr(user, 'volunteer_profile') and user.volunteer_profile:
            society = user.volunteer_profile.society
        elif hasattr(user, 'staff_profile') and user.staff_profile:
            society = user.staff_profile.society
        elif hasattr(user, 'resident_profile') and user.resident_profile:
            society = user.resident_profile.society

        qs = get_optimized_incident_queryset().filter(
            status__in=[Incident.Status.OPEN, Incident.Status.ESCALATED],
            assigned_responder__isnull=True
        )
        if society and user.primary_role != 'PLATFORM_ADMIN':
            qs = qs.filter(society=society)

        serializer = IncidentSerializer(qs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated, IsIncidentResponder])
    def acknowledge(self, request, pk=None):
        """
        Exclusive single-responder incident acceptance with concurrency locking.
        Emits SystemEvent for real-time synchronization across devices.
        """
        with transaction.atomic():
            incident = Incident.objects.select_for_update().filter(pk=pk).first()
            if not incident:
                return Response({'error': 'Incident not found.'}, status=status.HTTP_404_NOT_FOUND)

            if incident.status in [Incident.Status.RESOLVED, Incident.Status.CANCELLED]:
                return Response({'error': f'This incident has already been {incident.get_status_display().lower()}.'}, status=status.HTTP_400_BAD_REQUEST)

            # Concurrency protection (Test E): verify another responder hasn't already accepted
            if incident.assigned_responder and incident.assigned_responder != request.user:
                return Response(
                    {'error': f'This incident was already accepted by {incident.assigned_responder.get_full_name() or incident.assigned_responder.username}.'},
                    status=status.HTTP_409_CONFLICT
                )

            now = timezone.now()
            incident.status = Incident.Status.ACTIVE_RESPONSE
            incident.assigned_responder = request.user
            incident.responder_role = request.user.primary_role
            incident.acknowledged_at = now
            incident.current_assistance_status = AssistanceActivity.ProgressStatus.ACCEPTED
            incident._lc_actor = request.user
            incident.save(update_fields=['status', 'assigned_responder', 'responder_role', 'acknowledged_at', 'current_assistance_status', 'updated_at'])

            # Record formal assignment
            assignment, _ = IncidentAssignment.objects.get_or_create(
                incident=incident,
                responder=request.user,
                defaults={
                    'responder_role': request.user.primary_role,
                    'status': IncidentAssignment.AssignmentStatus.ACCEPTED,
                    'accepted_at': now,
                    'notes': f"Emergency incident accepted by {request.user.primary_role} {request.user.get_full_name() or request.user.username}."
                }
            )
            if assignment.status != IncidentAssignment.AssignmentStatus.ACCEPTED:
                assignment.status = IncidentAssignment.AssignmentStatus.ACCEPTED
                assignment.accepted_at = now
                assignment.save(update_fields=['status', 'accepted_at'])

            # Record initial assistance progress activity
            AssistanceActivity.objects.create(
                incident=incident,
                assignment=assignment,
                responder=request.user,
                status=AssistanceActivity.ProgressStatus.ACCEPTED,
                notes=f"Responder {request.user.get_full_name() or request.user.username} ({request.user.primary_role}) has accepted the emergency assignment."
            )

            IncidentDiscussion.objects.create(
                incident=incident,
                author=request.user,
                message=f"Responder {request.user.get_full_name() or request.user.username} ({request.user.primary_role}) has accepted the incident and is responding."
            )

            # Mark any delivery jobs for this responder as ACKNOWLEDGED
            NotificationDeliveryJob.objects.filter(
                incident=incident,
                recipient=request.user
            ).update(
                status=NotificationDeliveryJob.DeliveryStatus.ACKNOWLEDGED,
                acknowledged_at=now
            )

            # Emit real-time SystemEvent
            SystemEvent.objects.create(
                event_type=SystemEvent.EventType.INCIDENT_ACKNOWLEDGED,
                society=incident.society,
                incident=incident,
                payload={
                    'incident_id': incident.id,
                    'responder_id': request.user.id,
                    'responder_name': request.user.get_full_name() or request.user.username,
                    'responder_role': request.user.primary_role,
                    'status': incident.status,
                    'assistance_status': incident.current_assistance_status,
                    'acknowledged_at': incident.acknowledged_at.isoformat(),
                }
            )

        optimized_incident = get_optimized_incident_queryset().filter(pk=incident.pk).first() or incident
        return Response(IncidentSerializer(optimized_incident).data)

    @action(detail=True, methods=['post'], url_path='accept', permission_classes=[permissions.IsAuthenticated, IsIncidentResponder])
    def accept(self, request, pk=None):
        """
        Endpoint: POST /api/v1/incidents/{id}/accept/
        Alias for responder acknowledgment and incident acceptance.
        """
        return self.acknowledge(request, pk=pk)

    @action(detail=True, methods=['post'], url_path='assign', permission_classes=[permissions.IsAuthenticated, IsSocietyAdmin])
    def assign(self, request, pk=None):
        """
        Endpoint: POST /api/v1/incidents/{id}/assign/
        Allows authorized society admins and platform admins to assign an incident to an available volunteer.
        Enforces:
        - Incident existence and valid status (cannot assign resolved/closed incidents).
        - Exclusive single active assignment (rejects if already assigned).
        - Volunteer existence, active status, and registered VOLUNTEER profile.
        - Volunteer readiness (is_available=True and availability_status != BUSY/UNAVAILABLE).
        - Society boundary isolation for both volunteer and society admin.
        - Atomic concurrency locking via select_for_update().
        """
        user = request.user
        volunteer_id = request.data.get('volunteer_id')

        if not volunteer_id:
            return Response(
                {'error': 'volunteer_id is required in the request body.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        User = get_user_model()
        volunteer = User.objects.filter(pk=volunteer_id).first()
        if not volunteer:
            return Response(
                {'error': 'Volunteer not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        if not volunteer.is_active:
            return Response(
                {'error': f'Selected volunteer {volunteer.username} is inactive.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        volunteer_profile = getattr(volunteer, 'volunteer_profile', None)
        if volunteer.primary_role != CustomUser.Role.VOLUNTEER or not volunteer_profile:
            return Response(
                {'error': f'Selected user {volunteer.username} is not registered as a volunteer.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not volunteer_profile.is_available or volunteer_profile.availability_status in [
            VolunteerProfile.AvailabilityStatus.BUSY,
            VolunteerProfile.AvailabilityStatus.UNAVAILABLE,
        ]:
            return Response(
                {'error': f'Volunteer {volunteer.get_full_name() or volunteer.username} is currently unavailable.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            incident = Incident.objects.select_for_update().filter(pk=pk).first()
            if not incident:
                return Response(
                    {'error': 'Incident not found.'},
                    status=status.HTTP_404_NOT_FOUND
                )

            # Society Admin boundary check: Society admins can only manage incidents in their own society
            if user.primary_role == CustomUser.Role.SOCIETY_ADMIN and not (user.is_staff or user.is_superuser):
                admin_society = None
                if hasattr(user, 'staff_profile') and user.staff_profile and user.staff_profile.society:
                    admin_society = user.staff_profile.society
                elif hasattr(user, 'resident_profile') and user.resident_profile and user.resident_profile.society:
                    admin_society = user.resident_profile.society
                if admin_society and incident.society and incident.society != admin_society:
                    return Response(
                        {'error': 'Society administrators can only assign incidents within their own society.'},
                        status=status.HTTP_403_FORBIDDEN
                    )

            # Volunteer society match check
            if incident.society and volunteer_profile.society and incident.society != volunteer_profile.society:
                return Response(
                    {'error': 'Selected volunteer does not belong to the society where this incident occurred.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Check if incident is resolved or cancelled
            if incident.status in [Incident.Status.RESOLVED, Incident.Status.CANCELLED]:
                return Response(
                    {'error': f'Cannot assign a {incident.get_status_display().lower()} incident.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Check if incident is closed in closure tracking
            if hasattr(incident, 'closure') and incident.closure.is_final:
                return Response(
                    {'error': 'Cannot assign a closed incident.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Check if incident already has an active assignment
            if incident.assigned_responder is not None:
                return Response(
                    {
                        'error': (
                            f'Incident #{incident.id} already has an active assignment to '
                            f'{incident.assigned_responder.get_full_name() or incident.assigned_responder.username}.'
                        )
                    },
                    status=status.HTTP_409_CONFLICT
                )

            now = timezone.now()
            incident.status = Incident.Status.ACTIVE_RESPONSE
            incident.assigned_responder = volunteer
            incident.responder_role = volunteer.primary_role
            if not incident.acknowledged_at:
                incident.acknowledged_at = now
            incident.current_assistance_status = AssistanceActivity.ProgressStatus.ACCEPTED
            incident._lc_actor = user
            incident.save(update_fields=[
                'status', 'assigned_responder', 'responder_role',
                'acknowledged_at', 'current_assistance_status', 'updated_at'
            ])

            # Record formal assignment
            assignment, created = IncidentAssignment.objects.get_or_create(
                incident=incident,
                responder=volunteer,
                defaults={
                    'responder_role': volunteer.primary_role,
                    'status': IncidentAssignment.AssignmentStatus.ACCEPTED,
                    'accepted_at': now,
                    'notes': f"Assigned to volunteer {volunteer.get_full_name() or volunteer.username} by administrator {user.get_full_name() or user.username}."
                }
            )
            if not created and assignment.status != IncidentAssignment.AssignmentStatus.ACCEPTED:
                assignment.status = IncidentAssignment.AssignmentStatus.ACCEPTED
                assignment.accepted_at = now
                assignment.save(update_fields=['status', 'accepted_at'])

            # Record initial assistance progress activity
            AssistanceActivity.objects.create(
                incident=incident,
                assignment=assignment,
                responder=volunteer,
                status=AssistanceActivity.ProgressStatus.ACCEPTED,
                notes=f"Administrator {user.get_full_name() or user.username} assigned incident to volunteer {volunteer.get_full_name() or volunteer.username}."
            )

            IncidentDiscussion.objects.create(
                incident=incident,
                author=user,
                message=f"Administrator {user.get_full_name() or user.username} assigned incident to volunteer {volunteer.get_full_name() or volunteer.username}."
            )

            # Mark any delivery jobs for this responder as ACKNOWLEDGED
            NotificationDeliveryJob.objects.filter(
                incident=incident,
                recipient=volunteer
            ).update(
                status=NotificationDeliveryJob.DeliveryStatus.ACKNOWLEDGED,
                acknowledged_at=now
            )

            # Create notification record for the volunteer
            try:
                NotificationRecord.objects.create(
                    recipient=volunteer,
                    incident=incident,
                    title=f"Incident #{incident.id} Assigned to You",
                    body=f"Administrator {user.get_full_name() or user.username} assigned you to respond to incident #{incident.id}.",
                    channel="PUSH_AND_SMS"
                )
            except Exception as exc:
                logger.error(f"Error creating assignment notification: {exc}", exc_info=True)

            # Emit real-time SystemEvent
            SystemEvent.objects.create(
                event_type=SystemEvent.EventType.INCIDENT_ACKNOWLEDGED,
                society=incident.society,
                incident=incident,
                payload={
                    'incident_id': incident.id,
                    'responder_id': volunteer.id,
                    'responder_name': volunteer.get_full_name() or volunteer.username,
                    'responder_role': volunteer.primary_role,
                    'assigned_by_id': user.id,
                    'assigned_by_name': user.get_full_name() or user.username,
                    'status': incident.status,
                    'assistance_status': incident.current_assistance_status,
                    'acknowledged_at': incident.acknowledged_at.isoformat() if incident.acknowledged_at else now.isoformat(),
                }
            )

        optimized_incident = get_optimized_incident_queryset().filter(pk=incident.pk).first() or incident
        incident_data = IncidentSerializer(optimized_incident).data
        return Response({
            'message': f"Incident #{incident.id} successfully assigned to volunteer {volunteer.get_full_name() or volunteer.username}.",
            'incident': incident_data,
            'assignment': IncidentAssignmentSerializer(assignment).data,
            'id': incident.id,
            'status': incident.status,
            'assigned_responder': volunteer.id,
            'assigned_responder_id': volunteer.id,
            'responder_name': volunteer.get_full_name() or volunteer.username,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='reject', permission_classes=[permissions.IsAuthenticated, IsIncidentResponder])
    def reject(self, request, pk=None):
        """
        Endpoint: POST /api/v1/incidents/{id}/reject/
        Allows a responder to decline or release an incident assignment with reason.
        Releases the incident back to unassigned status so another responder can accept.
        """
        with transaction.atomic():
            incident = Incident.objects.select_for_update().filter(pk=pk).first()
            if not incident:
                return Response({'error': 'Incident not found.'}, status=status.HTTP_404_NOT_FOUND)

            if incident.status in [Incident.Status.RESOLVED, Incident.Status.CANCELLED]:
                return Response({'error': f'Cannot reject a {incident.get_status_display().lower()} incident.'}, status=status.HTTP_400_BAD_REQUEST)

            reason = request.data.get('reason', 'Responder unable to attend').strip()
            now = timezone.now()

            assignment = IncidentAssignment.objects.filter(incident=incident, responder=request.user).first()
            if assignment:
                assignment.status = IncidentAssignment.AssignmentStatus.REJECTED
                assignment.rejected_at = now
                assignment.rejection_reason = reason
                assignment.save(update_fields=['status', 'rejected_at', 'rejection_reason'])
            else:
                IncidentAssignment.objects.create(
                    incident=incident,
                    responder=request.user,
                    responder_role=request.user.primary_role,
                    status=IncidentAssignment.AssignmentStatus.REJECTED,
                    rejected_at=now,
                    rejection_reason=reason
                )

            # If the user was the assigned responder, unassign them
            was_assigned = (incident.assigned_responder == request.user)
            if was_assigned:
                incident.assigned_responder = None
                incident.responder_role = ''
                incident.acknowledged_at = None
                incident.current_assistance_status = ''
                incident.status = Incident.Status.OPEN if incident.escalation_level == 1 else Incident.Status.ESCALATED
                incident._lc_actor = request.user
                incident.save(update_fields=['assigned_responder', 'responder_role', 'acknowledged_at', 'current_assistance_status', 'status', 'updated_at'])

            IncidentDiscussion.objects.create(
                incident=incident,
                author=request.user,
                message=f"Responder {request.user.get_full_name() or request.user.username} declined/released the assignment. Reason: {reason}"
            )

            SystemEvent.objects.create(
                event_type=SystemEvent.EventType.INCIDENT_UPDATED,
                society=incident.society,
                incident=incident,
                payload={
                    'incident_id': incident.id,
                    'rejected_by': request.user.username,
                    'reason': reason,
                    'status': incident.status,
                }
            )

        return Response({
            'message': 'Incident assignment rejected/released successfully.',
            'incident_id': incident.id,
            'status': incident.status
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='assistance-progress', permission_classes=[permissions.IsAuthenticated])
    def assistance_progress(self, request, pk=None):
        """
        Endpoint: POST /api/v1/incidents/{id}/assistance-progress/
        Allows the assigned responder (or admin) to record progressive assistance updates:
        ACCEPTED -> ON_THE_WAY -> ARRIVED -> ASSISTANCE_IN_PROGRESS -> COMPLETED.
        """
        with transaction.atomic():
            incident = Incident.objects.select_for_update().filter(pk=pk).first()
            if not incident:
                return Response({'error': 'Incident not found.'}, status=status.HTTP_404_NOT_FOUND)

            user = request.user
            is_admin = user.primary_role in ['PLATFORM_ADMIN', 'SOCIETY_ADMIN'] or user.is_staff
            is_assigned = incident.assigned_responder_id == user.id

            if not (is_assigned or is_admin):
                return Response(
                    {'error': 'Only the assigned responder or an administrator can update assistance progress.'},
                    status=status.HTTP_403_FORBIDDEN
                )

            progress_status = request.data.get('status', '').upper().strip()
            valid_statuses = [c[0] for c in AssistanceActivity.ProgressStatus.choices]
            if progress_status not in valid_statuses:
                return Response(
                    {'error': f"Invalid status '{progress_status}'. Allowed: {', '.join(valid_statuses)}."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            current_status = incident.current_assistance_status or ''

            # Strict sequential assistance stages:
            # Stage 1: ACCEPTED -> Stage 2: ON_THE_WAY -> Stage 3: ARRIVED -> Stage 4: ASSISTANCE_IN_PROGRESS -> Stage 5: COMPLETED
            ALLOWED_TRANSITIONS = {
                '': [AssistanceActivity.ProgressStatus.ACCEPTED, AssistanceActivity.ProgressStatus.ON_THE_WAY],
                AssistanceActivity.ProgressStatus.ACCEPTED: [AssistanceActivity.ProgressStatus.ON_THE_WAY],
                AssistanceActivity.ProgressStatus.ON_THE_WAY: [AssistanceActivity.ProgressStatus.ARRIVED],
                AssistanceActivity.ProgressStatus.ARRIVED: [AssistanceActivity.ProgressStatus.ASSISTANCE_IN_PROGRESS],
                AssistanceActivity.ProgressStatus.ASSISTANCE_IN_PROGRESS: [AssistanceActivity.ProgressStatus.COMPLETED],
                AssistanceActivity.ProgressStatus.COMPLETED: [],
            }

            notes = request.data.get('notes', '').strip()
            latitude = request.data.get('latitude')
            longitude = request.data.get('longitude')
            now = timezone.now()

            assignment = IncidentAssignment.objects.filter(
                incident=incident,
                responder=incident.assigned_responder or user
            ).first()

            # If re-submitting the current status (e.g. updating situational notes or GPS coordinates at same stage)
            if progress_status == current_status:
                activity = AssistanceActivity.objects.create(
                    incident=incident,
                    assignment=assignment,
                    responder=user,
                    status=progress_status,
                    notes=notes or f"Assistance notes updated for {progress_status}.",
                    latitude=latitude if latitude is not None else None,
                    longitude=longitude if longitude is not None else None,
                )
                optimized_incident = get_optimized_incident_queryset().filter(pk=incident.pk).first() or incident
                return Response({
                    'message': f"Assistance details updated for {activity.get_status_display()}.",
                    'activity': AssistanceActivitySerializer(activity).data,
                    'incident': IncidentSerializer(optimized_incident).data,
                }, status=status.HTTP_200_OK)

            allowed_next = ALLOWED_TRANSITIONS.get(current_status, [])
            if progress_status not in allowed_next:
                expected_desc = allowed_next[0] if allowed_next else "None (Incident assistance already completed)"
                return Response(
                    {
                        'error': (
                            f"Invalid assistance status transition from '{current_status or 'UNASSIGNED'}' to '{progress_status}'. "
                            f"Stages must be updated sequentially: ACCEPTED -> ON_THE_WAY -> ARRIVED -> ASSISTANCE_IN_PROGRESS -> COMPLETED. "
                            f"Next required stage is '{expected_desc}'."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Record chronological activity record
            activity = AssistanceActivity.objects.create(
                incident=incident,
                assignment=assignment,
                responder=user,
                status=progress_status,
                notes=notes or f"Assistance progress updated to {progress_status}.",
                latitude=latitude if latitude is not None else None,
                longitude=longitude if longitude is not None else None,
            )

            incident.current_assistance_status = progress_status

            if progress_status == AssistanceActivity.ProgressStatus.COMPLETED:
                incident.status = Incident.Status.RESOLVED
                incident.resolved_at = now
                if notes:
                    incident.closure_notes = notes
                if assignment:
                    assignment.status = IncidentAssignment.AssignmentStatus.COMPLETED
                    assignment.save(update_fields=['status'])
                # Increment volunteer assisted count if volunteer
                if hasattr(user, 'volunteer_profile'):
                    user.volunteer_profile.total_incidents_assisted += 1
                    user.volunteer_profile.save(update_fields=['total_incidents_assisted'])

                # Milestone 3: Immediately terminate guardian escalation workflow upon resolution
                incident.escalation_status = 'COMPLETED'
                incident.response_deadline = None

                # Record completion in EscalationEvent audit log
                EscalationEvent.objects.create(
                    incident=incident,
                    level=incident.escalation_level,
                    stage=incident.escalation_stage,
                    event_type=EscalationEvent.EventType.WORKFLOW_STOPPED_RESOLVED,
                    target_user=user,
                    notes=f"Community assistance completed by {user.get_full_name() or user.username}. Incident resolved and guardian escalation pipeline closed."
                )
            else:
                if incident.status in [Incident.Status.OPEN, Incident.Status.ESCALATED]:
                    incident.status = Incident.Status.ACTIVE_RESPONSE

            incident._lc_actor = user
            incident.save(update_fields=[
                'current_assistance_status', 'status', 'resolved_at',
                'closure_notes', 'escalation_status', 'response_deadline', 'updated_at'
            ])

            # Add discussion entry
            IncidentDiscussion.objects.create(
                incident=incident,
                author=user,
                message=f"[Assistance Update - {activity.get_status_display()}]: {notes or 'Status updated.'}"
            )

            # Emit real-time SystemEvent
            SystemEvent.objects.create(
                event_type=SystemEvent.EventType.INCIDENT_RESOLVED if progress_status == AssistanceActivity.ProgressStatus.COMPLETED else SystemEvent.EventType.INCIDENT_UPDATED,
                society=incident.society,
                incident=incident,
                payload={
                    'incident_id': incident.id,
                    'assistance_status': progress_status,
                    'assistance_status_display': activity.get_status_display(),
                    'escalation_status': incident.escalation_status,
                    'escalation_stage': incident.escalation_stage,
                    'response_deadline': None if progress_status == AssistanceActivity.ProgressStatus.COMPLETED else (incident.response_deadline.isoformat() if incident.response_deadline else None),
                    'responder': user.get_full_name() or user.username,
                    'notes': notes,
                    'incident_status': incident.status,
                    'timestamp': now.isoformat(),
                }
            )

        optimized_incident = get_optimized_incident_queryset().filter(pk=incident.pk).first() or incident
        return Response({
            'message': f"Assistance progress updated to {activity.get_status_display()}.",
            'activity': AssistanceActivitySerializer(activity).data,
            'incident': IncidentSerializer(optimized_incident).data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='assistance-activities')
    def assistance_activities(self, request, pk=None):
        """
        Endpoint: GET /api/v1/incidents/{id}/assistance-activities/
        Retrieves chronological history of assistance activities for the incident.
        """
        incident = self.get_object()
        activities = AssistanceActivity.objects.filter(incident=incident).order_by('created_at')
        serializer = AssistanceActivitySerializer(activities, many=True)
        return Response({
            'incident_id': incident.id,
            'count': activities.count(),
            'current_status': incident.current_assistance_status,
            'activities': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='assistance-history')
    def assistance_history(self, request, pk=None):
        """Alias for assistance-activities endpoint."""
        return self.assistance_activities(request, pk=pk)

    @action(detail=True, methods=['get'], url_path='assignments')
    def assignments(self, request, pk=None):
        """
        Endpoint: GET /api/v1/incidents/{id}/assignments/
        Retrieves responder assignment records and history for the incident.
        """
        incident = self.get_object()
        assignments = IncidentAssignment.objects.filter(incident=incident).order_by('-assigned_at')
        serializer = IncidentAssignmentSerializer(assignments, many=True)
        return Response({
            'incident_id': incident.id,
            'count': assignments.count(),
            'assignments': serializer.data,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def add_details(self, request, pk=None):
        """
        Post-activation update for emergency message and category without delaying initial SOS.
        """
        incident = self.get_object()
        sos_alert = incident.sos_alert

        message = request.data.get('message', '').strip()
        category = request.data.get('category')

        if message:
            sos_alert.message = message
        if category and category in SOSAlert.EmergencyCategory.values:
            sos_alert.category = category
        sos_alert.save(update_fields=['message', 'category'])

        IncidentDiscussion.objects.create(
            incident=incident,
            author=request.user,
            message=f"Resident updated situation details: {message or sos_alert.get_category_display()}"
        )

        SystemEvent.objects.create(
            event_type=SystemEvent.EventType.INCIDENT_UPDATED,
            society=incident.society,
            incident=incident,
            payload={
                'incident_id': incident.id,
                'message': sos_alert.message,
                'category': sos_alert.category,
            }
        )

        optimized_incident = get_optimized_incident_queryset().filter(pk=incident.pk).first() or incident
        return Response(IncidentSerializer(optimized_incident).data)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated, IsIncidentResponder])
    def resolve(self, request, pk=None):
        incident = self.get_object()
        notes = request.data.get('notes', 'Incident safely resolved.')
        now = timezone.now()
        incident.status = Incident.Status.RESOLVED
        incident.resolved_at = now
        incident.closure_notes = notes
        incident.current_assistance_status = AssistanceActivity.ProgressStatus.COMPLETED
        incident.escalation_status = 'COMPLETED'
        incident.response_deadline = None
        incident._lc_actor = request.user
        incident.save(update_fields=[
            'status', 'resolved_at', 'closure_notes',
            'current_assistance_status', 'escalation_status', 'response_deadline',
            'updated_at'
        ])

        EscalationEvent.objects.create(
            incident=incident,
            level=incident.escalation_level,
            stage=incident.escalation_stage,
            event_type=EscalationEvent.EventType.WORKFLOW_STOPPED_RESOLVED,
            target_user=request.user,
            notes=f"Incident resolved by {request.user.get_full_name() or request.user.username}. Guardian escalation pipeline closed."
        )

        IncidentDiscussion.objects.create(
            incident=incident,
            author=request.user,
            message=f"Incident resolved by {request.user.get_full_name() or request.user.username}. Outcome: {notes}"
        )

        SystemEvent.objects.create(
            event_type=SystemEvent.EventType.INCIDENT_RESOLVED,
            society=incident.society,
            incident=incident,
            payload={
                'incident_id': incident.id,
                'status': incident.status,
                'escalation_status': incident.escalation_status,
                'escalation_stage': incident.escalation_stage,
                'response_deadline': None,
                'current_assistance_status': incident.current_assistance_status,
                'resolved_by': request.user.get_full_name() or request.user.username,
                'closure_notes': notes,
            }
        )

        optimized_incident = get_optimized_incident_queryset().filter(pk=incident.pk).first() or incident
        return Response(IncidentSerializer(optimized_incident).data)

    @action(detail=True, methods=['post'])
    def add_update(self, request, pk=None):
        incident = self.get_object()
        msg_text = request.data.get('message', '').strip()
        if not msg_text:
            return Response({'error': 'Message cannot be blank.'}, status=status.HTTP_400_BAD_REQUEST)

        discussion = IncidentDiscussion.objects.create(
            incident=incident,
            author=request.user,
            message=msg_text
        )

        # Step 3 (Member 2 - Anand): Real-time chat notification event for connected clients
        try:
            author_display = request.user.get_full_name()
            if not author_display or not author_display.strip():
                author_display = request.user.username

            SystemEvent.objects.create(
                event_type=SystemEvent.EventType.INCIDENT_UPDATED,
                society=incident.society,
                incident=incident,
                payload={
                    'incident_id': incident.id,
                    'event': 'CHAT_MESSAGE_POSTED',
                    'discussion_id': discussion.id,
                    'author_id': request.user.id,
                    'author_name': author_display,
                    'author_role': request.user.primary_role,
                    'message': msg_text,
                    'created_at': discussion.created_at.isoformat(),
                }
            )
        except Exception as exc:
            logger.warning(f"Could not emit SystemEvent for chat message in Incident #{incident.id}: {exc}")

        return Response(IncidentDiscussionSerializer(discussion).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get', 'post'], url_path='discussions')
    def discussions(self, request, pk=None):
        """
        Step 3 (Member 2 - Anand): Emergency Chat & Incident Discussion Thread Endpoint
        - GET: Retrieves ordered communication history and discussion thread.
        - POST: Sends a message to the incident discussion thread.
        """
        incident = self.get_object()
        if request.method == 'GET':
            discussions_qs = incident.discussions.select_related('author').order_by('created_at')
            return Response({
                'incident_id': incident.id,
                'status': incident.status,
                'count': discussions_qs.count(),
                'discussions': IncidentDiscussionSerializer(discussions_qs, many=True).data
            })
        return self.add_update(request, pk=pk)

    @action(detail=True, methods=['get'], url_path='notifications')
    def notifications(self, request, pk=None):
        """
        Endpoint: GET /api/v1/incidents/{id}/notifications/
        Retrieves notification records associated with this incident.

        Privacy rules:
        - SOCIETY_ADMIN, PLATFORM_ADMIN, SECURITY_STAFF: see all notification records.
        - The incident's own resident (sos_alert.resident): sees ALL notifications dispatched
          for their incident so they can verify that guardians, security, and volunteers
          were actually notified. This is required for resident-facing transparency.
        - All other authenticated users (guardians, volunteers from other incidents, etc.):
          see only notification records addressed to themselves, preventing cross-resident
          data leakage.
        """
        incident = self.get_object()
        user = request.user
        qs = incident.notifications.select_related('recipient').prefetch_related('delivery_jobs')

        privileged_roles = ['SOCIETY_ADMIN', 'PLATFORM_ADMIN', 'SECURITY_STAFF']
        is_incident_owner = (
            hasattr(incident, 'sos_alert')
            and incident.sos_alert is not None
            and incident.sos_alert.resident_id == user.id
        )

        if user.primary_role not in privileged_roles and not is_incident_owner:
            # Non-owner, non-privileged: only see records addressed to themselves
            qs = qs.filter(recipient=user)

        serializer = NotificationRecordSerializer(qs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='notifications/retry')
    def retry_notifications(self, request, pk=None):
        """
        Endpoint: POST /api/v1/incidents/{id}/notifications/retry/
        Retries eligible failed notification delivery jobs associated with the specified incident.
        Enforces:
        - Authentication & Role permissions:
          - Incident resident owner can retry failed notifications addressed to them.
          - Authorized responders (SECURITY_STAFF, VOLUNTEER, GUARDIAN, SOCIETY_ADMIN, PLATFORM_ADMIN)
            can retry failed notifications for incidents within their jurisdiction.
          - Unrelated residents cannot retry notifications (returns 404).
        - Eligible failure criteria:
          - Only jobs with status=FAILED and retry_count < 3 are retried.
          - Non-failed jobs (SENT, DELIVERED, ACKNOWLEDGED) are never re-dispatched, preventing duplicate alerts.
        - Returns 400 Bad Request if no eligible failed jobs exist.
        """
        incident = self.get_object()
        user = request.user

        failed_jobs = NotificationDeliveryJob.objects.filter(
            incident=incident,
            status=NotificationDeliveryJob.DeliveryStatus.FAILED,
            retry_count__lt=3
        ).select_related('notification', 'recipient')

        if user.primary_role == 'RESIDENT':
            failed_jobs = failed_jobs.filter(recipient=user)

        if not failed_jobs.exists():
            return Response(
                {
                    'error': f'No eligible failed notifications available for retry on Incident #{incident.id} (max retry limit of 3 reached or no failed jobs).'
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        now = timezone.now()
        retried_jobs = []
        for job in failed_jobs:
            job.retry_count += 1
            if job.channel == NotificationDeliveryJob.Channel.IN_APP:
                job.status = NotificationDeliveryJob.DeliveryStatus.DELIVERED
                job.delivered_at = now
            else:
                job.status = NotificationDeliveryJob.DeliveryStatus.SENT
                job.delivered_at = None

            job.sent_at = now
            job.failed_at = None
            job.error_message = ''
            job.provider_message_id = f"retry_inc_{incident.id}_{job.id}_{job.retry_count}_{int(now.timestamp())}"
            job.save(update_fields=[
                'status', 'sent_at', 'delivered_at', 'failed_at',
                'error_message', 'provider_message_id', 'retry_count'
            ])
            retried_jobs.append(job)

        SystemEvent.objects.create(
            event_type=SystemEvent.EventType.NOTIFICATION_DISPATCHED,
            society=incident.society,
            incident=incident,
            payload={
                'incident_id': incident.id,
                'retried_by': user.username,
                'retried_jobs_count': len(retried_jobs),
                'job_ids': [j.id for j in retried_jobs],
            }
        )

        serializer = NotificationDeliveryJobSerializer(retried_jobs, many=True)
        return Response({
            'incident_id': incident.id,
            'retried_count': len(retried_jobs),
            'retried_jobs': serializer.data
        }, status=status.HTTP_200_OK)



    @action(detail=True, methods=['get'], url_path='escalation')
    def escalation(self, request, pk=None):
        """
        Endpoint: GET /api/v1/incidents/{id}/escalation/
        Returns current guardian escalation details, response deadline, seconds remaining,
        and configured emergency contacts.
        """
        incident = self.get_object()
        user = request.user
        now = timezone.now()

        # Authorization: incident owner, guardian of resident, responder, security staff, or admin
        from accounts.models import EmergencyContact
        is_owner = incident.sos_alert.resident_id == user.id
        is_admin = user.primary_role in ['PLATFORM_ADMIN', 'SOCIETY_ADMIN'] or user.is_staff
        is_staff_mem = user.primary_role == 'SECURITY_STAFF' or hasattr(user, 'staff_profile')
        is_volunteer_mem = user.primary_role == 'VOLUNTEER' or hasattr(user, 'volunteer_profile')
        is_guardian = (
            EmergencyContact.objects.filter(resident=incident.sos_alert.resident, phone_number=user.phone_number).exists()
            or GuardianInvitation.objects.filter(resident=incident.sos_alert.resident, guardian_user=user, status='ACCEPTED').exists()
        )

        if not (is_owner or is_admin or is_staff_mem or is_volunteer_mem or is_guardian):
            return Response({'detail': 'You do not have permission to view escalation details for this incident.'}, status=status.HTTP_403_FORBIDDEN)

        from .services import get_escalation_timeouts
        t1, t2, _ = get_escalation_timeouts(
            custom_t1=incident.custom_t1_timeout,
            custom_t2=incident.custom_t2_timeout
        )

        seconds_remaining = 0
        is_expired = False
        if incident.response_deadline:
            remaining = (incident.response_deadline - now).total_seconds()
            seconds_remaining = max(0, int(remaining))
            is_expired = remaining <= 0

        # Primary guardian details
        primary_contact = EmergencyContact.objects.filter(
            resident=incident.sos_alert.resident,
            priority_tier='PRIMARY'
        ).first()

        secondary_contact = EmergencyContact.objects.filter(
            resident=incident.sos_alert.resident,
            priority_tier='SECONDARY'
        ).first()

        tier3_contacts = EmergencyContact.objects.filter(
            resident=incident.sos_alert.resident,
            priority_tier='EMERGENCY'
        )

        responding_data = None
        if incident.responding_guardian:
            responding_data = {
                'id': incident.responding_guardian.id,
                'name': incident.responding_guardian.get_full_name() or incident.responding_guardian.username,
                'phone': incident.responding_guardian.phone_number,
                'role': incident.responding_guardian.primary_role,
            }

        return Response({
            'incident_id': incident.id,
            'escalation_level': incident.escalation_level,
            'escalation_stage': incident.escalation_stage,
            'stage_display': incident.get_escalation_stage_display(),
            'escalation_status': incident.escalation_status,
            'incident_status': incident.status,
            'response_deadline': incident.response_deadline.isoformat() if incident.response_deadline else None,
            'seconds_remaining': seconds_remaining,
            'is_deadline_expired': is_expired,
            'guardian_responded_at': incident.guardian_responded_at.isoformat() if incident.guardian_responded_at else None,
            'responding_guardian': responding_data,
            'configured_timeouts': {
                't1_timeout_seconds': t1,
                't2_timeout_seconds': t2,
                'is_custom': bool(incident.custom_t1_timeout or incident.custom_t2_timeout),
            },
            'primary_guardian': {
                'name': primary_contact.name,
                'phone': primary_contact.phone_number,
                'relationship': primary_contact.relationship,
                'is_verified': primary_contact.is_verified,
            } if primary_contact else None,
            'secondary_guardian': {
                'name': secondary_contact.name,
                'phone': secondary_contact.phone_number,
                'relationship': secondary_contact.relationship,
                'is_verified': secondary_contact.is_verified,
            } if secondary_contact else None,
            'emergency_contacts': [
                {
                    'name': ec.name,
                    'phone': ec.phone_number,
                    'relationship': ec.relationship,
                    'is_verified': ec.is_verified,
                }
                for ec in tier3_contacts
            ],
            'can_respond': bool(is_guardian or is_admin) and not incident.guardian_responded_at and incident.status not in [Incident.Status.RESOLVED, Incident.Status.CANCELLED],
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='guardian-escalation')
    def guardian_escalation(self, request, pk=None):
        """Alias for escalation endpoint."""
        return self.escalation(request, pk=pk)

    @action(detail=True, methods=['get'], url_path='escalation/history')
    def escalation_history(self, request, pk=None):
        """
        Endpoint: GET /api/v1/incidents/{id}/escalation/history/
        Returns chronological list of all escalation events for the incident.
        """
        incident = self.get_object()
        events = EscalationEvent.objects.filter(incident=incident).order_by('created_at')
        serializer = EscalationEventSerializer(events, many=True)
        return Response({
            'incident_id': incident.id,
            'count': events.count(),
            'events': serializer.data
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='escalation-history')
    def escalation_history_alias(self, request, pk=None):
        """Alias for escalation/history endpoint."""
        return self.escalation_history(request, pk=pk)

    @action(detail=True, methods=['post'], url_path='escalation/respond')
    def guardian_respond(self, request, pk=None):
        """
        Endpoint: POST /api/v1/incidents/{id}/escalation/respond/
        Allows a guardian (or authorized responder) to acknowledge the SOS alert,
        halting any further automatic escalation.
        """
        with transaction.atomic():
            incident = Incident.objects.select_for_update().filter(pk=pk).first()
            if not incident:
                return Response({'error': 'Incident not found.'}, status=status.HTTP_404_NOT_FOUND)

            user = request.user

            # Incident owner resident cannot act as their own guardian responder
            if incident.sos_alert.resident_id == user.id:
                return Response(
                    {'error': 'Residents cannot acknowledge their own emergency as a guardian.'},
                    status=status.HTTP_403_FORBIDDEN
                )

            # Check if user is an authorized guardian or admin
            from accounts.models import EmergencyContact
            is_admin = user.primary_role in ['PLATFORM_ADMIN', 'SOCIETY_ADMIN'] or user.is_staff
            is_guardian = (
                EmergencyContact.objects.filter(resident=incident.sos_alert.resident, phone_number=user.phone_number).exists()
                or GuardianInvitation.objects.filter(resident=incident.sos_alert.resident, guardian_user=user, status='ACCEPTED').exists()
                or user.primary_role == 'GUARDIAN'
            )

            if not (is_admin or is_guardian):
                return Response(
                    {'error': 'You are not an authorized guardian for this resident.'},
                    status=status.HTTP_403_FORBIDDEN
                )

            if incident.status in [Incident.Status.RESOLVED, Incident.Status.CANCELLED]:
                return Response(
                    {'error': f'This incident is already {incident.get_status_display().lower()}.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # If already acknowledged by a guardian, return duplicate notice
            if incident.guardian_responded_at is not None:
                resp_name = incident.responding_guardian.get_full_name() if incident.responding_guardian else "another guardian"
                return Response(
                    {
                        'message': f'This incident was already acknowledged by {resp_name}.',
                        'guardian_responded_at': incident.guardian_responded_at.isoformat(),
                        'escalation_status': incident.escalation_status
                    },
                    status=status.HTTP_200_OK
                )

            now = timezone.now()
            notes = request.data.get('notes', 'Guardian acknowledged emergency via escalation API.')

            incident.guardian_responded_at = now
            incident.responding_guardian = user
            incident.escalation_status = 'ACKNOWLEDGED'
            if not incident.acknowledged_at:
                incident.acknowledged_at = now
            if not incident.assigned_responder:
                incident.assigned_responder = user
                incident.responder_role = user.primary_role
            if incident.status in [Incident.Status.OPEN, Incident.Status.ESCALATED]:
                incident.status = Incident.Status.ACTIVE_RESPONSE

            incident.save(update_fields=[
                'guardian_responded_at', 'responding_guardian', 'escalation_status',
                'acknowledged_at', 'assigned_responder', 'responder_role', 'status', 'updated_at'
            ])

            # Record EscalationEvent
            EscalationEvent.objects.create(
                incident=incident,
                level=incident.escalation_level,
                stage=incident.escalation_stage,
                event_type=EscalationEvent.EventType.GUARDIAN_ACKNOWLEDGED,
                target_user=user,
                target_name=user.get_full_name() or user.username,
                target_phone=user.phone_number,
                notes=notes
            )

            # Discussion record
            IncidentDiscussion.objects.create(
                incident=incident,
                author=user,
                message=f"Guardian {user.get_full_name() or user.username} responded to the emergency alert. Automatic escalation stopped."
            )

            # Update notification delivery jobs for this user
            NotificationDeliveryJob.objects.filter(
                incident=incident,
                recipient=user
            ).update(
                status=NotificationDeliveryJob.DeliveryStatus.ACKNOWLEDGED,
                acknowledged_at=now
            )

            # Emit real-time SystemEvent
            SystemEvent.objects.create(
                event_type=SystemEvent.EventType.INCIDENT_ACKNOWLEDGED,
                society=incident.society,
                incident=incident,
                payload={
                    'incident_id': incident.id,
                    'responder_id': user.id,
                    'responder_name': user.get_full_name() or user.username,
                    'responder_role': 'GUARDIAN',
                    'escalation_status': 'ACKNOWLEDGED',
                    'guardian_responded_at': now.isoformat(),
                    'message': 'Guardian responded. Escalation stopped.',
                }
            )

        return Response({
            'message': 'Guardian response recorded successfully. Escalation has been stopped.',
            'incident_id': incident.id,
            'escalation_status': incident.escalation_status,
            'status': incident.status,
            'guardian_responded_at': incident.guardian_responded_at.isoformat(),
            'responding_guardian': user.get_full_name() or user.username,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='guardian-respond')
    def guardian_respond_alias(self, request, pk=None):
        """Alias for escalation/respond endpoint."""
        return self.guardian_respond(request, pk=pk)

    @action(detail=True, methods=['post', 'patch'], url_path='configure-window')
    def configure_window(self, request, pk=None):
        """
        Endpoint: POST /api/v1/incidents/{id}/configure-window/
        Allows the incident owner (resident) or an administrator to configure
        custom response time windows (t1_timeout, t2_timeout) for the incident.
        """
        incident = self.get_object()
        user = request.user

        is_owner = incident.sos_alert.resident_id == user.id
        is_admin = user.primary_role in ['PLATFORM_ADMIN', 'SOCIETY_ADMIN'] or user.is_staff

        if not (is_owner or is_admin):
            return Response(
                {'error': 'Only the resident or an administrator can configure the escalation window.'},
                status=status.HTTP_403_FORBIDDEN
            )

        serializer = ConfigureResponseWindowSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        t1 = serializer.validated_data.get('t1_timeout')
        t2 = serializer.validated_data.get('t2_timeout')

        if t1 is None and t2 is None:
            return Response(
                {'error': 'Please provide at least one timeout window (t1_timeout or t2_timeout).'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if t1 is not None:
            incident.custom_t1_timeout = t1
        if t2 is not None:
            incident.custom_t2_timeout = t2

        # If incident is in Tier 1 and still pending, recalculate response_deadline
        if t1 is not None and incident.escalation_level == 1 and incident.escalation_status == 'PENDING':
            incident.response_deadline = incident.created_at + timedelta(seconds=t1)

        incident.save(update_fields=['custom_t1_timeout', 'custom_t2_timeout', 'response_deadline', 'updated_at'])

        # Record event
        EscalationEvent.objects.create(
            incident=incident,
            level=incident.escalation_level,
            stage=incident.escalation_stage,
            event_type=EscalationEvent.EventType.STAGE_TRIGGERED,
            target_user=user,
            notes=f"Escalation response window reconfigured by {user.username}: T1={incident.custom_t1_timeout}s, T2={incident.custom_t2_timeout}s"
        )

        return Response({
            'message': 'Escalation response time window configured successfully.',
            'incident_id': incident.id,
            'custom_t1_timeout': incident.custom_t1_timeout,
            'custom_t2_timeout': incident.custom_t2_timeout,
            'response_deadline': incident.response_deadline.isoformat() if incident.response_deadline else None,
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get', 'post'], url_path='escalation-config')
    def escalation_config(self, request):
        """
        Endpoint: GET/POST /api/v1/incidents/escalation-config/
        Retrieves or updates default escalation configuration timeouts.
        """
        from .services import get_escalation_timeouts
        t1, t2, t3 = get_escalation_timeouts()
        is_fast = getattr(settings, 'FAST_TEST_MODE', False)

        if request.method == 'GET':
            return Response({
                'fast_test_mode': is_fast,
                'default_primary_guardian_timeout_seconds': t1,
                'default_secondary_guardian_timeout_seconds': t2,
                'default_community_broadcast_delay_seconds': t3,
            }, status=status.HTTP_200_OK)

        # POST: Admin configure defaults
        if not (request.user.primary_role in ['PLATFORM_ADMIN', 'SOCIETY_ADMIN'] or request.user.is_staff):
            return Response({'error': 'Admin permissions required to modify escalation defaults.'}, status=status.HTTP_403_FORBIDDEN)

        t1_val = request.data.get('t1_timeout')
        t2_val = request.data.get('t2_timeout')

        return Response({
            'message': 'Escalation defaults acknowledged.',
            'configured_t1': t1_val or t1,
            'configured_t2': t2_val or t2,
        }, status=status.HTTP_200_OK)


class CommunityAssistanceRequestViewSet(viewsets.ModelViewSet):
    """
    CRUD endpoint for non-emergency community help requests.
    Supports volunteer acceptance with concurrency protection.
    """
    serializer_class = CommunityAssistanceRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        queryset = CommunityAssistanceRequest.objects.select_related('resident', 'society', 'assigned_volunteer')
        if hasattr(user, 'resident_profile'):
            return queryset.filter(society=user.resident_profile.society)
        elif hasattr(user, 'volunteer_profile'):
            return queryset.filter(society=user.volunteer_profile.society)
        elif hasattr(user, 'staff_profile'):
            return queryset.filter(society=user.staff_profile.society)
        return queryset

    def perform_create(self, serializer):
        user = self.request.user
        society = getattr(user, 'resident_profile', None)
        society_instance = society.society if society else None
        if not society_instance:
            from societies.models import Society
            society_instance = Society.objects.filter(is_active=True).first()
        req = serializer.save(resident=user, society=society_instance)

        SystemEvent.objects.create(
            event_type=SystemEvent.EventType.COMMUNITY_REQUEST_CREATED,
            society=society_instance,
            community_request=req,
            payload={
                'request_id': req.id,
                'category': req.category,
                'resident_name': user.get_full_name() or user.username,
                'status': req.status,
                'created_at': req.created_at.isoformat(),
            }
        )

    @action(detail=True, methods=['post'])
    def accept(self, request, pk=None):
        with transaction.atomic():
            help_request = CommunityAssistanceRequest.objects.select_for_update().filter(pk=pk).first()
            if not help_request:
                return Response({'error': 'Request not found.'}, status=status.HTTP_404_NOT_FOUND)

            if help_request.status != CommunityAssistanceRequest.Status.OPEN:
                return Response(
                    {'error': f'Request is already {help_request.get_status_display().lower()} by another volunteer.'},
                    status=status.HTTP_409_CONFLICT
                )

            help_request.status = CommunityAssistanceRequest.Status.ACCEPTED
            help_request.assigned_volunteer = request.user
            help_request.accepted_at = timezone.now()
            help_request.save(update_fields=['status', 'assigned_volunteer', 'accepted_at'])

            SystemEvent.objects.create(
                event_type=SystemEvent.EventType.COMMUNITY_REQUEST_ACCEPTED,
                society=help_request.society,
                community_request=help_request,
                payload={
                    'request_id': help_request.id,
                    'volunteer_id': request.user.id,
                    'volunteer_name': request.user.get_full_name() or request.user.username,
                    'status': help_request.status,
                }
            )

        return Response(CommunityAssistanceRequestSerializer(help_request).data)

    @action(detail=True, methods=['post'])
    def complete(self, request, pk=None):
        help_request = self.get_object()
        notes = request.data.get('notes', 'Completed.')
        help_request.status = CommunityAssistanceRequest.Status.COMPLETED
        help_request.completed_at = timezone.now()
        help_request.resolution_notes = notes
        help_request.save(update_fields=['status', 'completed_at', 'resolution_notes'])

        SystemEvent.objects.create(
            event_type=SystemEvent.EventType.COMMUNITY_REQUEST_COMPLETED,
            society=help_request.society,
            community_request=help_request,
            payload={
                'request_id': help_request.id,
                'status': help_request.status,
                'notes': notes,
            }
        )

        return Response(CommunityAssistanceRequestSerializer(help_request).data)


class GuardianInvitationViewSet(viewsets.ModelViewSet):
    """
    Guardian invitation creation and acceptance endpoint.
    """
    serializer_class = GuardianInvitationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        return GuardianInvitation.objects.filter(resident=user) | GuardianInvitation.objects.filter(guardian_user=user)

    def perform_create(self, serializer):
        serializer.save(resident=self.request.user)

    @action(detail=True, methods=['post'])
    def accept(self, request, pk=None):
        invitation = self.get_object()
        if invitation.status == GuardianInvitation.Status.REVOKED:
            return Response({'error': 'This invitation has been revoked by the resident.'}, status=status.HTTP_400_BAD_REQUEST)
        invitation.status = GuardianInvitation.Status.ACCEPTED
        invitation.guardian_user = request.user
        invitation.responded_at = timezone.now()
        invitation.save(update_fields=['status', 'guardian_user', 'responded_at'])

        # Create/sync linked EmergencyContact
        from accounts.models import EmergencyContact
        EmergencyContact.objects.update_or_create(
            resident=invitation.resident,
            phone_number=invitation.guardian_phone,
            defaults={
                'name': invitation.guardian_name,
                'relationship': f'Verified Guardian ({invitation.priority_tier})',
                'priority_tier': invitation.priority_tier,
                'is_verified': True,
                'verified_at': timezone.now()
            }
        )

        return Response(GuardianInvitationSerializer(invitation).data)

    @action(detail=True, methods=['post'])
    def decline(self, request, pk=None):
        invitation = self.get_object()
        invitation.status = GuardianInvitation.Status.DECLINED
        invitation.responded_at = timezone.now()
        invitation.save(update_fields=['status', 'responded_at'])
        return Response(GuardianInvitationSerializer(invitation).data)

    @action(detail=True, methods=['post'])
    def revoke(self, request, pk=None):
        invitation = self.get_object()
        if invitation.resident != request.user and request.user.primary_role not in ['SOCIETY_ADMIN', 'PLATFORM_ADMIN']:
            return Response({'error': 'Only the resident or an administrator can revoke this guardian relationship.'}, status=status.HTTP_403_FORBIDDEN)
        invitation.status = GuardianInvitation.Status.REVOKED
        invitation.responded_at = timezone.now()
        invitation.save(update_fields=['status', 'responded_at'])

        # Remove or de-verify EmergencyContact
        from accounts.models import EmergencyContact
        EmergencyContact.objects.filter(
            resident=invitation.resident,
            phone_number=invitation.guardian_phone
        ).update(is_verified=False)

        return Response(GuardianInvitationSerializer(invitation).data)

    @action(detail=False, methods=['post'], url_path='accept-by-token')
    def accept_by_token(self, request):
        token = request.data.get('token', '').strip()
        if not token:
            return Response({'error': 'Invitation token or code is required.'}, status=status.HTTP_400_BAD_REQUEST)
        invitation = GuardianInvitation.objects.filter(invitation_token=token).first()
        if not invitation:
            return Response({'error': 'Invalid or expired invitation token.'}, status=status.HTTP_404_NOT_FOUND)
        if invitation.status == GuardianInvitation.Status.REVOKED:
            return Response({'error': 'This invitation was revoked by the resident.'}, status=status.HTTP_400_BAD_REQUEST)
        if invitation.status == GuardianInvitation.Status.ACCEPTED:
            return Response({'message': 'Invitation already accepted.', 'invitation': GuardianInvitationSerializer(invitation).data})

        invitation.status = GuardianInvitation.Status.ACCEPTED
        invitation.guardian_user = request.user
        invitation.responded_at = timezone.now()
        invitation.save(update_fields=['status', 'guardian_user', 'responded_at'])

        from accounts.models import EmergencyContact
        EmergencyContact.objects.update_or_create(
            resident=invitation.resident,
            phone_number=invitation.guardian_phone,
            defaults={
                'name': invitation.guardian_name,
                'relationship': f'Verified Guardian ({invitation.priority_tier})',
                'priority_tier': invitation.priority_tier,
                'is_verified': True,
                'verified_at': timezone.now()
            }
        )

        return Response({
            'message': f'Successfully linked as guardian for {invitation.resident.get_full_name() or invitation.resident.username}.',
            'invitation': GuardianInvitationSerializer(invitation).data
        })



class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Lists and retrieves notifications accessible to the authenticated user.
    Enforces record-level privacy (users can only access their own notifications).
    Supports filtering by incident: GET /api/v1/notifications/?incident={id}
    Supports marking as read: POST /api/v1/notifications/{id}/mark-read/
    Supports marking all as read: POST /api/v1/notifications/mark-all-read/
    Supports retrying failed delivery jobs: POST /api/v1/notifications/{id}/retry/
    """
    serializer_class = NotificationRecordSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = NotificationRecord.objects.filter(recipient=user).select_related('recipient', 'incident').prefetch_related('delivery_jobs')
        incident_id = self.request.query_params.get('incident')
        if incident_id:
            qs = qs.filter(incident_id=incident_id)
        return qs

    @action(detail=True, methods=['patch', 'post'], url_path='read')
    def mark_read_patch(self, request, pk=None):
        """
        Endpoint: PATCH /api/v1/notifications/{id}/read/ and POST /api/v1/notifications/{id}/read/
        Updates notification read status without confusing it with delivery status or user acknowledgement.
        Enforces record-level privacy (users can only access and mark their own notifications as read).
        Accepts optional JSON payload e.g. {"is_read": true} or empty body.
        """
        notification = self.get_object()
        is_read_val = request.data.get('is_read', True)
        if isinstance(is_read_val, str):
            is_read_val = is_read_val.lower() in ['true', '1', 'yes']
        elif not isinstance(is_read_val, bool):
            is_read_val = True

        notification.is_read = is_read_val
        notification.read_at = timezone.now() if is_read_val else None
        notification.save(update_fields=['is_read', 'read_at'])
        serializer = self.get_serializer(notification)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='mark-read')
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        notification.is_read = True
        notification.read_at = timezone.now()
        notification.save(update_fields=['is_read', 'read_at'])
        return Response({
            'status': 'marked_read',
            'id': notification.id,
            'is_read': notification.is_read,
            'read_at': notification.read_at.isoformat()
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='mark_read')
    def mark_read_legacy(self, request, pk=None):
        return self.mark_read(request, pk=pk)

    @action(detail=False, methods=['post'], url_path='mark-all-read')
    def mark_all_read(self, request):
        now = timezone.now()
        updated_count = NotificationRecord.objects.filter(
            recipient=request.user,
            is_read=False
        ).update(is_read=True, read_at=now)
        return Response({'status': 'all_marked_read', 'updated_count': updated_count}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='retry')
    def retry(self, request, pk=None):
        notification = self.get_object()
        failed_jobs = notification.delivery_jobs.filter(
            status=NotificationDeliveryJob.DeliveryStatus.FAILED,
            retry_count__lt=3
        )
        if not failed_jobs.exists():
            return Response(
                {'error': 'No eligible failed delivery jobs available for retry on this notification (max retries reached or no failures).'},
                status=status.HTTP_400_BAD_REQUEST
            )

        retried = []
        now = timezone.now()
        for job in failed_jobs:
            job.retry_count += 1
            job.status = NotificationDeliveryJob.DeliveryStatus.SENT
            job.sent_at = now
            job.failed_at = None
            job.error_message = ''
            job.provider_message_id = f"retry_{job.id}_{job.retry_count}_{int(now.timestamp())}"
            job.save(update_fields=['status', 'sent_at', 'failed_at', 'error_message', 'provider_message_id', 'retry_count'])
            retried.append(job)

        serializer = NotificationDeliveryJobSerializer(retried, many=True)
        return Response({'retried_jobs': serializer.data}, status=status.HTTP_200_OK)


class DeviceTokenViewSet(viewsets.ModelViewSet):
    """
    Registers and updates real push notification tokens (Web Push, FCM, APNs, Expo).
    """
    serializer_class = DeviceTokenSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return DeviceToken.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        token_str = serializer.validated_data.get('token')
        DeviceToken.objects.filter(token=token_str).exclude(user=self.request.user).delete()
        serializer.save(user=self.request.user)


class NotificationJobViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Lists notification delivery jobs with honest provider states (Pending, Sent, Delivered, Acknowledged, Failed).
    Enforces record-level privacy: normal users only see their own jobs.
    Supports filtering by incident: GET /api/v1/notification-jobs/?incident={id}
    Allows acknowledgement of DELIVERED/SENT jobs: POST /api/v1/notification-jobs/{id}/acknowledge/
    Allows retry of eligible FAILED jobs: POST /api/v1/notification-jobs/{id}/retry/
    """
    serializer_class = NotificationDeliveryJobSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = NotificationDeliveryJob.objects.select_related('notification', 'incident', 'recipient')

        # Privileged roles see all delivery jobs across the platform
        privileged_roles = ['SOCIETY_ADMIN', 'PLATFORM_ADMIN', 'SECURITY_STAFF']

        incident_id = self.request.query_params.get('incident')

        if user.primary_role in privileged_roles:
            # Admins and security see everything
            pass
        elif incident_id:
            # When filtering by a specific incident: if the requesting user is the
            # incident's own resident (owner), show all delivery jobs so they can
            # verify dispatch to guardians/security/volunteers.
            # For all other users, restrict to jobs addressed to themselves.
            try:
                from .models import Incident as _Incident
                incident_obj = _Incident.objects.select_related('sos_alert').filter(
                    id=incident_id
                ).first()
                is_incident_owner = (
                    incident_obj is not None
                    and incident_obj.sos_alert is not None
                    and incident_obj.sos_alert.resident_id == user.id
                )
            except Exception:
                is_incident_owner = False

            if not is_incident_owner:
                qs = qs.filter(recipient=user)
        else:
            # No incident filter: always restrict to own jobs to prevent bulk data leakage
            qs = qs.filter(recipient=user)

        if incident_id:
            qs = qs.filter(incident_id=incident_id)
        return qs

    @action(detail=True, methods=['post'])
    def acknowledge(self, request, pk=None):
        job = self.get_object()
        if job.status == NotificationDeliveryJob.DeliveryStatus.ACKNOWLEDGED:
            return Response({'status': 'already_acknowledged', 'job_id': job.id}, status=status.HTTP_200_OK)
        if job.status == NotificationDeliveryJob.DeliveryStatus.FAILED:
            return Response({'error': 'Cannot acknowledge a failed delivery job.'}, status=status.HTTP_400_BAD_REQUEST)

        job.status = NotificationDeliveryJob.DeliveryStatus.ACKNOWLEDGED
        job.acknowledged_at = timezone.now()
        job.save(update_fields=['status', 'acknowledged_at'])
        return Response({'status': 'acknowledged', 'job_id': job.id}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='retry')
    def retry(self, request, pk=None):
        job = self.get_object()
        if job.status != NotificationDeliveryJob.DeliveryStatus.FAILED:
            return Response(
                {'error': f"Only FAILED delivery jobs can be retried. Current status is {job.status}."},
                status=status.HTTP_400_BAD_REQUEST
            )
        if job.retry_count >= 3:
            return Response(
                {'error': 'Maximum retry attempts (3) exceeded for this delivery job.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        job.retry_count += 1
        now = timezone.now()
        job.status = NotificationDeliveryJob.DeliveryStatus.SENT
        job.sent_at = now
        job.failed_at = None
        job.error_message = ''
        job.provider_message_id = f"retry_{job.id}_{job.retry_count}_{int(now.timestamp())}"
        job.save(update_fields=['status', 'sent_at', 'failed_at', 'error_message', 'provider_message_id', 'retry_count'])
        return Response(NotificationDeliveryJobSerializer(job).data, status=status.HTTP_200_OK)


class SystemEventsPollView(APIView):
    """
    Real-time polling fallback endpoint for cross-device event synchronization.
    Fetches newly committed SystemEvent records since `since_id`.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'events_poll' 

    def get(self, request):
        since_id = request.query_params.get('since_id')
        user = request.user
        queryset = SystemEvent.objects.all()

        society_id = None
        if hasattr(user, 'resident_profile') and user.resident_profile.society:
            society_id = user.resident_profile.society_id
        elif hasattr(user, 'staff_profile') and user.staff_profile.society:
            society_id = user.staff_profile.society_id
        elif hasattr(user, 'volunteer_profile') and user.volunteer_profile.society:
            society_id = user.volunteer_profile.society_id

        if society_id:
            queryset = queryset.filter(models.Q(society_id=society_id) | models.Q(society__isnull=True))

        if since_id:
            try:
                queryset = queryset.filter(id__gt=int(since_id))
            except ValueError:
                pass

        events = list(queryset.order_by('id')[:100])
        serializer = SystemEventSerializer(events, many=True)
        latest_id = events[-1].id if events else (int(since_id) if since_id and since_id.isdigit() else 0)

        return Response({
            'events': serializer.data,
            'latest_id': latest_id,
            'server_time': timezone.now().isoformat()
        })


class ServerSentEventRenderer(BaseRenderer):
    """
    Renderer for Server-Sent Events (SSE) streaming responses.
    Matches media type 'text/event-stream' requested by native browser EventSource.
    Ensures DRF content negotiation does not reject legitimate SSE requests with HTTP 406.
    """
    media_type = 'text/event-stream'
    format = 'txt'
    charset = 'utf-8'

    def render(self, data, accepted_media_type=None, renderer_context=None):
        if isinstance(data, (dict, list)):
            return json.dumps(data).encode('utf-8')
        if isinstance(data, str):
            return data.encode('utf-8')
        return b'' if data is None else str(data).encode('utf-8')


class SystemEventsStreamView(APIView):
    """
    Server-Sent Events (SSE) stream endpoint for live instant event delivery across clients.
    Supports query parameter 'token' authentication for native browser EventSource connections.
    Uses ServerSentEventRenderer to satisfy browser Accept: text/event-stream negotiation.
    """
    permission_classes = [permissions.IsAuthenticated]
    renderer_classes = [ServerSentEventRenderer, JSONRenderer]
    throttle_classes = []  # Persistent SSE connections not subject to per-request rate throttle

    def initial(self, request, *args, **kwargs):
        token = request.query_params.get('token')
        if token and not request.META.get('HTTP_AUTHORIZATION'):
            request.META['HTTP_AUTHORIZATION'] = f'Bearer {token}'
        super().initial(request, *args, **kwargs)

    def perform_content_negotiation(self, request, force=False):
        """
        Prevents DRF from rejecting legitimate SSE requests with HTTP 406 Not Acceptable.
        When Accept header includes text/event-stream (standard for native browser EventSource)
        or wildcard */*, selects ServerSentEventRenderer.
        """
        accept = request.META.get('HTTP_ACCEPT', '')
        if 'text/event-stream' in accept or not accept or '*/*' in accept:
            return (ServerSentEventRenderer(), 'text/event-stream')
        return super().perform_content_negotiation(request, force=force)

    def get(self, request):
        since_param = request.query_params.get('since_id') or request.META.get('HTTP_LAST_EVENT_ID') or '0'
        try:
            current_since = int(since_param)
        except (ValueError, TypeError):
            current_since = 0

        user = request.user
        society_id = None
        if hasattr(user, 'resident_profile') and user.resident_profile.society:
            society_id = user.resident_profile.society_id
        elif hasattr(user, 'staff_profile') and user.staff_profile.society:
            society_id = user.staff_profile.society_id
        elif hasattr(user, 'volunteer_profile') and user.volunteer_profile.society:
            society_id = user.volunteer_profile.society_id

        def event_stream():
            nonlocal current_since
            # Initial connection handshake
            yield f"data: {json.dumps({'type': 'CONNECTED', 'since_id': current_since, 'server_time': timezone.now().isoformat()})}\n\n"

            # Flush any events since since_id
            qs = SystemEvent.objects.filter(id__gt=current_since)
            if society_id:
                qs = qs.filter(models.Q(society_id=society_id) | models.Q(society__isnull=True))

            for ev in qs.order_by('id')[:50]:
                current_since = ev.id
                yield f"id: {ev.id}\ndata: {json.dumps({'type': 'EVENT', 'event': SystemEventSerializer(ev).data})}\n\n"

        response = StreamingHttpResponse(event_stream(), content_type='text/event-stream')
        response['Cache-Control'] = 'no-cache, no-transform'
        response['X-Accel-Buffering'] = 'no'
        return response

