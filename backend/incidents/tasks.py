import logging
from celery import shared_task
from .services import escalate_incident, check_and_escalate_open_incidents

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=10)
def escalate_incident_task(self, incident_id, target_stage=None, custom_t1=None, custom_t2=None):
    """
    Celery task to evaluate and escalate a specific incident when its stage timeout expires.
    Uses select_for_update and idempotency guards in escalate_incident.
    """
    logger.info(f"[Celery] Executing escalate_incident_task for Incident #{incident_id} (target_stage={target_stage}, t1={custom_t1}, t2={custom_t2})")
    try:
        success, message = escalate_incident(
            incident_id,
            target_stage=target_stage,
            custom_t1=custom_t1,
            custom_t2=custom_t2
        )
        logger.info(f"[Celery] Result for Incident #{incident_id}: success={success}, message={message}")
        return {'incident_id': incident_id, 'success': success, 'message': message}
    except Exception as exc:
        logger.error(f"[Celery] Error in escalate_incident_task for Incident #{incident_id}: {exc}", exc_info=True)
        raise self.retry(exc=exc)


@shared_task
def check_and_escalate_incidents():
    """
    Periodic safety-net Celery Beat task that checks all unacknowledged open/escalated incidents
    and advances any whose stage timeout has elapsed.
    """
    logger.debug("[Celery] Running periodic check_and_escalate_incidents sweeper...")
    try:
        count = check_and_escalate_open_incidents()
        return {'escalated_count': count}
    except Exception as exc:
        logger.error(f"[Celery] Error in check_and_escalate_incidents: {exc}", exc_info=True)
        return {'error': str(exc)}
