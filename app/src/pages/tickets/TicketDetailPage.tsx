import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Building2,
  Calendar,
  Cpu,
  Edit3,
  History,
  MapPin,
  MessageSquare,
  ShieldAlert,
  User as UserIcon,
  Wrench,
} from 'lucide-react'
import { ticketsApi } from '../../api/tickets'
import { ActivityTimeline } from '../../components/tickets/ActivityTimeline'
import { CommentSection } from '../../components/tickets/CommentSection'
import { TicketActionPanel } from '../../components/tickets/TicketActionPanel'
import { WorkflowStepper } from '../../components/tickets/WorkflowStepper'
import { EquipmentStatusBadge, PriorityBadge, StatusBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, LoadingSpinner } from '../../components/ui/Feedback'
import { Modal } from '../../components/ui/Modal'
import { CATEGORY_LABELS, formatDateTime } from '../../constants/lookups'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ApiClientError } from '../../types/api'
import type { EquipmentCategory } from '../../types/organizations'
import type { ProblemReportDetail, TicketPriority } from '../../types/tickets'

export function TicketDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const toast = useToast()

  const [ticket, setTicket] = useState<ProblemReportDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'comments' | 'history'>('comments')

  // Reporter edit modal state
  const [editOpen, setEditOpen] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editPriority, setEditPriority] = useState<TicketPriority>('MEDIUM')
  const [editCategory, setEditCategory] = useState<EquipmentCategory>('MEDICAL_DEVICE')
  const [editLocation, setEditLocation] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  useEffect(() => {
    if (!id) return
    let active = true
    ticketsApi
      .get(Number(id))
      .then((detail) => {
        if (!active) return
        setTicket(detail)
        setErrorMessage(null)
      })
      .catch((err) => {
        if (!active) return
        if (err instanceof ApiClientError) {
          setErrorMessage(err.errors[0] || err.message)
        } else {
          setErrorMessage('Unable to load problem report.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  const openEditModal = () => {
    if (!ticket) return
    setEditTitle(ticket.title)
    setEditDesc(ticket.description)
    setEditPriority(ticket.priority)
    setEditCategory(ticket.category)
    setEditLocation(ticket.location_detail)
    setEditOpen(true)
  }

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!ticket) return
    setSavingEdit(true)
    try {
      const updated = await ticketsApi.update(ticket.id, {
        title: editTitle.trim(),
        description: editDesc.trim(),
        priority: editPriority,
        category: editCategory,
        location_detail: editLocation.trim(),
      })
      setTicket(updated)
      setEditOpen(false)
      toast.success('Problem report updated.')
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error(err.errors[0] || err.message)
      } else {
        toast.error('Failed to update report.')
      }
    } finally {
      setSavingEdit(false)
    }
  }

  if (loading) return <LoadingSpinner label="Loading problem report details..." />

  if (errorMessage || !ticket) {
    return (
      <Card>
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6 text-rose-500" />}
          title="Unable to view report"
          description={errorMessage || 'The requested ticket does not exist.'}
          action={
            <Link to="/tickets">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Back to Reports
              </Button>
            </Link>
          }
        />
      </Card>
    )
  }

  const canReporterEdit =
    user?.id === ticket.reporter.id &&
    (ticket.status === 'SUBMITTED' || ticket.status === 'NEEDS_INFO')

  return (
    <div className="space-y-6">
      {/* Top breadcrumb & header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            to="/tickets"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-teal-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Problem Reports
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
              {ticket.ticket_number}
            </span>
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            {ticket.reopen_count > 0 && (
              <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-800">
                Reopened {ticket.reopen_count}x
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{ticket.title}</h1>
        </div>

        {canReporterEdit && (
          <Button variant="secondary" size="sm" onClick={openEditModal}>
            <Edit3 className="h-4 w-4" />
            Edit Report
          </Button>
        )}
      </div>

      {/* Lifecycle Stepper */}
      <Card className="p-5">
        <WorkflowStepper status={ticket.status} />
      </Card>

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Action panel, description, resolution, comments/history */}
        <div className="space-y-6 lg:col-span-2">
          <TicketActionPanel ticket={ticket} onUpdated={setTicket} />

          {/* Problem Description */}
          <Card className="p-5">
            <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
              Problem Description
            </h2>
            <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
              {ticket.description}
            </p>

            {ticket.review_notes && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
                <p className="text-xs font-semibold text-slate-600">
                  Supervisor Review Notes ({ticket.reviewed_by?.full_name || 'Supervisor'})
                </p>
                <p className="mt-1 text-slate-700">{ticket.review_notes}</p>
              </div>
            )}

            {ticket.resolution_summary && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-sm">
                <p className="text-xs font-semibold text-emerald-800">
                  Resolution Summary ({formatDateTime(ticket.resolved_at)})
                </p>
                <p className="mt-1 text-emerald-950">{ticket.resolution_summary}</p>
              </div>
            )}

            {ticket.closure_feedback && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
                <p className="text-xs font-semibold text-slate-600">
                  Reporter Verification Feedback ({ticket.closed_by?.full_name})
                </p>
                <p className="mt-1 text-slate-700">{ticket.closure_feedback}</p>
              </div>
            )}
          </Card>

          {/* Comments & Audit Trail Tabs */}
          <Card className="overflow-hidden">
            <div className="flex border-b border-slate-200 bg-slate-50/70 px-4">
              <button
                type="button"
                onClick={() => setActiveTab('comments')}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
                  activeTab === 'comments'
                    ? 'border-teal-600 text-teal-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <MessageSquare className="h-4 w-4" />
                Comments ({ticket.comments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
                  activeTab === 'history'
                    ? 'border-teal-600 text-teal-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <History className="h-4 w-4" />
                Audit History ({ticket.activity_logs.length})
              </button>
            </div>
            <div className="p-5">
              {activeTab === 'comments' ? (
                <CommentSection
                  ticketId={ticket.id}
                  comments={ticket.comments}
                  onCommentAdded={(newComment) =>
                    setTicket((prev) =>
                      prev ? { ...prev, comments: [...prev.comments, newComment] } : prev
                    )
                  }
                />
              ) : (
                <ActivityTimeline
                  logs={ticket.activity_logs}
                  assignments={ticket.assignments}
                />
              )}
            </div>
          </Card>
        </div>

        {/* Right: Structured Ticket Metadata */}
        <div className="space-y-4">
          <Card className="divide-y divide-slate-100 p-5">
            <div className="pb-4">
              <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Ticket Metadata
              </h3>
            </div>

            <dl className="space-y-3.5 py-4 text-sm">
              <div className="flex items-start gap-2.5">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-xs text-slate-400">Department</dt>
                  <dd className="font-medium text-slate-900">
                    {ticket.department.name} ({ticket.department.code})
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-xs text-slate-400">Location &amp; Category</dt>
                  <dd className="font-medium text-slate-900">
                    {ticket.location_detail || 'Not specified'}
                  </dd>
                  <dd className="text-xs text-slate-500">{CATEGORY_LABELS[ticket.category]}</dd>
                </div>
              </div>

              {ticket.equipment && (
                <div className="flex items-start gap-2.5">
                  <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div className="space-y-1">
                    <dt className="text-xs text-slate-400">Tracked Equipment</dt>
                    <dd className="font-medium text-slate-900">{ticket.equipment.name}</dd>
                    <dd className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                        {ticket.equipment.asset_tag}
                      </span>
                      <EquipmentStatusBadge status={ticket.equipment.status} />
                    </dd>
                  </div>
                </div>
              )}
            </dl>

            <dl className="space-y-3.5 py-4 text-sm">
              <div className="flex items-start gap-2.5">
                <UserIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-xs text-slate-400">Reported By</dt>
                  <dd className="font-medium text-slate-900">{ticket.reporter.full_name}</dd>
                  <dd className="text-xs text-slate-500">{ticket.reporter.job_title || ticket.reporter.email}</dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div>
                  <dt className="text-xs text-slate-400">Assigned Technician</dt>
                  {ticket.assigned_technician ? (
                    <>
                      <dd className="font-medium text-slate-900">
                        {ticket.assigned_technician.full_name}
                      </dd>
                      <dd className="text-xs text-slate-500">
                        {ticket.assigned_technician.specialization || ticket.assigned_technician.email}
                      </dd>
                    </>
                  ) : (
                    <dd className="text-slate-400 italic">Not yet assigned</dd>
                  )}
                </div>
              </div>
            </dl>

            <dl className="space-y-2 pt-4 text-xs text-slate-500">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" /> Submitted
                </span>
                <span className="font-medium text-slate-700">{formatDateTime(ticket.created_at)}</span>
              </div>
              {ticket.reviewed_at && (
                <div className="flex items-center justify-between">
                  <span>Reviewed</span>
                  <span className="font-medium text-slate-700">{formatDateTime(ticket.reviewed_at)}</span>
                </div>
              )}
              {ticket.started_at && (
                <div className="flex items-center justify-between">
                  <span>Work Started</span>
                  <span className="font-medium text-slate-700">{formatDateTime(ticket.started_at)}</span>
                </div>
              )}
              {ticket.resolved_at && (
                <div className="flex items-center justify-between">
                  <span>Resolved</span>
                  <span className="font-medium text-slate-700">{formatDateTime(ticket.resolved_at)}</span>
                </div>
              )}
              {ticket.closed_at && (
                <div className="flex items-center justify-between">
                  <span>Verified &amp; Closed</span>
                  <span className="font-medium text-slate-700">{formatDateTime(ticket.closed_at)}</span>
                </div>
              )}
            </dl>
          </Card>
        </div>
      </div>

      {/* Edit Report Modal */}
      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Problem Report"
        subtitle="You can update report details before supervisor approval."
      >
        <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Title</label>
            <input
              type="text"
              required
              minLength={5}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Priority</label>
              <select
                value={editPriority}
                onChange={(e) => setEditPriority(e.target.value as TicketPriority)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as EquipmentCategory)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              >
                {(Object.entries(CATEGORY_LABELS) as [EquipmentCategory, string][]).map(
                  ([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Location</label>
            <input
              type="text"
              value={editLocation}
              onChange={(e) => setEditLocation(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              rows={4}
              required
              minLength={10}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={savingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
