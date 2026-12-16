import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  Plus,
  Wrench,
} from 'lucide-react'
import { analyticsApi } from '../../api/analytics'
import { ticketsApi } from '../../api/tickets'
import { usersApi } from '../../api/users'
import { TicketFormModal } from '../../components/tickets/TicketFormModal'
import { PriorityBadge, StatusBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader } from '../../components/ui/Card'
import { EmptyState, LoadingSpinner } from '../../components/ui/Feedback'
import { formatRelativeTime } from '../../constants/lookups'
import { useAuth } from '../../context/AuthContext'
import type { OverviewAnalytics } from '../../types/analytics'
import type { TechnicianRosterItem } from '../../types/auth'
import type { ProblemReportListItem } from '../../types/tickets'

export function DashboardPage() {
  const { user } = useAuth()
  const [recentTickets, setRecentTickets] = useState<ProblemReportListItem[]>([])
  const [overview, setOverview] = useState<OverviewAnalytics | null>(null)
  const [technicians, setTechnicians] = useState<TechnicianRosterItem[]>([])
  const [loading, setLoading] = useState(true)
  const [reportModalOpen, setReportModalOpen] = useState(false)

  const isSupervisorOrManagement =
    user?.role === 'SUPERVISOR' || user?.role === 'MANAGEMENT'

  const loadDashboard = useCallback(async () => {
    try {
      const ticketsRes = await ticketsApi.list({ page_size: 20 })
      setRecentTickets(ticketsRes.items)

      if (isSupervisorOrManagement) {
        const [ovRes, techRes] = await Promise.all([
          analyticsApi.overview(),
          usersApi.listTechnicians(),
        ])
        setOverview(ovRes)
        setTechnicians(techRes.items)
      }
    } catch {
      // Handled gracefully with empty states
    } finally {
      setLoading(false)
    }
  }, [isSupervisorOrManagement])

  useEffect(() => {
    let active = true
    const run = async () => {
      try {
        const ticketsRes = await ticketsApi.list({ page_size: 20 })
        if (!active) return
        setRecentTickets(ticketsRes.items)

        if (isSupervisorOrManagement) {
          const [ovRes, techRes] = await Promise.all([
            analyticsApi.overview(),
            usersApi.listTechnicians(),
          ])
          if (!active) return
          setOverview(ovRes)
          setTechnicians(techRes.items)
        }
      } catch {
        // Handled gracefully
      } finally {
        if (active) setLoading(false)
      }
    }
    void run()
    return () => {
      active = false
    }
  }, [isSupervisorOrManagement])

  if (!user) return null
  if (loading) return <LoadingSpinner label="Loading your ResolveX workspace..." />

  // Compute role-relevant stat cards
  const employeeOpen = recentTickets.filter((t) =>
    ['SUBMITTED', 'NEEDS_INFO', 'APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'REOPENED'].includes(t.status)
  ).length
  const employeeActionNeeded = recentTickets.filter(
    (t) => t.status === 'NEEDS_INFO' || t.status === 'RESOLVED'
  )
  const employeeClosed = recentTickets.filter((t) => t.status === 'CLOSED').length

  const techAssigned = recentTickets.filter(
    (t) => t.status === 'ASSIGNED' || t.status === 'REOPENED'
  ).length
  const techInProgress = recentTickets.filter((t) => t.status === 'IN_PROGRESS').length
  const techResolved = recentTickets.filter(
    (t) => t.status === 'RESOLVED' || t.status === 'CLOSED'
  ).length

  const statCards = isSupervisorOrManagement && overview
    ? [
        {
          label: 'Pending Supervisor Review',
          value: overview.pending_review_count,
          icon: Clock,
          accent: 'bg-sky-50 text-sky-600',
          to: '/tickets?status=SUBMITTED',
        },
        {
          label: 'Active / In Progress',
          value: overview.assigned_count + overview.in_progress_count + overview.reopened_count,
          icon: Wrench,
          accent: 'bg-teal-50 text-teal-600',
          to: '/tickets?status=IN_PROGRESS',
        },
        {
          label: 'Awaiting Verification',
          value: overview.resolved_awaiting_verification_count,
          icon: AlertTriangle,
          accent: 'bg-amber-50 text-amber-600',
          to: '/tickets?status=RESOLVED',
        },
        {
          label: 'Closed & Resolution Rate',
          value: `${overview.closed_count} (${overview.resolution_rate_percent}%)`,
          icon: CheckCircle2,
          accent: 'bg-emerald-50 text-emerald-600',
          to: '/analytics',
        },
      ]
    : user.role === 'TECHNICIAN'
      ? [
          {
            label: 'Ready to Start',
            value: techAssigned,
            icon: ClipboardList,
            accent: 'bg-violet-50 text-violet-600',
            to: '/tickets?status=ASSIGNED',
          },
          {
            label: 'Currently In Progress',
            value: techInProgress,
            icon: Wrench,
            accent: 'bg-teal-50 text-teal-600',
            to: '/tickets?status=IN_PROGRESS',
          },
          {
            label: 'Resolved / Closed',
            value: techResolved,
            icon: CheckCircle2,
            accent: 'bg-emerald-50 text-emerald-600',
            to: '/tickets?status=RESOLVED',
          },
          {
            label: 'Total Assigned Tickets',
            value: recentTickets.length,
            icon: BarChart3,
            accent: 'bg-slate-100 text-slate-600',
            to: '/tickets',
          },
        ]
      : [
          {
            label: 'My Active Reports',
            value: employeeOpen,
            icon: ClipboardList,
            accent: 'bg-sky-50 text-sky-600',
            to: '/tickets',
          },
          {
            label: 'Action Required by Me',
            value: employeeActionNeeded.length,
            icon: AlertTriangle,
            accent: 'bg-amber-50 text-amber-600',
            to: '/tickets?status=RESOLVED',
          },
          {
            label: 'Verified & Closed',
            value: employeeClosed,
            icon: CheckCircle2,
            accent: 'bg-emerald-50 text-emerald-600',
            to: '/tickets?status=CLOSED',
          },
          {
            label: 'Total Submitted',
            value: recentTickets.length,
            icon: Clock,
            accent: 'bg-slate-100 text-slate-600',
            to: '/tickets',
          },
        ]

  const priorityQueue =
    user.role === 'SUPERVISOR'
      ? recentTickets.filter((t) =>
          ['SUBMITTED', 'NEEDS_INFO', 'APPROVED', 'REOPENED'].includes(t.status)
        )
      : user.role === 'TECHNICIAN'
        ? recentTickets.filter((t) =>
            ['ASSIGNED', 'IN_PROGRESS', 'REOPENED'].includes(t.status)
          )
        : user.role === 'EMPLOYEE'
          ? employeeActionNeeded
          : recentTickets.slice(0, 6)

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {user.role === 'EMPLOYEE'
              ? 'Employee Dashboard'
              : user.role === 'SUPERVISOR'
                ? 'Supervisor Triage Dashboard'
                : user.role === 'TECHNICIAN'
                  ? 'Technician Work Queue'
                  : 'Hospital Operations Overview'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {user.role === 'EMPLOYEE'
              ? 'Report equipment issues, track repair progress, and confirm resolutions.'
              : user.role === 'SUPERVISOR'
                ? 'Review incoming reports, balance technician assignments, and oversee department SLAs.'
                : user.role === 'TECHNICIAN'
                  ? 'Manage your assigned repairs, log work progress, and record resolution details.'
                  : 'Monitor hospital-wide maintenance volume, department bottlenecks, and technician efficiency.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {isSupervisorOrManagement && (
            <Link to="/analytics">
              <Button variant="secondary">
                <BarChart3 className="h-4 w-4" />
                Full Analytics
              </Button>
            </Link>
          )}
          <Button onClick={() => setReportModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Report Problem
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon
          return (
            <Link key={card.label} to={card.to} className="group block">
              <Card className="p-5 transition-all group-hover:border-teal-300 group-hover:shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-500">{card.label}</p>
                  <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.accent}`}>
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{card.value}</p>
              </Card>
            </Link>
          )
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Action / Priority Queue */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader
              title={
                user.role === 'SUPERVISOR'
                  ? 'Triage & Assignment Queue'
                  : user.role === 'TECHNICIAN'
                    ? 'Active Assigned Repairs'
                    : user.role === 'EMPLOYEE'
                      ? 'Awaiting Your Response or Verification'
                      : 'Recent Hospital Reports'
              }
              subtitle={
                user.role === 'EMPLOYEE'
                  ? 'Reports where a supervisor requested info or a technician marked the issue resolved.'
                  : 'Click any ticket to inspect full details and take workflow actions.'
              }
              action={
                <Link
                  to="/tickets"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:text-teal-700"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
            {priorityQueue.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-6 w-6 text-emerald-500" />}
                title="All caught up!"
                description="No pending action items in this queue right now."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {priorityQueue.slice(0, 6).map((ticket) => (
                  <Link
                    key={ticket.id}
                    to={`/tickets/${ticket.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-teal-700">
                          {ticket.ticket_number}
                        </span>
                        <PriorityBadge priority={ticket.priority} />
                        <StatusBadge status={ticket.status} />
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                        {ticket.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {ticket.department.name}
                        {ticket.equipment ? ` · ${ticket.equipment.asset_tag}` : ''}
                        {' · '}Reported by {ticket.reporter.full_name} ·{' '}
                        {formatRelativeTime(ticket.created_at)}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right contextual column */}
        <div className="space-y-6">
          {isSupervisorOrManagement ? (
            <Card>
              <CardHeader
                title="Technician Workload"
                subtitle="Active tickets currently assigned"
              />
              <div className="divide-y divide-slate-100">
                {technicians.map((tech) => (
                  <div key={tech.id} className="flex items-center justify-between px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {tech.full_name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {tech.specialization || 'General Maintenance'}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        tech.active_ticket_count === 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : tech.active_ticket_count <= 2
                            ? 'bg-sky-50 text-sky-700'
                            : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {tech.active_ticket_count} active
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          ) : (
            <Card>
              <CardHeader
                title="Recent Reports"
                subtitle="Your latest submitted or assigned items"
              />
              {recentTickets.length === 0 ? (
                <EmptyState
                  icon={<ClipboardList className="h-6 w-6" />}
                  title="No reports yet"
                  description="Submit a hospital equipment or facility report to get started."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentTickets.slice(0, 5).map((ticket) => (
                    <Link
                      key={ticket.id}
                      to={`/tickets/${ticket.id}`}
                      className="block px-5 py-3 transition-colors hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-teal-700">
                          {ticket.ticket_number}
                        </span>
                        <StatusBadge status={ticket.status} />
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-slate-900">
                        {ticket.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {ticket.department.name} · {formatRelativeTime(ticket.updated_at)}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      <TicketFormModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        onCreated={() => void loadDashboard()}
      />
    </div>
  )
}
