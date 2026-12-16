import { useState, type FormEvent } from 'react'
import { Lock, MessageSquare, Send } from 'lucide-react'
import { ticketsApi } from '../../api/tickets'
import { COMMENT_TYPE_LABELS, formatDateTime } from '../../constants/lookups'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ApiClientError } from '../../types/api'
import type { TicketComment } from '../../types/tickets'
import { RoleBadge } from '../ui/Badge'
import { Button } from '../ui/Button'

interface CommentSectionProps {
  ticketId: number
  comments: TicketComment[]
  onCommentAdded: (comment: TicketComment) => void
}

export function CommentSection({ ticketId, comments, onCommentAdded }: CommentSectionProps) {
  const { user } = useAuth()
  const toast = useToast()
  const [message, setMessage] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const canPostInternal = user?.role !== 'EMPLOYEE'

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!message.trim()) return
    setSubmitting(true)
    try {
      const created = await ticketsApi.addComment(ticketId, {
        message: message.trim(),
        is_internal: canPostInternal ? isInternal : false,
      })
      onCommentAdded(created)
      setMessage('')
      setIsInternal(false)
      toast.success(created.is_internal ? 'Internal note added.' : 'Comment posted.')
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error(err.errors[0] || err.message)
      } else {
        toast.error('Failed to add comment.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      {comments.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
          <MessageSquare className="mb-2 h-6 w-6 text-slate-300" />
          No comments or workflow notes yet.
        </div>
      ) : (
        <div className="space-y-3">
          {comments.map((comment) => (
            <div
              key={comment.id}
              className={`rounded-xl border p-4 ${
                comment.is_internal
                  ? 'border-amber-200 bg-amber-50/50'
                  : comment.comment_type === 'RESOLUTION'
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : comment.comment_type === 'REOPEN' || comment.comment_type === 'REJECTION'
                      ? 'border-rose-200 bg-rose-50/40'
                      : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {comment.author.full_name}
                  </span>
                  <RoleBadge role={comment.author.role} />
                  {comment.comment_type !== 'GENERAL' && (
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {COMMENT_TYPE_LABELS[comment.comment_type]}
                    </span>
                  )}
                  {comment.is_internal && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      <Lock className="h-3 w-3" />
                      Internal Note
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-400">{formatDateTime(comment.created_at)}</span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {comment.message}
              </p>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Add an update, diagnostic observation, or question..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          {canPostInternal ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={isInternal}
                onChange={(e) => setIsInternal(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <Lock className="h-3.5 w-3.5 text-amber-600" />
              Internal maintenance note (hidden from employees)
            </label>
          ) : (
            <span className="text-xs text-slate-400">Visible to supervisor and assigned technician</span>
          )}
          <Button type="submit" size="sm" disabled={!message.trim()} isLoading={submitting}>
            <Send className="h-3.5 w-3.5" />
            Post Comment
          </Button>
        </div>
      </form>
    </div>
  )
}
