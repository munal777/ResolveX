from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

urlpatterns = [
    path('admin/', admin.site.urls),
    # OpenAPI 3.0 Documentation
    path('api/schema/', SpectacularAPIView.as_view(), name='openapi-schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='openapi-schema'), name='swagger-ui'),
    path('api/redoc/', SpectacularRedocView.as_view(url_name='openapi-schema'), name='redoc'),
    # Versioned ResolveX REST API (GenericAPIView-based)
    path('api/v1/', include('apps.accounts.urls')),
    path('api/v1/', include('apps.organizations.urls')),
    path('api/v1/', include('apps.tickets.urls')),
    path('api/v1/analytics/', include('apps.analytics.urls')),
]
