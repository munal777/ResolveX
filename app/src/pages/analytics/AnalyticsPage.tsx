import { useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Cpu,
  RefreshCw,
  Wrench,
} from 'lucide-react'
import { analyticsApi } from '../../api/analytics'
import { EquipmentStatusBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader } from '../../components/ui/Card'
import { EmptyState, LoadingSpinner } from '../../components/ui/Feedback'
import {
  CATEGORY_LABELS,
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
} from '../../constants/lookups'
import type {
  DepartmentAnalyticsItem,
  OverviewAnalytics,
  RecurringIssuesAnalytics,
  TechnicianAnalyticsItem,
} from '../../types/analytics'
import type { TicketPriority, TicketStatus } from '../../types/tickets'

export function AnalyticsPage() {
  const [overview, setOverview] = useState<OverviewAnalytics | null>(null)
  const [departments, setDepartments] = useState<DepartmentAnalyticsItem[]>([])
  const [technicians, setTechnicians] = useState<TechnicianAnalyticsItem[]>([])
  const [recurring, setRecurring] = useState<RecurringIssuesAnalytics | null>(null)
  const [loading, setLoading] = useState(true)

  const loadAnalytics = async () => {
    setLoading(true)
    try {
      const [ov, depts, techs, rec] = await Promise.all([
        analyticsApi.overview(),
        analyticsApi.departments(),
        analyticsApi.technicians(),
        analyticsApi.recurringIssues(),
      ])
      setOverview(ov)
      setDepartments(depts)
      setTechnicians(techs)
      setRecurring(rec)
    } catch {
      // Handled gracefully
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([
      analyticsApi.overview(),
      analyticsApi.departments(),
      analyticsApi.technicians(),
      analyticsApi.recurringIssues(),
    ])
      .then(([ov, depts, techs, rec]) => {
        if (!active) return
        setOverview(ov)
        setDepartments(depts)
        setTechnicians(techs)
        setRecurring(rec)
      })
      .catch(() => {
        // Handled gracefully
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  if (loading) return <LoadingSpinner label="Computing hospital operations analytics..." />

  if (!overview) {
    return (
      <Card>
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="Analytics unavailable"
          description="Unable to load management analytics right now."
        />
      </Card>
    )
  }

  const maxDeptTotal = Math.max(...departments.map((d) => d.total_tickets), 1)
  const statusEntries = (Object.entries(overview.by_status) as [TicketStatus, number][]).filter(
    ([, count]) => count > 0
  )
  const priorityEntries = Object.entries(overview.by_priority) as [TicketPriority, number][]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Hospital Management Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Real-time operational visibility across Himalaya Care Hospital departments, equipment, and technicians.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void loadAnalytics()}>
          <RefreshCw className="h-4 w-4" />
          Refresh Data
        </Button>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Reports</span>
            <Activity className="h-4.5 w-4.5 text-teal-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{overview.total_tickets}</p>
          <p className="mt-1 text-xs text-slate-500">
            {overview.open_tickets} open · {overview.rejected_count} rejected
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pending Triage</span>
            <AlertTriangle className="h-4.5 w-4.5 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{overview.pending_review_count}</p>
          <p className="mt-1 text-xs text-slate-500">
            {overview.reopened_count} reopened awaiting follow-up
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Resolution Rate</span>
            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {overview.resolution_rate_percent}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overview.closed_count} closed · {overview.resolved_awaiting_verification_count} awaiting confirmation
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Avg. Resolution Time</span>
            <Clock className="h-4.5 w-4.5 text-indigo-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {overview.avg_resolution_hours !== null ? `${overview.avg_resolution_hours}h` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Mean hours from submission to resolution</p>
        </Card>
      </div>

      {/* Distribution Bars */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Issues by Workflow Status" subtitle="Live distribution across lifecycle states" />
          <div className="space-y-3 p-5">
            {statusEntries.length === 0 ? (
              <p className="text-sm text-slate-500">No tickets recorded yet.</p>
            ) : (
              statusEntries.map(([statusKey, count]) => {
                const pct = overview.total_tickets > 0 ? Math.round((count / overview.total_tickets) * 100) : 0
                const meta = TICKET_STATUS_META[statusKey]
                return (
                  <div key={statusKey} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-700">{meta.label}</span>
                      <span className="text-slate-500">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${meta.dotClassName}`}
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Issues by Priority" subtitle="Breakdown of clinical urgency levels" />
          <div className="space-y-3 p-5">
            {priorityEntries.map(([priorityKey, count]) => {
              const pct = overview.total_tickets > 0 ? Math.round((count / overview.total_tickets) * 100) : 0
              const meta = TICKET_PRIORITY_META[priorityKey]
              return (
                <div key={priorityKey} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-700">{meta.label}</span>
                    <span className="text-slate-500">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${meta.dotClassName}`}
                      style={{ width: `${count > 0 ? Math.max(pct, 4) : 0}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      {/* Department Volume Table */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Department Issue Volume & Backlog"
          subtitle="Ranked by total problem reports to pinpoint high-friction departments"
        />
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Volume</th>
                <th className="px-5 py-3">Open</th>
                <th className="px-5 py-3">Pending Review</th>
                <th className="px-5 py-3">In Progress</th>
                <th className="px-5 py-3">Resolved / Closed</th>
                <th className="px-5 py-3">Critical Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {departments.map((dept) => (
                <tr key={dept.department_id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-slate-900">{dept.department_name}</p>
                    <p className="font-mono text-xs text-slate-400">{dept.department_code}</p>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 font-semibold text-slate-900">{dept.total_tickets}</span>
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-teal-600"
                          style={{
                            width: `${dept.total_tickets > 0 ? Math.round((dept.total_tickets / maxDeptTotal) * 100) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 font-medium text-slate-700">{dept.open_tickets}</td>
                  <td className="px-5 py-3 text-slate-600">{dept.pending_review}</td>
                  <td className="px-5 py-3 text-slate-600">{dept.in_progress}</td>
                  <td className="px-5 py-3 font-medium text-emerald-700">{dept.resolved_or_closed}</td>
                  <td className="px-5 py-3">
                    {dept.critical_open > 0 ? (
                      <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                        {dept.critical_open} critical
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">0</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Technician Performance & Recurring Equipment */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader
            title="Technician Efficiency & Workload"
            subtitle="Active backlog, resolved totals, and mean resolution time"
            action={<Wrench className="h-4.5 w-4.5 text-slate-400" />}
          />
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Technician</th>
                  <th className="px-4 py-3">Active</th>
                  <th className="px-4 py-3">Resolved</th>
                  <th className="px-4 py-3">Reopens</th>
                  <th className="px-4 py-3">Avg Hrs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {technicians.map((tech) => (
                  <tr key={tech.technician_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{tech.full_name}</p>
                      <p className="text-xs text-slate-500">{tech.specialization || tech.email}</p>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{tech.assigned_active}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-700">
                      {tech.resolved_or_closed}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{tech.reopened_count}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {tech.avg_resolution_hours !== null ? `${tech.avg_resolution_hours}h` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader
            title="Recurring Equipment & Category Issues"
            subtitle="Assets and categories with the highest incident frequency"
            action={<Cpu className="h-4.5 w-4.5 text-slate-400" />}
          />
          <div className="space-y-5 p-5">
            <div>
              <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Top Problematic Equipment
              </h3>
              {!recurring || recurring.top_equipment.length === 0 ? (
                <p className="text-sm text-slate-500">No equipment incidents recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {recurring.top_equipment.map((eq) => (
                    <div
                      key={eq.equipment_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          <span className="mr-1.5 font-mono text-teal-700">{eq.asset_tag}</span>
                          {eq.equipment_name}
                        </p>
                        <p className="text-slate-500">{eq.department_name}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <EquipmentStatusBadge status={eq.status} />
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                          {eq.ticket_count} reports
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {recurring && recurring.top_categories.length > 0 && (
              <div>
                <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  By Equipment Category
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {recurring.top_categories.map((cat) => (
                    <div
                      key={cat.category}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-slate-700">
                        {CATEGORY_LABELS[cat.category]}
                      </span>
                      <span className="font-bold text-slate-900">{cat.ticket_count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
