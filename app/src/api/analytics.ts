import type {
  DepartmentAnalyticsItem,
  OverviewAnalytics,
  RecurringIssuesAnalytics,
  TechnicianAnalyticsItem,
} from '../types/analytics'
import { apiRequest } from './client'

export const analyticsApi = {
  overview: () => apiRequest<OverviewAnalytics>('/analytics/overview/'),
  departments: () => apiRequest<DepartmentAnalyticsItem[]>('/analytics/departments/'),
  technicians: () => apiRequest<TechnicianAnalyticsItem[]>('/analytics/technicians/'),
  recurringIssues: () => apiRequest<RecurringIssuesAnalytics>('/analytics/recurring-issues/'),
}
