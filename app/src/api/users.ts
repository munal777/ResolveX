import type { PaginatedResult } from '../types/api'
import type {
  CreateUserPayload,
  TechnicianRosterItem,
  UpdateUserPayload,
  User,
  UserRole,
} from '../types/auth'
import { apiRequest, buildQueryString } from './client'

export const usersApi = {
  list: (
    params: {
      role?: UserRole | ''
      department?: number | ''
      is_active?: boolean
      search?: string
      page?: number
      page_size?: number
    } = {}
  ) => apiRequest<PaginatedResult<User>>(`/users/${buildQueryString(params)}`),

  create: (payload: CreateUserPayload) =>
    apiRequest<User>('/users/', {
      method: 'POST',
      body: payload,
    }),

  update: (id: number, payload: UpdateUserPayload) =>
    apiRequest<User>(`/users/${id}/`, {
      method: 'PATCH',
      body: payload,
    }),

  listTechnicians: (params: { search?: string; page?: number; page_size?: number } = {}) =>
    apiRequest<PaginatedResult<TechnicianRosterItem>>(
      `/users/technicians/${buildQueryString({ page_size: 50, ...params })}`
    ),
}
