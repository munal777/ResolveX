import { ArrowRight, History, UserCheck } from 'lucide-react'
import { ACTIVITY_ACTION_LABELS, formatDateTime, TICKET_STATUS_META } from '../../constants/lookups'
import type { ActivityLog, TicketAssignment, TicketStatus } from '../../types/tickets'

function statusLabel(code: string): string {
  if (!code) return ''
  return TICKET_STATUS_META[code as TicketStatus]?.label || code
}

export function ActivityTimeline({
  logs,
  assignments,
}: {
  logs: ActivityLog[]
  assignments: TicketAssignment[]
}) {
  return (
    <div className="space-y-6">
      {/* Assignment History */}
      {assignments.length > 0 && (
        <div>
          <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            <UserCheck className="h-4 w-4 text-teal-600" />
            Technician Assignment History ({assignments.length})
          </h4>
          <div className="space-y-2">
            {assignments.map((item) => (
              <div
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                  item.is_active
                    ? 'border-teal-200 bg-teal-50/50 text-slate-800'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                <div>
                  <span className="font-semibold text-slate-900">{item.technician.full_name}</span>
                  {item.technician.specialization && (
                    <span className="text-slate-500"> ({item.technician.specialization})</span>
                  )}
                  <span className="mx-1.5 text-slate-400">·</span>
                  Assigned by <span className="font-medium">{item.assigned_by.full_name}</span>
                  {item.notes && <p className="mt-0.5 text-slate-600">&ldquo;{item.notes}&rdquo;</p>}
                </div>
                <div className="flex items-center gap-2">
                  {item.is_active ? (
                    <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                      Active
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                      Reassigned
                    </span>
                  )}
                  <span className="text-slate-400">{formatDateTime(item.assigned_at)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Immutable Audit Log */}
      <div>
        <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          <History className="h-4 w-4 text-slate-500" />
          Audit Trail ({logs.length})
        </h4>
        <ol className="relative space-y-4 border-l-2 border-slate-200 pl-5">
          {logs.map((log) => (
            <li key={log.id} className="relative">
              <span className="absolute -left-[27px] top-1 flex h-3 w-3 rounded-full border-2 border-white bg-teal-600 ring-2 ring-teal-100" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {ACTIVITY_ACTION_LABELS[log.action] || log.action}
                  </span>
                  {log.to_status && log.from_status !== log.to_status && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {log.from_status ? (
                        <>
                          {statusLabel(log.from_status)}
                          <ArrowRight className="h-3 w-3 text-slate-400" />
                        </>
                      ) : null}
                      {statusLabel(log.to_status)}
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-400">{formatDateTime(log.created_at)}</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">{log.description}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">By {log.actor.full_name}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
