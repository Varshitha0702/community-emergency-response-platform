from rest_framework import serializers

from .models import IncidentClosure, IncidentStatusHistory, IncidentDetails, IncidentEvidence


def _name(user):
    return (user.get_full_name() or user.username) if user else None


class IncidentStatusHistorySerializer(serializers.ModelSerializer):
    from_status_display = serializers.SerializerMethodField()
    to_status_display = serializers.SerializerMethodField()
    changed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = IncidentStatusHistory
        fields = ['id', 'incident', 'from_status', 'from_status_display', 'to_status', 'to_status_display',
                  'from_stage', 'to_stage', 'changed_by', 'changed_by_name', 'notes', 'created_at']
        read_only_fields = fields

    @staticmethod
    def _label(value):
        labels = {'OPEN': 'Reported', 'ACKNOWLEDGED': 'Acknowledged', 'ACCEPTED': 'Assigned',
                  'ACTIVE_RESPONSE': 'In Progress', 'ESCALATED': 'Escalated',
                  'RESOLVED': 'Resolved', 'CLOSED': 'Closed', 'CANCELLED': 'Cancelled'}
        return labels.get(value, value.replace('_', ' ').title()) if value else value

    def get_from_status_display(self, obj):
        return self._label(obj.from_status)

    def get_to_status_display(self, obj):
        return self._label(obj.to_status)

    def get_changed_by_name(self, obj):
        return _name(obj.changed_by) or 'System'


class IncidentClosureSerializer(serializers.ModelSerializer):
    resolution_type_display = serializers.CharField(source='get_resolution_type_display', read_only=True)
    resident_condition_display = serializers.CharField(source='get_resident_condition_display', read_only=True)
    resolved_by_name = serializers.SerializerMethodField()
    closed_by_name = serializers.SerializerMethodField()
    is_final = serializers.BooleanField(read_only=True)

    class Meta:
        model = IncidentClosure
        fields = ['id', 'incident', 'resolution_type', 'resolution_type_display',
                  'resident_condition', 'resident_condition_display', 'resolution_summary',
                  'actions_taken', 'closure_notes', 'follow_up_required', 'follow_up_notes',
                  'resolved_by', 'resolved_by_name', 'resolved_at', 'closed_by', 'closed_by_name',
                  'closed_at', 'final_status', 'is_final', 'created_at', 'updated_at']
        read_only_fields = fields

    def get_resolved_by_name(self, obj):
        return _name(obj.resolved_by)

    def get_closed_by_name(self, obj):
        return _name(obj.closed_by)


class IncidentClosureWriteSerializer(serializers.Serializer):
    resolution_type = serializers.ChoiceField(choices=IncidentClosure.ResolutionType.choices, required=False)
    resident_condition = serializers.ChoiceField(choices=IncidentClosure.ResidentCondition.choices, required=False)
    resolution_summary = serializers.CharField(required=False, allow_blank=True, max_length=5000)
    actions_taken = serializers.CharField(required=False, allow_blank=True, max_length=5000)
    closure_notes = serializers.CharField(required=False, allow_blank=True, max_length=5000)
    follow_up_required = serializers.BooleanField(required=False)
    follow_up_notes = serializers.CharField(required=False, allow_blank=True, max_length=2000)

    def validate(self, attrs):
        for key in ('resolution_summary', 'actions_taken', 'closure_notes', 'follow_up_notes'):
            if key in attrs:
                attrs[key] = attrs[key].strip()
        return attrs


class IncidentDetailsSerializer(serializers.ModelSerializer):
    updated_by_name = serializers.SerializerMethodField()
    class Meta:
        model = IncidentDetails
        fields = ['id', 'incident', 'title', 'location_text', 'updated_by', 'updated_by_name', 'created_at', 'updated_at']
        read_only_fields = ['id', 'incident', 'updated_by', 'updated_by_name', 'created_at', 'updated_at']
    def get_updated_by_name(self, obj):
        return _name(obj.updated_by)


class IncidentEvidenceSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.SerializerMethodField()
    download_url = serializers.SerializerMethodField()
    class Meta:
        model = IncidentEvidence
        fields = ['id', 'incident', 'original_name', 'content_type', 'download_url', 'uploaded_by', 'uploaded_by_name', 'uploaded_at']
        read_only_fields = ['id', 'incident', 'original_name', 'content_type', 'uploaded_by', 'uploaded_by_name', 'uploaded_at']
    def get_uploaded_by_name(self, obj):
        return _name(obj.uploaded_by)

    def get_download_url(self, obj):
        from django.urls import reverse
        return reverse('incident-evidence-download', kwargs={'pk': obj.incident_id, 'evidence_id': obj.id})
