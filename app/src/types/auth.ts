import type { DepartmentSummary } from './organizations'

export type UserRole = 'EMPLOYEE' | 'SUPERVISOR' | 'TECHNICIAN' | 'MANAGEMENT'

export interface UserSummary {
  id: number
  username: string
  email: string
  employee_id: string | null
  full_name: string
  role: UserRole
  job_title: string
  specialization: string
}

export interface User extends UserSummary {
  first_name: string
  last_name: string
  department: number | null
  department_detail: DepartmentSummary | null
  phone: string
  is_active: boolean
  date_joined: string
  last_login: string | null
}

export interface TechnicianRosterItem extends UserSummary {
  phone: string
  department_detail: DepartmentSummary | null
  active_ticket_count: number
}

export interface LoginPayload {
  email?: string
  username?: string
  password: string
}

export interface LoginResult {
  access: string
  refresh: string
  user: User
}

export interface CreateUserPayload {
  username: string
  email: string
  employee_id?: string
  first_name: string
  last_name: string
  password: string
  role: UserRole
  department?: number | null
  job_title?: string
  phone?: string
  specialization?: string
}

export interface UpdateUserPayload {
  first_name?: string
  last_name?: string
  employee_id?: string | null
  role?: UserRole
  department?: number | null
  job_title?: string
  phone?: string
  specialization?: string
  is_active?: boolean
}
