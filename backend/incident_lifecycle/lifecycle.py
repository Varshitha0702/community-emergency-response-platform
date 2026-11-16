"""
Lifecycle rules for Step 5 (Incident Lifecycle Management).

    OPEN -> ACTIVE_RESPONSE -> (ESCALATED) -> RESOLVED -> CLOSED

OPEN/ACKNOWLEDGED/ACCEPTED/ACTIVE_RESPONSE/ESCALATED/RESOLVED/CANCELLED are the existing
`Incident.status` values. CLOSED is the final closure status held on IncidentClosure.final_status,
so the existing Incident model is left untouched.
"""
from incidents.models import Incident

S = Incident.Status
CLOSED = 'CLOSED'

ALLOWED_TRANSITIONS = {
    S.OPEN: [S.ACKNOWLEDGED, S.ACCEPTED, S.ACTIVE_RESPONSE, S.ESCALATED, S.RESOLVED, S.CANCELLED],
    S.ACKNOWLEDGED: [S.ACCEPTED, S.ACTIVE_RESPONSE, S.ESCALATED, S.RESOLVED, S.CANCELLED],
    S.ACCEPTED: [S.ACTIVE_RESPONSE, S.ESCALATED, S.RESOLVED, S.CANCELLED],
    S.ACTIVE_RESPONSE: [S.OPEN, S.ESCALATED, S.RESOLVED, S.CANCELLED],
    S.ESCALATED: [S.ACKNOWLEDGED, S.ACCEPTED, S.ACTIVE_RESPONSE, S.RESOLVED, S.CANCELLED],
    S.RESOLVED: [CLOSED],
    S.CANCELLED: [],
}

PHASES = [
    ('OPEN', 'Reported'),
    ('ACTIVE_RESPONSE', 'In Progress'),
    ('ESCALATED', 'Escalated'),
    ('RESOLVED', 'Resolved'),
    ('CLOSED', 'Closed'),
]

_PHASE_OF_STATUS = {
    S.OPEN: 'OPEN',
    S.ACKNOWLEDGED: 'ACTIVE_RESPONSE',
    S.ACCEPTED: 'ACTIVE_RESPONSE',
    S.ACTIVE_RESPONSE: 'ACTIVE_RESPONSE',
    S.ESCALATED: 'ESCALATED',
    S.RESOLVED: 'RESOLVED',
    S.CANCELLED: 'CANCELLED',
    CLOSED: 'CLOSED',
}


def phase_for_status(status_value):
    return _PHASE_OF_STATUS.get(status_value, 'OPEN')


def is_closed(incident):
    closure = getattr(incident, 'closure', None) if hasattr(incident, 'closure') else None
    return bool(closure and closure.is_final)


def effective_status(incident):
    return CLOSED if is_closed(incident) else incident.status


def allowed_next(incident):
    return [str(s) for s in ALLOWED_TRANSITIONS.get(effective_status(incident), [])]


def can_close(incident):
    return effective_status(incident) == S.RESOLVED


def build_lifecycle(incident):
    history = list(incident.status_history.all())
    reached = {}
    for h in history:
        reached.setdefault(phase_for_status(h.to_status), h.created_at)
        if h.to_stage and h.from_stage and h.to_stage != h.from_stage:
            reached.setdefault('ESCALATED', h.created_at)
    if incident.resolved_at:
        reached.setdefault('RESOLVED', incident.resolved_at)

    status_now = effective_status(incident)
    current = phase_for_status(status_now)
    phases = [{
        'key': key, 'label': label,
        'reached': key in reached or key == current,
        'current': key == current,
        'reached_at': reached.get(key),
        'optional': key == 'ESCALATED',   # escalation only happens when guardians don't respond
    } for key, label in PHASES]
    display_labels = {
        S.OPEN: 'Reported', S.ACKNOWLEDGED: 'Acknowledged',
        S.ACCEPTED: 'Assigned', S.ACTIVE_RESPONSE: 'In Progress',
        S.ESCALATED: 'Escalated', S.RESOLVED: 'Resolved',
        S.CANCELLED: 'Cancelled', CLOSED: 'Closed',
    }
    return {
        'incident_id': incident.id,
        'status': status_now,
        'status_display': display_labels.get(status_now, str(status_now).replace('_', ' ').title()),
        'current_phase': current,
        'escalation_stage': incident.escalation_stage,
        'is_terminal': status_now in (CLOSED, S.CANCELLED),
        'allowed_transitions': allowed_next(incident),
        'phases': phases,
        'can_close': can_close(incident),
    }
