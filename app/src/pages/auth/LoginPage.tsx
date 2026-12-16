import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Activity, AlertCircle, ArrowRight, Lock, Mail, ShieldCheck } from 'lucide-react'
import { DEMO_ACCOUNTS } from '../../constants/lookups'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ApiClientError } from '../../types/api'
import { RoleBadge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'

const DEMO_PASSWORD = 'ResolveX@2026'

export function LoginPage() {
  const { login } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const from = (location.state as { from?: string } | null)?.from || '/'

  const performLogin = async (emailOrUsername: string, pass: string) => {
    setError(null)
    setSubmitting(true)
    try {
      const trimmed = emailOrUsername.trim()
      const payload = trimmed.includes('@')
        ? { email: trimmed, password: pass }
        : { username: trimmed, password: pass }
      const user = await login(payload)
      toast.success(`Signed in as ${user.full_name}`)
      navigate(from, { replace: true })
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.errors[0] || err.message)
      } else {
        setError('Unable to reach ResolveX API. Ensure the Django backend is running.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void performLogin(identifier, password)
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* Left branding panel */}
      <div className="relative flex flex-col justify-between bg-slate-900 px-8 py-10 text-white lg:w-[44%] lg:px-12 lg:py-14">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-500 text-white shadow-lg shadow-teal-500/25">
              <Activity className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">ResolveX</h1>
              <p className="text-xs text-slate-400">Himalaya Care Hospital · Pokhara, Nepal</p>
            </div>
          </div>

          <div className="mt-10 max-w-md">
            <h2 className="text-3xl leading-tight font-bold tracking-tight text-white">
              Centralized Hospital Equipment &amp; Facility Issue Tracking
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Report malfunctioning medical devices, track supervisor triage and technician repairs in
              real time, and monitor hospital-wide operational reliability from one secure platform.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              { title: 'Zero Lost Reports', desc: 'Every issue gets a tracked RX ticket number & audit log.' },
              { title: 'Clear Ownership', desc: 'Supervisors triage & balance technician assignments.' },
              { title: 'Verified Fixes', desc: 'Reporters confirm repairs or reopen unresolved issues.' },
              { title: 'Live Insights', desc: 'Department trends, MTTR & recurring asset analytics.' },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-slate-800 bg-slate-800/50 p-3.5"
              >
                <p className="text-xs font-semibold text-teal-300">{item.title}</p>
                <p className="mt-1 text-xs text-slate-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 flex items-center gap-2 border-t border-slate-800 pt-6 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-teal-400" />
          Protected by JWT Authentication &amp; Role-Based Access Control
        </div>
      </div>

      {/* Right login + demo switcher panel */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Sign in to ResolveX</h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your hospital email or username to access your workspace.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Email or Username
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="sita.gurung@himalayacare.org"
                  className="w-full rounded-lg border border-slate-300 py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-lg border border-slate-300 py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
                />
              </div>
            </div>

            <Button type="submit" size="lg" isLoading={submitting} className="w-full">
              Sign In
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          {/* Quick Demo Account Switcher */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                Quick Demo Accounts
              </p>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                {DEMO_PASSWORD}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Click any hospital staff profile to sign in instantly and test role workflows.
            </p>
            <div className="mt-3 space-y-2">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setIdentifier(acct.email)
                    setPassword(DEMO_PASSWORD)
                    void performLogin(acct.email, DEMO_PASSWORD)
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left transition-colors hover:border-teal-300 hover:bg-teal-50/50 disabled:opacity-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{acct.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {acct.title} · {acct.department}
                    </p>
                  </div>
                  <RoleBadge role={acct.role} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
