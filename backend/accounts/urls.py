from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from .views import (
    RegisterView,
    SecurityStaffRegistrationView,
    SocietyAdminRegistrationView,
    SecurityStaffListView,
    CustomTokenObtainPairView,
    FirebaseAuthBridgeView,
    CurrentUserProfileView,
    EmergencyContactViewSet,
    PasswordResetRequestView,
    PasswordResetConfirmView,
    VolunteerAvailabilityView,
    VolunteerListView,
)

router = DefaultRouter()
router.register(r'contacts', EmergencyContactViewSet, basename='emergency-contact')

urlpatterns = [
    path('register/', RegisterView.as_view(), name='auth-register'),
    path('security-register/', SecurityStaffRegistrationView.as_view(), name='auth-security-register'),
    path('security/register/', SecurityStaffRegistrationView.as_view(), name='auth-security-register-alt'),
    path('society-admin-register/', SocietyAdminRegistrationView.as_view(), name='auth-society-admin-register'),
    path('society-admin/register/', SocietyAdminRegistrationView.as_view(), name='auth-society-admin-register-alt'),
    path('security-staff/', SecurityStaffListView.as_view(), name='auth-security-staff-list'),
    path('firebase/', FirebaseAuthBridgeView.as_view(), name='auth-firebase'),
    path('login/', CustomTokenObtainPairView.as_view(), name='token-obtain-pair'),
    path('token/refresh/', TokenRefreshView.as_view(authentication_classes=[]), name='token-refresh'),
    path('me/', CurrentUserProfileView.as_view(), name='current-user-profile'),
    path('volunteer/availability/', VolunteerAvailabilityView.as_view(), name='volunteer-availability'),
    path('volunteers/', VolunteerListView.as_view(), name='volunteers-list'),
    path('password/reset/', PasswordResetRequestView.as_view(), name='password-reset-request'),
    path('password/reset/confirm/', PasswordResetConfirmView.as_view(), name='password-reset-confirm'),
    path('', include(router.urls)),
]
