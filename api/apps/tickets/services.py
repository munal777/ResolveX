from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from apps.accounts.models import User
from apps.core.exceptions import ConflictAPIException, DomainValidationError
from apps.organizations.models import Equipment
from apps.tickets.models import (
    ActivityLog,
    Notification,
    ProblemReport,
    TicketAssignment,
    TicketComment,
)


def _generate_ticket_number() -> str:
    """Generate sequential yearly ticket numbers like RX-2026-0001."""
    year = timezone.localtime().year
    prefix = f'RX-{year}-'
    latest = (
        ProblemReport.objects.filter(ticket_number__startswith=prefix)
        .order_by('-ticket_number')
        .values_list('ticket_number', flat=True)
        .first()
    )
    next_seq = 1
    if latest:
        try:
            next_seq = int(latest.split('-')[-1]) + 1
        except (ValueError, IndexError):
            next_seq = ProblemReport.objects.filter(ticket_number__startswith=prefix).count() + 1
    return f'{prefix}{next_seq:04d}'


def _log_activity(
    *,
    ticket: ProblemReport,
    actor: User,
    action: str,
    from_status: str = '',
    to_status: str = '',
    description: str = '',
    metadata: dict | None = None,
) -> ActivityLog:
    return ActivityLog.objects.create(
        ticket=ticket,
        actor=actor,
        action=action,
        from_status=from_status,
        to_status=to_status,
        description=description,
        metadata=metadata or {},
    )


def _notify(
    *,
    recipients: list[User],
    ticket: ProblemReport,
    notification_type: str,
    title: str,
    message: str,
    exclude_user_id: int | None = None,
) -> None:
    seen_ids: set[int] = set()
    to_create: list[Notification] = []
    for user in recipients:
        if not user or not user.is_active:
            continue
        if exclude_user_id is not None and user.id == exclude_user_id:
            continue
        if user.id in seen_ids:
            continue
        seen_ids.add(user.id)
        to_create.append(
            Notification(
                recipient=user,
                ticket=ticket,
                notification_type=notification_type,
                title=title,
                message=message,
            )
        )
    if to_create:
        Notification.objects.bulk_create(to_create)


def _get_department_supervisors(department) -> list[User]:
    supervisors = list(
        User.objects.filter(
            role=User.Role.SUPERVISOR,
            is_active=True,
            department=department,
        )
    )
    if not supervisors:
        supervisors = list(User.objects.filter(role=User.Role.SUPERVISOR, is_active=True))
    return supervisors


def _sync_equipment_operational_if_clear(equipment: Equipment | None, exclude_ticket_id: int) -> None:
    """Restore equipment to OPERATIONAL once no active tickets remain open for it."""
    if not equipment:
        return
    has_other_open = ProblemReport.objects.filter(
        equipment=equipment,
        status__in=ProblemReport.ACTIVE_STATUSES,
    ).exclude(pk=exclude_ticket_id).exists()
    if not has_other_open and equipment.status != Equipment.Status.OPERATIONAL:
        equipment.status = Equipment.Status.OPERATIONAL
        equipment.save(update_fields=['status', 'updated_at'])


@transaction.atomic
def create_problem_report(*, reporter: User, validated_data: dict) -> ProblemReport:
    """Create a new ProblemReport with duplicate detection, audit logging, and supervisor notification."""
    department = validated_data.get('department') or reporter.department
    equipment: Equipment | None = validated_data.get('equipment')

    if equipment and not department:
        department = equipment.department
    if not department:
        raise DomainValidationError('Department is required to submit a problem report.')
    if equipment and equipment.department_id != department.id:
        raise DomainValidationError(
            'Selected equipment does not belong to the chosen department.'
        )

    title = validated_data['title'].strip()

    # Duplicate open-report safeguard
    if equipment:
        existing_equipment_ticket = ProblemReport.objects.filter(
            equipment=equipment,
            status__in=ProblemReport.ACTIVE_STATUSES,
        ).first()
        if existing_equipment_ticket:
            raise ConflictAPIException(
                detail=(
                    f'An active problem report ({existing_equipment_ticket.ticket_number}) '
                    f'already exists for equipment {equipment.asset_tag}.'
                ),
                data={
                    'existing_ticket_id': existing_equipment_ticket.id,
                    'existing_ticket_number': existing_equipment_ticket.ticket_number,
                    'existing_status': existing_equipment_ticket.status,
                },
            )
    else:
        recent_cutoff = timezone.now() - timedelta(minutes=15)
        duplicate_recent = ProblemReport.objects.filter(
            department=department,
            title__iexact=title,
            status__in=ProblemReport.ACTIVE_STATUSES,
            created_at__gte=recent_cutoff,
        ).first()
        if duplicate_recent:
            raise ConflictAPIException(
                detail=(
                    f'A similar open report ({duplicate_recent.ticket_number}) was recently '
                    f'submitted in {department.name}.'
                ),
                data={
                    'existing_ticket_id': duplicate_recent.id,
                    'existing_ticket_number': duplicate_recent.ticket_number,
                    'existing_status': duplicate_recent.status,
                },
            )

    ticket = ProblemReport.objects.create(
        ticket_number=_generate_ticket_number(),
        title=title,
        description=validated_data['description'].strip(),
        category=validated_data.get('category', ProblemReport.Category.MEDICAL_DEVICE),
        priority=validated_data.get('priority', ProblemReport.Priority.MEDIUM),
        status=ProblemReport.Status.SUBMITTED,
        reporter=reporter,
        department=department,
        equipment=equipment,
        location_detail=(validated_data.get('location_detail') or (equipment.location_detail if equipment else '')).strip(),
    )

    if equipment and equipment.status == Equipment.Status.OPERATIONAL:
        equipment.status = Equipment.Status.UNDER_MAINTENANCE
        equipment.save(update_fields=['status', 'updated_at'])

    _log_activity(
        ticket=ticket,
        actor=reporter,
        action='TICKET_SUBMITTED',
        from_status='',
        to_status=ProblemReport.Status.SUBMITTED,
        description=f'Problem report submitted by {reporter.full_name} for {department.name}.',
        metadata={
            'priority': ticket.priority,
            'category': ticket.category,
            'equipment_tag': equipment.asset_tag if equipment else None,
        },
    )

    _notify(
        recipients=_get_department_supervisors(department),
        ticket=ticket,
        notification_type=Notification.NotificationType.TICKET_SUBMITTED,
        title=f'New {ticket.get_priority_display()} Report: {ticket.ticket_number}',
        message=f'{reporter.full_name} reported "{ticket.title}" in {department.name}.',
        exclude_user_id=reporter.id,
    )

    return ticket


@transaction.atomic
def review_problem_report(
    *,
    ticket: ProblemReport,
    supervisor: User,
    action: str,
    notes: str = '',
    technician: User | None = None,
) -> ProblemReport:
    """Supervisor triage action: APPROVE (optionally assigning a technician), REQUEST_INFO, or REJECT."""
    now = timezone.now()
    previous_status = ticket.status
    cleaned_notes = (notes or '').strip()

    if action == 'REQUEST_INFO':
        if ticket.status != ProblemReport.Status.SUBMITTED:
            raise DomainValidationError(
                f'Cannot request additional information when ticket status is {ticket.status}.'
            )
        if not cleaned_notes:
            raise DomainValidationError('Review notes explaining what information is needed are required.')

        ticket.status = ProblemReport.Status.NEEDS_INFO
        ticket.reviewed_by = supervisor
        ticket.reviewed_at = now
        ticket.review_notes = cleaned_notes
        ticket.save(update_fields=['status', 'reviewed_by', 'reviewed_at', 'review_notes', 'updated_at'])

        TicketComment.objects.create(
            ticket=ticket,
            author=supervisor,
            comment_type=TicketComment.CommentType.INFO_REQUEST,
            message=cleaned_notes,
            is_internal=False,
        )
        _log_activity(
            ticket=ticket,
            actor=supervisor,
            action='INFO_REQUESTED',
            from_status=previous_status,
            to_status=ticket.status,
            description=f'Supervisor {supervisor.full_name} requested additional information.',
            metadata={'notes': cleaned_notes},
        )
        _notify(
            recipients=[ticket.reporter],
            ticket=ticket,
            notification_type=Notification.NotificationType.INFO_REQUESTED,
            title=f'More Information Needed: {ticket.ticket_number}',
            message=f'{supervisor.full_name} requested clarification: {cleaned_notes}',
            exclude_user_id=supervisor.id,
        )
        return ticket

    if action == 'REJECT':
        if ticket.status not in (ProblemReport.Status.SUBMITTED, ProblemReport.Status.NEEDS_INFO):
            raise DomainValidationError(
                f'Only SUBMITTED or NEEDS_INFO tickets can be rejected (current: {ticket.status}).'
            )
        if not cleaned_notes:
            raise DomainValidationError('A rejection reason must be provided in notes.')

        ticket.status = ProblemReport.Status.REJECTED
        ticket.reviewed_by = supervisor
        ticket.reviewed_at = now
        ticket.review_notes = cleaned_notes
        ticket.save(update_fields=['status', 'reviewed_by', 'reviewed_at', 'review_notes', 'updated_at'])

        _sync_equipment_operational_if_clear(ticket.equipment, ticket.id)

        TicketComment.objects.create(
            ticket=ticket,
            author=supervisor,
            comment_type=TicketComment.CommentType.REJECTION,
            message=cleaned_notes,
            is_internal=False,
        )
        _log_activity(
            ticket=ticket,
            actor=supervisor,
            action='TICKET_REJECTED',
            from_status=previous_status,
            to_status=ticket.status,
            description=f'Supervisor {supervisor.full_name} rejected the report.',
            metadata={'reason': cleaned_notes},
        )
        _notify(
            recipients=[ticket.reporter],
            ticket=ticket,
            notification_type=Notification.NotificationType.TICKET_REJECTED,
            title=f'Report Rejected: {ticket.ticket_number}',
            message=f'{supervisor.full_name} rejected your report: {cleaned_notes}',
            exclude_user_id=supervisor.id,
        )
        return ticket

    if action == 'APPROVE':
        if ticket.status not in (ProblemReport.Status.SUBMITTED, ProblemReport.Status.NEEDS_INFO):
            raise DomainValidationError(
                f'Only SUBMITTED or NEEDS_INFO tickets can be approved (current: {ticket.status}).'
            )

        ticket.reviewed_by = supervisor
        ticket.reviewed_at = now
        ticket.review_notes = cleaned_notes

        if technician is not None:
            if technician.role != User.Role.TECHNICIAN or not technician.is_active:
                raise DomainValidationError('Assigned user must be an active technician.')

            TicketAssignment.objects.filter(ticket=ticket, is_active=True).update(
                is_active=False,
                unassigned_at=now,
            )
            TicketAssignment.objects.create(
                ticket=ticket,
                technician=technician,
                assigned_by=supervisor,
                notes=cleaned_notes,
                is_active=True,
            )

            ticket.status = ProblemReport.Status.ASSIGNED
            ticket.assigned_technician = technician
            ticket.assigned_at = now
            ticket.save(
                update_fields=[
                    'status',
                    'reviewed_by',
                    'reviewed_at',
                    'review_notes',
                    'assigned_technician',
                    'assigned_at',
                    'updated_at',
                ]
            )
            _log_activity(
                ticket=ticket,
                actor=supervisor,
                action='TICKET_APPROVED_AND_ASSIGNED',
                from_status=previous_status,
                to_status=ticket.status,
                description=(
                    f'Supervisor {supervisor.full_name} approved and assigned '
                    f'the report to {technician.full_name}.'
                ),
                metadata={
                    'technician_id': technician.id,
                    'technician_name': technician.full_name,
                    'notes': cleaned_notes,
                },
            )
            _notify(
                recipients=[technician],
                ticket=ticket,
                notification_type=Notification.NotificationType.TICKET_ASSIGNED,
                title=f'Assigned to You: {ticket.ticket_number}',
                message=f'{supervisor.full_name} assigned "{ticket.title}" ({ticket.department.name}) to you.',
                exclude_user_id=supervisor.id,
            )
            _notify(
                recipients=[ticket.reporter],
                ticket=ticket,
                notification_type=Notification.NotificationType.TICKET_APPROVED,
                title=f'Report Approved & Assigned: {ticket.ticket_number}',
                message=(
                    f'{supervisor.full_name} approved your report and assigned it to '
                    f'{technician.full_name}.'
                ),
                exclude_user_id=supervisor.id,
            )
            return ticket

        ticket.status = ProblemReport.Status.APPROVED
        ticket.save(update_fields=['status', 'reviewed_by', 'reviewed_at', 'review_notes', 'updated_at'])
        _log_activity(
            ticket=ticket,
            actor=supervisor,
            action='TICKET_APPROVED',
            from_status=previous_status,
            to_status=ticket.status,
            description=f'Supervisor {supervisor.full_name} approved the report for technician assignment.',
            metadata={'notes': cleaned_notes},
        )
        _notify(
            recipients=[ticket.reporter],
            ticket=ticket,
            notification_type=Notification.NotificationType.TICKET_APPROVED,
            title=f'Report Approved: {ticket.ticket_number}',
            message=f'{supervisor.full_name} approved your report. Technician assignment is pending.',
            exclude_user_id=supervisor.id,
        )
        return ticket

    raise DomainValidationError('Invalid review action. Choose APPROVE, REQUEST_INFO, or REJECT.')


@transaction.atomic
def respond_to_info_request(
    *,
    ticket: ProblemReport,
    reporter: User,
    message: str,
    title: str | None = None,
    description: str | None = None,
    location_detail: str | None = None,
) -> ProblemReport:
    """Reporter provides requested clarification and moves NEEDS_INFO -> SUBMITTED."""
    if ticket.reporter_id != reporter.id and not reporter.is_superuser:
        raise PermissionDenied('Only the original reporter can respond to an information request.')

    if ticket.status != ProblemReport.Status.NEEDS_INFO:
        raise DomainValidationError(
            f'Clarification can only be submitted when ticket status is NEEDS_INFO (current: {ticket.status}).'
        )

    cleaned_message = message.strip()
    if not cleaned_message:
        raise DomainValidationError('Clarification message cannot be empty.')

    previous_status = ticket.status
    update_fields = ['status', 'updated_at']
    if title is not None and title.strip():
        ticket.title = title.strip()
        update_fields.append('title')
    if description is not None and description.strip():
        ticket.description = description.strip()
        update_fields.append('description')
    if location_detail is not None:
        ticket.location_detail = location_detail.strip()
        update_fields.append('location_detail')

    ticket.status = ProblemReport.Status.SUBMITTED
    ticket.save(update_fields=update_fields)

    TicketComment.objects.create(
        ticket=ticket,
        author=reporter,
        comment_type=TicketComment.CommentType.INFO_RESPONSE,
        message=cleaned_message,
        is_internal=False,
    )
    _log_activity(
        ticket=ticket,
        actor=reporter,
        action='INFO_PROVIDED',
        from_status=previous_status,
        to_status=ticket.status,
        description=f'{reporter.full_name} provided the requested information.',
        metadata={'message': cleaned_message},
    )

    recipients = [ticket.reviewed_by] if ticket.reviewed_by else _get_department_supervisors(ticket.department)
    _notify(
        recipients=recipients,
        ticket=ticket,
        notification_type=Notification.NotificationType.INFO_PROVIDED,
        title=f'Clarification Received: {ticket.ticket_number}',
        message=f'{reporter.full_name} responded to your info request: {cleaned_message}',
        exclude_user_id=reporter.id,
    )
    return ticket


@transaction.atomic
def assign_technician(
    *,
    ticket: ProblemReport,
    supervisor: User,
    technician: User,
    notes: str = '',
) -> ProblemReport:
    """Supervisor assigns or reassigns a technician to an approved/open ticket."""
    allowed_statuses = (
        ProblemReport.Status.APPROVED,
        ProblemReport.Status.ASSIGNED,
        ProblemReport.Status.IN_PROGRESS,
        ProblemReport.Status.REOPENED,
    )
    if ticket.status not in allowed_statuses:
        raise DomainValidationError(
            f'Cannot assign a technician when ticket status is {ticket.status}. '
            f'Approve the ticket first or ensure it is not closed/rejected.'
        )

    if technician.role != User.Role.TECHNICIAN or not technician.is_active:
        raise DomainValidationError('Target user must be an active technician.')

    now = timezone.now()
    previous_status = ticket.status
    previous_technician = ticket.assigned_technician
    is_reassignment = previous_technician is not None

    TicketAssignment.objects.filter(ticket=ticket, is_active=True).update(
        is_active=False,
        unassigned_at=now,
    )
    TicketAssignment.objects.create(
        ticket=ticket,
        technician=technician,
        assigned_by=supervisor,
        notes=(notes or '').strip(),
        is_active=True,
    )

    ticket.assigned_technician = technician
    ticket.assigned_at = now
    ticket.status = ProblemReport.Status.ASSIGNED
    ticket.save(update_fields=['assigned_technician', 'assigned_at', 'status', 'updated_at'])

    action = 'TICKET_REASSIGNED' if is_reassignment else 'TICKET_ASSIGNED'
    description = (
        f'Supervisor {supervisor.full_name} reassigned the report from '
        f'{previous_technician.full_name} to {technician.full_name}.'
        if is_reassignment
        else f'Supervisor {supervisor.full_name} assigned the report to {technician.full_name}.'
    )
    _log_activity(
        ticket=ticket,
        actor=supervisor,
        action=action,
        from_status=previous_status,
        to_status=ticket.status,
        description=description,
        metadata={
            'previous_technician_id': previous_technician.id if previous_technician else None,
            'technician_id': technician.id,
            'technician_name': technician.full_name,
            'notes': (notes or '').strip(),
        },
    )

    _notify(
        recipients=[technician],
        ticket=ticket,
        notification_type=Notification.NotificationType.TICKET_ASSIGNED,
        title=f'Ticket Assigned: {ticket.ticket_number}',
        message=f'{supervisor.full_name} assigned "{ticket.title}" ({ticket.department.name}) to you.',
        exclude_user_id=supervisor.id,
    )
    _notify(
        recipients=[ticket.reporter],
        ticket=ticket,
        notification_type=Notification.NotificationType.TICKET_ASSIGNED,
        title=f'Technician Assigned: {ticket.ticket_number}',
        message=f'{technician.full_name} is now assigned to resolve "{ticket.title}".',
        exclude_user_id=supervisor.id,
    )
    if previous_technician and previous_technician.id != technician.id:
        _notify(
            recipients=[previous_technician],
            ticket=ticket,
            notification_type=Notification.NotificationType.STATUS_UPDATED,
            title=f'Ticket Reassigned: {ticket.ticket_number}',
            message=f'{supervisor.full_name} reassigned {ticket.ticket_number} to {technician.full_name}.',
            exclude_user_id=supervisor.id,
        )
    return ticket


@transaction.atomic
def update_technician_status(
    *,
    ticket: ProblemReport,
    technician: User,
    new_status: str,
    notes: str = '',
    resolution_summary: str = '',
) -> ProblemReport:
    """Assigned technician moves ticket ASSIGNED/REOPENED -> IN_PROGRESS or IN_PROGRESS -> RESOLVED."""
    if ticket.assigned_technician_id != technician.id and not technician.is_superuser:
        raise PermissionDenied('Only the currently assigned technician can update this ticket status.')

    now = timezone.now()
    previous_status = ticket.status
    cleaned_notes = (notes or '').strip()
    cleaned_resolution = (resolution_summary or '').strip()

    if new_status == ProblemReport.Status.IN_PROGRESS:
        if ticket.status not in (ProblemReport.Status.ASSIGNED, ProblemReport.Status.REOPENED):
            raise DomainValidationError(
                f'Ticket can only move to IN_PROGRESS from ASSIGNED or REOPENED (current: {ticket.status}).'
            )
        ticket.status = ProblemReport.Status.IN_PROGRESS
        if not ticket.started_at:
            ticket.started_at = now
        ticket.save(update_fields=['status', 'started_at', 'updated_at'])

        if cleaned_notes:
            TicketComment.objects.create(
                ticket=ticket,
                author=technician,
                comment_type=TicketComment.CommentType.GENERAL,
                message=cleaned_notes,
                is_internal=False,
            )

        _log_activity(
            ticket=ticket,
            actor=technician,
            action='WORK_STARTED',
            from_status=previous_status,
            to_status=ticket.status,
            description=f'Technician {technician.full_name} started investigating the issue.',
            metadata={'notes': cleaned_notes},
        )
        _notify(
            recipients=[ticket.reporter],
            ticket=ticket,
            notification_type=Notification.NotificationType.STATUS_UPDATED,
            title=f'Work In Progress: {ticket.ticket_number}',
            message=f'{technician.full_name} is now actively working on "{ticket.title}".',
            exclude_user_id=technician.id,
        )
        return ticket

    if new_status == ProblemReport.Status.RESOLVED:
        if ticket.status != ProblemReport.Status.IN_PROGRESS:
            raise DomainValidationError(
                f'Ticket must be IN_PROGRESS before it can be marked RESOLVED (current: {ticket.status}).'
            )
        summary = cleaned_resolution or cleaned_notes
        if not summary:
            raise DomainValidationError('A resolution summary explaining the fix is required to resolve a ticket.')

        ticket.status = ProblemReport.Status.RESOLVED
        ticket.resolution_summary = summary
        ticket.resolved_at = now
        ticket.save(update_fields=['status', 'resolution_summary', 'resolved_at', 'updated_at'])

        TicketComment.objects.create(
            ticket=ticket,
            author=technician,
            comment_type=TicketComment.CommentType.RESOLUTION,
            message=summary,
            is_internal=False,
        )
        _log_activity(
            ticket=ticket,
            actor=technician,
            action='TICKET_RESOLVED',
            from_status=previous_status,
            to_status=ticket.status,
            description=f'Technician {technician.full_name} marked the issue as resolved.',
            metadata={'resolution_summary': summary},
        )
        recipients = [ticket.reporter]
        if ticket.reviewed_by:
            recipients.append(ticket.reviewed_by)
        _notify(
            recipients=recipients,
            ticket=ticket,
            notification_type=Notification.NotificationType.TICKET_RESOLVED,
            title=f'Issue Resolved — Please Verify: {ticket.ticket_number}',
            message=f'{technician.full_name} resolved "{ticket.title}": {summary}',
            exclude_user_id=technician.id,
        )
        return ticket

    raise DomainValidationError('Technicians can only transition tickets to IN_PROGRESS or RESOLVED.')


@transaction.atomic
def verify_resolution(
    *,
    ticket: ProblemReport,
    reporter: User,
    decision: str,
    feedback: str = '',
    reopen_reason: str = '',
) -> ProblemReport:
    """Original reporter confirms resolution (RESOLVED -> CLOSED) or disagrees (RESOLVED -> REOPENED)."""
    if ticket.reporter_id != reporter.id and not reporter.is_superuser:
        raise PermissionDenied('Only the original reporter can verify or reopen a resolved report.')

    if ticket.status != ProblemReport.Status.RESOLVED:
        raise DomainValidationError(
            f'Resolution verification is only allowed when ticket status is RESOLVED (current: {ticket.status}).'
        )

    now = timezone.now()
    previous_status = ticket.status

    if decision == 'CONFIRM':
        ticket.status = ProblemReport.Status.CLOSED
        ticket.closed_at = now
        ticket.closed_by = reporter
        ticket.closure_feedback = (feedback or '').strip()
        ticket.save(update_fields=['status', 'closed_at', 'closed_by', 'closure_feedback', 'updated_at'])

        _sync_equipment_operational_if_clear(ticket.equipment, ticket.id)

        _log_activity(
            ticket=ticket,
            actor=reporter,
            action='TICKET_CLOSED',
            from_status=previous_status,
            to_status=ticket.status,
            description=f'{reporter.full_name} confirmed the resolution and closed the report.',
            metadata={'feedback': ticket.closure_feedback},
        )
        recipients = [u for u in (ticket.assigned_technician, ticket.reviewed_by) if u is not None]
        _notify(
            recipients=recipients,
            ticket=ticket,
            notification_type=Notification.NotificationType.TICKET_CLOSED,
            title=f'Resolution Confirmed: {ticket.ticket_number}',
            message=f'{reporter.full_name} confirmed "{ticket.title}" is working again.',
            exclude_user_id=reporter.id,
        )
        return ticket

    if decision == 'REOPEN':
        reason = (reopen_reason or feedback or '').strip()
        if not reason:
            raise DomainValidationError('A reopen reason is required when disagreeing with the resolution.')

        ticket.status = ProblemReport.Status.REOPENED
        ticket.reopen_reason = reason
        ticket.reopen_count += 1
        ticket.save(update_fields=['status', 'reopen_reason', 'reopen_count', 'updated_at'])

        if ticket.equipment and ticket.equipment.status == Equipment.Status.OPERATIONAL:
            ticket.equipment.status = Equipment.Status.UNDER_MAINTENANCE
            ticket.equipment.save(update_fields=['status', 'updated_at'])

        TicketComment.objects.create(
            ticket=ticket,
            author=reporter,
            comment_type=TicketComment.CommentType.REOPEN,
            message=reason,
            is_internal=False,
        )
        _log_activity(
            ticket=ticket,
            actor=reporter,
            action='TICKET_REOPENED',
            from_status=previous_status,
            to_status=ticket.status,
            description=f'{reporter.full_name} disagreed with the resolution and reopened the report.',
            metadata={'reopen_reason': reason, 'reopen_count': ticket.reopen_count},
        )
        recipients = [u for u in (ticket.assigned_technician, ticket.reviewed_by) if u is not None]
        if not recipients:
            recipients = _get_department_supervisors(ticket.department)
        _notify(
            recipients=recipients,
            ticket=ticket,
            notification_type=Notification.NotificationType.TICKET_REOPENED,
            title=f'Report Reopened: {ticket.ticket_number}',
            message=f'{reporter.full_name} reopened "{ticket.title}": {reason}',
            exclude_user_id=reporter.id,
        )
        return ticket

    raise DomainValidationError('Invalid verification decision. Choose CONFIRM or REOPEN.')


@transaction.atomic
def add_ticket_comment(
    *,
    ticket: ProblemReport,
    author: User,
    message: str,
    is_internal: bool = False,
) -> TicketComment:
    """Attach a comment to a ticket while enforcing internal-note role restrictions."""
    if is_internal and author.role == User.Role.EMPLOYEE and not author.is_superuser:
        raise PermissionDenied('Employees cannot post internal maintenance notes.')

    cleaned_message = message.strip()
    if not cleaned_message:
        raise DomainValidationError('Comment message cannot be empty.')

    comment = TicketComment.objects.create(
        ticket=ticket,
        author=author,
        comment_type=TicketComment.CommentType.GENERAL,
        message=cleaned_message,
        is_internal=is_internal,
    )
    _log_activity(
        ticket=ticket,
        actor=author,
        action='INTERNAL_NOTE_ADDED' if is_internal else 'COMMENT_ADDED',
        from_status=ticket.status,
        to_status=ticket.status,
        description=f'{author.full_name} added a {"internal note" if is_internal else "comment"}.',
        metadata={'comment_id': comment.id, 'is_internal': is_internal},
    )

    recipients: list[User] = []
    if not is_internal:
        recipients.append(ticket.reporter)
    if ticket.reviewed_by:
        recipients.append(ticket.reviewed_by)
    if ticket.assigned_technician:
        recipients.append(ticket.assigned_technician)

    _notify(
        recipients=recipients,
        ticket=ticket,
        notification_type=Notification.NotificationType.COMMENT_ADDED,
        title=f'New Comment on {ticket.ticket_number}',
        message=f'{author.full_name}: {cleaned_message[:140]}',
        exclude_user_id=author.id,
    )
    return comment
