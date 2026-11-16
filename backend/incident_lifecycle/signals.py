"""
Observes the existing Incident model so nothing in the incidents app has to change:
 - logs every status / escalation-stage change to IncidentStatusHistory
 - creates the closure draft when an incident becomes RESOLVED
"""
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver

from incidents.models import Incident

from .models import IncidentClosure, IncidentStatusHistory


@receiver(pre_save, sender=Incident)
def remember_previous_state(sender, instance, **kwargs):
    instance._lc_prev_status = ''
    instance._lc_prev_stage = ''
    if instance.pk:
        prev = Incident.objects.filter(pk=instance.pk).values('status', 'escalation_stage').first()
        if prev:
            instance._lc_prev_status = prev['status']
            instance._lc_prev_stage = prev['escalation_stage']


@receiver(post_save, sender=Incident)
def log_incident_lifecycle(sender, instance, created, raw=False, **kwargs):
    if raw:
        return
    prev_status = getattr(instance, '_lc_prev_status', '')
    prev_stage = getattr(instance, '_lc_prev_stage', '')
    status_changed = created or instance.status != prev_status
    stage_changed = (not created) and instance.escalation_stage != prev_stage

    if status_changed or stage_changed:
        if created:
            actor, notes = instance.sos_alert.resident, 'Incident opened from SOS alert.'
        else:
            # Prefer explicit request-level actor passed via _lc_actor when available;
            # never guess actor from assigned_responder when no request context is provided.
            actor = getattr(instance, '_lc_actor', None)
            if hasattr(instance, '_lc_actor'):
                instance._lc_actor = None
            actor_suffix = '' if actor else ' (actor not available in model signal)'
            if status_changed:
                notes = f"Status changed from {prev_status} to {instance.status}{actor_suffix}."
            else:
                notes = f"Escalated from {prev_stage} to {instance.escalation_stage}{actor_suffix}."
        IncidentStatusHistory.objects.create(
            incident=instance,
            from_status='' if created else prev_status,
            to_status=instance.status,
            from_stage='' if created else prev_stage,
            to_stage=instance.escalation_stage,
            changed_by=actor,
            notes=notes,
        )
        instance._lc_prev_status = instance.status
        instance._lc_prev_stage = instance.escalation_stage

    if instance.status == Incident.Status.RESOLVED:
        closure, made = IncidentClosure.objects.get_or_create(
            incident=instance,
            defaults={
                'resolution_summary': instance.closure_notes or '',
                'closure_notes': instance.closure_notes or '',
                'resolved_by': instance.assigned_responder,
                'resolved_at': instance.resolved_at,
            },
        )
        # Resolution text may be written in the same save or just after: keep a draft in step
        if not made and not closure.is_final and instance.closure_notes and not closure.resolution_summary:
            closure.resolution_summary = instance.closure_notes
            closure.save(update_fields=['resolution_summary', 'updated_at'])
