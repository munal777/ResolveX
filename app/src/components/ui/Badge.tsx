import {
  EQUIPMENT_STATUS_META,
  ROLE_META,
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
  type BadgeStyleMeta,
} from '../../constants/lookups'
import type { UserRole } from '../../types/auth'
import type { EquipmentStatus } from '../../types/organizations'
import type { TicketPriority, TicketStatus } from '../../types/tickets'

function PillBadge({ meta, withDot = true }: { meta: BadgeStyleMeta; withDot?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${meta.className}`}
    >
      {withDot && <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClassName}`} />}
      {meta.label}
    </span>
  )
}

export function StatusBadge({ status }: { status: TicketStatus }) {
  return <PillBadge meta={TICKET_STATUS_META[status]} />
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return <PillBadge meta={TICKET_PRIORITY_META[priority]} />
}

export function RoleBadge({ role }: { role: UserRole }) {
  return <PillBadge meta={ROLE_META[role]} withDot={false} />
}

export function EquipmentStatusBadge({ status }: { status: EquipmentStatus }) {
  return <PillBadge meta={EQUIPMENT_STATUS_META[status]} />
}
