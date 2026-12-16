import type { LoginPayload, LoginResult, User } from '../types/auth'
import { apiRequest } from './client'

export const authApi = {
  login: (payload: LoginPayload) =>
    apiRequest<LoginResult>('/auth/login/', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    }),

  logout: (refresh: string) =>
    apiRequest<{ message: string }>('/auth/logout/', {
      method: 'POST',
      body: { refresh },
    }),

  getProfile: () => apiRequest<User>('/auth/me/'),

  updateProfile: (payload: Partial<Pick<User, 'first_name' | 'last_name' | 'phone' | 'job_title'>>) =>
    apiRequest<User>('/auth/me/', {
      method: 'PATCH',
      body: payload,
    }),

  changePassword: (payload: {
    old_password: string
    new_password: string
    confirm_password: string
  }) =>
    apiRequest<{ message: string }>('/auth/change-password/', {
      method: 'POST',
      body: payload,
    }),
}
