from django.apps import AppConfig


class IncidentLifecycleConfig(AppConfig):
    """
    Milestone 3 - Member 3 (Pujitha):
      Step 5: Incident Lifecycle Management (open, active response, escalated, resolved)
      Step 6: Closure Documentation (resolution details, closure notes, history, final closure status)

    Self-contained add-on: it observes the existing `incidents.Incident` model and adds new
    endpoints. It does not modify the existing incidents app.
    """
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'incident_lifecycle'
    verbose_name = 'Incident Lifecycle & Closure'

    def ready(self):
        from . import signals  # noqa: F401
