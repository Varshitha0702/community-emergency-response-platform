import logging
import os
from datetime import timedelta
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from .models import (
    Incident,
    NotificationRecord,
    NotificationDeliveryJob,
    DeviceToken,
    SystemEvent,
    GuardianInvitation,
    EscalationEvent,
)

logger = logging.getLogger(__name__)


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
        logger.error(f"Failed to process SMS gateway dispatch for user {recipient.id}: {exc}", exc_info=True)


def get_escalation_timeouts(custom_t1=None, custom_t2=None, custom_t3=None):
    """
    Returns (t1_timeout, t2_timeout, t3_delay) in seconds.
    Defaults to fast-test values (5s, 10s, 15s) when FAST_TEST_MODE is enabled,
    or production defaults (120s, 180s, 300s) when disabled.
    """
    is_fast = (
        getattr(settings, 'FAST_TEST_MODE', False)
        or os.getenv('ESCALATION_FAST_TEST_MODE', '').lower() in ('true', '1')
    )
    if is_fast:
        default_t1 = getattr(settings, 'DEFAULT_PRIMARY_GUARDIAN_TIMEOUT_SECONDS_FAST', 5)
        default_t2 = getattr(settings, 'DEFAULT_SECONDARY_GUARDIAN_TIMEOUT_SECONDS_FAST', 10)
        default_t3 = getattr(settings, 'DEFAULT_COMMUNITY_BROADCAST_DELAY_SECONDS_FAST', 15)
    else:
        default_t1 = getattr(settings, 'DEFAULT_PRIMARY_GUARDIAN_TIMEOUT_SECONDS', 120)
        default_t2 = getattr(settings, 'DEFAULT_SECONDARY_GUARDIAN_TIMEOUT_SECONDS', 180)
        default_t3 = getattr(settings, 'DEFAULT_COMMUNITY_BROADCAST_DELAY_SECONDS', 300)

    t1 = custom_t1 if custom_t1 is not None else default_t1
    t2 = custom_t2 if custom_t2 is not None else default_t2
    t3 = custom_t3 if custom_t3 is not None else default_t3
    return int(t1), int(t2), int(t3)


def escalate_incident(incident_id, target_stage=None, force=False, custom_t1=None, custom_t2=None):
    """
    Evaluates and executes stage escalation for a single incident with atomic concurrency locking
    and strict idempotency.

    Progression rules:
    - Tier 1 (PRIMARY_GUARDIAN) -> Tier 2 (SECONDARY_GUARDIAN) upon unacknowledged T1 timeout (default 120s).
    - Tier 2 (SECONDARY_GUARDIAN) -> Tier 3 (COMMUNITY_BROADCAST) upon unacknowledged T2 timeout (default 180s).
    - If incident is acknowledged or resolved, escalation stops immediately and no changes occur.
    - Each stage is executed exactly once; duplicate or retried tasks are safely no-ops.
    """
    t1_timeout, t2_timeout, _ = get_escalation_timeouts(custom_t1, custom_t2)
    now = timezone.now()
    User = get_user_model()

    with transaction.atomic():
        incident = (
            Incident.objects.select_for_update()
            .select_related('sos_alert', 'sos_alert__resident', 'society')
            .filter(id=incident_id)
            .first()
        )

        if not incident:
            logger.warning(f"Escalation aborted: Incident #{incident_id} not found.")
            return False, "Incident not found"

        # 1. Check if incident has already been acknowledged or resolved
        # Check if custom timeouts exist on incident
        if custom_t1 is None and incident.custom_t1_timeout:
            custom_t1 = incident.custom_t1_timeout
        if custom_t2 is None and incident.custom_t2_timeout:
            custom_t2 = incident.custom_t2_timeout
        t1_timeout, t2_timeout, _ = get_escalation_timeouts(custom_t1, custom_t2)

        is_handled = (
            incident.resolved_at is not None
            or incident.status in [Incident.Status.RESOLVED, Incident.Status.CANCELLED]
            or incident.acknowledged_at is not None
            or incident.assigned_responder is not None
            or incident.guardian_responded_at is not None
            or incident.escalation_status == 'ACKNOWLEDGED'
            or incident.status in [
                Incident.Status.ACKNOWLEDGED,
                Incident.Status.ACCEPTED,
                Incident.Status.ACTIVE_RESPONSE,
            ]
        )
        if is_handled:
            # If incident is resolved or cancelled, ensure its escalation workflow is stopped
            if incident.status in [Incident.Status.RESOLVED, Incident.Status.CANCELLED] or incident.resolved_at is not None:
                if incident.escalation_status not in ['COMPLETED', 'CANCELLED'] or incident.response_deadline is not None:
                    incident.escalation_status = 'CANCELLED' if incident.status == Incident.Status.CANCELLED else 'COMPLETED'
                    incident.response_deadline = None
                    incident.save(update_fields=['escalation_status', 'response_deadline'])
            logger.info(
                f"Incident #{incident.id} is already handled (status={incident.status}, "
                f"acknowledged_at={incident.acknowledged_at}, resolved_at={incident.resolved_at}). Escalation stopped."
            )
            return False, f"Incident already handled (status={incident.status})"

        stage_hierarchy = {
            Incident.EscalationStage.PRIMARY_GUARDIAN: 1,
            Incident.EscalationStage.SECONDARY_GUARDIAN: 2,
            Incident.EscalationStage.COMMUNITY_BROADCAST: 3,
        }

        # If a specific target stage was requested, check if it has already been reached or passed
        if target_stage:
            curr_rank = stage_hierarchy.get(incident.escalation_stage, 0)
            target_rank = stage_hierarchy.get(target_stage, 0)
            if curr_rank >= target_rank:
                logger.info(
                    f"Incident #{incident.id} has already reached or passed {target_stage} "
                    f"(current stage is {incident.escalation_stage}). Skipping duplicate task."
                )
                return False, f"Already escalated to {target_stage}"

        # 2. Determine next eligible stage
        current_stage = incident.escalation_stage
        if current_stage == Incident.EscalationStage.PRIMARY_GUARDIAN:
            next_stage = Incident.EscalationStage.SECONDARY_GUARDIAN
            elapsed = (now - incident.created_at).total_seconds()
            if not force and elapsed < t1_timeout:
                logger.debug(f"Incident #{incident.id} Tier 1 timeout not reached: {elapsed:.1f}s / {t1_timeout}s.")
                return False, f"Tier 1 timeout not elapsed ({elapsed:.1f}s < {t1_timeout}s)"

        elif current_stage == Incident.EscalationStage.SECONDARY_GUARDIAN:
            next_stage = Incident.EscalationStage.COMMUNITY_BROADCAST

            # Determine when Tier 2 was entered:
            updated_events = SystemEvent.objects.filter(
                incident=incident,
                event_type=SystemEvent.EventType.INCIDENT_UPDATED,
            ).order_by('created_at')

            t2_event = next(
                (ev for ev in updated_events if isinstance(ev.payload, dict) and ev.payload.get('escalation_stage') == 'SECONDARY_GUARDIAN'),
                None
            )

            if t2_event:
                t2_start = t2_event.created_at
            elif incident.updated_at and incident.updated_at > incident.created_at:
                t2_start = incident.updated_at
            else:
                t2_start = incident.created_at + timedelta(seconds=t1_timeout)

            elapsed_since_t2 = (now - t2_start).total_seconds()
            total_elapsed = (now - incident.created_at).total_seconds()

            # Escalation to Tier 3 occurs when either:
            # 1. Elapsed time in Tier 2 exceeds t2_timeout, OR
            # 2. Total time since incident creation exceeds combined threshold (t1_timeout + t2_timeout)
            is_tier2_met = elapsed_since_t2 >= t2_timeout
            is_total_met = total_elapsed >= (t1_timeout + t2_timeout)

            if not force and not is_tier2_met and not is_total_met:
                logger.debug(
                    f"Incident #{incident.id} Tier 2 timeout not reached: "
                    f"in Tier 2: {elapsed_since_t2:.1f}s / {t2_timeout}s, "
                    f"total: {total_elapsed:.1f}s / {t1_timeout + t2_timeout}s."
                )
                return False, f"Tier 2 timeout not elapsed ({elapsed_since_t2:.1f}s < {t2_timeout}s)"

        elif current_stage == Incident.EscalationStage.COMMUNITY_BROADCAST:
            logger.info(f"Incident #{incident.id} is already at terminal stage (COMMUNITY_BROADCAST).")
            return False, "Already at terminal escalation stage (COMMUNITY_BROADCAST) - awaiting responder resolution"

        else:
            logger.error(f"Incident #{incident.id} has invalid or unknown stage: {current_stage}")
            return False, f"Unknown stage: {current_stage}"

        # If a specific target stage was requested, ensure it matches next progression
        if target_stage and target_stage != next_stage:
            logger.info(
                f"Incident #{incident.id} target stage {target_stage} does not match next progression {next_stage}."
            )
            return False, f"Target stage mismatch: expected {next_stage}, received {target_stage}"

        # 3. Idempotency Check: prevent duplicate escalation for this stage
        all_updated_events = SystemEvent.objects.filter(
            incident=incident,
            event_type=SystemEvent.EventType.INCIDENT_UPDATED
        )
        duplicate_event = any(
            isinstance(ev.payload, dict) and ev.payload.get('escalation_stage') == str(next_stage)
            for ev in all_updated_events
        )
        if duplicate_event:
            logger.info(f"Incident #{incident.id} has already executed escalation to {next_stage}. Skipping.")
            return False, f"Already escalated to {next_stage}"

        # 4. Advance Stage and Update Status
        resident = incident.sos_alert.resident
        society = incident.society
        previous_stage = incident.escalation_stage
        incident.escalation_stage = next_stage
        incident.status = Incident.Status.ESCALATED

        if next_stage == Incident.EscalationStage.SECONDARY_GUARDIAN:
            incident.escalation_level = 2
            incident.escalation_status = 'ESCALATED'
            incident.response_deadline = now + timedelta(seconds=t2_timeout)
        elif next_stage == Incident.EscalationStage.COMMUNITY_BROADCAST:
            incident.escalation_level = 3
            incident.escalation_status = 'COMPLETED'
            incident.response_deadline = None

        incident.save(update_fields=[
            'escalation_stage', 'status', 'escalation_level',
            'escalation_status', 'response_deadline', 'updated_at'
        ])

        # Record EscalationEvent for the transition
        EscalationEvent.objects.create(
            incident=incident,
            level=incident.escalation_level,
            stage=next_stage,
            event_type=EscalationEvent.EventType.STAGE_ESCALATED,
            response_deadline=incident.response_deadline,
            notes=f"Escalated from {previous_stage} to {next_stage} upon timeout expiry."
        )

        logger.info(f"Incident #{incident.id} escalated: {previous_stage} -> {next_stage} (status=ESCALATED)")

        # 5. Dispatch Notifications for Next Stage
        notified_users = {resident.id}

        if next_stage == Incident.EscalationStage.SECONDARY_GUARDIAN:
            # Resident notification
            n_res = NotificationRecord.objects.create(
                recipient=resident,
                incident=incident,
                title=f"ESCALATION: Tier 2 (Secondary Guardian Active)",
                body=f"SOS #{incident.id} was not acknowledged within {t1_timeout}s. Primary guardian tier expired; escalating to Secondary Guardian.",
                channel="PUSH_AND_SMS"
            )
            dispatch_notification_jobs(n_res, resident, incident)

            # Secondary Guardian notification
            from accounts.models import EmergencyContact
            sec_contacts = EmergencyContact.objects.filter(
                resident=resident,
                priority_tier='SECONDARY'
            )
            for sc in sec_contacts:
                sec_user = User.objects.filter(phone_number=sc.phone_number).first()
                if sec_user and sec_user.id not in notified_users:
                    notified_users.add(sec_user.id)
                    n_sec = NotificationRecord.objects.create(
                        recipient=sec_user,
                        incident=incident,
                        title=f"EMERGENCY ESCALATION (Tier 2): {resident.get_full_name() or resident.username}",
                        body=f"SOS Incident #{incident.id} escalated to Secondary Guardian. Immediate response needed for {resident.get_full_name()}.",
                        channel="PUSH_AND_SMS"
                    )
                    dispatch_notification_jobs(n_sec, sec_user, incident)

            # Check accepted guardian invitations for secondary
            sec_invs = GuardianInvitation.objects.filter(
                resident=resident,
                priority_tier='SECONDARY',
                status='ACCEPTED',
                guardian_user__isnull=False
            )
            for inv in sec_invs:
                if inv.guardian_user.id not in notified_users:
                    notified_users.add(inv.guardian_user.id)
                    n_inv = NotificationRecord.objects.create(
                        recipient=inv.guardian_user,
                        incident=incident,
                        title=f"EMERGENCY ESCALATION (Tier 2): {resident.get_full_name() or resident.username}",
                        body=f"SOS Incident #{incident.id} escalated to Secondary Guardian. Immediate response required.",
                        channel="PUSH_AND_SMS"
                    )
                    dispatch_notification_jobs(n_inv, inv.guardian_user, incident)

        elif next_stage == Incident.EscalationStage.COMMUNITY_BROADCAST:
            # Resident notification
            n_res = NotificationRecord.objects.create(
                recipient=resident,
                incident=incident,
                title=f"CRITICAL ESCALATION: Tier 3 (Security & Community Broadcast)",
                body=f"SOS #{incident.id} unacknowledged after Tier 2. Full community emergency broadcast dispatched to security gate, volunteers, and emergency contacts.",
                channel="PUSH_AND_SMS"
            )
            dispatch_notification_jobs(n_res, resident, incident)

            # Dispatch to Tier 3 Emergency Contacts
            try:
                from accounts.models import EmergencyContact
                tier3_contacts = EmergencyContact.objects.filter(
                    resident=resident,
                    priority_tier='EMERGENCY'
                )
                for tc in tier3_contacts:
                    t3_user = User.objects.filter(phone_number=tc.phone_number).first()
                    if t3_user and t3_user.id not in notified_users:
                        notified_users.add(t3_user.id)
                        n_tc = NotificationRecord.objects.create(
                            recipient=t3_user,
                            incident=incident,
                            title=f"EMERGENCY CONTACT ALERT (Tier 3): {resident.get_full_name() or resident.username}",
                            body=f"SOS Incident #{incident.id} escalated to Emergency Contacts tier. Immediate attention needed for {resident.get_full_name()}.",
                            channel="PUSH_AND_SMS"
                        )
                        dispatch_notification_jobs(n_tc, t3_user, incident)
                        EscalationEvent.objects.create(
                            incident=incident,
                            level=3,
                            stage=Incident.EscalationStage.COMMUNITY_BROADCAST,
                            event_type=EscalationEvent.EventType.NOTIFICATION_SENT,
                            target_name=tc.name,
                            target_phone=tc.phone_number,
                            target_user=t3_user,
                            notes="Tier 3 Emergency Contact notification dispatched."
                        )
            except Exception as exc:
                logger.error(f"Error dispatching Tier 3 emergency contacts notifications: {exc}", exc_info=True)

            # Dispatch to on-duty staff
            from accounts.models import StaffProfile
            if society:
                staff_members = StaffProfile.objects.filter(society=society, is_on_duty=True).select_related('user')
                for s in staff_members:
                    if s.user.id not in notified_users:
                        notified_users.add(s.user.id)
                        n_s = NotificationRecord.objects.create(
                            recipient=s.user,
                            incident=incident,
                            title=f"TIER 3 ESCALATION: Security Alert (#{incident.id})",
                            body=f"Unresolved emergency at {society.name}. Resident {resident.get_full_name()} requires immediate physical security dispatch.",
                            channel="RADIO_AND_PUSH"
                        )
                        dispatch_notification_jobs(n_s, s.user, incident)

            # Dispatch to available volunteers
            from accounts.models import VolunteerProfile
            if society:
                volunteers = VolunteerProfile.objects.filter(society=society, is_available=True).select_related('user')
                for v in volunteers:
                    if v.user.id not in notified_users:
                        notified_users.add(v.user.id)
                        n_v = NotificationRecord.objects.create(
                            recipient=v.user,
                            incident=incident,
                            title=f"TIER 3 COMMUNITY BROADCAST: Emergency (#{incident.id})",
                            body=f"Urgent community assistance requested for Resident {resident.get_full_name()} at {society.name}.",
                            channel="PUSH_AND_SMS"
                        )
                        dispatch_notification_jobs(n_v, v.user, incident)

        # 6. Emit Real-time SystemEvent for SSE Stream / WebSockets
        SystemEvent.objects.create(
            event_type=SystemEvent.EventType.INCIDENT_UPDATED,
            society=society,
            incident=incident,
            payload={
                'incident_id': incident.id,
                'status': incident.status,
                'escalation_stage': next_stage,
                'stage_display': incident.get_escalation_stage_display(),
                'previous_stage': previous_stage,
                'reason': f"Timeout expired while unacknowledged in stage {previous_stage}",
                'timestamp': now.isoformat()
            }
        )

        # 7. Asynchronously schedule next countdown if next_stage has a subsequent tier
        if next_stage == Incident.EscalationStage.SECONDARY_GUARDIAN:
            try:
                from .tasks import escalate_incident_task
                escalate_incident_task.apply_async(
                    args=[incident.id, Incident.EscalationStage.COMMUNITY_BROADCAST, custom_t1, custom_t2],
                    countdown=t2_timeout
                )
                logger.info(f"Enqueued Tier 3 escalation task for incident #{incident.id} in {t2_timeout}s.")
            except Exception as exc:
                logger.debug(f"Celery async dispatch deferred: {exc}")

        return True, f"Successfully escalated Incident #{incident.id} to {next_stage}"


def check_and_escalate_open_incidents(custom_t1=None, custom_t2=None, return_details=False):
    """
    Safety-net background sweeper: queries all active unacknowledged incidents and evaluates
    whether their timeout has elapsed. Safe to run periodically via Celery Beat or cron.

    Returns:
        - If return_details=False (default): int (count of escalated incidents)
        - If return_details=True: tuple of (int, list of dicts with per-incident details)
    """
    active_incidents = (
        Incident.objects.filter(
            status__in=[Incident.Status.OPEN, Incident.Status.ESCALATED],
            acknowledged_at__isnull=True,
            resolved_at__isnull=True,
        )
        .order_by('created_at')
    )

    escalated_count = 0
    details = []

    for inc in active_incidents:
        try:
            success, message = escalate_incident(
                inc.id,
                force=False,
                custom_t1=custom_t1,
                custom_t2=custom_t2
            )
            if success:
                escalated_count += 1
                logger.info(f"Sweeper escalated incident #{inc.id}: {message}")
            details.append({
                'id': inc.id,
                'status': inc.status,
                'stage': inc.escalation_stage,
                'escalated': success,
                'reason': message
            })
        except Exception as exc:
            logger.error(f"Error evaluating escalation for incident #{inc.id}: {exc}", exc_info=True)
            details.append({
                'id': inc.id,
                'status': inc.status,
                'stage': inc.escalation_stage,
                'escalated': False,
                'reason': f"Error evaluating: {exc}"
            })

    if return_details:
        return escalated_count, details
    return escalated_count



def stop_incident_escalation(incident_id_or_instance, reason='RESOLVED', user=None, notes=None):
    """
    Terminates the guardian escalation workflow for an incident upon resolution or cancellation.
    - Atomically acquires row-level lock (select_for_update) to prevent race conditions with concurrent background workers.
    - Marks escalation_status as 'COMPLETED' (or 'CANCELLED' if cancelled).
    - Clears response_deadline (sets to None) so all timers/deadlines are immediately cancelled.
    - Creates an audit EscalationEvent recording that escalation was terminated due to incident resolution/closure.
    - Emits a real-time SystemEvent (INCIDENT_UPDATED / INCIDENT_RESOLVED) so that connected clients
      update their UI immediately via SSE/polling without requiring a manual reload.
    - Preserves all historical EscalationEvent records intact for compliance and auditing.
    """
    now = timezone.now()
    incident_id = incident_id_or_instance.id if hasattr(incident_id_or_instance, 'id') else incident_id_or_instance

    with transaction.atomic():
        incident = (
            Incident.objects.select_for_update()
            .select_related('society')
            .filter(id=incident_id)
            .first()
        )
        if not incident:
            return False, "Incident not found"

        is_cancel = str(reason).upper() in ['CANCELLED', 'CANCELED']
        terminal_status = 'CANCELLED' if is_cancel else 'COMPLETED'
        event_type = (
            EscalationEvent.EventType.WORKFLOW_STOPPED_CANCELLED
            if is_cancel
            else EscalationEvent.EventType.WORKFLOW_STOPPED_RESOLVED
        )

        resolved_by = f" by {user.get_full_name() or user.username}" if user else ""
        default_note = (
            f"Incident cancelled{resolved_by}. Guardian escalation pipeline terminated."
            if is_cancel
            else f"Incident resolved{resolved_by}. Guardian escalation pipeline closed."
        )

        was_already_terminated = (
            incident.escalation_status == terminal_status and incident.response_deadline is None
        )

        incident.escalation_status = terminal_status
        incident.response_deadline = None

        fields_to_update = ['escalation_status', 'response_deadline']
        if is_cancel and incident.status != Incident.Status.CANCELLED:
            incident.status = Incident.Status.CANCELLED
            fields_to_update.extend(['status', 'updated_at'])
        elif not is_cancel and incident.status != Incident.Status.RESOLVED:
            incident.status = Incident.Status.RESOLVED
            if not incident.resolved_at:
                incident.resolved_at = now
            fields_to_update.extend(['status', 'resolved_at', 'updated_at'])

        incident.save(update_fields=fields_to_update)

        if not was_already_terminated:
            # Preserve existing audit history and record completion event
            EscalationEvent.objects.create(
                incident=incident,
                level=incident.escalation_level,
                stage=incident.escalation_stage,
                event_type=event_type,
                target_user=user,
                notes=notes or default_note
            )

            # Emit real-time SystemEvent
            SystemEvent.objects.create(
                event_type=SystemEvent.EventType.INCIDENT_RESOLVED if incident.status == Incident.Status.RESOLVED else SystemEvent.EventType.INCIDENT_UPDATED,
                society=incident.society,
                incident=incident,
                payload={
                    'incident_id': incident.id,
                    'status': incident.status,
                    'escalation_status': incident.escalation_status,
                    'escalation_stage': incident.escalation_stage,
                    'response_deadline': None,
                    'notes': notes or default_note,
                    'timestamp': now.isoformat(),
                }
            )

        return True, f"Escalation workflow stopped ({terminal_status})"
