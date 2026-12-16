from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated

from apps.accounts.models import User
from apps.core.exceptions import DomainValidationError
from apps.core.permissions import IsSupervisor, IsTechnician
from apps.core.responses import api_response
from apps.core.schema import ErrorEnvelopeSerializer, envelope_response
from apps.core.views import BaseGenericAPIView
from apps.tickets import services
from apps.tickets.filters import ProblemReportFilter
from apps.tickets.models import ActivityLog, Notification, ProblemReport, TicketComment
from apps.tickets.serializers import (
    ActivityLogSerializer,
    NotificationReadAllDataSerializer,
    NotificationSerializer,
    ProblemReportCreateSerializer,
    ProblemReportDetailSerializer,
    ProblemReportListSerializer,
    ProblemReportUpdateSerializer,
    TicketAssignSerializer,
    TicketCommentCreateSerializer,
    TicketCommentSerializer,
    TicketRespondInfoSerializer,
    TicketReviewSerializer,
    TicketTechnicianStatusSerializer,
    TicketVerifyResolutionSerializer,
)


def _base_ticket_queryset():
    return ProblemReport.objects.select_related(
        'reporter',
        'department',
        'equipment',
        'reviewed_by',
        'assigned_technician',
        'closed_by',
    ).prefetch_related(
        'assignments__technician',
        'assignments__assigned_by',
        'comments__author',
        'activity_logs__actor',
    )


def _assert_ticket_access(user: User, ticket: ProblemReport) -> None:
    """Enforce object-level visibility so employees/technicians cannot inspect unrelated tickets."""
    if user.is_superuser or user.role in (User.Role.SUPERVISOR, User.Role.MANAGEMENT):
        return
    if user.role == User.Role.EMPLOYEE and ticket.reporter_id == user.id:
        return
    if user.role == User.Role.TECHNICIAN and (
        ticket.assigned_technician_id == user.id or ticket.reporter_id == user.id
    ):
        return
    raise PermissionDenied('You do not have permission to view or interact with this problem report.')


class TicketListCreateAPIView(BaseGenericAPIView):
    """Role-scoped list of problem reports and creation of new problem reports."""

    permission_classes = [IsAuthenticated]
    serializer_class = ProblemReportListSerializer
    filterset_class = ProblemReportFilter
    search_fields = (
        'ticket_number',
        'title',
        'description',
        'location_detail',
        'equipment__asset_tag',
        'equipment__name',
        'department__name',
    )
    ordering_fields = ('created_at', 'updated_at', 'priority', 'status', 'ticket_number')

    def get_queryset(self):
        user = self.request.user
        qs = ProblemReport.objects.select_related(
            'reporter',
            'department',
            'equipment',
            'assigned_technician',
        )
        if user.is_superuser or user.role in (User.Role.SUPERVISOR, User.Role.MANAGEMENT):
            return qs
        if user.role == User.Role.TECHNICIAN:
            return qs.filter(Q(assigned_technician=user) | Q(reporter=user))
        return qs.filter(reporter=user)

    @extend_schema(
        operation_id='tickets_list',
        tags=['Tickets'],
        summary='List problem reports (role-scoped)',
        description=(
            'Returns paginated problem reports scoped to the authenticated user role: '
            'Employees see their own reports, Technicians see assigned/own reports, and '
            'Supervisors & Management see all hospital reports.'
        ),
        responses={
            200: envelope_response('TicketListEnvelope', ProblemReportListSerializer, many=True, paginated=True),
            401: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        return self.paginated_response(queryset)

    @extend_schema(
        tags=['Tickets'],
        summary='Submit a new problem report',
        description=(
            'Submit a hospital equipment or facility problem report. Enforces validation and '
            'prevents duplicate open reports on the same equipment (HTTP 409).'
        ),
        request=ProblemReportCreateSerializer,
        responses={
            201: envelope_response('TicketCreateEnvelope', ProblemReportDetailSerializer),
            400: ErrorEnvelopeSerializer,
            409: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        serializer = ProblemReportCreateSerializer(data=request.data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        ticket = services.create_problem_report(
            reporter=request.user,
            validated_data=serializer.validated_data,
        )
        ticket = _base_ticket_queryset().get(pk=ticket.pk)
        return api_response(
            result=ProblemReportDetailSerializer(ticket, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_201_CREATED,
        )


class TicketDetailAPIView(BaseGenericAPIView):
    """Retrieve full ticket details (with comments, assignments, audit log) or edit own unreviewed report."""

    permission_classes = [IsAuthenticated]
    serializer_class = ProblemReportDetailSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return _base_ticket_queryset()

    @extend_schema(
        tags=['Tickets'],
        summary='Get full problem report details',
        responses={
            200: envelope_response('TicketDetailEnvelope', ProblemReportDetailSerializer),
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        ticket = self.get_object()
        _assert_ticket_access(request.user, ticket)
        return api_response(
            result=ProblemReportDetailSerializer(ticket, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )

    @extend_schema(
        tags=['Tickets'],
        summary='Update own problem report (before approval)',
        description='Allows the original reporter to update report fields while status is SUBMITTED or NEEDS_INFO.',
        request=ProblemReportUpdateSerializer,
        responses={
            200: envelope_response('TicketUpdateEnvelope', ProblemReportDetailSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def patch(self, request, *args, **kwargs):
        ticket = self.get_object()
        if ticket.reporter_id != request.user.id and not request.user.is_superuser:
            raise PermissionDenied('Only the original reporter can edit this problem report.')
        if ticket.status not in (ProblemReport.Status.SUBMITTED, ProblemReport.Status.NEEDS_INFO):
            raise DomainValidationError(
                'Problem reports can only be edited while in SUBMITTED or NEEDS_INFO status.'
            )

        serializer = ProblemReportUpdateSerializer(ticket, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        ticket = serializer.save()

        ActivityLog.objects.create(
            ticket=ticket,
            actor=request.user,
            action='TICKET_UPDATED',
            from_status=ticket.status,
            to_status=ticket.status,
            description=f'{request.user.full_name} updated report details.',
            metadata={'updated_fields': list(serializer.validated_data.keys())},
        )
        ticket = _base_ticket_queryset().get(pk=ticket.pk)
        return api_response(
            result=ProblemReportDetailSerializer(ticket, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class TicketReviewAPIView(BaseGenericAPIView):
    """Supervisor triage action: APPROVE (optionally assigning technician), REQUEST_INFO, or REJECT."""

    permission_classes = [IsAuthenticated, IsSupervisor]
    serializer_class = TicketReviewSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return _base_ticket_queryset()

    @extend_schema(
        tags=['Tickets'],
        summary='Supervisor review report (Approve / Request Info / Reject)',
        description=(
            'Supervisor-only endpoint. Use `action="APPROVE"` (optionally passing `technician_id` '
            'to approve and assign in one atomic step), `action="REQUEST_INFO"`, or `action="REJECT"`.'
        ),
        request=TicketReviewSerializer,
        responses={
            200: envelope_response('TicketReviewEnvelope', ProblemReportDetailSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        ticket = self.get_object()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = services.review_problem_report(
            ticket=ticket,
            supervisor=request.user,
            action=serializer.validated_data['action'],
            notes=serializer.validated_data.get('notes', ''),
            technician=serializer.validated_data.get('technician'),
        )
        updated = _base_ticket_queryset().get(pk=updated.pk)
        return api_response(
            result=ProblemReportDetailSerializer(updated, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class TicketRespondInfoAPIView(BaseGenericAPIView):
    """Original reporter submits clarification in response to a supervisor's REQUEST_INFO."""

    permission_classes = [IsAuthenticated]
    serializer_class = TicketRespondInfoSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return _base_ticket_queryset()

    @extend_schema(
        tags=['Tickets'],
        summary='Reporter responds to info request',
        description='Moves a ticket from NEEDS_INFO back to SUBMITTED with the reporter clarification.',
        request=TicketRespondInfoSerializer,
        responses={
            200: envelope_response('TicketRespondInfoEnvelope', ProblemReportDetailSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        ticket = self.get_object()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = services.respond_to_info_request(
            ticket=ticket,
            reporter=request.user,
            message=serializer.validated_data['message'],
            title=serializer.validated_data.get('title'),
            description=serializer.validated_data.get('description'),
            location_detail=serializer.validated_data.get('location_detail'),
        )
        updated = _base_ticket_queryset().get(pk=updated.pk)
        return api_response(
            result=ProblemReportDetailSerializer(updated, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class TicketAssignAPIView(BaseGenericAPIView):
    """Supervisor assigns or reassigns a technician to an approved/active ticket."""

    permission_classes = [IsAuthenticated, IsSupervisor]
    serializer_class = TicketAssignSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return _base_ticket_queryset()

    @extend_schema(
        tags=['Tickets'],
        summary='Assign or reassign a technician',
        description='Supervisor-only endpoint to assign or reassign an active technician to a ticket.',
        request=TicketAssignSerializer,
        responses={
            200: envelope_response('TicketAssignEnvelope', ProblemReportDetailSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        ticket = self.get_object()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = services.assign_technician(
            ticket=ticket,
            supervisor=request.user,
            technician=serializer.validated_data['technician'],
            notes=serializer.validated_data.get('notes', ''),
        )
        updated = _base_ticket_queryset().get(pk=updated.pk)
        return api_response(
            result=ProblemReportDetailSerializer(updated, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class TicketTechnicianStatusAPIView(BaseGenericAPIView):
    """Assigned technician transitions ticket to IN_PROGRESS or RESOLVED."""

    permission_classes = [IsAuthenticated, IsTechnician]
    serializer_class = TicketTechnicianStatusSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return _base_ticket_queryset()

    @extend_schema(
        tags=['Tickets'],
        summary='Technician updates ticket status (In Progress / Resolved)',
        description='Assigned technician transitions ticket from ASSIGNED/REOPENED to IN_PROGRESS, or IN_PROGRESS to RESOLVED.',
        request=TicketTechnicianStatusSerializer,
        responses={
            200: envelope_response('TicketStatusEnvelope', ProblemReportDetailSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        ticket = self.get_object()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = services.update_technician_status(
            ticket=ticket,
            technician=request.user,
            new_status=serializer.validated_data['status'],
            notes=serializer.validated_data.get('notes', ''),
            resolution_summary=serializer.validated_data.get('resolution_summary', ''),
        )
        updated = _base_ticket_queryset().get(pk=updated.pk)
        return api_response(
            result=ProblemReportDetailSerializer(updated, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class TicketVerifyResolutionAPIView(BaseGenericAPIView):
    """Original reporter confirms resolution (CLOSED) or disagrees and reopens (REOPENED)."""

    permission_classes = [IsAuthenticated]
    serializer_class = TicketVerifyResolutionSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return _base_ticket_queryset()

    @extend_schema(
        tags=['Tickets'],
        summary='Reporter confirms resolution or reopens ticket',
        description='Original reporter verifies a RESOLVED ticket by choosing `CONFIRM` (-> CLOSED) or `REOPEN` (-> REOPENED).',
        request=TicketVerifyResolutionSerializer,
        responses={
            200: envelope_response('TicketVerifyEnvelope', ProblemReportDetailSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        ticket = self.get_object()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = services.verify_resolution(
            ticket=ticket,
            reporter=request.user,
            decision=serializer.validated_data['decision'],
            feedback=serializer.validated_data.get('feedback', ''),
            reopen_reason=serializer.validated_data.get('reopen_reason', ''),
        )
        updated = _base_ticket_queryset().get(pk=updated.pk)
        return api_response(
            result=ProblemReportDetailSerializer(updated, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class TicketCommentListCreateAPIView(BaseGenericAPIView):
    """List or post comments on a ticket (internal notes restricted to non-employee staff)."""

    permission_classes = [IsAuthenticated]
    serializer_class = TicketCommentSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return ProblemReport.objects.select_related('reporter', 'assigned_technician')

    @extend_schema(
        tags=['Tickets'],
        summary='List ticket comments',
        responses={
            200: envelope_response('TicketCommentListEnvelope', TicketCommentSerializer, many=True, paginated=True),
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        ticket = self.get_object()
        _assert_ticket_access(request.user, ticket)
        qs = TicketComment.objects.filter(ticket=ticket).select_related('author').order_by('created_at')
        if request.user.role == User.Role.EMPLOYEE and not request.user.is_superuser:
            qs = qs.filter(is_internal=False)
        return self.paginated_response(qs)

    @extend_schema(
        tags=['Tickets'],
        summary='Add a comment to a ticket',
        request=TicketCommentCreateSerializer,
        responses={
            201: envelope_response('TicketCommentCreateEnvelope', TicketCommentSerializer),
            400: ErrorEnvelopeSerializer,
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        ticket = self.get_object()
        _assert_ticket_access(request.user, ticket)
        serializer = TicketCommentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        comment = services.add_ticket_comment(
            ticket=ticket,
            author=request.user,
            message=serializer.validated_data['message'],
            is_internal=serializer.validated_data.get('is_internal', False),
        )
        return api_response(
            result=TicketCommentSerializer(comment, context=self.get_serializer_context()).data,
            is_success=True,
            status_code=status.HTTP_201_CREATED,
        )


class TicketActivityLogListAPIView(BaseGenericAPIView):
    """Retrieve immutable chronological audit history for a specific ticket."""

    permission_classes = [IsAuthenticated]
    serializer_class = ActivityLogSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return ProblemReport.objects.select_related('reporter', 'assigned_technician')

    @extend_schema(
        tags=['Tickets'],
        summary='Get ticket audit history',
        responses={
            200: envelope_response('TicketHistoryEnvelope', ActivityLogSerializer, many=True, paginated=True),
            403: ErrorEnvelopeSerializer,
            404: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        ticket = self.get_object()
        _assert_ticket_access(request.user, ticket)
        logs = ActivityLog.objects.filter(ticket=ticket).select_related('actor').order_by('created_at')
        return self.paginated_response(logs)


class NotificationListAPIView(BaseGenericAPIView):
    """List in-app notifications for the authenticated user."""

    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer

    def get_queryset(self):
        qs = Notification.objects.filter(recipient=self.request.user).select_related('ticket')
        unread = self.request.query_params.get('unread')
        if unread is not None and unread.lower() in ('true', '1', 'yes'):
            qs = qs.filter(is_read=False)
        return qs.order_by('-created_at')

    @extend_schema(
        tags=['Notifications'],
        summary='List current user notifications',
        parameters=[
            OpenApiParameter('unread', bool, description='Set true to return only unread notifications'),
        ],
        responses={
            200: envelope_response('NotificationListEnvelope', NotificationSerializer, many=True, paginated=True),
            401: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        queryset = self.get_queryset()
        return self.paginated_response(queryset)


class NotificationMarkReadAPIView(BaseGenericAPIView):
    """Mark a single notification belonging to the current user as read."""

    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer
    lookup_field = 'pk'

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user).select_related('ticket')

    @extend_schema(
        tags=['Notifications'],
        summary='Mark a notification as read',
        request=None,
        responses={
            200: envelope_response('NotificationMarkReadEnvelope', NotificationSerializer),
            404: ErrorEnvelopeSerializer,
        },
    )
    def post(self, request, *args, **kwargs):
        notification = self.get_object()
        if not notification.is_read:
            notification.is_read = True
            notification.read_at = timezone.now()
            notification.save(update_fields=['is_read', 'read_at', 'updated_at'])
        return api_response(
            result=self.get_serializer(notification).data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class NotificationMarkAllReadAPIView(BaseGenericAPIView):
    """Mark all unread notifications for the authenticated user as read."""

    permission_classes = [IsAuthenticated]
    serializer_class = NotificationReadAllDataSerializer

    @extend_schema(
        tags=['Notifications'],
        summary='Mark all notifications as read',
        request=None,
        responses={
            200: envelope_response('NotificationReadAllEnvelope', NotificationReadAllDataSerializer),
        },
    )
    def post(self, request, *args, **kwargs):
        updated_count = Notification.objects.filter(
            recipient=request.user,
            is_read=False,
        ).update(is_read=True, read_at=timezone.now())
        return api_response(
            result={'marked_read_count': updated_count},
            is_success=True,
            status_code=status.HTTP_200_OK,
        )
