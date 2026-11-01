from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    SOSTriggerView,
    ResidentIncidentsView,
    IncidentViewSet,
    NotificationViewSet,
    CommunityAssistanceRequestViewSet,
    GuardianInvitationViewSet,
    DeviceTokenViewSet,
    NotificationJobViewSet,
    SystemEventsPollView,
    SystemEventsStreamView,
)

router = DefaultRouter()
router.register(r'incidents', IncidentViewSet, basename='incident')
router.register(r'notifications', NotificationViewSet, basename='notification')
router.register(r'notification-jobs', NotificationJobViewSet, basename='notification-job')
router.register(r'device-tokens', DeviceTokenViewSet, basename='device-token')
router.register(r'community-requests', CommunityAssistanceRequestViewSet, basename='community-request')
router.register(r'guardian-invitations', GuardianInvitationViewSet, basename='guardian-invitation')

urlpatterns = [
    path('sos/trigger/', SOSTriggerView.as_view(), name='sos-trigger'),
    path('incidents/sos/', SOSTriggerView.as_view(), name='incidents-sos'),
    path('resident/incidents/', ResidentIncidentsView.as_view(), name='resident-incidents'),
    path('events/poll/', SystemEventsPollView.as_view(), name='events-poll'),
    path('events/stream/', SystemEventsStreamView.as_view(), name='events-stream'),
    path('incidents/<int:pk>/notifications/retry/', IncidentViewSet.as_view({'post': 'retry_notifications'}), name='incident-notifications-retry'),
    path('notifications/<int:pk>/read/', NotificationViewSet.as_view({'patch': 'mark_read_patch', 'post': 'mark_read_patch'}), name='notification-mark-read-patch'),
    path('', include(router.urls)),
]

