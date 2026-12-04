import { useState } from 'react'
import { Route, Routes } from 'react-router'
import type { AppConfig } from './config'
import type { DataApi } from './data/api'
import { createDemoApi } from './data/demoApi'
import { DataProvider } from './data/DataProvider'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/context'
import { LoginPage } from './auth/LoginPage'
import { MisconfiguredPage } from './auth/MisconfiguredPage'
import { RecoveryPage } from './auth/RecoveryPage'
import { FeedbackProvider } from './components/feedback/FeedbackProvider'
import { AppShell } from './components/layout/AppShell'
import { LogoMark } from './components/layout/Logo'
import { Spinner } from './components/ui/misc'
import { SheetsProvider } from './sheets/SheetsProvider'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { OrdersPage } from './features/orders/OrdersPage'
import { OrderDetailPage } from './features/orders/OrderDetailPage'
import { CustomersPage } from './features/customers/CustomersPage'
import { CustomerDetailPage } from './features/customers/CustomerDetailPage'
import { DeliveriesPage } from './features/deliveries/DeliveriesPage'
import { NotFoundPage } from './features/NotFoundPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="pedidos" element={<OrdersPage />} />
        <Route path="pedidos/:orderId" element={<OrderDetailPage />} />
        <Route path="clientes" element={<CustomersPage />} />
        <Route path="clientes/:customerId" element={<CustomerDetailPage />} />
        <Route path="entregas" element={<DeliveriesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

function AuthGate() {
  const auth = useAuth()
  if (auth.status === 'loading') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4">
        <LogoMark className="size-12" />
        <Spinner />
      </div>
    )
  }
  if (auth.status === 'recovery') return <RecoveryPage />
  if (auth.status !== 'signed-in' || !auth.api || !auth.user) return <LoginPage />
  return (
    <DataProvider key={auth.user.id} api={auth.api}>
      <SheetsProvider>
        <AppRoutes />
      </SheetsProvider>
    </DataProvider>
  )
}

export default function App({ config, demoApi }: { config: AppConfig; demoApi?: DataApi }) {
  // La API de demostración se crea una sola vez (solo en modo demo).
  const [api] = useState<DataApi | null>(() =>
    config.mode === 'demo' ? (demoApi ?? createDemoApi({ latencyMs: 150 })) : null,
  )

  if (config.mode === 'misconfigured') return <MisconfiguredPage problem={config.problem} />

  return (
    <FeedbackProvider>
      {config.mode === 'demo' && api ? (
        <AuthProvider mode="demo" api={api}>
          <AuthGate />
        </AuthProvider>
      ) : config.mode === 'supabase' ? (
        <AuthProvider mode="supabase" supabaseUrl={config.supabaseUrl} supabaseKey={config.supabaseKey}>
          <AuthGate />
        </AuthProvider>
      ) : null}
    </FeedbackProvider>
  )
}
