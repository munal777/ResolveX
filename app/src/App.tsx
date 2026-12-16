import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { AppShell } from './components/layout/AppShell'
import { Button } from './components/ui/Button'
import { Card } from './components/ui/Card'
import { EmptyState, LoadingSpinner } from './components/ui/Feedback'
import { useAuth } from './context/AuthContext'
import { AnalyticsPage } from './pages/analytics/AnalyticsPage'
import { LoginPage } from './pages/auth/LoginPage'
import { DashboardPage } from './pages/dashboard/DashboardPage'
import { OrganizationsPage } from './pages/organizations/OrganizationsPage'
import { ProfilePage } from './pages/profile/ProfilePage'
import { TicketDetailPage } from './pages/tickets/TicketDetailPage'
import { TicketListPage } from './pages/tickets/TicketListPage'
import { UsersPage } from './pages/users/UsersPage'
import type { UserRole } from './types/auth'

function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingSpinner label="Restoring your ResolveX session..." />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
  }

  return <>{children}</>
}

function RequireRole({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const { user } = useAuth()
  if (!user || !roles.includes(user.role)) {
    return (
      <Card>
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6 text-rose-500" />}
          title="Access Restricted"
          description="Your current hospital role does not have permission to view this section."
          action={
            <a href="/">
              <Button variant="secondary" size="sm">
                Return to Dashboard
              </Button>
            </a>
          }
        />
      </Card>
    )
  }
  return <>{children}</>
}

export default function App() {
  const { isAuthenticated, isLoading } = useAuth()

  return (
    <Routes>
      <Route
        path="/login"
        element={
          !isLoading && isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />
        }
      />

      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/tickets" element={<TicketListPage />} />
        <Route path="/tickets/:id" element={<TicketDetailPage />} />
        <Route path="/organizations" element={<OrganizationsPage />} />
        <Route
          path="/analytics"
          element={
            <RequireRole roles={['SUPERVISOR', 'MANAGEMENT']}>
              <AnalyticsPage />
            </RequireRole>
          }
        />
        <Route
          path="/users"
          element={
            <RequireRole roles={['SUPERVISOR', 'MANAGEMENT']}>
              <UsersPage />
            </RequireRole>
          }
        />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
