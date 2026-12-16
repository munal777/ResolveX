import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  Play,
  RotateCcw,
  Send,
  UserCheck,
  XCircle,
} from 'lucide-react'
import { ticketsApi } from '../../api/tickets'
import { usersApi } from '../../api/users'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ApiClientError } from '../../types/api'
import type { TechnicianRosterItem } from '../../types/auth'
import type { ProblemReportDetail } from '../../types/tickets'
import { Button } from '../ui/Button'
import { Card, CardHeader } from '../ui/Card'

interface TicketActionPanelProps {
  ticket: ProblemReportDetail
  onUpdated: (updated: ProblemReportDetail) => void
}

export function TicketActionPanel({ ticket, onUpdated }: TicketActionPanelProps) {
  const { user } = useAuth()
  const toast = useToast()

  const [technicians, setTechnicians] = useState<TechnicianRosterItem[]>([])
  const [selectedTechId, setSelectedTechId] = useState<string>('')
  const [notes, setNotes] = useState('')
  const [resolutionSummary, setResolutionSummary] = useState('')
  const [clarificationMsg, setClarificationMsg] = useState('')
  const [verifyFeedback, setVerifyFeedback] = useState('')
  const [reopenReason, setReopenReason] = useState('')
  const [showReopenForm, setShowReopenForm] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const isSupervisor = user?.role === 'SUPERVISOR'
  const isReporter = user?.id === ticket.reporter.id
  const isAssignedTech = user?.role === 'TECHNICIAN' && ticket.assigned_technician?.id === user.id

  const needsTechnicianRoster =
    isSupervisor &&
    ['SUBMITTED', 'NEEDS_INFO', 'APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'REOPENED'].includes(
      ticket.status
    )

  useEffect(() => {
    if (!needsTechnicianRoster) return
    let active = true
    usersApi
      .listTechnicians()
      .then((res) => {
        if (!active) return
        setTechnicians(res.items)
        if (!selectedTechId && res.items.length > 0) {
          setSelectedTechId(String(ticket.assigned_technician?.id ?? res.items[0].id))
        }
      })
      .catch(() => {
        // Ignore
      })
    return () => {
      active = false
    }
  }, [needsTechnicianRoster, selectedTechId, ticket.assigned_technician?.id])

  if (!user) return null

  const runAction = async (fn: () => Promise<ProblemReportDetail>, successMsg: string) => {
    setSubmitting(true)
    try {
      const updated = await fn()
      onUpdated(updated)
      setNotes('')
      setResolutionSummary('')
      setClarificationMsg('')
      setVerifyFeedback('')
      setReopenReason('')
      setShowReopenForm(false)
      toast.success(successMsg)
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error(err.errors[0] || err.message)
      } else {
        toast.error('Action failed. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  // 1. Supervisor Review (SUBMITTED or NEEDS_INFO)
  if (isSupervisor && (ticket.status === 'SUBMITTED' || ticket.status === 'NEEDS_INFO')) {
    return (
      <Card className="border-indigo-200 bg-indigo-50/30">
        <CardHeader
          title="Supervisor Review & Triage"
          subtitle="Approve and optionally assign a technician in one step, request clarification, or reject."
        />
        <div className="space-y-4 p-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Assign Technician (optional for Approve)
            </label>
            <select
              value={selectedTechId}
              onChange={(e) => setSelectedTechId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
            >
              <option value="">Approve only (assign technician later)</option>
              {technicians.map((tech) => (
                <option key={tech.id} value={tech.id}>
                  {tech.full_name} — {tech.specialization || 'General Tech'} ({tech.active_ticket_count}{' '}
                  active)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Review Notes / Reason <span className="font-normal text-slate-500">(required for Request Info or Reject)</span>
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add triage instructions, clarification question, or rejection reason..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="primary"
              isLoading={submitting}
              onClick={() =>
                void runAction(
                  () =>
                    ticketsApi.review(ticket.id, {
                      action: 'APPROVE',
                      notes,
                      technician_id: selectedTechId ? Number(selectedTechId) : null,
                    }),
                  selectedTechId
                    ? 'Report approved and assigned to technician.'
                    : 'Report approved for technician assignment.'
                )
              }
            >
              <ClipboardCheck className="h-4 w-4" />
              {selectedTechId ? 'Approve & Assign' : 'Approve Report'}
            </Button>

            {ticket.status === 'SUBMITTED' && (
              <Button
                variant="secondary"
                isLoading={submitting}
                onClick={() =>
                  void runAction(
                    () =>
                      ticketsApi.review(ticket.id, {
                        action: 'REQUEST_INFO',
                        notes,
                      }),
                    'Requested additional information from reporter.'
                  )
                }
              >
                <HelpCircle className="h-4 w-4" />
                Request Info
              </Button>
            )}

            <Button
              variant="danger"
              isLoading={submitting}
              onClick={() =>
                void runAction(
                  () =>
                    ticketsApi.review(ticket.id, {
                      action: 'REJECT',
                      notes,
                    }),
                  'Report rejected.'
                )
              }
            >
              <XCircle className="h-4 w-4" />
              Reject Report
            </Button>
          </div>
        </div>
      </Card>
    )
  }

  // 2. Supervisor Assign / Reassign (APPROVED, ASSIGNED, IN_PROGRESS, REOPENED)
  if (
    isSupervisor &&
    ['APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'REOPENED'].includes(ticket.status)
  ) {
    const isReassign = Boolean(ticket.assigned_technician)
    return (
      <Card className="border-violet-200 bg-violet-50/20">
        <CardHeader
          title={isReassign ? 'Reassign Technician' : 'Assign Technician'}
          subtitle="Select an active technician balanced by current workload."
        />
        <div className="space-y-4 p-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Technician</label>
            <select
              value={selectedTechId}
              onChange={(e) => setSelectedTechId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
            >
              <option value="">Select technician...</option>
              {technicians.map((tech) => (
                <option key={tech.id} value={tech.id}>
                  {tech.full_name} — {tech.specialization || 'General'} ({tech.active_ticket_count} active)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Assignment Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional instructions for the assigned technician..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
            />
          </div>

          <Button
            variant="primary"
            disabled={!selectedTechId}
            isLoading={submitting}
            onClick={() =>
              void runAction(
                () =>
                  ticketsApi.assign(ticket.id, {
                    technician_id: Number(selectedTechId),
                    notes,
                  }),
                isReassign ? 'Technician reassigned successfully.' : 'Technician assigned successfully.'
              )
            }
          >
            <UserCheck className="h-4 w-4" />
            {isReassign ? 'Reassign Technician' : 'Assign Technician'}
          </Button>
        </div>
      </Card>
    )
  }

  // 3. Original Reporter Responds to Supervisor Info Request
  if (isReporter && ticket.status === 'NEEDS_INFO') {
    return (
      <Card className="border-amber-200 bg-amber-50/40">
        <CardHeader
          title="Supervisor Requested More Information"
          subtitle={ticket.review_notes || 'Please provide additional details to continue triage.'}
        />
        <div className="space-y-3 p-5">
          <textarea
            rows={3}
            value={clarificationMsg}
            onChange={(e) => setClarificationMsg(e.target.value)}
            placeholder="Provide exact room, error code, or additional observations..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
          />
          <Button
            variant="primary"
            disabled={!clarificationMsg.trim()}
            isLoading={submitting}
            onClick={() =>
              void runAction(
                () =>
                  ticketsApi.respondInfo(ticket.id, {
                    message: clarificationMsg.trim(),
                  }),
                'Clarification sent back to supervisor for review.'
              )
            }
          >
            <Send className="h-4 w-4" />
            Submit Clarification
          </Button>
        </div>
      </Card>
    )
  }

  // 4. Assigned Technician Work Actions (ASSIGNED / REOPENED -> IN_PROGRESS)
  if (isAssignedTech && (ticket.status === 'ASSIGNED' || ticket.status === 'REOPENED')) {
    return (
      <Card className="border-teal-200 bg-teal-50/30">
        <CardHeader
          title="Technician Action Required"
          subtitle="Start investigating this issue to notify the reporter that work is underway."
        />
        <div className="space-y-3 p-5">
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional initial diagnostic notes..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
          />
          <Button
            variant="primary"
            isLoading={submitting}
            onClick={() =>
              void runAction(
                () =>
                  ticketsApi.updateStatus(ticket.id, {
                    status: 'IN_PROGRESS',
                    notes,
                  }),
                'Ticket status updated to In Progress.'
              )
            }
          >
            <Play className="h-4 w-4" />
            Start Work (In Progress)
          </Button>
        </div>
      </Card>
    )
  }

  // 5. Assigned Technician Resolve Action (IN_PROGRESS -> RESOLVED)
  if (isAssignedTech && ticket.status === 'IN_PROGRESS') {
    return (
      <Card className="border-emerald-200 bg-emerald-50/30">
        <CardHeader
          title="Mark Issue Resolved"
          subtitle="Document the root cause and fix performed so the reporter can verify."
        />
        <div className="space-y-3 p-5">
          <textarea
            rows={3}
            value={resolutionSummary}
            onChange={(e) => setResolutionSummary(e.target.value)}
            placeholder="Describe repairs completed, parts replaced, and verification test performed..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
          />
          <Button
            variant="success"
            disabled={!resolutionSummary.trim()}
            isLoading={submitting}
            onClick={() =>
              void runAction(
                () =>
                  ticketsApi.updateStatus(ticket.id, {
                    status: 'RESOLVED',
                    resolution_summary: resolutionSummary.trim(),
                  }),
                'Ticket marked as Resolved. Reporter has been notified to verify.'
              )
            }
          >
            <CheckCircle2 className="h-4 w-4" />
            Mark as Resolved
          </Button>
        </div>
      </Card>
    )
  }

  // 6. Original Reporter Verification (RESOLVED -> CLOSED or REOPENED)
  if (isReporter && ticket.status === 'RESOLVED') {
    return (
      <Card className="border-emerald-200 bg-emerald-50/40">
        <CardHeader
          title="Verify Resolution"
          subtitle="Check whether the equipment or facility is working properly again."
        />
        <div className="space-y-4 p-5">
          {ticket.resolution_summary && (
            <div className="rounded-lg border border-emerald-200 bg-white p-3 text-sm text-slate-700">
              <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
                Technician Resolution Summary
              </p>
              <p className="mt-1">{ticket.resolution_summary}</p>
            </div>
          )}

          {!showReopenForm ? (
            <div className="space-y-3">
              <textarea
                rows={2}
                value={verifyFeedback}
                onChange={(e) => setVerifyFeedback(e.target.value)}
                placeholder="Optional confirmation note (e.g., Monitor tested and displaying vitals accurately)..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
              />
              <div className="flex flex-wrap gap-2.5">
                <Button
                  variant="success"
                  isLoading={submitting}
                  onClick={() =>
                    void runAction(
                      () =>
                        ticketsApi.verify(ticket.id, {
                          decision: 'CONFIRM',
                          feedback: verifyFeedback.trim(),
                        }),
                      'Resolution confirmed! Ticket is now closed.'
                    )
                  }
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm Working & Close
                </Button>
                <Button variant="secondary" onClick={() => setShowReopenForm(true)}>
                  <RotateCcw className="h-4 w-4" />
                  Issue Still Persists (Reopen)
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-rose-700">
                Why are you reopening this issue?
              </label>
              <textarea
                rows={3}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Explain what is still not working..."
                className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 focus:outline-none"
              />
              <div className="flex flex-wrap gap-2.5">
                <Button
                  variant="danger"
                  disabled={!reopenReason.trim()}
                  isLoading={submitting}
                  onClick={() =>
                    void runAction(
                      () =>
                        ticketsApi.verify(ticket.id, {
                          decision: 'REOPEN',
                          reopen_reason: reopenReason.trim(),
                        }),
                      'Ticket reopened and sent back to the technician and supervisor.'
                    )
                  }
                >
                  <RotateCcw className="h-4 w-4" />
                  Confirm Reopen
                </Button>
                <Button variant="ghost" onClick={() => setShowReopenForm(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>
    )
  }

  return null
}
