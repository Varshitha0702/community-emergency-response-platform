from django.db import models
from django.conf import settings
import uuid

class SOSAlert(models.Model):
    class EmergencyCategory(models.TextChoices):
        GENERAL_EMERGENCY = 'GENERAL_EMERGENCY', 'General Emergency (One-Tap SOS)'
        MEDICAL = 'MEDICAL', 'Medical Emergency'
        FALL_ACCIDENT = 'FALL_ACCIDENT', 'Fall or Accident'
        PERSONAL_SAFETY = 'PERSONAL_SAFETY', 'Personal Safety Threat'
        FIRE_HAZARD = 'FIRE_HAZARD', 'Fire or Gas Hazard'
        SECURITY_CONCERN = 'SECURITY_CONCERN', 'Security Concern'
        GENERAL_ASSISTANCE = 'GENERAL_ASSISTANCE', 'Urgent Assistance'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    idempotency_key = models.CharField(max_length=128, blank=True, db_index=True)
    resident = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='sos_alerts',
        db_index=True
    )
    society = models.ForeignKey(
        'societies.Society',
        on_delete=models.PROTECT,
        related_name='sos_alerts',
        db_index=True
    )
    category = models.CharField(
        max_length=40,
        choices=EmergencyCategory.choices,
        default=EmergencyCategory.GENERAL_EMERGENCY
    )
    message = models.TextField(blank=True)
    latitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    longitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    accuracy_meters = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    location_captured_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'sos_alerts'
        ordering = ['-created_at']

    def __str__(self):
        return f"SOS [{self.category}] by {self.resident.username} at {self.created_at}"


class Incident(models.Model):
    class Status(models.TextChoices):
        OPEN = 'OPEN', 'Open'
        ACKNOWLEDGED = 'ACKNOWLEDGED', 'Acknowledged'
        ACCEPTED = 'ACCEPTED', 'Accepted (Responding)'
        ACTIVE_RESPONSE = 'ACTIVE_RESPONSE', 'Active Response'
        ESCALATED = 'ESCALATED', 'Escalated'
        RESOLVED = 'RESOLVED', 'Resolved'
        CANCELLED = 'CANCELLED', 'Cancelled'

    class EscalationStage(models.TextChoices):
        PRIMARY_GUARDIAN = 'PRIMARY_GUARDIAN', 'Tier 1: Primary Guardian'
        SECONDARY_GUARDIAN = 'SECONDARY_GUARDIAN', 'Tier 2: Secondary Guardian'
        COMMUNITY_BROADCAST = 'COMMUNITY_BROADCAST', 'Tier 3: Security & Community'

    sos_alert = models.OneToOneField(
        SOSAlert,
        on_delete=models.CASCADE,
        related_name='incident'
    )
    society = models.ForeignKey(
        'societies.Society',
        on_delete=models.CASCADE,
        related_name='incidents',
        db_index=True
    )
    status = models.CharField(
        max_length=25,
        choices=Status.choices,
        default=Status.OPEN,
        db_index=True
    )
    escalation_stage = models.CharField(
        max_length=30,
        choices=EscalationStage.choices,
        default=EscalationStage.PRIMARY_GUARDIAN
    )
    assigned_responder = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_incidents'
    )
    responder_role = models.CharField(max_length=40, blank=True)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    closure_notes = models.TextField(blank=True)

    # Milestone 3 Step 1: Guardian Escalation Workflow Tracking
    escalation_level = models.PositiveSmallIntegerField(default=1, db_index=True)
    escalation_status = models.CharField(max_length=35, default='PENDING', db_index=True)
    response_deadline = models.DateTimeField(null=True, blank=True, db_index=True)
    guardian_responded_at = models.DateTimeField(null=True, blank=True)
    responding_guardian = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='guardian_responded_incidents'
    )
    custom_t1_timeout = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text='Custom Primary Guardian timeout window in seconds.'
    )
    custom_t2_timeout = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text='Custom Secondary Guardian timeout window in seconds.'
    )
    current_assistance_status = models.CharField(
        max_length=35,
        blank=True,
        default='',
        help_text='Current volunteer assistance progress status (ACCEPTED, ON_THE_WAY, ARRIVED, ASSISTANCE_IN_PROGRESS, COMPLETED)'
    )

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'incidents'
        ordering = ['-created_at']

    def __str__(self):
        return f"Incident #{self.id} [{self.status}] - {self.sos_alert.category}"


class CommunityAssistanceRequest(models.Model):
    """
    Separate non-emergency community help request (e.g. check on resident, minor fall, mobility support).
    """
    class Category(models.TextChoices):
        WELLNESS_CHECK = 'WELLNESS_CHECK', 'Check On Me / Wellness Check'
        MINOR_FALL = 'MINOR_FALL', 'Assistance After Minor Fall (Non-Critical)'
        SECURITY_DESK = 'SECURITY_DESK', 'Help Reaching Security Desk'
        FIRST_AID = 'FIRST_AID', 'Nearby First-Aid / Dressing Assistance'
        MOBILITY_SUPPORT = 'MOBILITY_SUPPORT', 'Mobility & Stairwell Assistance'
        GENERAL_SUPPORT = 'GENERAL_SUPPORT', 'General Non-Emergency Assistance'

    class Status(models.TextChoices):
        OPEN = 'OPEN', 'Open'
        ACCEPTED = 'ACCEPTED', 'Accepted by Volunteer'
        COMPLETED = 'COMPLETED', 'Completed'
        CANCELLED = 'CANCELLED', 'Cancelled'

    resident = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='community_requests',
        db_index=True
    )
    society = models.ForeignKey(
        'societies.Society',
        on_delete=models.CASCADE,
        related_name='community_requests',
        db_index=True
    )
    category = models.CharField(
        max_length=40,
        choices=Category.choices,
        default=Category.WELLNESS_CHECK
    )
    description = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.OPEN,
        db_index=True
    )
    assigned_volunteer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='accepted_community_requests'
    )
    accepted_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    resolution_notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'community_assistance_requests'
        ordering = ['-created_at']

    def __str__(self):
        return f"Help Request #{self.id} [{self.status}] by {self.resident.username}"


class IncidentDiscussion(models.Model):
    incident = models.ForeignKey(
        Incident,
        on_delete=models.CASCADE,
        related_name='discussions'
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE
    )
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'incident_discussions'
        ordering = ['created_at']


class NotificationRecord(models.Model):
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications',
        db_index=True
    )
    incident = models.ForeignKey(
        Incident,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications'
    )
    title = models.CharField(max_length=200)
    body = models.TextField()
    channel = models.CharField(max_length=30, default='IN_APP')
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'notifications'
        ordering = ['-created_at']


class GuardianInvitation(models.Model):
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending Acceptance'
        ACCEPTED = 'ACCEPTED', 'Accepted'
        DECLINED = 'DECLINED', 'Declined'
        REVOKED = 'REVOKED', 'Revoked'

    resident = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='sent_guardian_invitations'
    )
    guardian_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='received_guardian_invitations'
    )
    guardian_name = models.CharField(max_length=150)
    guardian_phone = models.CharField(max_length=20)
    guardian_email = models.EmailField(blank=True)
    priority_tier = models.CharField(
        max_length=20,
        choices=[('PRIMARY', 'Primary Guardian'), ('SECONDARY', 'Secondary Guardian')],
        default='PRIMARY'
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True
    )
    invitation_token = models.CharField(max_length=64, default=uuid.uuid4, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'guardian_invitations'
        ordering = ['-created_at']

    def __str__(self):
        return f"Guardian Invitation to {self.guardian_name} from {self.resident.username}"


class DeviceToken(models.Model):
    class Platform(models.TextChoices):
        WEB_PUSH = 'WEB_PUSH', 'Web Push API'
        FCM = 'FCM', 'Firebase Cloud Messaging'
        APNS = 'APNS', 'Apple Push Notification'
        EXPO = 'EXPO', 'Expo Push Service'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='device_tokens',
        db_index=True
    )
    token = models.CharField(max_length=512, unique=True, db_index=True)
    platform = models.CharField(max_length=20, choices=Platform.choices, default=Platform.WEB_PUSH)
    endpoint = models.URLField(max_length=1024, blank=True)
    p256dh_key = models.CharField(max_length=255, blank=True)
    auth_key = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'device_tokens'
        ordering = ['-created_at']

    def __str__(self):
        return f"Device [{self.platform}] for {self.user.username}"


class NotificationDeliveryJob(models.Model):
    class Channel(models.TextChoices):
        IN_APP = 'IN_APP', 'In-App Live Alert'
        WEB_PUSH = 'WEB_PUSH', 'Web Push'
        FCM = 'FCM', 'Firebase Cloud Messaging'
        APNS = 'APNS', 'Apple Push Notification'
        SMS = 'SMS', 'SMS Gateway'
        EMAIL = 'EMAIL', 'Email Gateway'

    class DeliveryStatus(models.TextChoices):
        PENDING = 'PENDING', 'Pending Dispatch'
        SENT = 'SENT', 'Sent to Provider'
        DELIVERED = 'DELIVERED', 'Delivered to Device'
        ACKNOWLEDGED = 'ACKNOWLEDGED', 'Acknowledged by User'
        FAILED = 'FAILED', 'Delivery Failed'

    notification = models.ForeignKey(
        NotificationRecord,
        on_delete=models.CASCADE,
        related_name='delivery_jobs'
    )
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='delivery_jobs',
        db_index=True
    )
    incident = models.ForeignKey(
        Incident,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='delivery_jobs'
    )
    channel = models.CharField(max_length=20, choices=Channel.choices, default=Channel.IN_APP)
    status = models.CharField(
        max_length=20,
        choices=DeliveryStatus.choices,
        default=DeliveryStatus.PENDING,
        db_index=True
    )
    provider_name = models.CharField(max_length=64, blank=True)
    provider_message_id = models.CharField(max_length=255, blank=True)
    retry_count = models.PositiveIntegerField(default=0)
    sent_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    failed_at = models.DateTimeField(null=True, blank=True)
    error_message = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'notification_delivery_jobs'
        ordering = ['-created_at']

    def __str__(self):
        return f"Job #{self.id} [{self.channel}] -> {self.recipient.username} ({self.status})"


class SystemEvent(models.Model):
    class EventType(models.TextChoices):
        SOS_CREATED = 'SOS_CREATED', 'New SOS Incident'
        INCIDENT_ACKNOWLEDGED = 'INCIDENT_ACKNOWLEDGED', 'Incident Acknowledged'
        RESPONDER_ASSIGNED = 'RESPONDER_ASSIGNED', 'Responder Assigned'
        INCIDENT_UPDATED = 'INCIDENT_UPDATED', 'Incident Details Updated'
        INCIDENT_RESOLVED = 'INCIDENT_RESOLVED', 'Incident Resolved'
        COMMUNITY_REQUEST_CREATED = 'COMMUNITY_REQUEST_CREATED', 'New Community Request'
        COMMUNITY_REQUEST_ACCEPTED = 'COMMUNITY_REQUEST_ACCEPTED', 'Community Request Accepted'
        COMMUNITY_REQUEST_COMPLETED = 'COMMUNITY_REQUEST_COMPLETED', 'Community Request Completed'
        NOTIFICATION_DISPATCHED = 'NOTIFICATION_DISPATCHED', 'Notification Dispatched'
        NOTIFICATION_ACKNOWLEDGED = 'NOTIFICATION_ACKNOWLEDGED', 'Notification Acknowledged'
        NOTIFICATION_FAILED = 'NOTIFICATION_FAILED', 'Notification Delivery Failed'

    id = models.BigAutoField(primary_key=True)
    event_type = models.CharField(max_length=50, choices=EventType.choices, db_index=True)
    society = models.ForeignKey('societies.Society', on_delete=models.CASCADE, null=True, blank=True, db_index=True)
    incident = models.ForeignKey(Incident, on_delete=models.CASCADE, null=True, blank=True)
    community_request = models.ForeignKey(CommunityAssistanceRequest, on_delete=models.CASCADE, null=True, blank=True)
    payload = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'system_events'
        ordering = ['id']

    def __str__(self):
        return f"Event #{self.id} [{self.event_type}] at {self.created_at}"



class EscalationEvent(models.Model):
    """
    Audit log of discrete guardian escalation transitions, notification attempts,
    timeouts, and guardian responses for an incident.
    """
    class EventType(models.TextChoices):
        STAGE_TRIGGERED = 'STAGE_TRIGGERED', 'Stage Triggered'
        NOTIFICATION_SENT = 'NOTIFICATION_SENT', 'Notification Sent'
        GUARDIAN_ACKNOWLEDGED = 'GUARDIAN_ACKNOWLEDGED', 'Guardian Responded'
        TIMEOUT_EXPIRED = 'TIMEOUT_EXPIRED', 'Response Timeout Expired'
        STAGE_ESCALATED = 'STAGE_ESCALATED', 'Stage Escalated'
        SKIPPED_NO_CONTACT = 'SKIPPED_NO_CONTACT', 'Skipped: No Contact Configured'
        WORKFLOW_STOPPED_RESOLVED = 'WORKFLOW_STOPPED_RESOLVED', 'Escalation Stopped: Incident Resolved'
        WORKFLOW_STOPPED_CANCELLED = 'WORKFLOW_STOPPED_CANCELLED', 'Escalation Cancelled'

    incident = models.ForeignKey(
        Incident,
        on_delete=models.CASCADE,
        related_name='escalation_events',
        db_index=True
    )
    level = models.PositiveSmallIntegerField(default=1, db_index=True)
    stage = models.CharField(max_length=50)
    event_type = models.CharField(max_length=50, choices=EventType.choices)
    target_name = models.CharField(max_length=150, blank=True)
    target_phone = models.CharField(max_length=20, blank=True)
    target_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='escalation_events'
    )
    response_deadline = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'escalation_events'
        ordering = ['created_at']

    def __str__(self):
        return f'EscalationEvent #{self.id} [Incident #{self.incident_id} L{self.level}: {self.event_type}]'


class IncidentAssignment(models.Model):
    """
    Tracks responder (volunteer or security staff) assignment to an SOS incident.
    Enforces exclusive acceptance, status transitions, and audit timestamps.
    """
    class AssignmentStatus(models.TextChoices):
        PENDING = 'PENDING', 'Pending Acceptance'
        ACCEPTED = 'ACCEPTED', 'Accepted'
        REJECTED = 'REJECTED', 'Rejected'
        CANCELLED = 'CANCELLED', 'Cancelled'
        COMPLETED = 'COMPLETED', 'Completed'

    incident = models.ForeignKey(
        Incident,
        on_delete=models.CASCADE,
        related_name='assignments',
        db_index=True
    )
    responder = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='incident_assignments',
        db_index=True
    )
    responder_role = models.CharField(max_length=40, default='VOLUNTEER')
    status = models.CharField(
        max_length=20,
        choices=AssignmentStatus.choices,
        default=AssignmentStatus.ACCEPTED,
        db_index=True
    )
    assigned_at = models.DateTimeField(auto_now_add=True, db_index=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    rejected_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        db_table = 'incident_assignments'
        ordering = ['-assigned_at']
        indexes = [
            models.Index(fields=['incident', 'status']),
            models.Index(fields=['responder', 'status']),
        ]

    def __str__(self):
        return f"Assignment #{self.id} [Incident #{self.incident_id}] -> {self.responder.username} ({self.status})"


class AssistanceActivity(models.Model):
    """
    Chronological progress and activity log for community assistance and responder progress.
    Tracks status transitions: ACCEPTED -> ON_THE_WAY -> ARRIVED -> ASSISTANCE_IN_PROGRESS -> COMPLETED.
    """
    class ProgressStatus(models.TextChoices):
        ACCEPTED = 'ACCEPTED', 'Accepted (Responding)'
        ON_THE_WAY = 'ON_THE_WAY', 'On the Way'
        ARRIVED = 'ARRIVED', 'Arrived on Scene'
        ASSISTANCE_IN_PROGRESS = 'ASSISTANCE_IN_PROGRESS', 'Assistance in Progress'
        COMPLETED = 'COMPLETED', 'Assistance Completed'

    incident = models.ForeignKey(
        Incident,
        on_delete=models.CASCADE,
        related_name='assistance_activities',
        db_index=True
    )
    assignment = models.ForeignKey(
        IncidentAssignment,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='activities'
    )
    responder = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='assistance_activities',
        db_index=True
    )
    status = models.CharField(
        max_length=30,
        choices=ProgressStatus.choices,
        default=ProgressStatus.ACCEPTED,
        db_index=True
    )
    notes = models.TextField(blank=True)
    latitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    longitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'assistance_activities'
        ordering = ['created_at']

    def __str__(self):
        return f"Activity #{self.id} [Incident #{self.incident_id}]: {self.status} by {self.responder.username}"
