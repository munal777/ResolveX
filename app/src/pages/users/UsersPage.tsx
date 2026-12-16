import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Plus, Search, Users, Wrench } from 'lucide-react'
import { organizationsApi } from '../../api/organizations'
import { usersApi } from '../../api/users'
import { RoleBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader } from '../../components/ui/Card'
import { EmptyState, LoadingSpinner } from '../../components/ui/Feedback'
import { Modal } from '../../components/ui/Modal'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ApiClientError } from '../../types/api'
import type { TechnicianRosterItem, User, UserRole } from '../../types/auth'
import type { Department } from '../../types/organizations'

export function UsersPage() {
  const { user: currentUser } = useAuth()
  const toast = useToast()

  const [users, setUsers] = useState<User[]>([])
  const [technicians, setTechnicians] = useState<TechnicianRosterItem[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('')
  const [search, setSearch] = useState('')

  // Add user modal (Management only)
  const [addOpen, setAddOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [employeeId, setEmployeeId] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('EMPLOYEE')
  const [departmentId, setDepartmentId] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [specialization, setSpecialization] = useState('')

  const isManagement = currentUser?.role === 'MANAGEMENT'

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [usersRes, techRes, deptRes] = await Promise.all([
        usersApi.list({
          role: roleFilter || undefined,
          search: search.trim() || undefined,
          page_size: 50,
        }),
        usersApi.listTechnicians(),
        organizationsApi.listDepartments({ is_active: true, page_size: 50 }),
      ])
      setUsers(usersRes.items)
      setTechnicians(techRes.items)
      setDepartments(deptRes.items)
    } catch {
      // Handled gracefully
    } finally {
      setLoading(false)
    }
  }, [roleFilter, search])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 150)
    return () => window.clearTimeout(timer)
  }, [loadData])

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await usersApi.create({
        username: username.trim(),
        email: email.trim(),
        employee_id: employeeId.trim() || undefined,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        password,
        role,
        department: departmentId ? Number(departmentId) : null,
        job_title: jobTitle.trim(),
        specialization: specialization.trim(),
      })
      toast.success('Staff account created successfully.')
      setAddOpen(false)
      setUsername('')
      setEmail('')
      setFirstName('')
      setLastName('')
      setEmployeeId('')
      setPassword('')
      setJobTitle('')
      setSpecialization('')
      void loadData()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.errors[0] : 'Failed to create user.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleActive = async (target: User) => {
    try {
      const updated = await usersApi.update(target.id, { is_active: !target.is_active })
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)))
      toast.success(`${target.full_name} ${updated.is_active ? 'activated' : 'deactivated'}.`)
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.errors[0] : 'Failed to update user status.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Staff Directory &amp; Technician Roster
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            View active technician workloads and manage Himalaya Care Hospital user accounts.
          </p>
        </div>
        {isManagement && (
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            Onboard Staff
          </Button>
        )}
      </div>

      {/* Technician Workload Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {technicians.map((tech) => (
          <Card key={tech.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <Wrench className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{tech.full_name}</p>
                  <p className="text-xs text-slate-500">
                    {tech.specialization || 'General Technician'}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                {tech.active_ticket_count} active
              </span>
            </div>
            <p className="mt-2.5 text-xs text-slate-400">
              {tech.email} {tech.phone ? `· ${tech.phone}` : ''}
            </p>
          </Card>
        ))}
      </div>

      {/* Staff Directory Table */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Hospital Staff Accounts"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search staff..."
                  className="rounded-lg border border-slate-300 py-1.5 pr-3 pl-9 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as UserRole | '')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-teal-500 focus:outline-none"
              >
                <option value="">All Roles</option>
                <option value="EMPLOYEE">Employee</option>
                <option value="SUPERVISOR">Supervisor</option>
                <option value="TECHNICIAN">Technician</option>
                <option value="MANAGEMENT">Management</option>
              </select>
            </div>
          }
        />

        {loading ? (
          <LoadingSpinner label="Loading staff directory..." />
        ) : users.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No matching staff found"
            description="Adjust your search or role filter."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3">Staff Member</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Department</th>
                  <th className="px-5 py-3">Title / Specialization</th>
                  <th className="px-5 py-3">Status</th>
                  {isManagement && <th className="px-5 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {users.map((staff) => (
                  <tr key={staff.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{staff.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {staff.email}
                        {staff.employee_id ? ` · ${staff.employee_id}` : ''}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <RoleBadge role={staff.role} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">
                      {staff.department_detail?.name || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      <p>{staff.job_title || '—'}</p>
                      {staff.specialization && (
                        <p className="text-teal-700">{staff.specialization}</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                          staff.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {staff.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {isManagement && (
                      <td className="px-5 py-3.5 text-right">
                        {staff.id !== currentUser?.id && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleToggleActive(staff)}
                          >
                            {staff.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Onboard Staff Modal */}
      <Modal
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        title="Onboard Hospital Staff"
        subtitle="Create a role-scoped ResolveX account."
      >
        <form onSubmit={(e) => void handleCreateUser(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">First Name *</label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Last Name *</label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Username *</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="kamala.rai"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Employee ID</label>
              <input
                type="text"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="HCH-EMP-010"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Email *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="kamala.rai@himalayacare.org"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Role *</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              >
                <option value="EMPLOYEE">Employee</option>
                <option value="SUPERVISOR">Supervisor</option>
                <option value="TECHNICIAN">Technician</option>
                <option value="MANAGEMENT">Management</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Department</label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                required={role === 'EMPLOYEE' || role === 'SUPERVISOR'}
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Job Title</label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="ICU Nurse"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Specialization</label>
              <input
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="Biomedical / IT"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Initial Password *</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={submitting}>
              Create Staff Account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
