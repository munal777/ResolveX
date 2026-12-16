import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ExternalLink } from 'lucide-react'
import { organizationsApi } from '../../api/organizations'
import { ticketsApi } from '../../api/tickets'
import { CATEGORY_LABELS } from '../../constants/lookups'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ApiClientError } from '../../types/api'
import type { Department, Equipment, EquipmentCategory } from '../../types/organizations'
import type {
  DuplicateTicketConflictResult,
  ProblemReportDetail,
  TicketPriority,
} from '../../types/tickets'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

interface TicketFormModalProps {
  isOpen: boolean
  onClose: () => void
  onCreated: (ticket: ProblemReportDetail) => void
}

const CATEGORIES = Object.entries(CATEGORY_LABELS) as [EquipmentCategory, string][]

export function TicketFormModal({ isOpen, onClose, onCreated }: TicketFormModalProps) {
  const { user } = useAuth()
  const toast = useToast()

  const [departments, setDepartments] = useState<Department[]>([])
  const [equipmentList, setEquipmentList] = useState<Equipment[]>([])
  const [departmentId, setDepartmentId] = useState<string>('')
  const [equipmentId, setEquipmentId] = useState<string>('')
  const [category, setCategory] = useState<EquipmentCategory>('MEDICAL_DEVICE')
  const [priority, setPriority] = useState<TicketPriority>('MEDIUM')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [locationDetail, setLocationDetail] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [conflictTicket, setConflictTicket] = useState<DuplicateTicketConflictResult | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    let active = true
    organizationsApi
      .listDepartments({ is_active: true, page_size: 50 })
      .then((res) => {
        if (!active) return
        setDepartments(res.items)
        if (!departmentId && user?.department) {
          setDepartmentId(String(user.department))
        }
      })
      .catch(() => {
        // Ignore
      })
    return () => {
      active = false
    }
  }, [isOpen, user?.department, departmentId])

  const handleClose = () => {
    setErrors([])
    setConflictTicket(null)
    onClose()
  }

  useEffect(() => {
    if (!isOpen) return
    organizationsApi
      .listEquipment({
        department: departmentId ? Number(departmentId) : undefined,
        is_active: true,
        page_size: 50,
      })
      .then((res) => setEquipmentList(res.items))
      .catch(() => setEquipmentList([]))
  }, [isOpen, departmentId])

  const handleEquipmentChange = (nextEqId: string) => {
    setEquipmentId(nextEqId)
    const found = equipmentList.find((eq) => String(eq.id) === nextEqId)
    if (found) {
      setCategory(found.category)
      if (!locationDetail) {
        setLocationDetail(found.location_detail)
      }
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrors([])
    setConflictTicket(null)
    setSubmitting(true)

    try {
      const created = await ticketsApi.create({
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        department: departmentId ? Number(departmentId) : null,
        equipment: equipmentId ? Number(equipmentId) : null,
        location_detail: locationDetail.trim(),
      })
      toast.success(`Report ${created.ticket_number} submitted successfully.`)
      setTitle('')
      setDescription('')
      setEquipmentId('')
      setLocationDetail('')
      setPriority('MEDIUM')
      onCreated(created)
      onClose()
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(err.errors)
        if (err.statusCode === 409 && err.result && typeof err.result === 'object') {
          const conflict = err.result as DuplicateTicketConflictResult
          if (conflict.existing_ticket_id) {
            setConflictTicket(conflict)
          }
        }
      } else {
        setErrors(['Unable to submit report. Please check your connection and try again.'])
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Report a Hospital Issue"
      subtitle="Submit equipment or facility problems directly to the department supervisor queue."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {errors.length > 0 && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div className="flex-1 space-y-1">
                {errors.map((errMsg, idx) => (
                  <p key={idx} className="font-medium">
                    {errMsg}
                  </p>
                ))}
                {conflictTicket && (
                  <Link
                    to={`/tickets/${conflictTicket.existing_ticket_id}`}
                    onClick={onClose}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 underline hover:text-teal-900"
                  >
                    View existing report {conflictTicket.existing_ticket_number}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Issue Title <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            minLength={5}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Patient monitor in Emergency Bay 3 not powering on"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Department <span className="text-rose-500">*</span>
            </label>
            <select
              required
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value)
                setEquipmentId('')
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
            >
              <option value="">Select department...</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name} ({dept.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tracked Equipment <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <select
              value={equipmentId}
              onChange={(e) => handleEquipmentChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
            >
              <option value="">General facility / unlisted asset</option>
              {equipmentList.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  [{eq.asset_tag}] {eq.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as EquipmentCategory)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
            >
              {CATEGORIES.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TicketPriority)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical (Patient Care Impact)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Exact Location
            </label>
            <input
              type="text"
              value={locationDetail}
              onChange={(e) => setLocationDetail(e.target.value)}
              placeholder="e.g., Emergency Bay 3"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Problem Description <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={4}
            required
            minLength={10}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe symptoms, error codes, when the issue began, and any immediate impact on patients or staff..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" isLoading={submitting}>
            Submit Problem Report
          </Button>
        </div>
      </form>
    </Modal>
  )
}
