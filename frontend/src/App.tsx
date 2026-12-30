import { useEffect, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import './App.css'
import Campaigns from './Campaigns'
import ClientAutocomplete from './ClientAutocomplete'
import Clients from './Clients'
import Crops from './Crops'
import DropdownSelect from './DropdownSelect'
import WorkOrders from './WorkOrders'

type Rol = 'ADMIN' | 'JEFE' | 'OFICINISTA' | 'ENCARGADO' | 'OPERARIO'
type Screen = 'welcome' | 'login' | 'admin' | 'general' | 'profile'

type Usuario = {
  id: number
  nombre: string
  cuit: string
  fecha_inicio_actividad: string | null
  rol: Rol
  foto_perfil: string | null
  activo: boolean
  perfil_eliminado: boolean
}

type UsuarioForm = {
  nombre: string
  cuit: string
  fechaInicioActividad: string
  rol: Rol
  fotoPerfil: string
  password: string
  activo: boolean
}

const ROLES: Rol[] = ['JEFE', 'OFICINISTA', 'ENCARGADO', 'OPERARIO']
const EMPTY_FORM: UsuarioForm = {
  nombre: '',
  cuit: '',
  fechaInicioActividad: '',
  rol: 'OPERARIO',
  fotoPerfil: '',
  password: '',
  activo: true,
}

function formatCuit(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits
  if (digits.length <= 10) return `${digits.slice(0, 2)}-${digits.slice(2)}`
  return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`
}

function isRestrictedAerialWork(value: string | null): boolean {
  const normalized = (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('es-AR')
  return normalized === 'pulverizacion aerea' || normalized === 'siembra aerea'
}

async function readError(response: Response) {
  try {
    const body = await response.json()
    return Array.isArray(body.message)
      ? body.message.join(', ')
      : body.message || `Error ${response.status}`
  } catch {
    return `Error ${response.status}`
  }
}

function RoleSelect({
  value,
  roles,
  onChange,
}: {
  value: Rol
  roles: Rol[]
  onChange: (role: Rol) => void
}) {
  return (
    <DropdownSelect
      value={value}
      options={roles.map((role) => ({ value: role, label: role }))}
      onChange={(selected) => {
        const role = roles.find((item) => item === selected)
        if (role) onChange(role)
      }}
    />
  )
}

function App() {
  const [screen, setScreen] = useState<Screen>('welcome')
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [token, setToken] = useState('')
  const [usuarioLogin, setUsuarioLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem('agrohub_usuario')
    if (saved) {
      try {
        setUsuario(JSON.parse(saved))
        const savedUser = JSON.parse(saved) as Usuario & { token?: string }
        if (savedUser.token) {
          setUsuario(savedUser)
          setToken(savedUser.token)
          setScreen(savedUser.rol === 'ADMIN' ? 'admin' : 'general')
        } else {
          localStorage.removeItem('agrohub_usuario')
        }
      } catch {
        localStorage.removeItem('agrohub_usuario')
      }
    }
  }, [])

  function resetAuth() {
    setError('')
  }

  function enterLogin() {
    resetAuth()
    setScreen('login')
  }

  async function login(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/usuarios/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario: usuarioLogin, password }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const authenticated = await response.json()
      localStorage.setItem('agrohub_usuario', JSON.stringify(authenticated))
      setUsuario(authenticated)
      setToken(authenticated.token)
      setPassword('')
      setScreen(authenticated.rol === 'ADMIN' ? 'admin' : 'general')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión')
    } finally {
      setLoading(false)
    }
  }

  async function logout() {
    if (token) {
      try {
        await fetch('/api/usuarios/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        })
      } catch {
        // La limpieza local se realiza de todas formas.
      }
    }
    localStorage.removeItem('agrohub_usuario')
    setUsuario(null)
    setToken('')
    setUsuarioLogin('')
    setPassword('')
    setScreen('welcome')
  }

  if (screen === 'welcome') {
    return (
      <main className="auth-shell welcome-shell">
        <section className="brand-panel">
          <div>
            <span className="brand-name">AgroHub</span>
            <p>Gestión agrícola integral</p>
          </div>
        </section>
        <section className="auth-card welcome-card">
          <span className="eyebrow">Bienvenido</span>
          <h1>Comenzá a gestionar tu equipo</h1>
          <p className="auth-description">
            Accedé a las operaciones de AgroHub con tu cuenta.
          </p>
          <button className="auth-button" type="button" onClick={enterLogin}>
            Ingresar
          </button>
        </section>
      </main>
    )
  }

  if (screen === 'login') {
    return (
      <main className="auth-shell">
        <AuthBrand />
        <section className="auth-card">
          <button
            className="back-button"
            type="button"
            onClick={() => setScreen('welcome')}
          >
            ← Volver
          </button>
          <span className="eyebrow">Acceso</span>
          <h1>Iniciar sesión</h1>
          {error && <div className="alert" role="alert">{error}</div>}
          <form className="auth-form" onSubmit={login}>
            <label>
              Usuario
              <input
                value={usuarioLogin}
                onChange={(event) => setUsuarioLogin(event.target.value)}
                placeholder="Nombre o CUIT"
                required
                autoComplete="username"
              />
            </label>
            <label>
              Contraseña
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                autoComplete="current-password"
              />
            </label>
            <button className="auth-button" type="submit" disabled={loading}>
              {loading ? 'Ingresando...' : 'Ingresar'}
            </button>
          </form>
        </section>
      </main>
    )
  }
  if (screen === 'general') {
    return (
      <WorkJobs
        usuario={usuario}
        token={token}
        onLogout={logout}
        onViewProfile={() => setScreen('profile')}
      />
    )
  }
  if (screen === 'profile') {
    return (
      <ProfilePage
        usuario={usuario}
        token={token}
        onLogout={logout}
        onBack={() => setScreen(usuario?.rol === 'ADMIN' ? 'admin' : 'general')}
        onProfileUpdated={(updated) => {
          const next = { ...usuario, ...updated, token }
          setUsuario(next)
          localStorage.setItem('agrohub_usuario', JSON.stringify(next))
        }}
      />
    )
  }

  return (
    <UserAdmin
      usuario={usuario}
      token={token}
      onLogout={logout}
      onViewProfile={() => setScreen('profile')}
    />
  )
}

type Trabajo = {
  id: number
  cliente_nombre: string | null
  hectareas: string | number
  tipo_cultivo: string | null
  categoria_aplicacion: string | null
  ubicacion: string | null
  productos: string | null
  riesgo_aledano: string | null
  tipo_trabajo: string | null
  variedad_semilla: string | null
  fertilizacion_semilla: 'SIN_FERTILIZACION' | 'SIMPLE' | 'DOBLE' | null
  kg_fertilizante_ha: string | number | null
  estado_orden: { nombre: string }
  usuario_orden_aceptada_por_idTousuario: { id: number; nombre: string } | null
}

type TrabajoForm = {
  cliente: string
  has: string
  tipoCultivo: string
  categoriaAplicacion: string
  ubicacion: string
  productos: string
  riesgoAledano: string
  tipoTrabajo: string
  variedadSemilla: string
  fertilizacionSemilla: 'SIN_FERTILIZACION' | 'SIMPLE' | 'DOBLE'
  kgFertilizanteHa: string
}

const CATEGORIAS = [
  'Pre-emergente',
  'Post-emergente',
  'Barbecho largo',
  'Barbecho corto',
  'Herbicida',
  'Graminicida',
  'Insecticida',
  'Fungicida',
  'Fertilizante',
  'Fin de ciclo',
]
const RIESGOS = ['No especificado', 'Norte', 'Sur', 'Este', 'Oeste']
const TIPOS_TRABAJO = [
  'Siembra aérea',
  'Siembra terrestre',
  'Pulverización aérea',
  'Pulverización terrestre',
  'Subsolado',
]
const TIPOS_SIEMBRA = ['Siembra terrestre', 'Siembra aérea']
const OPCIONES_FERTILIZACION = [
  { value: 'SIN_FERTILIZACION', label: 'Sin fertilización' },
  { value: 'SIMPLE', label: 'Fertilización simple' },
  { value: 'DOBLE', label: 'Fertilización doble' },
] as const

const EMPTY_TRABAJO: TrabajoForm = {
  cliente: '',
  has: '',
  tipoCultivo: 'Soja',
  categoriaAplicacion: '',
  ubicacion: '',
  productos: 'Entrega en campo',
  riesgoAledano: 'No especificado',
  tipoTrabajo: '',
  variedadSemilla: '',
  fertilizacionSemilla: 'SIN_FERTILIZACION',
  kgFertilizanteHa: '',
}

function WorkJobs({
  usuario,
  token,
  onLogout,
  onViewProfile,
}: {
  usuario: Usuario | null
  token: string
  onLogout: () => void
  onViewProfile: () => void
}) {
  const [trabajos, setTrabajos] = useState<Trabajo[]>([])
  const [form, setForm] = useState<TrabajoForm>(EMPTY_TRABAJO)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [jobModalOpen, setJobModalOpen] = useState(false)
  const [tab, setTab] = useState<'pendientes' | 'realizados' | 'todos'>('pendientes')
  const [usuariosActivos, setUsuariosActivos] = useState<Usuario[]>([])
  const [cultivos, setCultivos] = useState<Array<{ id: number; nombre: string }>>([])
  const [clientes, setClientes] = useState<Array<{ id: number; nombre: string }>>([])
  const [section, setSection] = useState<
    'dashboard' | 'trabajos' | 'usuarios' | 'ordenes' | 'clientes' | 'campanias' | 'cultivos' | 'crear-orden'
  >(
    usuario?.rol === 'JEFE' ? 'dashboard' : 'trabajos',
  )
  const canCreate = usuario?.rol === 'JEFE' || usuario?.rol === 'OFICINISTA'
  const isJefe = usuario?.rol === 'JEFE'
  const canReviewOrders = isJefe || usuario?.rol === 'OFICINISTA'

  async function loadTrabajos() {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/trabajos', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await readError(response))
      setTrabajos(await response.json())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los trabajos')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadTrabajos()
  }, [])

  useEffect(() => {
    let active = true
    async function loadCultivos() {
      try {
        const response = await fetch('/api/cultivos', {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!response.ok) throw new Error(await readError(response))
        const options = await response.json() as Array<{ id: number; nombre: string }>
        if (!active) return
        setCultivos(options)
        if (options.length) {
          setForm((current) => ({
            ...current,
            tipoCultivo: options.some((crop) => crop.nombre === current.tipoCultivo)
              ? current.tipoCultivo
              : options[0].nombre,
          }))
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'No se pudieron cargar los cultivos')
        }
      }
    }
    void loadCultivos()
    return () => {
      active = false
    }
  }, [token])

  useEffect(() => {
    let active = true
    async function loadClientes() {
      try {
        const response = await fetch('/api/clientes/opciones', {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!response.ok) throw new Error(await readError(response))
        const options = await response.json() as Array<{ id: number; nombre: string }>
        if (active) setClientes(options)
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'No se pudieron cargar los clientes')
      }
    }
    void loadClientes()
    return () => {
      active = false
    }
  }, [token])

  useEffect(() => {
    if (usuario?.rol !== 'JEFE') return
    async function loadPersonal() {
      try {
        const response = await fetch('/api/usuarios', {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!response.ok) throw new Error(await readError(response))
        const usuarios = await response.json() as Usuario[]
        setUsuariosActivos(
          usuarios.filter(
            (item) =>
              item.activo &&
              (
                item.rol === 'OPERARIO' ||
                item.rol === 'OFICINISTA' ||
                item.rol === 'ENCARGADO'
              ),
          ),
        )
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo cargar el personal')
      }
    }
    void loadPersonal()
  }, [usuario?.rol, token])

  function startCreate() {
    setEditingId(null)
    setForm({
      ...EMPTY_TRABAJO,
      tipoCultivo: cultivos[0]?.nombre ?? '',
    })
    setJobModalOpen(false)
    setError('')
  }

  function startEdit(item: Trabajo) {
    setEditingId(item.id)
    setJobModalOpen(true)
    setForm({
      cliente: item.cliente_nombre ?? '',
      has: String(item.hectareas),
      tipoCultivo: item.tipo_cultivo ?? 'Soja',
      categoriaAplicacion: item.categoria_aplicacion ?? '',
      ubicacion: item.ubicacion ?? '',
      productos: item.productos ?? 'Entrega en campo',
      riesgoAledano: item.riesgo_aledano ?? 'No especificado',
      tipoTrabajo: item.tipo_trabajo ?? 'Siembra terrestre',
      variedadSemilla: item.variedad_semilla ?? '',
      fertilizacionSemilla: item.fertilizacion_semilla ?? 'SIN_FERTILIZACION',
      kgFertilizanteHa: item.kg_fertilizante_ha == null ? '' : String(item.kg_fertilizante_ha),
    })
    setError('')
  }

  async function saveTrabajo(event: FormEvent) {
    event.preventDefault()
    if (!form.tipoTrabajo) {
      setError('Seleccione el tipo de trabajo')
      return
    }
    if (
      !TIPOS_SIEMBRA.includes(form.tipoTrabajo) &&
      !form.categoriaAplicacion
    ) {
      setError('Seleccione una categoría de aplicación')
      return
    }
    setSaving(true)
    setError('')
    const isSowing = TIPOS_SIEMBRA.includes(form.tipoTrabajo)
    const payload = {
      ...form,
      has: Number(form.has),
      categoriaAplicacion: isSowing ? null : form.categoriaAplicacion,
      variedadSemilla: isSowing ? form.variedadSemilla.trim() || null : null,
      fertilizacionSemilla: isSowing ? form.fertilizacionSemilla : null,
      kgFertilizanteHa:
        isSowing && form.fertilizacionSemilla !== 'SIN_FERTILIZACION' && form.kgFertilizanteHa
          ? Number(form.kgFertilizanteHa)
          : null,
    }
    try {
      const response = await fetch(
        editingId ? `/api/trabajos/${editingId}` : '/api/trabajos',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        },
      )
      if (!response.ok) throw new Error(await readError(response))
      startCreate()
      await loadTrabajos()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el trabajo')
    } finally {
      setSaving(false)
    }
  }

  async function removeTrabajo(item: Trabajo) {
    if (!window.confirm(`¿Eliminar el trabajo #${item.id}?`)) return
    try {
      const response = await fetch(`/api/trabajos/${item.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await readError(response))
      if (editingId === item.id) startCreate()
      await loadTrabajos()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  async function setEstado(item: Trabajo, estado: 'PENDIENTE' | 'REALIZADO') {
    try {
      const response = await fetch(`/api/trabajos/${item.id}/estado`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ estado }),
      })
      if (!response.ok) throw new Error(await readError(response))
      await loadTrabajos()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado')
    }
  }

  const visibleTrabajos = usuario?.rol === 'OPERARIO'
    ? trabajos.filter((item) => !isRestrictedAerialWork(item.tipo_trabajo))
    : trabajos
  const filtered = visibleTrabajos.filter((item) => {
    const realizado = item.estado_orden.nombre === 'Realizado'
    if (tab === 'pendientes') return !realizado
    if (tab === 'realizados') return realizado
    return true
  })
  const grouped = TIPOS_TRABAJO.map((tipo) => ({
    tipo,
    items: filtered.filter((item) => (item.tipo_trabajo ?? '') === tipo),
  })).filter((group) => group.items.length > 0)

  return (
    <main className="app-shell jobs-shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">Operaciones</span>
          <h1>
            {section === 'clientes'
              ? 'Clientes'
              : section === 'campanias'
                ? 'Campañas'
              : section === 'cultivos'
                ? 'Cultivos'
              : section === 'ordenes' || section === 'crear-orden'
              ? 'Órdenes de trabajo'
              : isJefe
                ? 'Página principal'
                : 'Trabajos'}
          </h1>
        </div>
        <div className="topbar-actions">
          <ProfileMenu usuario={usuario} onLogout={onLogout} onViewProfile={onViewProfile} />
        </div>
      </header>

      {(isJefe || canReviewOrders) && (
        <nav className="section-bar" aria-label="Secciones de operaciones">
          {isJefe && (
            <button
              className={section === 'dashboard' ? 'section-tab active' : 'section-tab'}
              type="button"
              onClick={() => setSection('dashboard')}
            >
              Inicio
            </button>
          )}
          <button
            className={section === 'trabajos' ? 'section-tab active' : 'section-tab'}
            type="button"
            onClick={() => setSection('trabajos')}
          >
            Trabajos
          </button>
          <button
            className={section === 'ordenes' ? 'section-tab active' : 'section-tab'}
            type="button"
            onClick={() => setSection('ordenes')}
          >
            Órdenes
          </button>
          <button
            className={section === 'clientes' ? 'section-tab active' : 'section-tab'}
            type="button"
            onClick={() => setSection('clientes')}
          >
            Clientes
          </button>
          <button
            className={section === 'campanias' ? 'section-tab active' : 'section-tab'}
            type="button"
            onClick={() => setSection('campanias')}
          >
            Campañas
          </button>
          <button
            className={section === 'cultivos' ? 'section-tab active' : 'section-tab'}
            type="button"
            onClick={() => setSection('cultivos')}
          >
            Cultivos
          </button>
          {isJefe && (
            <button
              className={section === 'usuarios' ? 'section-tab active' : 'section-tab'}
              type="button"
              onClick={() => setSection('usuarios')}
            >
              Creación del personal
            </button>
          )}
        </nav>
      )}

      {!canReviewOrders && (
        <nav className="section-bar" aria-label="Secciones de operaciones">
          <button
            className={section === 'trabajos' ? 'section-tab active' : 'section-tab'}
            type="button"
            onClick={() => setSection('trabajos')}
          >
            Trabajos
          </button>
          <button
            className={section === 'crear-orden' ? 'section-tab active' : 'section-tab'}
            type="button"
            onClick={() => setSection('crear-orden')}
          >
            Crear orden
          </button>
        </nav>
      )}

      {isJefe && section === 'usuarios' && (
        <UserAdmin
          usuario={usuario}
          token={token}
          onLogout={onLogout}
          allowedRoles={['OPERARIO', 'OFICINISTA', 'ENCARGADO']}
          canDelete
          hideTopbar
        />
      )}

      {error && <div className="alert" role="alert">{error}</div>}

      {isJefe && section === 'dashboard' && (
        <section className="dashboard-grid">
          <div className="panel dashboard-section">
            <div className="table-toolbar">
              <h2>Trabajos pendientes</h2>
            </div>
            {loading ? (
              <div className="empty">Cargando trabajos...</div>
            ) : (
              <div className="dashboard-cards">
                {trabajos.filter((item) => item.estado_orden.nombre !== 'Realizado').map((item) => (
                  <article className="dashboard-card" key={item.id}>
                    <span className="job-id">#{item.id}</span>
                    <strong>{item.cliente_nombre || 'Sin cliente'}</strong>
                    <span>{item.tipo_trabajo}</span>
                    <span className="status pending">Pendiente</span>
                  </article>
                ))}
                {trabajos.every((item) => item.estado_orden.nombre === 'Realizado') && (
                  <div className="empty">No hay trabajos pendientes.</div>
                )}
              </div>
            )}
          </div>

          <div className="panel dashboard-section">
            <div className="table-toolbar">
              <h2>Encargado, operarios y oficinistas activos</h2>
            </div>
            <div className="dashboard-cards">
              {usuariosActivos.map((item) => (
                <article className="dashboard-card" key={item.id}>
                  <span className="role">{item.rol}</span>
                  <strong>{item.nombre}</strong>
                  <span>{item.cuit}</span>
                  <span className="status done">Activo</span>
                </article>
              ))}
              {usuariosActivos.length === 0 && (
                <div className="empty">No hay personal activo.</div>
              )}
            </div>
          </div>
        </section>
      )}

      {section === 'trabajos' && (
      <section className="jobs-layout single">
        <section className="panel jobs-panel">
          <div className="table-toolbar">
            <h2>{isJefe ? 'Todos los trabajos' : 'Mis trabajos pendientes'}</h2>
            <div className="jobs-toolbar-actions">
              {isJefe && (
                <div className="status-tabs">
                  <button className={tab === 'pendientes' ? 'tab active' : 'tab'} type="button" onClick={() => setTab('pendientes')}>Pendientes</button>
                  <button className={tab === 'realizados' ? 'tab active' : 'tab'} type="button" onClick={() => setTab('realizados')}>Realizados</button>
                  <button className={tab === 'todos' ? 'tab active' : 'tab'} type="button" onClick={() => setTab('todos')}>Todos</button>
                </div>
              )}
              {canCreate && (
                <button
                  className="button primary"
                  type="button"
                  onClick={() => {
                    setEditingId(null)
                    setForm(EMPTY_TRABAJO)
                    setJobModalOpen(true)
                  }}
                >
                  Crear trabajo
                </button>
              )}
            </div>
          </div>
          {loading ? (
            <div className="empty">Cargando trabajos...</div>
          ) : grouped.length === 0 ? (
            <div className="empty">No hay trabajos para mostrar.</div>
          ) : (
            grouped.map((group) => (
              <div className="job-group" key={group.tipo}>
                <h3>{group.tipo}</h3>
                <div className="job-grid">
                  {group.items.map((item) => (
                    <article className="job-card" key={item.id}>
                      <div className="job-card-header">
                        <span className="job-id">#{item.id}</span>
                        <span className={item.estado_orden.nombre === 'Realizado' ? 'status done' : 'status pending'}>
                          {item.estado_orden.nombre}
                        </span>
                      </div>
                      <strong className="job-client">{item.cliente_nombre || 'Sin cliente'}</strong>
                      <dl>
                        <div><dt>Hectáreas</dt><dd>{item.hectareas}</dd></div>
                        <div><dt>Cultivo</dt><dd>{item.tipo_cultivo}</dd></div>
                        <div><dt>Aplicación</dt><dd>{item.categoria_aplicacion || '—'}</dd></div>
                        {TIPOS_SIEMBRA.includes(item.tipo_trabajo ?? '') && (
                          <>
                            <div><dt>Variedad de semilla</dt><dd>{item.variedad_semilla || '—'}</dd></div>
                            <div>
                              <dt>Fertilización</dt>
                              <dd>{OPCIONES_FERTILIZACION.find((option) => option.value === item.fertilizacion_semilla)?.label ?? 'Sin fertilización'}</dd>
                            </div>
                            {item.fertilizacion_semilla !== 'SIN_FERTILIZACION' && item.kg_fertilizante_ha != null && (
                              <div><dt>Kg fertilizante/ha</dt><dd>{item.kg_fertilizante_ha}</dd></div>
                            )}
                          </>
                        )}
                        <div><dt>Ubicación</dt><dd>{item.ubicacion || '—'}</dd></div>
                        <div><dt>Productos</dt><dd>{item.productos}</dd></div>
                        <div><dt>Riesgo</dt><dd>{item.riesgo_aledano}</dd></div>
                        {item.estado_orden.nombre === 'Realizado' && (
                          <div>
                            <dt>Realizado por:</dt>
                            <dd>{item.usuario_orden_aceptada_por_idTousuario?.nombre || 'No registrado'}</dd>
                          </div>
                        )}
                      </dl>
                      <div className="job-actions">
                        {item.estado_orden.nombre !== 'Realizado' ? (
                          <button className="button small primary" type="button" onClick={() => void setEstado(item, 'REALIZADO')}>Marcar realizado</button>
                        ) : (
                          <button className="button small" type="button" onClick={() => void setEstado(item, 'PENDIENTE')}>Volver a pendiente</button>
                        )}
                        {canCreate && (
                          <>
                            <button className="button small" type="button" onClick={() => startEdit(item)}>Modificar</button>
                            <button className="button small danger" type="button" onClick={() => void removeTrabajo(item)}>Eliminar</button>
                          </>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ))
          )}
        </section>
      </section>
      )}
      {(section === 'ordenes' || section === 'crear-orden') && (
        <WorkOrders
          token={token}
          role={usuario?.rol ?? ''}
          canReview={Boolean(canReviewOrders)}
        />
      )}
      {section === 'clientes' && canReviewOrders && <Clients token={token} />}
      {section === 'campanias' && canReviewOrders && <Campaigns token={token} />}
      {section === 'cultivos' && canReviewOrders && <Crops token={token} />}
      {jobModalOpen && canCreate && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) startCreate()
        }}>
          <section className="job-modal" role="dialog" aria-modal="true" aria-labelledby="job-modal-title">
            <div className="modal-header">
              <div>
                <span className="eyebrow">Trabajo</span>
                <h2 id="job-modal-title">{editingId ? 'Modificar trabajo' : 'Crear trabajo'}</h2>
              </div>
              <button className="modal-close" type="button" onClick={startCreate} aria-label="Cerrar">×</button>
            </div>
            <form className="modal-form" onSubmit={saveTrabajo}>
              <ClientAutocomplete
                clients={clientes}
                value={form.cliente}
                onChange={(cliente) => setForm({ ...form, cliente })}
              />
              <label>
                <span>Hectáreas <span className="required-marker" aria-hidden="true">*</span></span>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.has}
                  onChange={(event) => setForm({ ...form, has: event.target.value })}
                  required
                />
              </label>
              <label>
                Tipo de cultivo
                <DropdownSelect
                  value={form.tipoCultivo}
                  options={cultivos.map(({ nombre }) => ({ value: nombre, label: nombre }))}
                  onChange={(tipoCultivo) => setForm({ ...form, tipoCultivo })}
                />
              </label>
              {!TIPOS_SIEMBRA.includes(form.tipoTrabajo) && (
                <label>
                  <span>
                    Tipo de aplicación
                    <span className="required-marker" aria-hidden="true"> *</span>
                  </span>
                  <DropdownSelect
                    value={form.categoriaAplicacion}
                    onChange={(categoriaAplicacion) => setForm({ ...form, categoriaAplicacion })}
                    required
                    placeholder="Seleccionar"
                    options={CATEGORIAS.map((value) => ({ value, label: value }))}
                  />
                </label>
              )}
              <label>
                Ubicación
                <input
                  value={form.ubicacion}
                  onChange={(event) => setForm({ ...form, ubicacion: event.target.value })}
                  maxLength={500}
                  placeholder="Ubicación del trabajo"
                />
              </label>
              <label>
                Productos
                <DropdownSelect
                  value={form.productos}
                  options={[
                    { value: 'Entrega en campo', label: 'Entrega en campo' },
                    { value: 'Entrega en el hangar', label: 'Entrega en el hangar' },
                    { value: 'Pendientes de traer', label: 'Pendientes de traer' },
                  ]}
                  onChange={(productos) => setForm({ ...form, productos })}
                />
              </label>
              <label>
                Riesgo aledaño
                <DropdownSelect
                  value={form.riesgoAledano}
                  options={RIESGOS.map((value) => ({ value, label: value }))}
                  onChange={(riesgoAledano) => setForm({ ...form, riesgoAledano })}
                />
              </label>
              <label>
                Tipo de trabajo
                <DropdownSelect
                  value={form.tipoTrabajo}
                  placeholder="Seleccionar tipo de trabajo"
                  required
                  options={TIPOS_TRABAJO.map((value) => ({ value, label: value }))}
                  onChange={(tipoTrabajo) => setForm({
                    ...form,
                    tipoTrabajo,
                    categoriaAplicacion: TIPOS_SIEMBRA.includes(tipoTrabajo) ? '' : form.categoriaAplicacion,
                  })}
                />
              </label>
              {TIPOS_SIEMBRA.includes(form.tipoTrabajo) && (
                <section className="seed-details-form">
                  <label>
                    Variedad de semilla
                    <input
                      value={form.variedadSemilla}
                      onChange={(event) => setForm({ ...form, variedadSemilla: event.target.value })}
                      maxLength={150}
                      placeholder="Indicar variedad"
                    />
                  </label>
                  <div className="fertilization-control">
                    <span>Fertilización</span>
                    <div className="client-toggle-buttons" role="group" aria-label="Tipo de fertilización">
                      {OPCIONES_FERTILIZACION.map((option) => (
                        <button
                          key={option.value}
                          className={form.fertilizacionSemilla === option.value ? 'client-toggle active' : 'client-toggle'}
                          type="button"
                          aria-pressed={form.fertilizacionSemilla === option.value}
                          onClick={() => setForm({
                            ...form,
                            fertilizacionSemilla: option.value,
                            ...(option.value === 'SIN_FERTILIZACION' ? { kgFertilizanteHa: '' } : {}),
                          })}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {form.fertilizacionSemilla !== 'SIN_FERTILIZACION' && (
                    <label>
                      Kg de fertilizante por hectárea
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={form.kgFertilizanteHa}
                        onChange={(event) => setForm({ ...form, kgFertilizanteHa: event.target.value })}
                        placeholder="Kg/ha"
                      />
                    </label>
                  )}
                </section>
              )}
              <div className="form-actions">
                <button className="button secondary" type="button" onClick={startCreate}>Cancelar</button>
                <button className="button primary" type="submit" disabled={saving}>
                  {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Crear trabajo'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}

function ProfilePage({
  usuario,
  token,
  onLogout,
  onBack,
  onProfileUpdated,
}: {
  usuario: Usuario | null
  token: string
  onLogout: () => void
  onBack: () => void
  onProfileUpdated: (updated: Usuario) => void
}) {
  const nombre = usuario?.nombre ?? ''
  const cuit = usuario?.cuit ?? ''
  const fecha = usuario?.fecha_inicio_actividad?.slice(0, 10) ?? ''
  const [foto, setFoto] = useState(usuario?.foto_perfil ?? '')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('La foto debe ser JPG, PNG o WebP')
      event.target.value = ''
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('La foto no puede superar los 2 MB')
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setFoto(typeof reader.result === 'string' ? reader.result : '')
      setError('')
    }
    reader.readAsDataURL(file)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    const payload: Record<string, unknown> = {
      fotoPerfil: foto || null,
    }
    if (password) payload.password = password
    try {
      const response = await fetch('/api/usuarios/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })
      if (!response.ok) throw new Error(await readError(response))
      const updated = await response.json() as Usuario
      onProfileUpdated(updated)
      setPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el perfil')
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <span className="eyebrow">Cuenta</span>
          <h1>Mi perfil</h1>
        </div>
        <div className="topbar-actions">
          <ProfileMenu
            usuario={{ ...usuario!, nombre, cuit, fecha_inicio_actividad: fecha ? `${fecha}T00:00:00.000Z` : null, foto_perfil: foto }}
            onLogout={onLogout}
            onViewProfile={() => undefined}
          />
        </div>
      </header>
      <section className="profile-page-layout">
        <form className="panel profile-edit-panel" onSubmit={submit}>
          <div className="profile-edit-header">
            {foto ? (
              <img src={foto} alt={`Foto de ${nombre}`} />
            ) : (
              <span>{nombre.charAt(0).toUpperCase()}</span>
            )}
            <div>
              <span className="eyebrow">Información personal</span>
              <h2>{nombre}</h2>
              <small>{usuario?.rol}</small>
            </div>
          </div>
          {error && <div className="alert" role="alert">{error}</div>}
          <div className="profile-edit-grid">
            <label>
              Nombre
              <input value={nombre} disabled />
            </label>
            <label>
              CUIT
              <input value={cuit} disabled />
            </label>
            <label>
              Inicio de actividad
              <input type="date" value={fecha} disabled />
            </label>
            <label>
              Nueva contraseña
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Dejar vacío para conservar"
              />
            </label>
            <div className="photo-field profile-photo-field">
              <span>Foto de perfil</span>
              <div className="photo-selector">
                <label className="folder-button" title="Seleccionar foto">
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPhoto} />
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h4l2 2h7A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5v-10Z" />
                    <path d="M3 8h18" />
                  </svg>
                </label>
                <span className="photo-field-label">Cargar foto de perfil</span>
              </div>
            </div>
          </div>
          <div className="form-actions">
            <button className="button secondary" type="button" onClick={onBack}>Volver</button>
            <button className="button primary" type="submit" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </section>
    </main>
  )
}

function ProfileMenu({
  usuario,
  onLogout,
  onViewProfile,
}: {
  usuario: Usuario | null
  onLogout: () => void
  onViewProfile: () => void
}) {
  const [open, setOpen] = useState(false)

  if (!usuario) return null

  return (
    <>
      <div className="profile-menu">
        <button
          className="profile-trigger"
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
        >
          {usuario.foto_perfil ? (
            <img src={usuario.foto_perfil} alt="" />
          ) : (
            <span className="profile-avatar">{usuario.nombre.charAt(0).toUpperCase()}</span>
          )}
          <span className="profile-name">
            <strong>{usuario.nombre}</strong>
            <small>{usuario.rol}</small>
          </span>
          <span className="profile-chevron">⌄</span>
        </button>
        {open && (
          <div className="profile-dropdown">
            <button type="button" onClick={() => {
              setOpen(false)
              onViewProfile()
            }}>
              Ver datos del perfil
            </button>
            <button type="button" onClick={onLogout}>
              Cerrar sesión
            </button>
          </div>
        )}
      </div>
    </>
  )
}

function AuthBrand() {
  return (
    <section className="brand-panel">
      <div>
        <span className="brand-name">AgroHub</span>
        <p>Gestión agrícola integral</p>
      </div>
    </section>
  )
}

function UserAdmin({
  usuario,
  token,
  onLogout,
  onViewProfile,
  allowedRoles,
  canDelete = true,
  hideTopbar = false,
}: {
  usuario: Usuario | null
  token: string
  onLogout: () => void
  onViewProfile?: () => void
  allowedRoles?: Rol[]
  canDelete?: boolean
  hideTopbar?: boolean
}) {
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [form, setForm] = useState<UsuarioForm>(EMPTY_FORM)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [userModalOpen, setUserModalOpen] = useState(false)

  async function loadUsuarios() {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/usuarios', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await readError(response))
      setUsuarios(await response.json())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la lista')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadUsuarios()
  }, [])

  function startCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setUserModalOpen(false)
    setError('')
  }

  function startEdit(item: Usuario) {
    setEditingId(item.id)
    setUserModalOpen(true)
    setForm({
      nombre: item.nombre,
      cuit: item.cuit,
      fechaInicioActividad: item.fecha_inicio_actividad
        ? item.fecha_inicio_actividad.slice(0, 10)
        : '',
      rol: item.rol,
      fotoPerfil: item.foto_perfil ?? '',
      password: '',
      activo: item.activo,
    })
    setError('')
  }

  function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('La foto debe ser JPG, PNG o WebP')
      event.target.value = ''
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('La foto no puede superar los 2 MB')
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setForm((current) => ({
        ...current,
        fotoPerfil: typeof reader.result === 'string' ? reader.result : '',
      }))
      setError('')
    }
    reader.readAsDataURL(file)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    const payload: Record<string, unknown> = {
      nombre: form.nombre,
      cuit: form.cuit,
      fechaInicioActividad: form.fechaInicioActividad || null,
      rol: form.rol,
      fotoPerfil: form.fotoPerfil || null,
      activo: form.activo,
    }
    if (!editingId || form.password) payload.password = form.password

    try {
      const response = await fetch(
        editingId ? `/api/usuarios/${editingId}` : '/api/usuarios',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        },
      )
      if (!response.ok) throw new Error(await readError(response))
      startCreate()
      await loadUsuarios()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally {
      setSaving(false)
    }
  }

  async function removeUsuario(item: Usuario) {
    if (!window.confirm(
      `¿Eliminar el perfil de "${item.nombre}"? Se cerrará su acceso y desaparecerá del listado, pero sus trabajos, órdenes e historial se conservarán.`,
    )) return
    try {
      const response = await fetch(`/api/usuarios/${item.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await readError(response))
      if (editingId === item.id) startCreate()
      await loadUsuarios()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  const filtered = usuarios.filter((item) => {
    const needle = search.trim().toLowerCase()
    return !needle ||
      item.nombre.toLowerCase().includes(needle) ||
      item.cuit.toLowerCase().includes(needle) ||
      item.rol.toLowerCase().includes(needle)
  })

  return (
    <main className="app-shell">
      {!hideTopbar && <header className="topbar">
        <div>
          <span className="eyebrow">Administración</span>
          <h1>Usuarios</h1>
        </div>
        <div className="topbar-actions">
          <ProfileMenu
            usuario={usuario}
            onLogout={onLogout}
            onViewProfile={onViewProfile ?? (() => undefined)}
          />
        </div>
      </header>}

      {error && <div className="alert" role="alert">{error}</div>}

      <section className="layout users-layout">
        <section className="panel table-panel">
          <div className="table-toolbar">
            <h2>Listado</h2>
            <div className="users-toolbar-actions">
              <input
                className="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por nombre, CUIT o rol"
              />
              <button
                className="button primary"
                type="button"
                onClick={() => {
                  setEditingId(null)
                  setForm(EMPTY_FORM)
                  setUserModalOpen(true)
                }}
              >
                Crear usuario
              </button>
            </div>
          </div>
          {loading ? (
            <div className="empty">Cargando usuarios...</div>
          ) : filtered.length === 0 ? (
            <div className="empty">No hay usuarios para mostrar.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th><th>Usuario</th><th>CUIT</th><th>Rol</th>
                    <th>Estado</th><th>Inicio</th><th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id}>
                      <td>{item.id}</td>
                      <td><strong>{item.nombre}</strong></td>
                      <td>{item.cuit}</td>
                      <td><span className="role">{item.rol}</span></td>
                      <td>
                        <span className={item.perfil_eliminado ? 'status rejected' : item.activo ? 'status done' : 'status pending'}>
                          {item.perfil_eliminado ? 'Perfil eliminado' : item.activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td>{item.fecha_inicio_actividad?.slice(0, 10) || '-'}</td>
                      <td>
                        <div className="row-actions">
                          {!item.perfil_eliminado && (
                            <button className="button small" type="button" onClick={() => startEdit(item)}>
                              Modificar
                            </button>
                          )}
                          {canDelete && !item.perfil_eliminado && (
                            <button className="button small danger" type="button" onClick={() => void removeUsuario(item)}>
                              Eliminar perfil
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>
      {userModalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) startCreate()
        }}>
          <section className="job-modal" role="dialog" aria-modal="true" aria-labelledby="user-modal-title">
            <div className="modal-header">
              <div>
                <span className="eyebrow">Usuario</span>
                <h2 id="user-modal-title">{editingId ? 'Modificar usuario' : 'Crear usuario'}</h2>
              </div>
              <button className="modal-close" type="button" onClick={startCreate} aria-label="Cerrar">×</button>
            </div>
            <form className="modal-form" onSubmit={submit}>
              <label>
                Nombre
                <input
                  value={form.nombre}
                  onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                  required
                />
              </label>
              <label>
                <span>CUIT <span className="required-marker" aria-hidden="true">*</span></span>
                <input
                  value={form.cuit}
                  onChange={(event) => setForm({ ...form, cuit: formatCuit(event.target.value) })}
                  inputMode="numeric"
                  pattern="\d{2}-\d{8}-\d{1,2}"
                  maxLength={13}
                  placeholder="XX-XXXXXXXX-XX"
                  required
                />
              </label>
              <label>
                Fecha de inicio
                <input
                  type="date"
                  value={form.fechaInicioActividad}
                  onChange={(event) => setForm({ ...form, fechaInicioActividad: event.target.value })}
                />
              </label>
              <label>
                Rol
                <RoleSelect
                  value={form.rol}
                  roles={allowedRoles ?? (form.rol === 'ADMIN' ? ['ADMIN'] : ROLES)}
                  onChange={(rol) => setForm({ ...form, rol })}
                />
              </label>
              <div className="photo-field">
                <div className="photo-selector">
                  <label className="folder-button" title="Seleccionar foto">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={selectPhoto}
                    />
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h4l2 2h7A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5v-10Z" />
                      <path d="M3 8h18" />
                    </svg>
                  </label>
                  <span className="photo-field-label">Cargar foto de perfil</span>
                </div>
              </div>
              {form.fotoPerfil && (
                <div className="photo-preview">
                  <img src={form.fotoPerfil} alt="Vista previa del perfil" />
                </div>
              )}
              {editingId && (
                <label>
                  Estado
                  <DropdownSelect
                    value={form.activo ? 'activo' : 'inactivo'}
                    onChange={(activo) => setForm({ ...form, activo: activo === 'activo' })}
                    options={[
                      { value: 'activo', label: 'Activo' },
                      { value: 'inactivo', label: 'Inactivo' },
                    ]}
                  />
                </label>
              )}
              <label>
                Contraseña
                <input
                  type="password"
                  value={form.password}
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                  required={!editingId}
                  placeholder={editingId ? 'Dejar vacío para conservar' : ''}
                />
              </label>
              <div className="form-actions">
                <button className="button secondary" type="button" onClick={startCreate}>Cancelar</button>
                <button className="button primary" type="submit" disabled={saving}>
                  {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Crear usuario'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
