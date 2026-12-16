from django.contrib import admin

from apps.tickets.models import (
    ActivityLog,
    Notification,
    ProblemReport,
    TicketAssignment,
    TicketComment,
)


@admin.register(ProblemReport)
class ProblemReportAdmin(admin.ModelAdmin):
    list_display = (
        'ticket_number',
        'title',
        'department',
        'priority',
        'status',
        'reporter',
        'assigned_technician',
        'created_at',
    )
    list_filter = ('status', 'priority', 'category', 'department')
    search_fields = ('ticket_number', 'title', 'description')
    readonly_fields = ('ticket_number', 'created_at', 'updated_at')


@admin.register(TicketAssignment)
class TicketAssignmentAdmin(admin.ModelAdmin):
    list_display = ('ticket', 'technician', 'assigned_by', 'is_active', 'assigned_at')
    list_filter = ('is_active',)


@admin.register(TicketComment)
class TicketCommentAdmin(admin.ModelAdmin):
    list_display = ('ticket', 'author', 'comment_type', 'is_internal', 'created_at')
    list_filter = ('comment_type', 'is_internal')


@admin.register(ActivityLog)
class ActivityLogAdmin(admin.ModelAdmin):
    list_display = ('ticket', 'actor', 'action', 'from_status', 'to_status', 'created_at')
    list_filter = ('action',)
    readonly_fields = ('ticket', 'actor', 'action', 'from_status', 'to_status', 'description', 'metadata', 'created_at')


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ('recipient', 'ticket', 'notification_type', 'title', 'is_read', 'created_at')
    list_filter = ('is_read', 'notification_type')
