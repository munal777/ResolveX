from django.db.models import Count, Q, Sum
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from apps.accounts.models import User
from apps.analytics.serializers import (
    DepartmentAnalyticsItemSerializer,
    OverviewAnalyticsSerializer,
    RecurringIssuesAnalyticsSerializer,
    TechnicianAnalyticsItemSerializer,
)
from apps.core.permissions import IsSupervisorOrManagement
from apps.core.responses import api_response
from apps.core.schema import ErrorEnvelopeSerializer, envelope_response
from apps.core.views import BaseGenericAPIView
from apps.organizations.models import Department, Equipment
from apps.tickets.models import ProblemReport


def _compute_avg_resolution_hours(queryset) -> float | None:
    """Compute mean resolution duration in hours across tickets with resolved_at populated."""
    durations = [
        (resolved_at - created_at).total_seconds() / 3600.0
        for created_at, resolved_at in queryset.filter(resolved_at__isnull=False).values_list(
            'created_at', 'resolved_at'
        )
        if resolved_at >= created_at
    ]
    if not durations:
        return None
    return round(sum(durations) / len(durations), 2)


class AnalyticsOverviewAPIView(BaseGenericAPIView):
    """Hospital-wide operational KPIs for Management and Supervisors."""

    permission_classes = [IsAuthenticated, IsSupervisorOrManagement]
    serializer_class = OverviewAnalyticsSerializer

    @extend_schema(
        tags=['Analytics'],
        summary='Hospital-wide issue overview KPIs',
        description='Returns pending, in-progress, resolved, closed, priority/category breakdowns, and mean resolution time.',
        responses={
            200: envelope_response('AnalyticsOverviewEnvelope', OverviewAnalyticsSerializer),
            403: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        tickets = ProblemReport.objects.all()
        total = tickets.count()

        status_counts = {choice[0]: 0 for choice in ProblemReport.Status.choices}
        for row in tickets.values('status').annotate(total=Count('id')):
            status_counts[row['status']] = row['total']

        priority_counts = {choice[0]: 0 for choice in ProblemReport.Priority.choices}
        for row in tickets.values('priority').annotate(total=Count('id')):
            priority_counts[row['priority']] = row['total']

        category_counts = {choice[0]: 0 for choice in ProblemReport.Category.choices}
        for row in tickets.values('category').annotate(total=Count('id')):
            category_counts[row['category']] = row['total']

        open_tickets = sum(status_counts[s] for s in ProblemReport.ACTIVE_STATUSES)
        pending_review = (
            status_counts[ProblemReport.Status.SUBMITTED]
            + status_counts[ProblemReport.Status.NEEDS_INFO]
        )
        resolved_or_closed = (
            status_counts[ProblemReport.Status.RESOLVED]
            + status_counts[ProblemReport.Status.CLOSED]
        )
        valid_total = total - status_counts[ProblemReport.Status.REJECTED]
        resolution_rate = round((resolved_or_closed / valid_total) * 100.0, 2) if valid_total > 0 else 0.0

        data = {
            'total_tickets': total,
            'open_tickets': open_tickets,
            'pending_review_count': pending_review,
            'assigned_count': status_counts[ProblemReport.Status.ASSIGNED],
            'in_progress_count': status_counts[ProblemReport.Status.IN_PROGRESS],
            'resolved_awaiting_verification_count': status_counts[ProblemReport.Status.RESOLVED],
            'closed_count': status_counts[ProblemReport.Status.CLOSED],
            'rejected_count': status_counts[ProblemReport.Status.REJECTED],
            'reopened_count': status_counts[ProblemReport.Status.REOPENED],
            'avg_resolution_hours': _compute_avg_resolution_hours(tickets),
            'resolution_rate_percent': resolution_rate,
            'by_status': status_counts,
            'by_priority': priority_counts,
            'by_category': category_counts,
        }
        return api_response(
            result=data,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class DepartmentAnalyticsAPIView(BaseGenericAPIView):
    """Per-department problem volume and backlog metrics."""

    permission_classes = [IsAuthenticated, IsSupervisorOrManagement]
    serializer_class = DepartmentAnalyticsItemSerializer

    @extend_schema(
        tags=['Analytics'],
        summary='Department-level issue breakdown',
        description='Shows which hospital departments experience the most problems and pending backlogs.',
        responses={
            200: envelope_response('DepartmentAnalyticsEnvelope', DepartmentAnalyticsItemSerializer, many=True),
            403: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        departments = (
            Department.objects.filter(is_active=True)
            .annotate(
                total_tickets=Count('tickets'),
                open_tickets=Count('tickets', filter=Q(tickets__status__in=ProblemReport.ACTIVE_STATUSES)),
                pending_review=Count(
                    'tickets',
                    filter=Q(
                        tickets__status__in=(
                            ProblemReport.Status.SUBMITTED,
                            ProblemReport.Status.NEEDS_INFO,
                        )
                    ),
                ),
                in_progress=Count('tickets', filter=Q(tickets__status=ProblemReport.Status.IN_PROGRESS)),
                resolved_or_closed=Count(
                    'tickets',
                    filter=Q(
                        tickets__status__in=(
                            ProblemReport.Status.RESOLVED,
                            ProblemReport.Status.CLOSED,
                        )
                    ),
                ),
                critical_open=Count(
                    'tickets',
                    filter=Q(
                        tickets__status__in=ProblemReport.ACTIVE_STATUSES,
                        tickets__priority=ProblemReport.Priority.CRITICAL,
                    ),
                ),
            )
            .order_by('-total_tickets', 'name')
        )

        payload = [
            {
                'department_id': dept.id,
                'department_code': dept.code,
                'department_name': dept.name,
                'total_tickets': dept.total_tickets,
                'open_tickets': dept.open_tickets,
                'pending_review': dept.pending_review,
                'in_progress': dept.in_progress,
                'resolved_or_closed': dept.resolved_or_closed,
                'critical_open': dept.critical_open,
            }
            for dept in departments
        ]
        return api_response(
            result=payload,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class TechnicianAnalyticsAPIView(BaseGenericAPIView):
    """Technician workload and resolution efficiency metrics."""

    permission_classes = [IsAuthenticated, IsSupervisorOrManagement]
    serializer_class = TechnicianAnalyticsItemSerializer

    @extend_schema(
        tags=['Analytics'],
        summary='Technician performance & workload metrics',
        description='Evaluates assigned backlog, resolved counts, reopen totals, and average resolution time per technician.',
        responses={
            200: envelope_response('TechnicianAnalyticsEnvelope', TechnicianAnalyticsItemSerializer, many=True),
            403: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        technicians = (
            User.objects.filter(role=User.Role.TECHNICIAN, is_active=True)
            .annotate(
                assigned_active=Count(
                    'assigned_tickets',
                    filter=Q(
                        assigned_tickets__status__in=(
                            ProblemReport.Status.ASSIGNED,
                            ProblemReport.Status.IN_PROGRESS,
                            ProblemReport.Status.REOPENED,
                        )
                    ),
                ),
                in_progress=Count(
                    'assigned_tickets',
                    filter=Q(assigned_tickets__status=ProblemReport.Status.IN_PROGRESS),
                ),
                resolved_or_closed=Count(
                    'assigned_tickets',
                    filter=Q(
                        assigned_tickets__status__in=(
                            ProblemReport.Status.RESOLVED,
                            ProblemReport.Status.CLOSED,
                        )
                    ),
                ),
                reopened_count=Sum('assigned_tickets__reopen_count'),
            )
            .order_by('-resolved_or_closed', 'first_name')
        )

        payload = []
        for tech in technicians:
            avg_hours = _compute_avg_resolution_hours(
                ProblemReport.objects.filter(assigned_technician=tech)
            )
            payload.append(
                {
                    'technician_id': tech.id,
                    'full_name': tech.full_name,
                    'email': tech.email,
                    'specialization': tech.specialization,
                    'assigned_active': tech.assigned_active,
                    'in_progress': tech.in_progress,
                    'resolved_or_closed': tech.resolved_or_closed,
                    'reopened_count': tech.reopened_count or 0,
                    'avg_resolution_hours': avg_hours,
                }
            )

        return api_response(
            result=payload,
            is_success=True,
            status_code=status.HTTP_200_OK,
        )


class RecurringIssuesAnalyticsAPIView(BaseGenericAPIView):
    """Identify recurring equipment failures and high-frequency issue categories."""

    permission_classes = [IsAuthenticated, IsSupervisorOrManagement]
    serializer_class = RecurringIssuesAnalyticsSerializer

    @extend_schema(
        tags=['Analytics'],
        summary='Recurring equipment & category issues',
        description='Highlights hospital equipment and categories with the most repeat problem reports and reopens.',
        responses={
            200: envelope_response('RecurringIssuesEnvelope', RecurringIssuesAnalyticsSerializer),
            403: ErrorEnvelopeSerializer,
        },
    )
    def get(self, request, *args, **kwargs):
        equipment_qs = (
            Equipment.objects.select_related('department')
            .annotate(
                ticket_count=Count('tickets'),
                open_count=Count('tickets', filter=Q(tickets__status__in=ProblemReport.ACTIVE_STATUSES)),
                total_reopens=Sum('tickets__reopen_count'),
            )
            .filter(ticket_count__gt=0)
            .order_by('-ticket_count', '-total_reopens', 'name')[:10]
        )

        top_equipment = [
            {
                'equipment_id': eq.id,
                'asset_tag': eq.asset_tag,
                'equipment_name': eq.name,
                'department_name': eq.department.name,
                'status': eq.status,
                'ticket_count': eq.ticket_count,
                'open_count': eq.open_count,
                'total_reopens': eq.total_reopens or 0,
            }
            for eq in equipment_qs
        ]

        category_rows = (
            ProblemReport.objects.values('category')
            .annotate(
                ticket_count=Count('id'),
                open_count=Count('id', filter=Q(status__in=ProblemReport.ACTIVE_STATUSES)),
                total_reopens=Sum('reopen_count'),
            )
            .order_by('-ticket_count')
        )
        top_categories = [
            {
                'category': row['category'],
                'ticket_count': row['ticket_count'],
                'open_count': row['open_count'],
                'total_reopens': row['total_reopens'] or 0,
            }
            for row in category_rows
        ]

        return api_response(
            result={
                'top_equipment': top_equipment,
                'top_categories': top_categories,
            },
            is_success=True,
            status_code=status.HTTP_200_OK,
        )
