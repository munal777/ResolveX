from django.urls import path

from apps.accounts.views import (
    ChangePasswordAPIView,
    LoginAPIView,
    LogoutAPIView,
    ProfileAPIView,
    TechnicianListAPIView,
    TokenRefreshAPIView,
    UserDetailAPIView,
    UserListCreateAPIView,
)

urlpatterns = [
    # Authentication & Profile
    path('auth/login/', LoginAPIView.as_view(), name='auth-login'),
    path('auth/refresh/', TokenRefreshAPIView.as_view(), name='auth-refresh'),
    path('auth/logout/', LogoutAPIView.as_view(), name='auth-logout'),
    path('auth/me/', ProfileAPIView.as_view(), name='auth-me'),
    path('auth/change-password/', ChangePasswordAPIView.as_view(), name='auth-change-password'),
    # User Directory & Technician Roster
    path('users/', UserListCreateAPIView.as_view(), name='user-list-create'),
    path('users/technicians/', TechnicianListAPIView.as_view(), name='technician-list'),
    path('users/<int:pk>/', UserDetailAPIView.as_view(), name='user-detail'),
]
