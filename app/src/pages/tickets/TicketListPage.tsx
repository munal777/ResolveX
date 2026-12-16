import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ClipboardList, Filter, Plus, RotateCcw, Search } from 'lucide-react'
import { organizationsApi } from '../../api/organizations'
import { ticketsApi } from '../../api/tickets'
import { TicketFormModal } from '../../components/tickets/TicketFormModal'
import { PriorityBadge, StatusBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, LoadingSpinner } from '../../components/ui/Feedback'
import { Pagination } from '../../components/ui/Pagination'
import {
  CATEGORY_LABELS,
  formatRelativeTime,
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
} from '../../constants/lookups'
import { useAuth } from '../../context/AuthContext'
import type { PaginatedResult } from '../../types/api'
import type { Department, EquipmentCategory } from '../../types/organizations'
import type { ProblemReportListItem, TicketPriority, TicketStatus } from '../../types/tickets'

const STATUS_OPTIONS = Object.entries(TICKET_STATUS_META) as [TicketStatus, { label: string }][]
const PRIORITY_OPTIONS = Object.entries(TICKET_PRIORITY_META) as [TicketPriority, { label: string }][]
const CATEGORY_OPTIONS = Object.entries(CATEGORY_LABELS) as [EquipmentCategory, string][]

export function TicketListPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const [departments, setDepartments] = useState<Department[]>([])
  const [data, setData] = useState<PaginatedResult<ProblemReportListItem> | null>(null)
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState(searchParams.get('search') || '')
  const [statusFilter, setStatusFilter] = useState<TicketStatus | ''>(
    (searchParams.get('status') as TicketStatus) || ''
  )
  const [priorityFilter, setPriorityFilter] = useState<TicketPriority | ''>(
    (searchParams.get('priority') as TicketPriority) || ''
  )
  const [categoryFilter, setCategoryFilter] = useState<EquipmentCategory | ''>('')
  const [departmentFilter, setDepartmentFilter] = useState<string>('')
  const [unassignedOnly, setUnassignedOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const isNewModalOpen = modalOpen || searchParams.get('new') === '1'

  const handleCloseNewModal = () => {
    setModalOpen(false)
    if (searchParams.get('new') === '1') {
      const next = new URLSearchParams(searchParams)
      next.delete('new')
      setSearchParams(next, { replace: true })
    }
  }

  useEffect(() => {
    organizationsApi
      .listDepartments({ is_active: true, page_size: 50 })
      .then((res) => setDepartments(res.items))
      .catch(() => {
        // Ignore
      })
  }, [])

  const fetchTickets = useCallback(async () => {
    setLoading(true)
    try {
      const res = await ticketsApi.list({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        category: categoryFilter || undefined,
        department: departmentFilter ? Number(departmentFilter) : undefined,
        unassigned: unassignedOnly ? true : undefined,
        page,
        page_size: 10,
      })
      setData(res)
    } catch {
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter, priorityFilter, categoryFilter, departmentFilter, unassignedOnly, page])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchTickets()
    }, 180)
    return () => window.clearTimeout(timer)
  }, [fetchTickets])

  const resetFilters = () => {
    setSearch('')
    setStatusFilter('')
    setPriorityFilter('')
    setCategoryFilter('')
    setDepartmentFilter('')
    setUnassignedOnly(false)
    setPage(1)
  }

  const hasActiveFilters = Boolean(
    search || statusFilter || priorityFilter || categoryFilter || departmentFilter || unassignedOnly
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Problem Reports</h1>
          <p className="mt-1 text-sm text-slate-500">
            {user?.role === 'EMPLOYEE'
              ? 'View and track all hospital issues you have submitted.'
              : user?.role === 'TECHNICIAN'
                ? 'Tickets assigned to you for investigation and resolution.'
                : 'Centralized register of all hospital equipment and facility reports.'}
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Problem Report
        </Button>
      </div>

      {/* Filters Toolbar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search ticket #, title, asset tag..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as TicketStatus | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value as TicketPriority | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-500 focus:outline-none"
          >
            <option value="">All Priorities</option>
            {PRIORITY_OPTIONS.map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as EquipmentCategory | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-500 focus:outline-none"
          >
            <option value="">All Categories</option>
            {CATEGORY_OPTIONS.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-500 focus:outline-none"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            {(user?.role === 'SUPERVISOR' || user?.role === 'MANAGEMENT') && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={unassignedOnly}
                  onChange={(e) => {
                    setUnassignedOnly(e.target.checked)
                    setPage(1)
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <Filter className="h-3.5 w-3.5 text-slate-400" />
                Unassigned only
              </label>
            )}
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset filters
            </button>
          )}
        </div>
      </Card>

      {/* Tickets Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading problem reports..." />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title="No matching problem reports"
            description={
              hasActiveFilters
                ? 'Try clearing or adjusting your active search filters.'
                : 'No problem reports have been submitted yet.'
            }
            action={
              hasActiveFilters ? (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Clear Filters
                </Button>
              ) : (
                <Button size="sm" onClick={() => setModalOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Submit First Report
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-5 py-3">Ticket</th>
                    <th className="px-5 py-3">Department / Asset</th>
                    <th className="px-5 py-3">Priority</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Assigned Tech</th>
                    <th className="px-5 py-3">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {data.items.map((ticket) => (
                    <tr key={ticket.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-5 py-3.5">
                        <Link to={`/tickets/${ticket.id}`} className="group block">
                          <span className="font-mono text-xs font-semibold text-teal-700 group-hover:underline">
                            {ticket.ticket_number}
                          </span>
                          <p className="mt-0.5 max-w-xs truncate font-semibold text-slate-900 group-hover:text-teal-700">
                            {ticket.title}
                          </p>
                          <p className="text-xs text-slate-400">
                            {CATEGORY_LABELS[ticket.category]} · by {ticket.reporter.full_name}
                          </p>
                        </Link>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-800">{ticket.department.name}</p>
                        <p className="text-xs text-slate-500">
                          {ticket.equipment
                            ? `${ticket.equipment.asset_tag} · ${ticket.equipment.name}`
                            : ticket.location_detail || 'General Facility'}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <PriorityBadge priority={ticket.priority} />
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={ticket.status} />
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        {ticket.assigned_technician ? (
                          <div>
                            <p className="font-medium text-slate-800">
                              {ticket.assigned_technician.full_name}
                            </p>
                            <p className="text-slate-400">
                              {ticket.assigned_technician.specialization || 'Technician'}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs whitespace-nowrap text-slate-500">
                        {formatRelativeTime(ticket.updated_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.page}
              totalPages={data.total_pages}
              count={data.count}
              pageSize={data.page_size}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>

      <TicketFormModal
        isOpen={isNewModalOpen}
        onClose={handleCloseNewModal}
        onCreated={() => void fetchTickets()}
      />
    </div>
  )
}
