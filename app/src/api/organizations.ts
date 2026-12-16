import type { PaginatedResult } from '../types/api'
import type {
  Department,
  Equipment,
  EquipmentCategory,
  EquipmentStatus,
} from '../types/organizations'
import { apiRequest, buildQueryString } from './client'

export const organizationsApi = {
  listDepartments: (params: { is_active?: boolean; search?: string; page?: number; page_size?: number } = {}) =>
    apiRequest<PaginatedResult<Department>>(`/departments/${buildQueryString(params)}`),

  createDepartment: (payload: {
    code: string
    name: string
    description?: string
    location?: string
    is_active?: boolean
  }) =>
    apiRequest<Department>('/departments/', {
      method: 'POST',
      body: payload,
    }),

  updateDepartment: (
    id: number,
    payload: Partial<{ code: string; name: string; description: string; location: string; is_active: boolean }>
  ) =>
    apiRequest<Department>(`/departments/${id}/`, {
      method: 'PATCH',
      body: payload,
    }),

  listEquipment: (
    params: {
      department?: number
      category?: EquipmentCategory | ''
      status?: EquipmentStatus | ''
      is_active?: boolean
      search?: string
      page?: number
      page_size?: number
    } = {}
  ) => apiRequest<PaginatedResult<Equipment>>(`/equipment/${buildQueryString(params)}`),

  createEquipment: (payload: {
    asset_tag: string
    name: string
    category: EquipmentCategory
    department: number
    location_detail?: string
    serial_number?: string
    status?: EquipmentStatus
  }) =>
    apiRequest<Equipment>('/equipment/', {
      method: 'POST',
      body: payload,
    }),

  updateEquipment: (
    id: number,
    payload: Partial<{
      asset_tag: string
      name: string
      category: EquipmentCategory
      department: number
      location_detail: string
      serial_number: string
      status: EquipmentStatus
      is_active: boolean
    }>
  ) =>
    apiRequest<Equipment>(`/equipment/${id}/`, {
      method: 'PATCH',
      body: payload,
    }),
}
