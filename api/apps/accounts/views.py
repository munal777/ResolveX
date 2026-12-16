from django.db.models import Count, Q
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User
from apps.accounts.serializers import (
    ChangePasswordSerializer,
    LoginResponseDataSerializer,
    LoginSerializer,
    LogoutSerializer,
    ProfileUpdateSerializer,
    TechnicianRosterSerializer,
    TokenRefreshDataSerializer,
    TokenRefreshRequestSerializer,
    UserCreateSerializer,
    UserSerializer,
    UserUpdateSerializer,
)
from apps.core.permissions import IsManagement, IsSupervisorOrManagement
from apps.core.responses import api_response
from apps.core.schema import ErrorEnvelopeSerializer, envelope_response
from apps.core.views import BaseGenericAPIView


class LoginAPIView(BaseGenericAPIView):
    """Authenticate a staff member and issue JWT access & refresh tokens."""

    permission_classes = [AllowAny]
    authentication_classes = []
    serializer_class = LoginSerializer

    @extend_schema(
        tags=['Authentication'],
        summary='Staff login (JWT)',
        description='Authenticate with `email` or `username` and `password` to receive JWT tokens and user profile.',
        request=LoginSerializer,
        responses={
            200: envelope_response('LoginEnvelope', LoginResponseDataSerializer),
            400: ErrorEnvelopeSerializer,
            401: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']

        refresh = RefreshToken.for_user(user)
        refresh['role'] = user.role
        refresh['email'] = user.email

        user.last_login = timezone.now()
        user.save(update_fields=['last_login'])

        payload = {
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': UserSerializer(user, context=self.get_serializer_context()).data,
        }
        return api_response(
            result=payload,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class TokenRefreshAPIView(BaseGenericAPIView):
    """Refresh an expired JWT access token using a valid refresh token."""

    permission_classes = [AllowAny]
    authentication_classes = []
    serializer_class = TokenRefreshRequestSerializer

    @extend_schema(
        tags=['Authentication'],
        summary='Refresh JWT access token',
        request=TokenRefreshRequestSerializer,
        responses={
            200: envelope_response('TokenRefreshEnvelope', TokenRefreshDataSerializer),
            401: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        serializer = TokenRefreshSerializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
        except TokenError as exc:
            return api_response(
                result=None,
                is_success=False,
                error_message={'refresh': [str(exc)]},
                status_code=status.HTTP_401_UNAUTHORIZED,
            )
        return api_response(
            result=serializer.validated_data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class LogoutAPIView(BaseGenericAPIView):
    """Invalidate the current session by blacklisting the refresh token."""

    permission_classes = [IsAuthenticated]
    serializer_class = LogoutSerializer

    @extend_schema(
        tags=['Authentication'],
        summary='Logout (blacklist refresh token)',
        request=LogoutSerializer,
        responses={
            200: envelope_response('LogoutEnvelope'),
            400: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token = RefreshToken(serializer.validated_data['refresh'])
            token.blacklist()
        except TokenError:
            return api_response(
                result=None,
                is_success=False,
                error_message={'refresh': ['Token is invalid or expired.']},
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        return api_response(
            result={'message': 'Logged out successfully.'},
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class ProfileAPIView(BaseGenericAPIView):
    """Retrieve or update the authenticated staff member's own profile."""

    permission_classes = [IsAuthenticated]
    serializer_class = UserSerializer

    @extend_schema(
        tags=['Authentication'],
        summary='Get current authenticated user profile',
        responses={
            200: envelope_response('ProfileEnvelope', UserSerializer),
            401: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        user = User.objects.select_related('department').get(pk=request.user.pk)
        return api_response(
            result=UserSerializer(user, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )

    @extend_schema(
        tags=['Authentication'],
        summary='Update own profile',
        request=ProfileUpdateSerializer,
        responses={
            200: envelope_response('ProfileUpdateEnvelope', UserSerializer),
            400: ErrorEnvelopeSerializer,
        },
    )
    def patch(self, request, *args, **kwargs):
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        user = User.objects.select_related('department').get(pk=user.pk)
        return api_response(
            result=UserSerializer(user, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class ChangePasswordAPIView(BaseGenericAPIView):
    """Allow an authenticated user to change their own password."""

    permission_classes = [IsAuthenticated]
    serializer_class = ChangePasswordSerializer

    @extend_schema(
        tags=['Authentication'],
        summary='Change own password',
        request=ChangePasswordSerializer,
        responses={
            200: envelope_response('ChangePasswordEnvelope'),
            400: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save(update_fields=['password'])
        return api_response(
            result={'message': 'Password changed successfully.'},
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class UserListCreateAPIView(BaseGenericAPIView):
    """List hospital staff (Supervisor/Management) or create a new user account (Management)."""

    serializer_class = UserSerializer
    filterset_fields = ('role', 'department', 'is_active')
    search_fields = ('username', 'email', 'first_name', 'last_name', 'employee_id', 'specialization')
    ordering_fields = ('first_name', 'role', 'date_joined')

    def get_queryset(self):
        return User.objects.select_related('department').order_by('first_name', 'last_name')

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAuthenticated(), IsManagement()]
        return [IsAuthenticated(), IsSupervisorOrManagement()]

    @extend_schema(
        operation_id='users_list',
        tags=['Users'],
        summary='List hospital users',
        description='Supervisor and Management endpoint to browse staff accounts filtered by role or department.',
        parameters=[
            OpenApiParameter('role', str, description='Filter by role (EMPLOYEE, SUPERVISOR, TECHNICIAN, MANAGEMENT)'),
            OpenApiParameter('department', int, description='Filter by department ID'),
        ],
        responses={
            200: envelope_response('UserListEnvelope', UserSerializer, many=True, paginated=True),
            403: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        return self.paginated_response(queryset)

    @extend_schema(
        tags=['Users'],
        summary='Create a new staff user',
        description='Management-only endpoint to onboard a new employee, supervisor, technician, or manager.',
        request=UserCreateSerializer,
        responses={
            201: envelope_response('UserCreateEnvelope', UserSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        serializer = UserCreateSerializer(data=request.data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        user = User.objects.select_related('department').get(pk=user.pk)
        return api_response(
            result=UserSerializer(user, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_201_CREATED,
        )


class TechnicianListAPIView(BaseGenericAPIView):
    """List active technicians along with their current active ticket workload for supervisor assignment."""

    permission_classes = [IsAuthenticated, IsSupervisorOrManagement]
    serializer_class = TechnicianRosterSerializer
    search_fields = ('first_name', 'last_name', 'email', 'specialization')
    ordering_fields = ('active_ticket_count', 'first_name')

    def get_queryset(self):
        active_statuses = ('ASSIGNED', 'IN_PROGRESS', 'REOPENED')
        return (
            User.objects.filter(role=User.Role.TECHNICIAN, is_active=True)
            .select_related('department')
            .annotate(
                active_ticket_count=Count(
                    'assigned_tickets',
                    filter=Q(assigned_tickets__status__in=active_statuses),
                )
            )
            .order_by('active_ticket_count', 'first_name')
        )

    @extend_schema(
        tags=['Users'],
        summary='List active technicians with workload',
        description='Returns active technicians ordered by current active ticket count to assist supervisors with assignment.',
        responses={
            200: envelope_response('TechnicianListEnvelope', TechnicianRosterSerializer, many=True, paginated=True),
            403: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        return self.paginated_response(queryset)


class UserDetailAPIView(BaseGenericAPIView):
    """Management-only endpoint to view or update a specific user's role, department, or active state."""

    permission_classes = [IsAuthenticated, IsManagement]
    serializer_class = UserSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return User.objects.select_related('department')

    @extend_schema(
        tags=['Users'],
        summary='Get user details',
        responses={
            200: envelope_response('UserDetailEnvelope', UserSerializer),
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        user = self.get_object()
        return api_response(
            result=UserSerializer(user, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )

    @extend_schema(
        tags=['Users'],
        summary='Update user account',
        request=UserUpdateSerializer,
        responses={
            200: envelope_response('UserUpdateEnvelope', UserSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def patch(self, request, *args, **kwargs):
        user = self.get_object()
        serializer = UserUpdateSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        user = User.objects.select_related('department').get(pk=user.pk)
        return api_response(
            result=UserSerializer(user, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )
