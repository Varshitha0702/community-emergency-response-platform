from django.conf import settings
from django.db import models

from incidents.models import Incident


class IncidentStatusHistory(models.Model):
    """Append-only log of every status / escalation-stage change of an incident (Step 6: history)."""
    incident = models.ForeignKey(Incident, on_delete=models.CASCADE, related_name='status_history')
    from_status = models.CharField(max_length=25, blank=True)
    to_status = models.CharField(max_length=25)
    from_stage = models.CharField(max_length=30, blank=True)
    to_stage = models.CharField(max_length=30, blank=True)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='incident_status_changes')
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'incident_status_history'
        ordering = ['created_at', 'id']

    def __str__(self):
        return f"Incident #{self.incident_id}: {self.from_status or '-'} -> {self.to_status}"


class IncidentClosure(models.Model):
    """
    Closure documentation. A draft is created automatically when the incident becomes RESOLVED,
    it is editable while the incident is RESOLVED, and frozen once final_status == CLOSED.
    """
    FINAL_CLOSED = 'CLOSED'

    class ResolutionType(models.TextChoices):
        RESOLVED_ON_SITE = 'RESOLVED_ON_SITE', 'Resolved On Site'
        MEDICAL_TRANSFER = 'MEDICAL_TRANSFER', 'Transferred to Medical Care'
        REFERRED_TO_AUTHORITIES = 'REFERRED_TO_AUTHORITIES', 'Referred to Police / Fire / Authorities'
        FALSE_ALARM = 'FALSE_ALARM', 'False Alarm'
        RESIDENT_SAFE = 'RESIDENT_SAFE', 'Resident Confirmed Safe'
        OTHER = 'OTHER', 'Other'

    class ResidentCondition(models.TextChoices):
        SAFE = 'SAFE', 'Safe / No Injury'
        TREATED_ON_SITE = 'TREATED_ON_SITE', 'Treated On Site'
        HOSPITALIZED = 'HOSPITALIZED', 'Hospitalized'
        UNKNOWN = 'UNKNOWN', 'Unknown'

    incident = models.OneToOneField(Incident, on_delete=models.CASCADE, related_name='closure')
    resolution_type = models.CharField(max_length=30, choices=ResolutionType.choices,
                                       default=ResolutionType.RESOLVED_ON_SITE)
    resident_condition = models.CharField(max_length=20, choices=ResidentCondition.choices,
                                          default=ResidentCondition.UNKNOWN)
    resolution_summary = models.TextField(blank=True)
    actions_taken = models.TextField(blank=True)
    closure_notes = models.TextField(blank=True)
    follow_up_required = models.BooleanField(default=False)
    follow_up_notes = models.TextField(blank=True)
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='resolved_incident_closures')
    resolved_at = models.DateTimeField(null=True, blank=True)
    closed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='finalized_incident_closures')
    closed_at = models.DateTimeField(null=True, blank=True)
    final_status = models.CharField(max_length=25, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'incident_closures'

    @property
    def is_final(self):
        return self.final_status == self.FINAL_CLOSED

    def __str__(self):
        return f"Closure for Incident #{self.incident_id} ({self.final_status or 'DRAFT'})"


class IncidentDetails(models.Model):
    """Member 3-owned supplemental fields; keeps the shared incidents app unchanged."""
    incident = models.OneToOneField(Incident, on_delete=models.CASCADE, related_name='lifecycle_details')
    title = models.CharField(max_length=200, blank=True)
    location_text = models.CharField(max_length=500, blank=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'incident_lifecycle_details'

    def __str__(self):
        return self.title or f'Incident details #{self.incident_id}'


class IncidentEvidence(models.Model):
    """Evidence files uploaded for an incident (images/documents)."""
    incident = models.ForeignKey(Incident, on_delete=models.CASCADE, related_name='lifecycle_evidence')
    file = models.FileField(upload_to='incident_evidence/%Y/%m/')
    original_name = models.CharField(max_length=255)
    content_type = models.CharField(max_length=120, blank=True)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'incident_evidence'
        ordering = ['-uploaded_at']

    def __str__(self):
        return self.original_name
