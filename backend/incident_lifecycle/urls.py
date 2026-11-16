from django.urls import path

from .views import IncidentCloseView, IncidentClosureView, IncidentHistoryView, IncidentLifecycleView, IncidentDetailsView, IncidentEvidenceView, IncidentEvidenceDownloadView

urlpatterns = [
    path('incidents/<int:pk>/lifecycle/', IncidentLifecycleView.as_view(), name='incident-lifecycle'),
    path('incidents/<int:pk>/history/', IncidentHistoryView.as_view(), name='incident-history'),
    path('incidents/<int:pk>/closure/', IncidentClosureView.as_view(), name='incident-closure'),
    path('incidents/<int:pk>/close/', IncidentCloseView.as_view(), name='incident-close'),
    path('incidents/<int:pk>/details/', IncidentDetailsView.as_view(), name='incident-details'),
    path('incidents/<int:pk>/evidence/', IncidentEvidenceView.as_view(), name='incident-evidence'),
    path('incidents/<int:pk>/evidence/<int:evidence_id>/download/', IncidentEvidenceDownloadView.as_view(), name='incident-evidence-download'),
]
