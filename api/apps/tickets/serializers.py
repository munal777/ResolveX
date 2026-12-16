from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.accounts.models import User
from apps.accounts.serializers import UserSummarySerializer
from apps.organizations.models import Department, Equipment
from apps.organizations.serializers import (
    DepartmentSummarySerializer,
    EquipmentSummarySerializer,
)
from apps.tickets.models import (
    ActivityLog,
    Notification,
    ProblemReport,
    TicketAssignment,
    TicketComment,
)


class TicketAssignmentSerializer(serializers.ModelSerializer):
    technician = UserSummarySerializer(read_only=True)
    assigned_by = UserSummarySerializer(read_only=True)

    class Meta:
        model = TicketAssignment
        fields = (
            'id',
            'technician',
            'assigned_by',
            'notes',
            'is_active',
            'assigned_at',
            'unassigned_at',
        )


class TicketCommentSerializer(serializers.ModelSerializer):
    author = UserSummarySerializer(read_only=True)

    class Meta:
        model = TicketComment
        fields = (
            'id',
            'author',
            'comment_type',
            'message',
            'is_internal',
            'created_at',
        )


class TicketCommentCreateSerializer(serializers.Serializer):
    message = serializers.CharField(min_length=2, max_length=2000)
    is_internal = serializers.BooleanField(default=False, required=False)


class ActivityLogSerializer(serializers.ModelSerializer):
    actor = UserSummarySerializer(read_only=True)

    class Meta:
        model = ActivityLog
        fields = (
            'id',
            'actor',
            'action',
            'from_status',
            'to_status',
            'description',
            'metadata',
            'created_at',
        )


class ProblemReportListSerializer(serializers.ModelSerializer):
    reporter = UserSummarySerializer(read_only=True)
    department = DepartmentSummarySerializer(read_only=True)
    equipment = EquipmentSummarySerializer(read_only=True)
    assigned_technician = UserSummarySerializer(read_only=True)

    class Meta:
        model = ProblemReport
        fields = (
            'id',
            'ticket_number',
            'title',
            'category',
            'priority',
            'status',
            'reporter',
            'department',
            'equipment',
            'location_detail',
            'assigned_technician',
            'reopen_count',
            'created_at',
            'updated_at',
        )


class ProblemReportDetailSerializer(ProblemReportListSerializer):
    reviewed_by = UserSummarySerializer(read_only=True)
    closed_by = UserSummarySerializer(read_only=True)
    assignments = TicketAssignmentSerializer(many=True, read_only=True)
    comments = serializers.SerializerMethodField()
    activity_logs = ActivityLogSerializer(many=True, read_only=True)

    class Meta(ProblemReportListSerializer.Meta):
        fields = ProblemReportListSerializer.Meta.fields + (
            'description',
            'reviewed_by',
            'reviewed_at',
            'review_notes',
            'assigned_at',
            'started_at',
            'resolution_summary',
            'resolved_at',
            'closed_at',
            'closed_by',
            'closure_feedback',
            'reopen_reason',
            'assignments',
            'comments',
            'activity_logs',
        )

    @extend_schema_field(TicketCommentSerializer(many=True))
    def get_comments(self, obj: ProblemReport):
        request = self.context.get('request')
        queryset = obj.comments.select_related('author').all()
        if request and request.user.is_authenticated:
            if request.user.role == User.Role.EMPLOYEE and not request.user.is_superuser:
                queryset = queryset.filter(is_internal=False)
        return TicketCommentSerializer(queryset, many=True, context=self.context).data


class ProblemReportCreateSerializer(serializers.Serializer):
    title = serializers.CharField(min_length=5, max_length=200)
    description = serializers.CharField(min_length=10, max_length=4000)
    category = serializers.ChoiceField(
        choices=ProblemReport.Category.choices,
        default=ProblemReport.Category.MEDICAL_DEVICE,
    )
    priority = serializers.ChoiceField(
        choices=ProblemReport.Priority.choices,
        default=ProblemReport.Priority.MEDIUM,
    )
    department = serializers.PrimaryKeyRelatedField(
        queryset=Department.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    equipment = serializers.PrimaryKeyRelatedField(
        queryset=Equipment.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    location_detail = serializers.CharField(max_length=160, required=False, allow_blank=True, default='')


class ProblemReportUpdateSerializer(serializers.ModelSerializer):
    title = serializers.CharField(min_length=5, max_length=200, required=False)
    description = serializers.CharField(min_length=10, max_length=4000, required=False)

    class Meta:
        model = ProblemReport
        fields = ('title', 'description', 'category', 'priority', 'location_detail')


class TicketReviewSerializer(serializers.Serializer):
    """Supervisor triage payload supporting APPROVE (with optional technician), REQUEST_INFO, or REJECT."""

    action = serializers.ChoiceField(choices=('APPROVE', 'REQUEST_INFO', 'REJECT'))
    notes = serializers.CharField(max_length=2000, required=False, allow_blank=True, default='')
    technician_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=User.Role.TECHNICIAN, is_active=True),
        source='technician',
        required=False,
        allow_null=True,
    )

    def validate(self, attrs):
        action = attrs['action']
        notes = (attrs.get('notes') or '').strip()
        if action in ('REQUEST_INFO', 'REJECT') and not notes:
            raise serializers.ValidationError(
                {'notes': f'Notes are required when performing {action}.'}
            )
        if action != 'APPROVE' and attrs.get('technician') is not None:
            raise serializers.ValidationError(
                {'technician_id': 'A technician can only be assigned when approving a ticket.'}
            )
        return attrs


class TicketRespondInfoSerializer(serializers.Serializer):
    """Reporter payload for responding to a supervisor's request for more information."""

    message = serializers.CharField(min_length=3, max_length=2000)
    title = serializers.CharField(min_length=5, max_length=200, required=False)
    description = serializers.CharField(min_length=10, max_length=4000, required=False)
    location_detail = serializers.CharField(max_length=160, required=False, allow_blank=True)


class TicketAssignSerializer(serializers.Serializer):
    """Supervisor payload to assign or reassign an active technician."""

    technician_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=User.Role.TECHNICIAN, is_active=True),
        source='technician',
    )
    notes = serializers.CharField(max_length=2000, required=False, allow_blank=True, default='')


class TicketTechnicianStatusSerializer(serializers.Serializer):
    """Technician payload to transition an assigned ticket to IN_PROGRESS or RESOLVED."""

    status = serializers.ChoiceField(
        choices=(
            (ProblemReport.Status.IN_PROGRESS, 'In Progress'),
            (ProblemReport.Status.RESOLVED, 'Resolved'),
        )
    )
    notes = serializers.CharField(max_length=2000, required=False, allow_blank=True, default='')
    resolution_summary = serializers.CharField(max_length=4000, required=False, allow_blank=True, default='')

    def validate(self, attrs):
        if attrs['status'] == ProblemReport.Status.RESOLVED:
            summary = (attrs.get('resolution_summary') or attrs.get('notes') or '').strip()
            if not summary:
                raise serializers.ValidationError(
                    {'resolution_summary': 'Provide a resolution summary describing how the issue was fixed.'}
                )
        return attrs


class TicketVerifyResolutionSerializer(serializers.Serializer):
    """Original reporter payload to CONFIRM resolution or REOPEN the ticket."""

    decision = serializers.ChoiceField(choices=('CONFIRM', 'REOPEN'))
    feedback = serializers.CharField(max_length=2000, required=False, allow_blank=True, default='')
    reopen_reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, default='')

    def validate(self, attrs):
        if attrs['decision'] == 'REOPEN':
            reason = (attrs.get('reopen_reason') or attrs.get('feedback') or '').strip()
            if not reason:
                raise serializers.ValidationError(
                    {'reopen_reason': 'Please explain why the issue is not resolved when reopening.'}
                )
        return attrs


class NotificationSerializer(serializers.ModelSerializer):
    ticket_number = serializers.CharField(source='ticket.ticket_number', read_only=True, default=None)

    class Meta:
        model = Notification
        fields = (
            'id',
            'ticket',
            'ticket_number',
            'notification_type',
            'title',
            'message',
            'is_read',
            'read_at',
            'created_at',
        )


class NotificationReadAllDataSerializer(serializers.Serializer):
    marked_read_count = serializers.IntegerField()
