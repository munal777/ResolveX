from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.models import TimeStampedModel


class ProblemReport(TimeStampedModel):
    """Central hospital issue / equipment failure report tracked through ResolveX."""

    class Category(models.TextChoices):
        MEDICAL_DEVICE = 'MEDICAL_DEVICE', 'Medical Device'
        IT_HARDWARE = 'IT_HARDWARE', 'IT Hardware (Computer / Printer)'
        NETWORK = 'NETWORK', 'Network & Connectivity'
        LAB_EQUIPMENT = 'LAB_EQUIPMENT', 'Laboratory Equipment'
        FACILITY = 'FACILITY', 'Facility / Refrigerator / Utilities'
        OTHER = 'OTHER', 'Other'

    class Priority(models.TextChoices):
        LOW = 'LOW', 'Low'
        MEDIUM = 'MEDIUM', 'Medium'
        HIGH = 'HIGH', 'High'
        CRITICAL = 'CRITICAL', 'Critical'

    class Status(models.TextChoices):
        SUBMITTED = 'SUBMITTED', 'Submitted'
        NEEDS_INFO = 'NEEDS_INFO', 'Needs More Information'
        REJECTED = 'REJECTED', 'Rejected'
        APPROVED = 'APPROVED', 'Approved'
        ASSIGNED = 'ASSIGNED', 'Assigned'
        IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
        RESOLVED = 'RESOLVED', 'Resolved'
        CLOSED = 'CLOSED', 'Closed (Verified)'
        REOPENED = 'REOPENED', 'Reopened'

    ACTIVE_STATUSES = (
        Status.SUBMITTED,
        Status.NEEDS_INFO,
        Status.APPROVED,
        Status.ASSIGNED,
        Status.IN_PROGRESS,
        Status.REOPENED,
    )

    ticket_number = models.CharField(max_length=24, unique=True, db_index=True, blank=True)
    title = models.CharField(max_length=200)
    description = models.TextField()
    category = models.CharField(
        max_length=24,
        choices=Category.choices,
        default=Category.MEDICAL_DEVICE,
        db_index=True,
    )
    priority = models.CharField(
        max_length=16,
        choices=Priority.choices,
        default=Priority.MEDIUM,
        db_index=True,
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.SUBMITTED,
        db_index=True,
    )
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='reported_tickets',
    )
    department = models.ForeignKey(
        'organizations.Department',
        on_delete=models.PROTECT,
        related_name='tickets',
    )
    equipment = models.ForeignKey(
        'organizations.Equipment',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='tickets',
    )
    location_detail = models.CharField(max_length=160, blank=True)

    # Supervisor triage fields
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='reviewed_tickets',
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_notes = models.TextField(blank=True)

    # Technician assignment & execution fields
    assigned_technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='assigned_tickets',
    )
    assigned_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    resolution_summary = models.TextField(blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    # Reporter verification / closure fields
    closed_at = models.DateTimeField(null=True, blank=True)
    closed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='closed_tickets',
    )
    closure_feedback = models.TextField(blank=True)
    reopen_reason = models.TextField(blank=True)
    reopen_count = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'priority']),
            models.Index(fields=['department', 'status']),
            models.Index(fields=['assigned_technician', 'status']),
            models.Index(fields=['reporter', 'status']),
            models.Index(fields=['equipment', 'status']),
        ]

    def __str__(self) -> str:
        return f'{self.ticket_number}: {self.title} [{self.status}]'


class TicketAssignment(TimeStampedModel):
    """Assignment history linking tickets to technicians (supports clean reassignments)."""

    ticket = models.ForeignKey(
        ProblemReport,
        on_delete=models.CASCADE,
        related_name='assignments',
    )
    technician = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='ticket_assignments',
    )
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='assignments_made',
    )
    notes = models.TextField(blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    assigned_at = models.DateTimeField(auto_now_add=True)
    unassigned_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-assigned_at']
        constraints = [
            models.UniqueConstraint(
                fields=['ticket'],
                condition=Q(is_active=True),
                name='uniq_active_assignment_per_ticket',
            ),
        ]

    def __str__(self) -> str:
        state = 'active' if self.is_active else 'inactive'
        return f'{self.ticket.ticket_number} -> {self.technician} ({state})'


class TicketComment(TimeStampedModel):
    """Structured discussion, info requests, and resolution notes attached to a ticket."""

    class CommentType(models.TextChoices):
        GENERAL = 'GENERAL', 'General Comment'
        INFO_REQUEST = 'INFO_REQUEST', 'Information Request'
        INFO_RESPONSE = 'INFO_RESPONSE', 'Information Response'
        REJECTION = 'REJECTION', 'Rejection Note'
        RESOLUTION = 'RESOLUTION', 'Resolution Summary'
        REOPEN = 'REOPEN', 'Reopen Reason'

    ticket = models.ForeignKey(
        ProblemReport,
        on_delete=models.CASCADE,
        related_name='comments',
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='ticket_comments',
    )
    comment_type = models.CharField(
        max_length=20,
        choices=CommentType.choices,
        default=CommentType.GENERAL,
    )
    message = models.TextField()
    is_internal = models.BooleanField(
        default=False,
        help_text='Internal notes visible only to supervisors, technicians, and management.',
    )

    class Meta:
        ordering = ['created_at']

    def __str__(self) -> str:
        return f'Comment by {self.author} on {self.ticket.ticket_number}'


class ActivityLog(models.Model):
    """Immutable audit log recording every workflow event and state transition."""

    ticket = models.ForeignKey(
        ProblemReport,
        on_delete=models.CASCADE,
        related_name='activity_logs',
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='activity_logs',
    )
    action = models.CharField(max_length=64, db_index=True)
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20, blank=True)
    description = models.TextField(blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['created_at']
        indexes = [
            models.Index(fields=['ticket', 'created_at']),
            models.Index(fields=['action', 'created_at']),
        ]

    def __str__(self) -> str:
        return f'{self.ticket.ticket_number} | {self.action} by {self.actor}'


class Notification(TimeStampedModel):
    """In-app workflow notification delivered to employees, supervisors, and technicians."""

    class NotificationType(models.TextChoices):
        TICKET_SUBMITTED = 'TICKET_SUBMITTED', 'Ticket Submitted'
        INFO_REQUESTED = 'INFO_REQUESTED', 'Info Requested'
        INFO_PROVIDED = 'INFO_PROVIDED', 'Info Provided'
        TICKET_APPROVED = 'TICKET_APPROVED', 'Ticket Approved'
        TICKET_REJECTED = 'TICKET_REJECTED', 'Ticket Rejected'
        TICKET_ASSIGNED = 'TICKET_ASSIGNED', 'Ticket Assigned'
        STATUS_UPDATED = 'STATUS_UPDATED', 'Status Updated'
        TICKET_RESOLVED = 'TICKET_RESOLVED', 'Ticket Resolved'
        TICKET_CLOSED = 'TICKET_CLOSED', 'Ticket Closed'
        TICKET_REOPENED = 'TICKET_REOPENED', 'Ticket Reopened'
        COMMENT_ADDED = 'COMMENT_ADDED', 'Comment Added'

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications',
    )
    ticket = models.ForeignKey(
        ProblemReport,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications',
    )
    notification_type = models.CharField(
        max_length=24,
        choices=NotificationType.choices,
        default=NotificationType.STATUS_UPDATED,
    )
    title = models.CharField(max_length=200)
    message = models.TextField()
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['recipient', 'is_read', '-created_at']),
        ]

    def __str__(self) -> str:
        return f'Notification for {self.recipient}: {self.title}'
