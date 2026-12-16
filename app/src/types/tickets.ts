import type { UserSummary } from './auth'
import type { DepartmentSummary, EquipmentCategory, EquipmentSummary } from './organizations'

export type TicketCategory = EquipmentCategory

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export type TicketStatus =
  | 'SUBMITTED'
  | 'NEEDS_INFO'
  | 'REJECTED'
  | 'APPROVED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REOPENED'

export type CommentType =
  | 'GENERAL'
  | 'INFO_REQUEST'
  | 'INFO_RESPONSE'
  | 'REJECTION'
  | 'RESOLUTION'
  | 'REOPEN'

export interface TicketAssignment {
  id: number
  technician: UserSummary
  assigned_by: UserSummary
  notes: string
  is_active: boolean
  assigned_at: string
  unassigned_at: string | null
}

export interface TicketComment {
  id: number
  author: UserSummary
  comment_type: CommentType
  message: string
  is_internal: boolean
  created_at: string
}

export interface ActivityLog {
  id: number
  actor: UserSummary
  action: string
  from_status: string
  to_status: string
  description: string
  metadata: Record<string, unknown>
  created_at: string
}

export interface ProblemReportListItem {
  id: number
  ticket_number: string
  title: string
  category: TicketCategory
  priority: TicketPriority
  status: TicketStatus
  reporter: UserSummary
  department: DepartmentSummary
  equipment: EquipmentSummary | null
  location_detail: string
  assigned_technician: UserSummary | null
  reopen_count: number
  created_at: string
  updated_at: string
}

export interface ProblemReportDetail extends ProblemReportListItem {
  description: string
  reviewed_by: UserSummary | null
  reviewed_at: string | null
  review_notes: string
  assigned_at: string | null
  started_at: string | null
  resolution_summary: string
  resolved_at: string | null
  closed_at: string | null
  closed_by: UserSummary | null
  closure_feedback: string
  reopen_reason: string
  assignments: TicketAssignment[]
  comments: TicketComment[]
  activity_logs: ActivityLog[]
}

export interface CreateTicketPayload {
  title: string
  description: string
  category: TicketCategory
  priority: TicketPriority
  department?: number | null
  equipment?: number | null
  location_detail?: string
}

export interface DuplicateTicketConflictResult {
  existing_ticket_id: number
  existing_ticket_number: string
  existing_status: TicketStatus
}

export interface NotificationItem {
  id: number
  ticket: number | null
  ticket_number: string | null
  notification_type: string
  title: string
  message: string
  is_read: boolean
  read_at: string | null
  created_at: string
}
