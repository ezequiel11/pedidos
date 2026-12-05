import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import {
  FlaskConical,
  House,
  KeyRound,
  LogOut,
  RotateCcw,
  Search,
  ShoppingBag,
  Truck,
  Users,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '../../auth/context'
import { useData } from '../../data/context'
import { useSheets } from '../../sheets/context'
import { toUserMessage } from '../../lib/errors'
import { cn } from '../../lib/utils'
import { useConfirm, useToast } from '../feedback/context'
import { Button } from '../ui/Button'
import { Avatar, EmptyState, Skeleton } from '../ui/misc'
import { Logo } from './Logo'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

const NAV: NavItem[] = [
  { to: '/', label: 'Inicio', icon: House, end: true },
  { to: '/pedidos', label: 'Pedidos', icon: ShoppingBag },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/entregas', label: 'Entregas', icon: Truck },
]

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback)
  window.addEventListener('offline', callback)
  return () => {
    window.removeEventListener('online', callback)
    window.removeEventListener('offline', callback)
  }
}

function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  )
}

/** Acciones de cuenta compartidas por el menú de escritorio y el de celular. */
function useAccountActions() {
  const auth = useAuth()
  const { actions } = useData()
  const sheets = useSheets()
  const confirm = useConfirm()
  const toast = useToast()

  const resetDemo = () =>
    void confirm({
      title: '¿Restablecer los datos de demostración?',
      description: 'Se borrarán los cambios que hiciste en la demo y se cargarán de nuevo los datos de ejemplo.',
      confirmLabel: 'Restablecer',
      tone: 'danger',
      onConfirm: async () => {
        await actions.resetDemo()
        toast.success('Datos de demostración restablecidos')
      },
    })

  const signOut = async () => {
    try {
      await auth.signOut()
    } catch (error) {
      toast.error(toUserMessage(error))
    }
  }

  return { auth, resetDemo, signOut, changePassword: () => sheets.open({ type: 'password' }) }
}

export function AppShell() {
  const { mode } = useAuth()
  const { status, error, reload, derived } = useData()
  const sheets = useSheets()
  const { pathname } = useLocation()
  const online = useOnline()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        sheets.open({ type: 'search' })
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [sheets])

  const badges: Record<string, number> = { '/entregas': derived.stats.pendingDeliveryCount }

  return (
    <div className="min-h-dvh">
      {mode === 'demo' && <DemoBanner />}
      {!online && (
        <div className="flex items-center justify-center gap-2 bg-zinc-900 px-4 py-2 text-xs font-medium text-white">
          <WifiOff className="size-3.5" aria-hidden />
          Sin conexión. Los cambios se guardarán cuando vuelva el internet.
        </div>
      )}
      <div className="md:flex">
        <Sidebar badges={badges} />
        <div className="min-w-0 flex-1">
          <MobileHeader />
          <main className="mx-auto w-full max-w-6xl px-4 pt-4 pb-32 sm:px-6 md:pt-8 md:pb-12 lg:px-10">
            {status === 'loading' && <LoadingScreen />}
            {status === 'error' && (
              <EmptyState
                icon={WifiOff}
                title="No pudimos cargar tu información"
                description={error ?? 'Revisa tu conexión e inténtalo de nuevo.'}
                action={<Button onClick={() => void reload()}>Reintentar</Button>}
                className="mt-10"
              />
            )}
            {status === 'ready' && <Outlet />}
          </main>
        </div>
      </div>
      <BottomNav badges={badges} />
    </div>
  )
}

function DemoBanner() {
  const { resetDemo } = useAccountActions()
  return (
    <div className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-center text-xs text-amber-900 sm:text-sm">
      <FlaskConical className="size-4 shrink-0" aria-hidden />
      <span>
        <strong className="font-semibold">Modo demostración.</strong>{' '}
        <span className="hidden sm:inline">Datos de ejemplo guardados solo en este navegador.</span>
        <span className="sm:hidden">Datos de ejemplo.</span>
      </span>
      <button type="button" onClick={resetDemo} className="font-semibold underline underline-offset-2 hover:text-amber-950">
        Restablecer
      </button>
    </div>
  )
}

function Sidebar({ badges }: { badges: Record<string, number> }) {
  const sheets = useSheets()
  const { auth, resetDemo, signOut, changePassword } = useAccountActions()
  const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform)

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-zinc-200/80 bg-white md:flex">
      <div className="px-5 pt-6 pb-5">
        <Logo />
      </div>
      <div className="px-3">
        <button
          type="button"
          onClick={() => sheets.open({ type: 'search' })}
          className="flex w-full items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-500 transition-colors hover:border-zinc-300 hover:bg-white"
        >
          <Search className="size-4" aria-hidden />
          <span className="flex-1 text-left">Buscar…</span>
          <kbd className="rounded-md border border-zinc-200 bg-white px-1.5 text-[11px] font-medium text-zinc-400">
            {isMac ? '⌘' : 'Ctrl'} K
          </kbd>
        </button>
      </div>
      <nav className="mt-4 flex-1 space-y-1 px-3" aria-label="Navegación principal">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                isActive ? 'bg-zinc-900 text-white shadow-sm' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
              )
            }
          >
            {({ isActive }) => (
              <>
                <item.icon className={cn('size-5', isActive ? 'text-brand-300' : 'text-zinc-400')} aria-hidden />
                <span className="flex-1">{item.label}</span>
                {badges[item.to] > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
                      isActive ? 'bg-white/15 text-white' : 'bg-brand-100 text-brand-700',
                    )}
                  >
                    {badges[item.to]}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-zinc-100 p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <Avatar name={auth.user?.email || 'Usuario'} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-zinc-900">
              {auth.mode === 'demo' ? 'Usuario demo' : auth.user?.email}
            </div>
            <div className="text-xs text-zinc-500">{auth.mode === 'demo' ? 'Modo demostración' : 'Sesión iniciada'}</div>
          </div>
        </div>
        {auth.mode === 'demo' ? (
          <Button variant="ghost" size="sm" block className="justify-start" icon={<RotateCcw className="size-4" />} onClick={resetDemo}>
            Restablecer demo
          </Button>
        ) : (
          <>
            <Button variant="ghost" size="sm" block className="justify-start" icon={<KeyRound className="size-4" />} onClick={changePassword}>
              Cambiar contraseña
            </Button>
            <Button variant="ghost" size="sm" block className="justify-start" icon={<LogOut className="size-4" />} onClick={() => void signOut()}>
              Cerrar sesión
            </Button>
          </>
        )}
      </div>
    </aside>
  )
}

function MobileHeader() {
  const sheets = useSheets()
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-zinc-200/70 bg-white/85 px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-lg md:hidden">
      <Logo compact />
      <div className="flex-1" />
      <button
        type="button"
        onClick={() => sheets.open({ type: 'search' })}
        aria-label="Buscar"
        className="grid size-10 place-items-center rounded-xl text-zinc-600 hover:bg-zinc-100"
      >
        <Search className="size-5" />
      </button>
      <AccountMenu />
    </header>
  )
}

function AccountMenu() {
  const { auth, resetDemo, signOut, changePassword } = useAccountActions()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const item = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-zinc-700 hover:bg-zinc-50'

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Mi cuenta"
        aria-expanded={open}
        className="rounded-full ring-offset-2 focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:outline-none"
      >
        <Avatar name={auth.user?.email || 'Usuario'} size="sm" />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 animate-pop-in rounded-2xl border border-zinc-200 bg-white p-2 shadow-xl">
          <div className="px-3 py-2">
            <div className="truncate text-sm font-semibold text-zinc-900">
              {auth.mode === 'demo' ? 'Usuario demo' : auth.user?.email}
            </div>
            <div className="text-xs text-zinc-500">{auth.mode === 'demo' ? 'Modo demostración' : 'Sesión iniciada'}</div>
          </div>
          <div className="my-1 h-px bg-zinc-100" />
          {auth.mode === 'demo' ? (
            <button
              type="button"
              className={item}
              onClick={() => {
                setOpen(false)
                resetDemo()
              }}
            >
              <RotateCcw className="size-4 text-zinc-400" aria-hidden />
              Restablecer demo
            </button>
          ) : (
            <>
              <button
                type="button"
                className={item}
                onClick={() => {
                  setOpen(false)
                  changePassword()
                }}
              >
                <KeyRound className="size-4 text-zinc-400" aria-hidden />
                Cambiar contraseña
              </button>
              <button
                type="button"
                className={item}
                onClick={() => {
                  setOpen(false)
                  void signOut()
                }}
              >
                <LogOut className="size-4 text-zinc-400" aria-hidden />
                Cerrar sesión
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function BottomNav({ badges }: { badges: Record<string, number> }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200/80 bg-white/90 pb-safe backdrop-blur-lg md:hidden"
      aria-label="Navegación principal"
    >
      <div className="mx-auto grid max-w-md grid-cols-4">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'relative flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium transition-colors',
                isActive ? 'text-zinc-900' : 'text-zinc-400 hover:text-zinc-600',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'relative grid h-8 w-14 place-items-center rounded-full transition-colors',
                    isActive && 'bg-brand-100 text-brand-700',
                  )}
                >
                  <item.icon className="size-5" aria-hidden />
                  {badges[item.to] > 0 && (
                    <span className="absolute -top-0.5 right-2 grid min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] leading-4 font-bold text-white tabular-nums">
                      {badges[item.to]}
                    </span>
                  )}
                </span>
                {item.label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

function LoadingScreen() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Cargando información">
      <Skeleton className="h-9 w-56" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    </div>
  )
}
