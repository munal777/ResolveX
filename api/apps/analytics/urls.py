from django.urls import path

from apps.analytics.views import (
    AnalyticsOverviewAPIView,
    DepartmentAnalyticsAPIView,
    RecurringIssuesAnalyticsAPIView,
    TechnicianAnalyticsAPIView,
)

urlpatterns = [
    path('overview/', AnalyticsOverviewAPIView.as_view(), name='analytics-overview'),
    path('departments/', DepartmentAnalyticsAPIView.as_view(), name='analytics-departments'),
    path('technicians/', TechnicianAnalyticsAPIView.as_view(), name='analytics-technicians'),
    path('recurring-issues/', RecurringIssuesAnalyticsAPIView.as_view(), name='analytics-recurring-issues'),
]
