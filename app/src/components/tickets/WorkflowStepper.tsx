import { AlertTriangle, Check, Info, RotateCcw, XCircle } from 'lucide-react'
import type { TicketStatus } from '../../types/tickets'

const MAIN_STEPS: { key: string; label: string }[] = [
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'REVIEWED', label: 'Reviewed' },
  { key: 'ASSIGNED', label: 'Assigned' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'RESOLVED', label: 'Resolved' },
  { key: 'CLOSED', label: 'Verified & Closed' },
]

function getStepIndex(status: TicketStatus): number {
  switch (status) {
    case 'SUBMITTED':
    case 'NEEDS_INFO':
      return 0
    case 'APPROVED':
      return 1
    case 'ASSIGNED':
    case 'REOPENED':
      return 2
    case 'IN_PROGRESS':
      return 3
    case 'RESOLVED':
      return 4
    case 'CLOSED':
      return 5
    case 'REJECTED':
      return 1
  }
}

export function WorkflowStepper({ status }: { status: TicketStatus }) {
  const currentIdx = getStepIndex(status)

  return (
    <div className="space-y-3">
      {status === 'NEEDS_INFO' && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
          <Info className="h-4 w-4 shrink-0 text-amber-600" />
          Supervisor requested additional information from the reporter before approval.
        </div>
      )}
      {status === 'REOPENED' && (
        <div className="flex items-center gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs font-medium text-orange-900">
          <RotateCcw className="h-4 w-4 shrink-0 text-orange-600" />
          Reporter disagreed with the resolution and reopened this issue for follow-up.
        </div>
      )}
      {status === 'REJECTED' && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900">
          <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
          This report was rejected during supervisor review.
        </div>
      )}
      {status === 'RESOLVED' && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-emerald-600" />
          Technician marked this issue resolved — awaiting confirmation from the original reporter.
        </div>
      )}

      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-6">
        {MAIN_STEPS.map((step, index) => {
          const isRejectedStep = status === 'REJECTED' && index === 1
          const isCompleted = status !== 'REJECTED' && (index < currentIdx || status === 'CLOSED')
          const isCurrent = status !== 'REJECTED' && index === currentIdx && status !== 'CLOSED'

          return (
            <li
              key={step.key}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                isRejectedStep
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : isCompleted
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                    : isCurrent
                      ? 'border-teal-500 bg-teal-50 text-teal-900 ring-1 ring-teal-500/20'
                      : 'border-slate-200 bg-slate-50/60 text-slate-400'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  isRejectedStep
                    ? 'bg-rose-600 text-white'
                    : isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-200 text-slate-500'
                }`}
              >
                {isCompleted ? <Check className="h-3 w-3" /> : index + 1}
              </span>
              <span className="truncate">{isRejectedStep ? 'Rejected' : step.label}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
