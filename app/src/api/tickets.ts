import type { PaginatedResult } from '../types/api'
import type {
  ActivityLog,
  CreateTicketPayload,
  ProblemReportDetail,
  ProblemReportListItem,
  TicketCategory,
  TicketComment,
  TicketPriority,
  TicketStatus,
} from '../types/tickets'
import { apiRequest, buildQueryString } from './client'

export interface TicketListParams {
  status?: TicketStatus | ''
  priority?: TicketPriority | ''
  category?: TicketCategory | ''
  department?: number | ''
  equipment?: number | ''
  unassigned?: boolean
  search?: string
  ordering?: string
  page?: number
  page_size?: number
}

export const ticketsApi = {
  list: (params: TicketListParams = {}) =>
    apiRequest<PaginatedResult<ProblemReportListItem>>(`/tickets/${buildQueryString(params)}`),

  get: (id: number) => apiRequest<ProblemReportDetail>(`/tickets/${id}/`),

  create: (payload: CreateTicketPayload) =>
    apiRequest<ProblemReportDetail>('/tickets/', {
      method: 'POST',
      body: payload,
    }),

  update: (
    id: number,
    payload: Partial<Pick<CreateTicketPayload, 'title' | 'description' | 'category' | 'priority' | 'location_detail'>>
  ) =>
    apiRequest<ProblemReportDetail>(`/tickets/${id}/`, {
      method: 'PATCH',
      body: payload,
    }),

  review: (
    id: number,
    payload: {
      action: 'APPROVE' | 'REQUEST_INFO' | 'REJECT'
      notes?: string
      technician_id?: number | null
    }
  ) =>
    apiRequest<ProblemReportDetail>(`/tickets/${id}/review/`, {
      method: 'POST',
      body: payload,
    }),

  respondInfo: (
    id: number,
    payload: {
      message: string
      title?: string
      description?: string
      location_detail?: string
    }
  ) =>
    apiRequest<ProblemReportDetail>(`/tickets/${id}/respond-info/`, {
      method: 'POST',
      body: payload,
    }),

  assign: (id: number, payload: { technician_id: number; notes?: string }) =>
    apiRequest<ProblemReportDetail>(`/tickets/${id}/assign/`, {
      method: 'POST',
      body: payload,
    }),

  updateStatus: (
    id: number,
    payload: {
      status: 'IN_PROGRESS' | 'RESOLVED'
      notes?: string
      resolution_summary?: string
    }
  ) =>
    apiRequest<ProblemReportDetail>(`/tickets/${id}/status/`, {
      method: 'POST',
      body: payload,
    }),

  verify: (
    id: number,
    payload: {
      decision: 'CONFIRM' | 'REOPEN'
      feedback?: string
      reopen_reason?: string
    }
  ) =>
    apiRequest<ProblemReportDetail>(`/tickets/${id}/verify/`, {
      method: 'POST',
      body: payload,
    }),

  addComment: (id: number, payload: { message: string; is_internal?: boolean }) =>
    apiRequest<TicketComment>(`/tickets/${id}/comments/`, {
      method: 'POST',
      body: payload,
    }),

  getHistory: (id: number, page = 1) =>
    apiRequest<PaginatedResult<ActivityLog>>(`/tickets/${id}/history/${buildQueryString({ page, page_size: 50 })}`),
}
