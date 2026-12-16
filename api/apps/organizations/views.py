from django.db.models import Count
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from apps.core.permissions import (
    IsManagement,
    IsSupervisorOrManagement,
    IsSupervisorTechnicianOrManagement,
)
from apps.core.responses import api_response
from apps.core.schema import ErrorEnvelopeSerializer, envelope_response
from apps.core.views import BaseGenericAPIView
from apps.organizations.models import Department, Equipment
from apps.organizations.serializers import DepartmentSerializer, EquipmentSerializer


class DepartmentListCreateAPIView(BaseGenericAPIView):
    """List hospital departments (all authenticated staff) or create a department (management)."""

    serializer_class = DepartmentSerializer
    filterset_fields = ('is_active', 'code')
    search_fields = ('name', 'code', 'location')
    ordering_fields = ('name', 'code', 'created_at')

    def get_queryset(self):
        return Department.objects.annotate(equipment_count=Count('equipment')).order_by('name')

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAuthenticated(), IsManagement()]
        return [IsAuthenticated()]

    @extend_schema(
        operation_id='departments_list',
        tags=['Organizations'],
        summary='List hospital departments',
        description='Returns a paginated list of hospital departments.',
        responses={
            200: envelope_response('DepartmentListEnvelope', DepartmentSerializer, many=True, paginated=True),
            401: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        return self.paginated_response(queryset)

    @extend_schema(
        tags=['Organizations'],
        summary='Create a hospital department',
        description='Management-only endpoint to register a new hospital department.',
        request=DepartmentSerializer,
        responses={
            201: envelope_response('DepartmentCreateEnvelope', DepartmentSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        department = serializer.save()
        return api_response(
            result=self.get_serializer(department).data,
            is_success=True,
            status_code=status.HTTP_201_CREATED,
        )


class DepartmentDetailAPIView(BaseGenericAPIView):
    """Retrieve or partially update a single hospital department."""

    serializer_class = DepartmentSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return Department.objects.annotate(equipment_count=Count('equipment'))

    def get_permissions(self):
        if self.request.method in ('PATCH', 'PUT'):
            return [IsAuthenticated(), IsManagement()]
        return [IsAuthenticated()]

    @extend_schema(
        tags=['Organizations'],
        summary='Get department details',
        responses={
            200: envelope_response('DepartmentDetailEnvelope', DepartmentSerializer),
            404: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        department = self.get_object()
        return api_response(
            result=self.get_serializer(department).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )

    @extend_schema(
        tags=['Organizations'],
        summary='Update a hospital department',
        request=DepartmentSerializer,
        responses={
            200: envelope_response('DepartmentUpdateEnvelope', DepartmentSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def patch(self, request, *args, **kwargs):
        department = self.get_object()
        serializer = self.get_serializer(department, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        department = serializer.save()
        return api_response(
            result=self.get_serializer(department).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class EquipmentListCreateAPIView(BaseGenericAPIView):
    """List tracked hospital equipment or register a new asset."""

    serializer_class = EquipmentSerializer
    filterset_fields = ('department', 'category', 'status', 'is_active')
    search_fields = ('asset_tag', 'name', 'serial_number', 'location_detail')
    ordering_fields = ('name', 'asset_tag', 'status', 'created_at')

    def get_queryset(self):
        return Equipment.objects.select_related('department').order_by('department__name', 'name')

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAuthenticated(), IsSupervisorOrManagement()]
        return [IsAuthenticated()]

    @extend_schema(
        operation_id='equipment_list',
        tags=['Organizations'],
        summary='List hospital equipment',
        description='Returns a paginated list of hospital equipment filterable by department, category, and status.',
        parameters=[
            OpenApiParameter('department', int, description='Filter by department ID'),
            OpenApiParameter('category', str, description='Filter by equipment category'),
            OpenApiParameter('status', str, description='Filter by operational status'),
        ],
        responses={
            200: envelope_response('EquipmentListEnvelope', EquipmentSerializer, many=True, paginated=True),
            401: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        return self.paginated_response(queryset)

    @extend_schema(
        tags=['Organizations'],
        summary='Register new hospital equipment',
        description='Supervisor or Management endpoint to register hospital equipment/assets.',
        request=EquipmentSerializer,
        responses={
            201: envelope_response('EquipmentCreateEnvelope', EquipmentSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        equipment = serializer.save()
        return api_response(
            result=self.get_serializer(equipment).data,
            is_success=True,
            status_code=status.HTTP_201_CREATED,
        )


class EquipmentDetailAPIView(BaseGenericAPIView):
    """Retrieve or update a tracked hospital equipment record."""

    serializer_class = EquipmentSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return Equipment.objects.select_related('department')

    def get_permissions(self):
        if self.request.method in ('PATCH', 'PUT'):
            return [IsAuthenticated(), IsSupervisorTechnicianOrManagement()]
        return [IsAuthenticated()]

    @extend_schema(
        tags=['Organizations'],
        summary='Get equipment details',
        responses={
            200: envelope_response('EquipmentDetailEnvelope', EquipmentSerializer),
            404: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        equipment = self.get_object()
        return api_response(
            result=self.get_serializer(equipment).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )

    @extend_schema(
        tags=['Organizations'],
        summary='Update equipment record',
        request=EquipmentSerializer,
        responses={
            200: envelope_response('EquipmentUpdateEnvelope', EquipmentSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def patch(self, request, *args, **kwargs):
        equipment = self.get_object()
        serializer = self.get_serializer(equipment, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        equipment = serializer.save()
        return api_response(
            result=self.get_serializer(equipment).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )
