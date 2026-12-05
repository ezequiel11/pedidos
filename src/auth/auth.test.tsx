import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'

// Cliente de Supabase simulado (Auth + consultas vacías) para probar el flujo real de inicio de sesión.
const supabase = vi.hoisted(() => {
  type Listener = (event: string, session: unknown) => void
  const state = {
    session: null as null | { user: { id: string; email: string } },
    listeners: [] as Listener[],
    loadError: null as null | { code: string; message: string },
    createClient: null as unknown as ReturnType<typeof vi.fn>,
  }
  const emit = (event: string) => state.listeners.forEach((l) => l(event, state.session))
  const auth = {
    getSession: vi.fn(async () => ({ data: { session: state.session } })),
    onAuthStateChange: vi.fn((listener: Listener) => {
      state.listeners.push(listener)
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    }),
    signInWithPassword: vi.fn(async ({ email, password }: { email: string; password: string }) => {
      if (password !== 'contraseña-correcta') return { data: null, error: { message: 'Invalid login credentials', status: 400 } }
      state.session = { user: { id: '0a000000-0000-4000-8000-000000000001', email } }
      emit('SIGNED_IN')
      return { data: { session: state.session }, error: null }
    }),
    signOut: vi.fn(async () => {
      state.session = null
      emit('SIGNED_OUT')
      return { error: null }
    }),
    resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
    updateUser: vi.fn(async () => ({ data: {}, error: null })),
  }
  const query = () => {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'order', 'eq', 'in']) builder[m] = () => builder
    builder.range = async () => (state.loadError ? { data: null, error: state.loadError } : { data: [], error: null })
    return builder
  }
  const client = {
    auth,
    from: vi.fn(query),
    rpc: vi.fn(),
    storage: { from: vi.fn() },
    channel: vi.fn(() => ({ on: vi.fn().mockReturnThis(), subscribe: vi.fn().mockReturnThis() })),
    removeChannel: vi.fn(),
  }
  state.createClient = vi.fn(() => client)
  return { state, auth, client }
})

vi.mock('@supabase/supabase-js', () => ({ createClient: supabase.state.createClient }))

const config = { mode: 'supabase', supabaseUrl: 'https://abc.supabase.co', supabaseKey: 'sb_publishable_test' } as const

function renderApp(cfg: Parameters<typeof App>[0]['config'] = config) {
  return render(
    <MemoryRouter>
      <App config={cfg} />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  supabase.state.session = null
  supabase.state.listeners = []
  supabase.state.loadError = null
})

describe('autenticación con correo y contraseña', () => {
  it('pide iniciar sesión, no ofrece registro público y conecta con la llave pública', async () => {
    renderApp()
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.queryByText(/crear cuenta|regístrate|registrarse/i)).not.toBeInTheDocument()
    expect(screen.getByText(/solo por invitación/i)).toBeInTheDocument()
    expect(supabase.state.createClient).toHaveBeenCalledWith(
      'https://abc.supabase.co',
      'sb_publishable_test',
      expect.objectContaining({ auth: expect.objectContaining({ persistSession: true }) }),
    )
  })

  it('muestra un error claro con credenciales incorrectas', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.type(await screen.findByLabelText('Correo electrónico'), 'ana@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'equivocada')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.')
  })

  it('valida el correo antes de llamar a Supabase', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.type(await screen.findByLabelText('Correo electrónico'), 'no-es-correo')
    await user.type(screen.getByLabelText('Contraseña'), 'x')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe un correo válido.')
    expect(supabase.auth.signInWithPassword).not.toHaveBeenCalledWith(expect.objectContaining({ email: 'no-es-correo' }))
  })

  it('entra a la aplicación con datos reales (sin modo demo) y puede cerrar sesión', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.type(await screen.findByLabelText('Correo electrónico'), 'ana@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'contraseña-correcta')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('heading', { name: 'Resumen' })).toBeInTheDocument()
    expect(screen.queryByText('Modo demostración.')).not.toBeInTheDocument()
    expect(supabase.client.from).toHaveBeenCalledWith('delivery_items')
    expect(supabase.client.channel).toHaveBeenCalled()

    await user.click(screen.getAllByRole('button', { name: 'Cerrar sesión' })[0])
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('recupera la contraseña con un enlace que regresa a la app', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(await screen.findByRole('button', { name: '¿Olvidaste tu contraseña?' }))
    await user.type(screen.getByLabelText('Correo electrónico'), 'ana@example.com')
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    expect(await screen.findByText('Revisa tu correo')).toBeInTheDocument()
    expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('ana@example.com', {
      redirectTo: `${window.location.origin}/`,
    })
  })

  it('muestra un error claro si la base de datos no está configurada', async () => {
    supabase.state.session = { user: { id: '0a000000-0000-4000-8000-000000000001', email: 'ana@example.com' } }
    supabase.state.loadError = { code: 'PGRST205', message: "Could not find the table 'public.customers' in the schema cache" }
    renderApp()
    expect(await screen.findByText(/Ejecuta las migraciones de Supabase/)).toBeInTheDocument()
  })

  it('sin configuración muestra el problema en lugar de datos de ejemplo', async () => {
    renderApp({ mode: 'misconfigured', problem: 'Faltan las variables VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.' })
    expect(screen.getByText(/Faltan las variables VITE_SUPABASE_URL/)).toBeInTheDocument()
    expect(screen.queryByText('Modo demostración.')).not.toBeInTheDocument()
    await waitFor(() => expect(supabase.state.createClient).not.toHaveBeenCalledWith(undefined, expect.anything(), expect.anything()))
  })
})
