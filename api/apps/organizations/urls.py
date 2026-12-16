from django.urls import path

from apps.organizations.views import (
    DepartmentDetailAPIView,
    DepartmentListCreateAPIView,
    EquipmentDetailAPIView,
    EquipmentListCreateAPIView,
)

urlpatterns = [
    path('departments/', DepartmentListCreateAPIView.as_view(), name='department-list-create'),
    path('departments/<int:pk>/', DepartmentDetailAPIView.as_view(), name='department-detail'),
    path('equipment/', EquipmentListCreateAPIView.as_view(), name='equipment-list-create'),
    path('equipment/<int:pk>/', EquipmentDetailAPIView.as_view(), name='equipment-detail'),
]
