import type { PaginatedResult } from '../types/api'
import type { NotificationItem } from '../types/tickets'
import { apiRequest, buildQueryString } from './client'

export const notificationsApi = {
  list: (params: { unread?: boolean; page?: number; page_size?: number } = {}) =>
    apiRequest<PaginatedResult<NotificationItem>>(`/notifications/${buildQueryString(params)}`),

  markRead: (id: number) =>
    apiRequest<NotificationItem>(`/notifications/${id}/read/`, {
      method: 'POST',
    }),

  markAllRead: () =>
    apiRequest<{ marked_read_count: number }>('/notifications/read-all/', {
      method: 'POST',
    }),
}
