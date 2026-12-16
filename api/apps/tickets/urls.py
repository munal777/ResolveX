from django.urls import path

from apps.tickets.views import (
    NotificationListAPIView,
    NotificationMarkAllReadAPIView,
    NotificationMarkReadAPIView,
    TicketActivityLogListAPIView,
    TicketAssignAPIView,
    TicketCommentListCreateAPIView,
    TicketDetailAPIView,
    TicketListCreateAPIView,
    TicketRespondInfoAPIView,
    TicketReviewAPIView,
    TicketTechnicianStatusAPIView,
    TicketVerifyResolutionAPIView,
)

urlpatterns = [
    # Problem Reports & Workflow Actions (GenericAPIView-only)
    path('tickets/', TicketListCreateAPIView.as_view(), name='ticket-list-create'),
    path('tickets/<int:pk>/', TicketDetailAPIView.as_view(), name='ticket-detail'),
    path('tickets/<int:pk>/review/', TicketReviewAPIView.as_view(), name='ticket-review'),
    path('tickets/<int:pk>/respond-info/', TicketRespondInfoAPIView.as_view(), name='ticket-respond-info'),
    path('tickets/<int:pk>/assign/', TicketAssignAPIView.as_view(), name='ticket-assign'),
    path('tickets/<int:pk>/status/', TicketTechnicianStatusAPIView.as_view(), name='ticket-status'),
    path('tickets/<int:pk>/verify/', TicketVerifyResolutionAPIView.as_view(), name='ticket-verify'),
    path('tickets/<int:pk>/comments/', TicketCommentListCreateAPIView.as_view(), name='ticket-comments'),
    path('tickets/<int:pk>/history/', TicketActivityLogListAPIView.as_view(), name='ticket-history'),
    # In-App Notifications
    path('notifications/', NotificationListAPIView.as_view(), name='notification-list'),
    path('notifications/read-all/', NotificationMarkAllReadAPIView.as_view(), name='notification-read-all'),
    path('notifications/<int:pk>/read/', NotificationMarkReadAPIView.as_view(), name='notification-mark-read'),
]
