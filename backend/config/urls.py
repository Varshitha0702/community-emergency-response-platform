"""
URL configuration for Community Emergency Response Platform project.

Includes health-check endpoint, OpenAPI 3 schema, Swagger UI, and modular API routers.
"""
from django.contrib import admin
from django.urls import path, include
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

urlpatterns = [
    path('admin/', admin.site.urls),

    # Health Check API (Health of application, PostgreSQL connection, Celery/Redis)
    path('api/v1/health/', include('core.urls')),

    # Auth & Account Management (supports both api/v1/auth/ and api/auth/)
    path('api/v1/auth/', include('accounts.urls')),
    path('api/auth/', include('accounts.urls')),

    # Societies, Blocks, Towers & Flats Hierarchy (supports both api/v1/ and api/ routing)
    path('api/v1/', include('societies.urls')),
    path('api/', include('societies.urls')),

    # SOS Alerting, Incidents & Notifications
    # SOS Alerting, Incidents & Notifications (supports both api/v1/ and api/ routing)
    # Incident lifecycle & closure (Milestone 3 Steps 5-6)
    path('api/v1/', include('incident_lifecycle.urls')),
    path('api/', include('incident_lifecycle.urls')),

    path('api/v1/', include('incidents.urls')),
    path('api/', include('incidents.urls')),

    # OpenAPI 3.0 Documentation & Interactive Swagger UI
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),
]

