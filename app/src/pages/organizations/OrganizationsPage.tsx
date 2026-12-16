import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Building2, Cpu, Plus, Search } from 'lucide-react'
import { organizationsApi } from '../../api/organizations'
import { EquipmentStatusBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, LoadingSpinner } from '../../components/ui/Feedback'
import { Modal } from '../../components/ui/Modal'
import { CATEGORY_LABELS } from '../../constants/lookups'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ApiClientError } from '../../types/api'
import type {
  Department,
  Equipment,
  EquipmentCategory,
  EquipmentStatus,
} from '../../types/organizations'

const CATEGORIES = Object.entries(CATEGORY_LABELS) as [EquipmentCategory, string][]

export function OrganizationsPage() {
  const { user } = useAuth()
  const toast = useToast()

  const [tab, setTab] = useState<'equipment' | 'departments'>('equipment')
  const [departments, setDepartments] = useState<Department[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('')

  // Modals
  const [deptModalOpen, setDeptModalOpen] = useState(false)
  const [eqModalOpen, setEqModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Department form state
  const [deptCode, setDeptCode] = useState('')
  const [deptName, setDeptName] = useState('')
  const [deptLocation, setDeptLocation] = useState('')
  const [deptDesc, setDeptDesc] = useState('')

  // Equipment form state
  const [assetTag, setAssetTag] = useState('')
  const [eqName, setEqName] = useState('')
  const [eqCategory, setEqCategory] = useState<EquipmentCategory>('MEDICAL_DEVICE')
  const [eqDeptId, setEqDeptId] = useState('')
  const [eqLocation, setEqLocation] = useState('')
  const [eqSerial, setEqSerial] = useState('')

  const isManagement = user?.role === 'MANAGEMENT'
  const canCreateEquipment = user?.role === 'SUPERVISOR' || user?.role === 'MANAGEMENT'
  const canUpdateEquipmentStatus =
    user?.role === 'SUPERVISOR' || user?.role === 'TECHNICIAN' || user?.role === 'MANAGEMENT'

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [deptRes, eqRes] = await Promise.all([
        organizationsApi.listDepartments({ page_size: 100 }),
        organizationsApi.listEquipment({
          department: deptFilter ? Number(deptFilter) : undefined,
          search: search.trim() || undefined,
          page_size: 100,
        }),
      ])
      setDepartments(deptRes.items)
      setEquipment(eqRes.items)
    } catch {
      // Handled gracefully
    } finally {
      setLoading(false)
    }
  }, [deptFilter, search])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 150)
    return () => window.clearTimeout(timer)
  }, [loadData])

  const handleCreateDepartment = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await organizationsApi.createDepartment({
        code: deptCode.trim(),
        name: deptName.trim(),
        location: deptLocation.trim(),
        description: deptDesc.trim(),
      })
      toast.success('Department created successfully.')
      setDeptCode('')
      setDeptName('')
      setDeptLocation('')
      setDeptDesc('')
      setDeptModalOpen(false)
      void loadData()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.errors[0] : 'Failed to create department.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCreateEquipment = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await organizationsApi.createEquipment({
        asset_tag: assetTag.trim(),
        name: eqName.trim(),
        category: eqCategory,
        department: Number(eqDeptId),
        location_detail: eqLocation.trim(),
        serial_number: eqSerial.trim(),
      })
      toast.success('Equipment registered successfully.')
      setAssetTag('')
      setEqName('')
      setEqLocation('')
      setEqSerial('')
      setEqModalOpen(false)
      void loadData()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.errors[0] : 'Failed to register equipment.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleStatusChange = async (eq: Equipment, nextStatus: EquipmentStatus) => {
    try {
      const updated = await organizationsApi.updateEquipment(eq.id, { status: nextStatus })
      setEquipment((prev) => prev.map((item) => (item.id === eq.id ? updated : item)))
      toast.success(`${eq.asset_tag} status updated.`)
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.errors[0] : 'Failed to update status.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Departments &amp; Tracked Equipment
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Directory of Himalaya Care Hospital departments and monitored clinical/IT assets.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {isManagement && (
            <Button variant="secondary" onClick={() => setDeptModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Department
            </Button>
          )}
          {canCreateEquipment && (
            <Button onClick={() => setEqModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Register Equipment
            </Button>
          )}
        </div>
      </div>

      {/* Tabs + Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setTab('equipment')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
              tab === 'equipment'
                ? 'bg-teal-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Cpu className="h-4 w-4" />
            Equipment ({equipment.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('departments')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
              tab === 'departments'
                ? 'bg-teal-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Building2 className="h-4 w-4" />
            Departments ({departments.length})
          </button>
        </div>

        {tab === 'equipment' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search asset tag or name..."
                className="rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-teal-500 focus:outline-none"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading hospital directory..." />
      ) : tab === 'equipment' ? (
        <Card className="overflow-hidden">
          {equipment.length === 0 ? (
            <EmptyState
              icon={<Cpu className="h-6 w-6" />}
              title="No equipment found"
              description="Try adjusting your search or register a new hospital asset."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-5 py-3">Asset Tag &amp; Name</th>
                    <th className="px-5 py-3">Department</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Location / Serial</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {equipment.map((eq) => (
                    <tr key={eq.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <span className="font-mono text-xs font-bold text-teal-700">
                          {eq.asset_tag}
                        </span>
                        <p className="font-semibold text-slate-900">{eq.name}</p>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-700">
                        {eq.department_detail.name}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        {CATEGORY_LABELS[eq.category]}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        <p>{eq.location_detail || '—'}</p>
                        {eq.serial_number && <p className="font-mono text-[11px]">{eq.serial_number}</p>}
                      </td>
                      <td className="px-5 py-3.5">
                        {canUpdateEquipmentStatus ? (
                          <select
                            value={eq.status}
                            onChange={(e) =>
                              void handleStatusChange(eq, e.target.value as EquipmentStatus)
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
                          >
                            <option value="OPERATIONAL">Operational</option>
                            <option value="UNDER_MAINTENANCE">Under Maintenance</option>
                            <option value="OUT_OF_SERVICE">Out of Service</option>
                          </select>
                        ) : (
                          <EquipmentStatusBadge status={eq.status} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {departments.map((dept) => (
            <Card key={dept.id} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded bg-teal-50 px-2 py-0.5 font-mono text-xs font-bold text-teal-700">
                    {dept.code}
                  </span>
                  <h3 className="mt-2 text-base font-semibold text-slate-900">{dept.name}</h3>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {dept.equipment_count} assets
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500">{dept.location || 'Main Campus'}</p>
              {dept.description && (
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{dept.description}</p>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Create Department Modal */}
      <Modal
        isOpen={deptModalOpen}
        onClose={() => setDeptModalOpen(false)}
        title="Add Hospital Department"
      >
        <form onSubmit={(e) => void handleCreateDepartment(e)} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Code *</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={16}
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                placeholder="ICU"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Name *</label>
              <input
                type="text"
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="Intensive Care Unit"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Location</label>
            <input
              type="text"
              value={deptLocation}
              onChange={(e) => setDeptLocation(e.target.value)}
              placeholder="Second Floor — North Wing"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              rows={2}
              value={deptDesc}
              onChange={(e) => setDeptDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setDeptModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={submitting}>
              Create Department
            </Button>
          </div>
        </form>
      </Modal>

      {/* Register Equipment Modal */}
      <Modal
        isOpen={eqModalOpen}
        onClose={() => setEqModalOpen(false)}
        title="Register Hospital Equipment"
      >
        <form onSubmit={(e) => void handleCreateEquipment(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Asset Tag *</label>
              <input
                type="text"
                required
                minLength={3}
                value={assetTag}
                onChange={(e) => setAssetTag(e.target.value)}
                placeholder="MON-EMG-02"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Department *</label>
              <select
                required
                value={eqDeptId}
                onChange={(e) => setEqDeptId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              >
                <option value="">Select department...</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Equipment Name *</label>
            <input
              type="text"
              required
              value={eqName}
              onChange={(e) => setEqName(e.target.value)}
              placeholder="e.g., Mindray Patient Monitor"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={eqCategory}
                onChange={(e) => setEqCategory(e.target.value as EquipmentCategory)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              >
                {CATEGORIES.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Serial Number</label>
              <input
                type="text"
                value={eqSerial}
                onChange={(e) => setEqSerial(e.target.value)}
                placeholder="SN-..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Location Detail</label>
            <input
              type="text"
              value={eqLocation}
              onChange={(e) => setEqLocation(e.target.value)}
              placeholder="e.g., Emergency Bay 4"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEqModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={submitting}>
              Register Equipment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
