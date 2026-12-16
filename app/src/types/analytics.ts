import type { EquipmentStatus } from './organizations'
import type { TicketCategory, TicketPriority, TicketStatus } from './tickets'

export interface OverviewAnalytics {
  total_tickets: number
  open_tickets: number
  pending_review_count: number
  assigned_count: number
  in_progress_count: number
  resolved_awaiting_verification_count: number
  closed_count: number
  rejected_count: number
  reopened_count: number
  avg_resolution_hours: number | null
  resolution_rate_percent: number
  by_status: Record<TicketStatus, number>
  by_priority: Record<TicketPriority, number>
  by_category: Record<TicketCategory, number>
}

export interface DepartmentAnalyticsItem {
  department_id: number
  department_code: string
  department_name: string
  total_tickets: number
  open_tickets: number
  pending_review: number
  in_progress: number
  resolved_or_closed: number
  critical_open: number
}

export interface TechnicianAnalyticsItem {
  technician_id: number
  full_name: string
  email: string
  specialization: string
  assigned_active: number
  in_progress: number
  resolved_or_closed: number
  reopened_count: number
  avg_resolution_hours: number | null
}

export interface RecurringEquipmentItem {
  equipment_id: number
  asset_tag: string
  equipment_name: string
  department_name: string
  status: EquipmentStatus
  ticket_count: number
  open_count: number
  total_reopens: number
}

export interface RecurringCategoryItem {
  category: TicketCategory
  ticket_count: number
  open_count: number
  total_reopens: number
}

export interface RecurringIssuesAnalytics {
  top_equipment: RecurringEquipmentItem[]
  top_categories: RecurringCategoryItem[]
}
