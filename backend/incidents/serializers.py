from rest_framework import serializers
from .models import (
    SOSAlert,
    Incident,
    IncidentDiscussion,
    NotificationRecord,
    CommunityAssistanceRequest,
    GuardianInvitation,
    EscalationEvent,
    IncidentAssignment,
    AssistanceActivity,
)

class SOSAlertSerializer(serializers.ModelSerializer):
    resident_name = serializers.CharField(source='resident.get_full_name', read_only=True)
    resident_phone = serializers.CharField(source='resident.phone_number', read_only=True)
    society_name = serializers.CharField(source='society.name', read_only=True)
    category_display = serializers.CharField(source='get_category_display', read_only=True)

    class Meta:
        model = SOSAlert
        fields = [
            'id',
            'idempotency_key',
            'resident',
            'resident_name',
            'resident_phone',
            'society',
            'society_name',
            'category',
            'category_display',
            'message',
            'latitude',
            'longitude',
            'accuracy_meters',
            'location_captured_at',
            'is_active',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class IncidentDiscussionSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    author_role = serializers.CharField(source='author.primary_role', read_only=True)
    author_role_display = serializers.CharField(source='author.get_primary_role_display', read_only=True)
    is_system = serializers.SerializerMethodField()

    def get_author_name(self, obj):
        if not obj.author:
            return "System Notification"
        full = obj.author.get_full_name()
        return full.strip() if full and full.strip() else obj.author.username

    def get_is_system(self, obj):
        msg = (obj.message or '').strip()
        # Checks for automated system markers or assistance updates
        return (
            not obj.author
            or msg.startswith('[Assistance Update')
            or msg.startswith('[System')
            or 'has accepted the incident and is responding' in msg
            or 'declined/released the assignment' in msg
            or 'responded to the emergency alert. Automatic escalation stopped' in msg
            or 'Incident resolved by' in msg
        )

    class Meta:
        model = IncidentDiscussion
        fields = [
            'id',
            'incident',
            'author',
            'author_name',
            'author_role',
            'author_role_display',
            'is_system',
            'message',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class IncidentAssignmentSerializer(serializers.ModelSerializer):
    responder_name = serializers.CharField(source='responder.get_full_name', read_only=True)
    responder_username = serializers.CharField(source='responder.username', read_only=True)
    responder_phone = serializers.CharField(source='responder.phone_number', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = IncidentAssignment
        fields = [
            'id',
            'incident',
            'responder',
            'responder_name',
            'responder_username',
            'responder_phone',
            'responder_role',
            'status',
            'status_display',
            'assigned_at',
            'accepted_at',
            'rejected_at',
            'rejection_reason',
            'notes',
        ]
        read_only_fields = ['id', 'assigned_at', 'accepted_at', 'rejected_at']


class AssistanceActivitySerializer(serializers.ModelSerializer):
    responder_name = serializers.CharField(source='responder.get_full_name', read_only=True)
    responder_username = serializers.CharField(source='responder.username', read_only=True)
    responder_role = serializers.CharField(source='responder.primary_role', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = AssistanceActivity
        fields = [
            'id',
            'incident',
            'assignment',
            'responder',
            'responder_name',
            'responder_username',
            'responder_role',
            'status',
            'status_display',
            'notes',
            'latitude',
            'longitude',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class IncidentSerializer(serializers.ModelSerializer):
    sos_alert = SOSAlertSerializer(read_only=True)
    responder_name = serializers.SerializerMethodField()
    assigned_responder_id = serializers.IntegerField(source='assigned_responder.id', read_only=True, allow_null=True)
    discussions = IncidentDiscussionSerializer(many=True, read_only=True)
    assignments = IncidentAssignmentSerializer(many=True, read_only=True)
    assistance_activities = AssistanceActivitySerializer(many=True, read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    stage_display = serializers.CharField(source='get_escalation_stage_display', read_only=True)

    def get_responder_name(self, obj):
        if not obj.assigned_responder:
            return None
        return obj.assigned_responder.get_full_name() or obj.assigned_responder.username

    # Flattened read-only convenience fields for frontend components and direct API callers
    category = serializers.CharField(source='sos_alert.category', read_only=True)
    category_display = serializers.CharField(source='sos_alert.get_category_display', read_only=True)
    message = serializers.CharField(source='sos_alert.message', read_only=True)
    description = serializers.CharField(source='sos_alert.message', read_only=True)
    resident_name = serializers.CharField(source='sos_alert.resident.get_full_name', read_only=True)
    resident_phone = serializers.CharField(source='sos_alert.resident.phone_number', read_only=True)
    flat_display = serializers.SerializerMethodField()
    society_name = serializers.CharField(source='society.name', read_only=True)
    latitude = serializers.DecimalField(source='sos_alert.latitude', max_digits=10, decimal_places=7, read_only=True, allow_null=True)
    longitude = serializers.DecimalField(source='sos_alert.longitude', max_digits=10, decimal_places=7, read_only=True, allow_null=True)
    location_captured_at = serializers.DateTimeField(source='sos_alert.location_captured_at', read_only=True, allow_null=True)

    class Meta:
        model = Incident
        fields = [
            'id',
            'sos_alert',
            'society',
            'society_name',
            'category',
            'category_display',
            'message',
            'description',
            'resident_name',
            'resident_phone',
            'flat_display',
            'latitude',
            'longitude',
            'location_captured_at',
            'status',
            'status_display',
            'escalation_stage',
            'stage_display',
            'assigned_responder',
            'assigned_responder_id',
            'responder_name',
            'responder_role',
            'acknowledged_at',
            'resolved_at',
            'closure_notes',
            'escalation_level',
            'escalation_status',
            'response_deadline',
            'guardian_responded_at',
            'responding_guardian',
            'custom_t1_timeout',
            'custom_t2_timeout',
            'current_assistance_status',
            'assignments',
            'assistance_activities',
            'discussions',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_flat_display(self, obj):
        resident = obj.sos_alert.resident
        if hasattr(resident, 'resident_profile') and resident.resident_profile.current_flat:
            return str(resident.resident_profile.current_flat)
        return 'Community Flat'


class CommunityAssistanceRequestSerializer(serializers.ModelSerializer):
    resident_name = serializers.CharField(source='resident.get_full_name', read_only=True)
    resident_phone = serializers.CharField(source='resident.phone_number', read_only=True)
    society_name = serializers.CharField(source='society.name', read_only=True)
    volunteer_name = serializers.CharField(source='assigned_volunteer.get_full_name', read_only=True, allow_null=True)
    category_display = serializers.CharField(source='get_category_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = CommunityAssistanceRequest
        fields = [
            'id',
            'resident',
            'resident_name',
            'resident_phone',
            'society',
            'society_name',
            'category',
            'category_display',
            'description',
            'status',
            'status_display',
            'assigned_volunteer',
            'volunteer_name',
            'accepted_at',
            'completed_at',
            'resolution_notes',
            'created_at',
        ]
        read_only_fields = ['id', 'resident', 'society', 'created_at']


class GuardianInvitationSerializer(serializers.ModelSerializer):
    resident_name = serializers.CharField(source='resident.get_full_name', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = GuardianInvitation
        fields = [
            'id',
            'resident',
            'resident_name',
            'guardian_name',
            'guardian_phone',
            'guardian_email',
            'priority_tier',
            'status',
            'status_display',
            'invitation_token',
            'created_at',
            'responded_at',
        ]
        read_only_fields = ['id', 'resident', 'invitation_token', 'created_at', 'responded_at']


class NotificationDeliveryJobSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    channel_display = serializers.CharField(source='get_channel_display', read_only=True)

    class Meta:
        from .models import NotificationDeliveryJob
        model = NotificationDeliveryJob
        fields = [
            'id',
            'notification',
            'recipient',
            'incident',
            'channel',
            'channel_display',
            'status',
            'status_display',
            'provider_name',
            'provider_message_id',
            'retry_count',
            'sent_at',
            'delivered_at',
            'acknowledged_at',
            'failed_at',
            'error_message',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class NotificationRecordSerializer(serializers.ModelSerializer):
    recipient_name = serializers.CharField(source='recipient.get_full_name', read_only=True)
    delivery_jobs = NotificationDeliveryJobSerializer(many=True, read_only=True)

    class Meta:
        model = NotificationRecord
        fields = [
            'id',
            'recipient',
            'recipient_name',
            'incident',
            'title',
            'body',
            'channel',
            'is_read',
            'read_at',
            'created_at',
            'delivery_jobs',
        ]
        read_only_fields = ['id', 'created_at', 'delivery_jobs']


class DeviceTokenSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import DeviceToken
        model = DeviceToken
        fields = [
            'id',
            'user',
            'token',
            'platform',
            'endpoint',
            'p256dh_key',
            'auth_key',
            'is_active',
            'created_at',
            'last_used_at',
        ]
        read_only_fields = ['id', 'user', 'created_at', 'last_used_at']


class SystemEventSerializer(serializers.ModelSerializer):
    event_type_display = serializers.CharField(source='get_event_type_display', read_only=True)

    class Meta:
        from .models import SystemEvent
        model = SystemEvent
        fields = [
            'id',
            'event_type',
            'event_type_display',
            'society',
            'incident',
            'community_request',
            'payload',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']



class EscalationEventSerializer(serializers.ModelSerializer):
    event_type_display = serializers.CharField(source='get_event_type_display', read_only=True)
    target_user_name = serializers.CharField(source='target_user.get_full_name', read_only=True, allow_null=True)

    class Meta:
        model = EscalationEvent
        fields = [
            'id',
            'incident',
            'level',
            'stage',
            'event_type',
            'event_type_display',
            'target_name',
            'target_phone',
            'target_user',
            'target_user_name',
            'response_deadline',
            'notes',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class ConfigureResponseWindowSerializer(serializers.Serializer):
    t1_timeout = serializers.IntegerField(required=False, min_value=5, max_value=3600)
    t2_timeout = serializers.IntegerField(required=False, min_value=5, max_value=3600)
