from django.contrib import admin
from .models import Incident, SOSAlert


@admin.register(SOSAlert)
class SOSAlertAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'resident',
        'society',
        'category',
        'is_active',
        'created_at',
    )
    list_filter = (
        'category',
        'is_active',
        'society',
        'created_at',
    )
    search_fields = (
        'id',
        'resident__username',
        'resident__first_name',
        'resident__last_name',
        'resident__phone_number',
        'society__name',
        'message',
    )
    readonly_fields = (
        'id',
        'created_at',
        'location_captured_at',
    )
    ordering = ('-created_at',)
    date_hierarchy = 'created_at'


@admin.register(Incident)
class IncidentAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'society',
        'status',
        'escalation_stage',
        'assigned_responder',
        'created_at',
    )
    list_filter = (
        'status',
        'escalation_stage',
        'society',
        'escalation_status',
        'created_at',
    )
    search_fields = (
        'id',
        'society__name',
        'assigned_responder__username',
        'assigned_responder__first_name',
        'assigned_responder__last_name',
        'sos_alert__resident__username',
        'closure_notes',
    )
    readonly_fields = (
        'id',
        'created_at',
        'updated_at',
        'acknowledged_at',
        'resolved_at',
        'guardian_responded_at',
    )
    ordering = ('-created_at',)
    date_hierarchy = 'created_at'
