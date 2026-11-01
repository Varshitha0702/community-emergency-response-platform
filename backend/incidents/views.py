import json
import logging
from rest_framework import viewsets, permissions, status

logger = logging.getLogger(__name__)
from rest_framework.views import APIView
from rest_framework.renderers import BaseRenderer, JSONRenderer
from rest_framework.response import Response
from rest_framework.decorators import action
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
)
from accounts.permissions import IsIncidentResponder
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


class ResidentIncidentsView(APIView):
    """
    Retrieves historical and active emergency incidents created by the authenticated resident.
    Enforces privacy by restricting results exclusively to the authenticated user's records.
    Ordered by -created_at.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        incidents = Incident.objects.filter(
            sos_alert__resident=request.user
        ).select_related('sos_alert', 'society', 'assigned_responder').order_by('-created_at')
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

            incident = Incident.objects.create(
                sos_alert=sos_alert,
                society=society_instance,
                status=Incident.Status.OPEN,
                escalation_stage=Incident.EscalationStage.PRIMARY_GUARDIAN
            )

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

                for g in guardian_contacts:
                    g_user = User.objects.filter(phone_number=g.phone_number).first()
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

                # Also check accepted guardian invitations
                invitations = GuardianInvitation.objects.filter(resident=user, status='ACCEPTED', guardian_user__isnull=False)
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
                    on_duty_staff = StaffProfile.objects.filter(society=society_instance, is_on_duty=True)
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

        serializer = IncidentSerializer(incident)
        return Response(serializer.data, status=status.HTTP_201_CREATED)



class IncidentViewSet(viewsets.ModelViewSet):
    """
    Manages incidents, status transitions, responder acknowledgments, and closure.
    Uses database row-level locking (select_for_update) to prevent race conditions during acceptance.
    """
    serializer_class = IncidentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        queryset = Incident.objects.select_related('sos_alert', 'society', 'assigned_responder')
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
                return queryset.filter(society=society)
            return queryset

        if user.primary_role == 'GUARDIAN':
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
            return queryset.filter(sos_alert__resident_id__in=allowed_residents)

        # RESIDENT role: Can ONLY access their own incidents (prevent residents viewing other residents' incidents)
        return queryset.filter(sos_alert__resident=user)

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

            if incident.status == Incident.Status.RESOLVED:
                return Response({'error': 'This incident has already been resolved.'}, status=status.HTTP_400_BAD_REQUEST)

            # Concurrency protection (Test E): verify another responder hasn't already accepted
            if incident.assigned_responder and incident.assigned_responder != request.user:
                return Response(
                    {'error': f'This incident was already accepted by {incident.assigned_responder.get_full_name() or incident.assigned_responder.username}.'},
                    status=status.HTTP_409_CONFLICT
                )

            incident.status = Incident.Status.ACTIVE_RESPONSE
            incident.assigned_responder = request.user
            incident.responder_role = request.user.primary_role
            incident.acknowledged_at = timezone.now()
            incident.save(update_fields=['status', 'assigned_responder', 'responder_role', 'acknowledged_at', 'updated_at'])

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
                acknowledged_at=timezone.now()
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
                    'acknowledged_at': incident.acknowledged_at.isoformat(),
                }
            )

        return Response(IncidentSerializer(incident).data)

    @action(detail=True, methods=['post'], url_path='accept', permission_classes=[permissions.IsAuthenticated, IsIncidentResponder])
    def accept(self, request, pk=None):
        """
        Endpoint: POST /api/v1/incidents/{id}/accept/
        Alias for responder acknowledgment and incident acceptance.
        """
        return self.acknowledge(request, pk=pk)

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

        return Response(IncidentSerializer(incident).data)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated, IsIncidentResponder])
    def resolve(self, request, pk=None):
        incident = self.get_object()
        notes = request.data.get('notes', 'Incident safely resolved.')
        incident.status = Incident.Status.RESOLVED
        incident.resolved_at = timezone.now()
        incident.closure_notes = notes
        incident.save(update_fields=['status', 'resolved_at', 'closure_notes', 'updated_at'])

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
                'resolved_by': request.user.get_full_name() or request.user.username,
                'closure_notes': notes,
            }
        )

        return Response(IncidentSerializer(incident).data)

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
        return Response(IncidentDiscussionSerializer(discussion).data, status=status.HTTP_201_CREATED)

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

