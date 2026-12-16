import type { UserRole } from '../types/auth'
import type { EquipmentCategory, EquipmentStatus } from '../types/organizations'
import type { CommentType, TicketPriority, TicketStatus } from '../types/tickets'

export interface BadgeStyleMeta {
  label: string
  className: string
  dotClassName: string
}

export const TICKET_STATUS_META: Record<TicketStatus, BadgeStyleMeta> = {
  SUBMITTED: {
    label: 'Submitted',
    className: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200',
    dotClassName: 'bg-sky-500',
  },
  NEEDS_INFO: {
    label: 'Needs Info',
    className: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
    dotClassName: 'bg-amber-500',
  },
  REJECTED: {
    label: 'Rejected',
    className: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',
    dotClassName: 'bg-rose-500',
  },
  APPROVED: {
    label: 'Approved',
    className: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200',
    dotClassName: 'bg-indigo-500',
  },
  ASSIGNED: {
    label: 'Assigned',
    className: 'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200',
    dotClassName: 'bg-violet-500',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    className: 'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-200',
    dotClassName: 'bg-teal-500',
  },
  RESOLVED: {
    label: 'Resolved',
    className: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
    dotClassName: 'bg-emerald-500',
  },
  CLOSED: {
    label: 'Closed',
    className: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
    dotClassName: 'bg-slate-500',
  },
  REOPENED: {
    label: 'Reopened',
    className: 'bg-orange-50 text-orange-800 ring-1 ring-inset ring-orange-200',
    dotClassName: 'bg-orange-500',
  },
}

export const TICKET_PRIORITY_META: Record<TicketPriority, BadgeStyleMeta> = {
  LOW: {
    label: 'Low',
    className: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
    dotClassName: 'bg-slate-400',
  },
  MEDIUM: {
    label: 'Medium',
    className: 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200',
    dotClassName: 'bg-blue-500',
  },
  HIGH: {
    label: 'High',
    className: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
    dotClassName: 'bg-amber-500',
  },
  CRITICAL: {
    label: 'Critical',
    className: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200',
    dotClassName: 'bg-red-600',
  },
}

export const CATEGORY_LABELS: Record<EquipmentCategory, string> = {
  MEDICAL_DEVICE: 'Medical Device',
  IT_HARDWARE: 'IT Hardware (PC / Printer)',
  NETWORK: 'Network & Connectivity',
  LAB_EQUIPMENT: 'Laboratory Equipment',
  FACILITY: 'Facility & Cold Chain',
  OTHER: 'Other',
}

export const ROLE_META: Record<UserRole, BadgeStyleMeta> = {
  EMPLOYEE: {
    label: 'Employee',
    className: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200',
    dotClassName: 'bg-sky-500',
  },
  SUPERVISOR: {
    label: 'Supervisor',
    className: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200',
    dotClassName: 'bg-indigo-500',
  },
  TECHNICIAN: {
    label: 'Technician',
    className: 'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-200',
    dotClassName: 'bg-teal-500',
  },
  MANAGEMENT: {
    label: 'Management',
    className: 'bg-purple-50 text-purple-700 ring-1 ring-inset ring-purple-200',
    dotClassName: 'bg-purple-500',
  },
}

export const EQUIPMENT_STATUS_META: Record<EquipmentStatus, BadgeStyleMeta> = {
  OPERATIONAL: {
    label: 'Operational',
    className: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
    dotClassName: 'bg-emerald-500',
  },
  UNDER_MAINTENANCE: {
    label: 'Under Maintenance',
    className: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
    dotClassName: 'bg-amber-500',
  },
  OUT_OF_SERVICE: {
    label: 'Out of Service',
    className: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',
    dotClassName: 'bg-rose-500',
  },
}

export const COMMENT_TYPE_LABELS: Record<CommentType, string> = {
  GENERAL: 'Comment',
  INFO_REQUEST: 'Info Requested',
  INFO_RESPONSE: 'Clarification',
  REJECTION: 'Rejection Reason',
  RESOLUTION: 'Resolution Summary',
  REOPEN: 'Reopen Reason',
}

export const ACTIVITY_ACTION_LABELS: Record<string, string> = {
  TICKET_SUBMITTED: 'Report Submitted',
  TICKET_UPDATED: 'Report Edited',
  INFO_REQUESTED: 'More Info Requested',
  INFO_PROVIDED: 'Clarification Provided',
  TICKET_APPROVED: 'Approved by Supervisor',
  TICKET_APPROVED_AND_ASSIGNED: 'Approved & Assigned',
  TICKET_REJECTED: 'Report Rejected',
  TICKET_ASSIGNED: 'Technician Assigned',
  TICKET_REASSIGNED: 'Technician Reassigned',
  WORK_STARTED: 'Work Started',
  TICKET_RESOLVED: 'Marked Resolved',
  TICKET_CLOSED: 'Resolution Confirmed & Closed',
  TICKET_REOPENED: 'Reopened by Reporter',
  COMMENT_ADDED: 'Comment Added',
  INTERNAL_NOTE_ADDED: 'Internal Note Added',
}

export const DEMO_ACCOUNTS = [
  {
    name: 'Sita Gurung',
    role: 'EMPLOYEE' as UserRole,
    department: 'Emergency',
    title: 'Senior Emergency Nurse',
    email: 'sita.gurung@himalayacare.org',
  },
  {
    name: 'Dr. Anil Sharma',
    role: 'SUPERVISOR' as UserRole,
    department: 'Emergency',
    title: 'Emergency Dept. Supervisor',
    email: 'anil.sharma@himalayacare.org',
  },
  {
    name: 'Rajesh Adhikari',
    role: 'TECHNICIAN' as UserRole,
    department: 'Biomedical & IT',
    title: 'Biomedical Equipment Tech',
    email: 'rajesh.adhikari@himalayacare.org',
  },
  {
    name: 'Bikash Thapa',
    role: 'TECHNICIAN' as UserRole,
    department: 'Biomedical & IT',
    title: 'IT & Network Technician',
    email: 'bikash.thapa@himalayacare.org',
  },
  {
    name: 'Meera Karki',
    role: 'MANAGEMENT' as UserRole,
    department: 'Administration',
    title: 'Hospital Operations Director',
    email: 'meera.karki@himalayacare.org',
  },
] as const

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000)
  if (diffSeconds < 60) return 'Just now'
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`
  if (diffSeconds < 604800) return `${Math.floor(diffSeconds / 86400)}d ago`
  return formatDateTime(value)
}
