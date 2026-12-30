import { useCallback, useEffect, useRef, useState } from 'react'
import ClientAutocomplete from './ClientAutocomplete'
import DropdownSelect from './DropdownSelect'

type WorkOrder = {
  id: number
  fecha?: string
  cliente: string
  operador: string
  realizada_por: string
  revisada_por: string | null
  tipo_aplicacion: string
  tipo_trabajo: string | null
  variedad_semilla: string | null
  fertilizacion_semilla: 'SIN_FERTILIZACION' | 'SIMPLE' | 'DOBLE' | null
  kg_fertilizante_ha: string | number | null
  cultivo: string
  hectareas: string | number
  ubicacion: string | null
  observaciones: string | null
  precio_por_hectarea: string | number | null
  equipo: string | null
  estado: 'REVISION' | 'ACEPTADA' | 'RECHAZADA'
}

type WorkOrderForm = {
  cliente: string
  operadorId: string
  tipoAplicacion: string
  tipoTrabajo: string
  variedadSemilla: string
  fertilizacionSemilla: 'SIN_FERTILIZACION' | 'SIMPLE' | 'DOBLE'
  kgFertilizanteHa: string
  cultivo: string
  hectareas: string
  ubicacion: string
  observaciones: string
  precioPorHectarea: string
}

type OperatorOption = {
  id: number
  nombre: string
  rol: string
}

type CampaignOption = {
  id: number
  nombre: string
}

type CropOption = {
  id: number
  nombre: string
}

const APLICACIONES = [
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
const TIPOS_TRABAJO = [
  'Siembra aérea',
  'Siembra terrestre',
  'Pulverización aérea',
  'Pulverización terrestre',
  'Subsolado',
]
const TIPOS_SIEMBRA = ['Siembra aérea', 'Siembra terrestre']

const EMPTY_FORM: WorkOrderForm = {
  cliente: '',
  operadorId: '',
  tipoAplicacion: APLICACIONES[0],
  tipoTrabajo: '',
  variedadSemilla: '',
  fertilizacionSemilla: 'SIN_FERTILIZACION',
  kgFertilizanteHa: '',
  cultivo: '',
  hectareas: '',
  ubicacion: '',
  observaciones: '',
  precioPorHectarea: '',
}

const WEEKDAYS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa', 'Do']

function DatePicker({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [visibleMonth, setVisibleMonth] = useState(() => {
    if (!value) return new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    const [year, month] = value.split('-').map(Number)
    return new Date(year, month - 1, 1)
  })
  const [today] = useState(() => toDateValue(new Date()))
  const pickerRef = useRef<HTMLDivElement>(null)
  const monthLabel = new Intl.DateTimeFormat('es-AR', {
    month: 'long',
    year: 'numeric',
  }).format(visibleMonth)
  const firstDayOffset = (new Date(
    visibleMonth.getFullYear(),
    visibleMonth.getMonth(),
    1,
  ).getDay() + 6) % 7
  const daysInMonth = new Date(
    visibleMonth.getFullYear(),
    visibleMonth.getMonth() + 1,
    0,
  ).getDate()
  const gridSize = Math.ceil((firstDayOffset + daysInMonth) / 7) * 7

  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent) {
      if (!pickerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  function chooseDay(day: number) {
    const selected = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day)
    onChange(toDateValue(selected))
    setOpen(false)
  }

  const formattedValue = value
    ? new Intl.DateTimeFormat('es-AR').format(new Date(`${value}T12:00:00`))
    : 'Seleccionar fecha'

  return (
    <div className="date-picker" ref={pickerRef}>
      <span className="date-picker-label">{label}</span>
      <button
        className="date-picker-trigger"
        type="button"
        aria-label={`${label}: ${formattedValue}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!open && value) {
            const [year, month] = value.split('-').map(Number)
            setVisibleMonth(new Date(year, month - 1, 1))
          }
          setOpen((current) => !current)
        }}
      >
        <span>{formattedValue}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="16" rx="2.5" />
          <path d="M7.5 3.5v3M16.5 3.5v3M4 9.5h16" />
        </svg>
      </button>
      {open && (
        <div className="date-picker-popover" role="dialog" aria-label={`Elegir fecha ${label.toLowerCase()}`}>
          <div className="date-picker-header">
            <button
              type="button"
              aria-label="Mes anterior"
              onClick={() => setVisibleMonth(
                (month) => new Date(month.getFullYear(), month.getMonth() - 1, 1),
              )}
            >
              ‹
            </button>
            <strong>{monthLabel}</strong>
            <button
              type="button"
              aria-label="Mes siguiente"
              onClick={() => setVisibleMonth(
                (month) => new Date(month.getFullYear(), month.getMonth() + 1, 1),
              )}
            >
              ›
            </button>
          </div>
          <div className="date-picker-grid" role="grid" aria-label={monthLabel}>
            {WEEKDAYS.map((day) => (
              <span className="date-picker-weekday" key={day}>{day}</span>
            ))}
            {Array.from({ length: gridSize }, (_, index) => {
              const day = index - firstDayOffset + 1
              if (day < 1 || day > daysInMonth) {
                return <span className="date-picker-empty-day" key={`empty-${index}`} />
              }
              const date = toDateValue(
                new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day),
              )
              return (
                <button
                  className={[
                    'date-picker-day',
                    date === value ? 'selected' : '',
                    date === today ? 'today' : '',
                  ].filter(Boolean).join(' ')}
                  type="button"
                  role="gridcell"
                  aria-pressed={date === value}
                  key={date}
                  onClick={() => chooseDay(day)}
                >
                  {day}
                </button>
              )
            })}
          </div>
          <div className="date-picker-footer">
            <button type="button" onClick={() => {
              onChange('')
              setOpen(false)
            }}>
              Limpiar
            </button>
            <button type="button" onClick={() => {
              const current = new Date()
              setVisibleMonth(new Date(current.getFullYear(), current.getMonth(), 1))
              onChange(toDateValue(current))
              setOpen(false)
            }}>
              Hoy
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function toDateValue(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

async function responseError(response: Response) {
  try {
    const body = await response.json()
    return Array.isArray(body.message)
      ? body.message.join(', ')
      : body.message || `Error ${response.status}`
  } catch {
    return `Error ${response.status}`
  }
}

function formFromOrder(order: WorkOrder): WorkOrderForm {
  return {
    cliente: order.cliente,
    operadorId: '',
    tipoAplicacion: order.tipo_aplicacion,
    tipoTrabajo: order.tipo_trabajo ?? '',
    variedadSemilla: order.variedad_semilla ?? '',
    fertilizacionSemilla: order.fertilizacion_semilla ?? 'SIN_FERTILIZACION',
    kgFertilizanteHa: order.kg_fertilizante_ha == null ? '' : String(order.kg_fertilizante_ha),
    cultivo: order.cultivo,
    hectareas: String(order.hectareas),
    ubicacion: order.ubicacion ?? '',
    observaciones: order.observaciones ?? '',
    precioPorHectarea:
      order.precio_por_hectarea === null ? '' : String(order.precio_por_hectarea),
  }
}

export default function WorkOrders({
  token,
  role,
  canReview,
}: {
  token: string
  role: string
  canReview: boolean
}) {
  const [form, setForm] = useState<WorkOrderForm>(EMPTY_FORM)
  const [operators, setOperators] = useState<OperatorOption[]>([])
  const [campaigns, setCampaigns] = useState<CampaignOption[]>([])
  const [crops, setCrops] = useState<CropOption[]>([])
  const [clients, setClients] = useState<Array<{ id: number; nombre: string }>>([])
  const [pending, setPending] = useState<WorkOrder[]>([])
  const [history, setHistory] = useState<WorkOrder[]>([])
  const [reviewForms, setReviewForms] = useState<Record<number, WorkOrderForm>>({})
  const [ordersView, setOrdersView] = useState<'revision' | 'historial'>('revision')
  const [historyFilters, setHistoryFilters] = useState({
    desde: '',
    hasta: '',
    cliente: '',
    operario: '',
    campaniaId: '',
  })
  const [loading, setLoading] = useState(canReview)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadPending = useCallback(async () => {
    try {
      const response = await fetch('/api/ordenes-trabajo', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await responseError(response))
      const orders = (await response.json()) as WorkOrder[]
      setPending(orders)
      setReviewForms(
        Object.fromEntries(orders.map((order) => [order.id, formFromOrder(order)])),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las órdenes')
    } finally {
      setLoading(false)
    }
  }, [token])

  const loadOperators = useCallback(async () => {
    try {
      const response = await fetch('/api/ordenes-trabajo/operadores', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await responseError(response))
      const options = (await response.json()) as OperatorOption[]
      setOperators(options)
      if (options.length === 1) {
        setForm((current) => ({ ...current, operadorId: String(options[0].id) }))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los operadores')
    }
  }, [token])

  const loadCampaigns = useCallback(async () => {
    try {
      const response = await fetch('/api/campanias', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await responseError(response))
      setCampaigns((await response.json()) as CampaignOption[])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las campañas')
    }
  }, [token])

  const loadCrops = useCallback(async () => {
    try {
      const response = await fetch('/api/cultivos', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await responseError(response))
      const options = (await response.json()) as CropOption[]
      setCrops(options)
      if (options.length) {
        setForm((current) => ({
          ...current,
          cultivo: options.some((crop) => crop.nombre === current.cultivo)
            ? current.cultivo
            : options[0].nombre,
        }))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los cultivos')
    }
  }, [token])

  async function loadHistory(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    setHistoryLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (historyFilters.desde) params.set('desde', historyFilters.desde)
      if (historyFilters.hasta) params.set('hasta', historyFilters.hasta)
      if (historyFilters.cliente.trim()) params.set('cliente', historyFilters.cliente.trim())
      if (historyFilters.operario.trim()) params.set('operario', historyFilters.operario.trim())
      if (historyFilters.campaniaId) params.set('campaniaId', historyFilters.campaniaId)
      const response = await fetch(`/api/ordenes-trabajo/historial?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await responseError(response))
      setHistory((await response.json()) as WorkOrder[])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el historial')
    } finally {
      setHistoryLoading(false)
    }
  }

  useEffect(() => {
    if (canReview) void loadPending()
    void loadOperators()
    void loadCrops()
    if (canReview) void loadCampaigns()
  }, [canReview, loadCampaigns, loadCrops, loadPending, loadOperators])

  useEffect(() => {
    let active = true
    async function loadClients() {
      try {
        const response = await fetch('/api/clientes/opciones', {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!response.ok) throw new Error(await responseError(response))
        const options = await response.json() as Array<{ id: number; nombre: string }>
        if (active) setClients(options)
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'No se pudieron cargar los clientes')
      }
    }
    void loadClients()
    return () => {
      active = false
    }
  }, [token])

  async function createOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.operadorId) {
      setError('Seleccione el operador que realizó el trabajo')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/ordenes-trabajo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          cliente: form.cliente,
          operadorId: Number(form.operadorId),
          ...(TIPOS_SIEMBRA.includes(form.tipoTrabajo) ? {} : { tipoAplicacion: form.tipoAplicacion }),
          tipoTrabajo: form.tipoTrabajo,
          cultivo: form.cultivo,
          hectareas: Number(form.hectareas),
          ubicacion: form.ubicacion,
          variedadSemilla: TIPOS_SIEMBRA.includes(form.tipoTrabajo) ? form.variedadSemilla : null,
          fertilizacionSemilla: TIPOS_SIEMBRA.includes(form.tipoTrabajo) ? form.fertilizacionSemilla : null,
          kgFertilizanteHa:
            TIPOS_SIEMBRA.includes(form.tipoTrabajo) && form.fertilizacionSemilla !== 'SIN_FERTILIZACION' && form.kgFertilizanteHa !== ''
              ? Number(form.kgFertilizanteHa)
              : null,
          observaciones: form.observaciones,
          equipoId: null,
        }),
      })
      if (!response.ok) throw new Error(await responseError(response))
      const created = (await response.json()) as { id: number }
      setForm({ ...EMPTY_FORM, cultivo: crops[0]?.nombre ?? '' })
      setMessage(`Orden #${created.id} creada y enviada a revisión.`)
      if (canReview) {
        setLoading(true)
        await loadPending()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la orden')
    } finally {
      setSaving(false)
    }
  }

  function changeReview(
    order: WorkOrder,
    field: keyof WorkOrderForm,
    value: string,
  ) {
    setReviewForms((current) => ({
      ...current,
      [order.id]: {
        ...(current[order.id] ?? formFromOrder(order)),
        [field]: value,
      },
    }))
  }

  async function reviewOrder(order: WorkOrder, estado?: 'ACEPTADA' | 'RECHAZADA') {
    const review = reviewForms[order.id] ?? formFromOrder(order)
    setSaving(true)
    setError('')
    try {
      const response = await fetch(`/api/ordenes-trabajo/${order.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          cliente: review.cliente,
          ...(!TIPOS_SIEMBRA.includes(review.tipoTrabajo) ? { tipoAplicacion: review.tipoAplicacion } : {}),
          cultivo: review.cultivo,
          hectareas: Number(review.hectareas),
          ubicacion: review.ubicacion,
          observaciones: review.observaciones,
          precioPorHectarea:
            review.precioPorHectarea === '' ? null : Number(review.precioPorHectarea),
          equipoId: null,
          ...(estado ? { estado } : {}),
        }),
      })
      if (!response.ok) throw new Error(await responseError(response))
      const updated = (await response.json()) as WorkOrder
      if (updated.estado !== 'REVISION') {
        setPending((current) => current.filter((item) => item.id !== order.id))
      } else {
        setPending((current) => current.map((item) => item.id === order.id ? updated : item))
        setReviewForms((current) => ({ ...current, [order.id]: formFromOrder(updated) }))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo revisar la orden')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="work-orders-layout">
      <section className="panel work-order-panel">
        <div className="table-toolbar">
          <div>
            <h2>Crear orden de trabajo</h2>
            <p className="muted">La orden es independiente del trabajo y se envía a revisión.</p>
          </div>
        </div>
        {error && <div className="alert" role="alert">{error}</div>}
        {message && <div className="success-message" role="status">{message}</div>}
        <form className="work-order-form" onSubmit={createOrder}>
          <ClientAutocomplete
            clients={clients}
            value={form.cliente}
            onChange={(cliente) => setForm({ ...form, cliente })}
          />
          <label>
            Realizada por:
            <DropdownSelect
              value={form.operadorId}
              onChange={(operadorId) => setForm({ ...form, operadorId })}
              required
              placeholder="Seleccionar operador"
              options={operators.map((operator) => ({
                value: String(operator.id),
                label: `${operator.nombre} (${operator.rol})`,
              }))}
            />
          </label>
          {!TIPOS_SIEMBRA.includes(form.tipoTrabajo) && (
            <label>
              Tipo de aplicación
              <DropdownSelect
                value={form.tipoAplicacion}
                onChange={(tipoAplicacion) => setForm({ ...form, tipoAplicacion })}
                options={APLICACIONES.map((item) => ({ value: item, label: item }))}
              />
            </label>
          )}
          <label>
            Aplicación
            <DropdownSelect
              value={form.tipoTrabajo}
              onChange={(tipoTrabajo) => setForm({ ...form, tipoTrabajo, variedadSemilla: '', fertilizacionSemilla: 'SIN_FERTILIZACION', kgFertilizanteHa: '' })}
              required
              placeholder="Seleccionar trabajo"
              options={TIPOS_TRABAJO
                .filter((item) => !['OPERARIO', 'ENCARGADO'].includes(role) || (item !== TIPOS_TRABAJO[0] && item !== TIPOS_TRABAJO[2]))
                .map((item) => ({ value: item, label: item }))}
            />
          </label>
          {TIPOS_SIEMBRA.includes(form.tipoTrabajo) && (
            <>
              <label>
                Variedad de semilla
                <input value={form.variedadSemilla} onChange={(event) => setForm({ ...form, variedadSemilla: event.target.value })} maxLength={150} />
              </label>
              <div className="fertilization-control">
                Fertilización de semilla
                <div className="client-toggle-buttons">
                  {([
                    ['SIN_FERTILIZACION', 'Sin fertilización'],
                    ['SIMPLE', 'Fertilización simple'],
                    ['DOBLE', 'Fertilización doble'],
                  ] as const).map(([value, label]) => (
                    <button
                      className={form.fertilizacionSemilla === value ? 'client-toggle active' : 'client-toggle'}
                      type="button"
                      key={value}
                      aria-pressed={form.fertilizacionSemilla === value}
                      onClick={() => setForm({ ...form, fertilizacionSemilla: value, kgFertilizanteHa: value === 'SIN_FERTILIZACION' ? '' : form.kgFertilizanteHa })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {form.fertilizacionSemilla !== 'SIN_FERTILIZACION' && (
                <label>
                  Kg/ha
                  <input type="number" min="0.01" step="0.01" value={form.kgFertilizanteHa} onChange={(event) => setForm({ ...form, kgFertilizanteHa: event.target.value })} />
                </label>
              )}
            </>
          )}
          <label>
            Cultivo
            <DropdownSelect
              value={form.cultivo}
              onChange={(cultivo) => setForm({ ...form, cultivo })}
              options={crops.map((crop) => ({ value: crop.nombre, label: crop.nombre }))}
            />
          </label>
          <label>
            Hectáreas
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={form.hectareas}
              onChange={(event) => setForm({ ...form, hectareas: event.target.value })}
              required
            />
          </label>
          <label>
            Equipo / vehículo
            <DropdownSelect
              value=""
              onChange={() => {}}
              options={[]}
              placeholder="Sin equipos disponibles"
              disabled
            />
          </label>
          <label>
            Ubicación
            <input
              value={form.ubicacion}
              onChange={(event) => setForm({ ...form, ubicacion: event.target.value })}
              maxLength={500}
            />
          </label>
          <label className="work-order-wide">
            Observaciones
            <textarea
              value={form.observaciones}
              onChange={(event) => setForm({ ...form, observaciones: event.target.value })}
              maxLength={2000}
              rows={3}
            />
          </label>
          <div className="work-order-wide">
            <button className="button primary" type="submit" disabled={saving}>
              {saving ? 'Creando...' : 'Crear y enviar a revisión'}
            </button>
          </div>
        </form>
      </section>

      {canReview && (
        <section className="panel work-order-panel">
          <div className="table-toolbar">
            <div className="status-tabs">
              <button
                className={ordersView === 'revision' ? 'tab active' : 'tab'}
                type="button"
                onClick={() => setOrdersView('revision')}
              >
                Pendientes de revisión
              </button>
              <button
                className={ordersView === 'historial' ? 'tab active' : 'tab'}
                type="button"
                onClick={() => {
                  setOrdersView('historial')
                  void loadHistory()
                }}
              >
                Historial
              </button>
            </div>
          </div>
          {ordersView === 'revision' ? (
            <>
              <div className="table-toolbar">
                <h2>Órdenes pendientes de revisión</h2>
                <button className="button" type="button" onClick={() => {
                  setLoading(true)
                  setError('')
                  void loadPending()
                }} disabled={loading}>
                  Actualizar
                </button>
              </div>
              {loading ? (
                <div className="empty">Cargando órdenes...</div>
              ) : pending.length === 0 ? (
                <div className="empty">No hay órdenes pendientes de revisión.</div>
              ) : (
                <div className="work-order-list">
                  {pending.map((order) => {
                    const review = reviewForms[order.id] ?? formFromOrder(order)
                    return (
                      <article className="work-order-card" key={order.id}>
                        <div className="work-order-card-header">
                          <strong>Orden #{order.id}</strong>
                          <span className="status pending">En revisión</span>
                        </div>
                        <ClientAutocomplete
                          clients={clients}
                          value={review.cliente}
                          onChange={(cliente) => changeReview(order, 'cliente', cliente)}
                        />
                        <label>
                          Realizada por:
                          <input value={order.operador} readOnly />
                        </label>
                        <div className="work-order-readonly-details">
                          <strong>Trabajo realizado:</strong> {order.tipo_trabajo || 'Sin especificar'}
                          {TIPOS_SIEMBRA.includes(order.tipo_trabajo ?? '') && (
                            <>
                              <div><strong>Variedad de semilla:</strong> {order.variedad_semilla || '—'}</div>
                              <div><strong>Fertilización:</strong> {order.fertilizacion_semilla === 'SIN_FERTILIZACION' ? 'Sin fertilización' : order.fertilizacion_semilla === 'SIMPLE' ? 'Fertilización simple' : order.fertilizacion_semilla === 'DOBLE' ? 'Fertilización doble' : '—'}</div>
                              {order.fertilizacion_semilla && order.fertilizacion_semilla !== 'SIN_FERTILIZACION' && <div><strong>Kg/ha:</strong> {order.kg_fertilizante_ha ?? '—'}</div>}
                            </>
                          )}
                        </div>
                        <div className="work-order-review-grid">
                          {!TIPOS_SIEMBRA.includes(review.tipoTrabajo) && (
                            <label>
                              Tipo de aplicación
                              <DropdownSelect
                                value={review.tipoAplicacion}
                                onChange={(tipoAplicacion) => changeReview(order, 'tipoAplicacion', tipoAplicacion)}
                                options={APLICACIONES.map((item) => ({ value: item, label: item }))}
                              />
                            </label>
                          )}
                          <label>
                            Cultivo
                            <DropdownSelect
                              value={review.cultivo}
                              onChange={(cultivo) => changeReview(order, 'cultivo', cultivo)}
                              options={crops.map((crop) => ({ value: crop.nombre, label: crop.nombre }))}
                            />
                          </label>
                          <label>
                            Hectáreas
                            <input type="number" min="0.01" step="0.01" value={review.hectareas} onChange={(event) => changeReview(order, 'hectareas', event.target.value)} />
                          </label>
                          <label>
                            Precio por hectárea
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={review.precioPorHectarea}
                              onChange={(event) => changeReview(order, 'precioPorHectarea', event.target.value)}
                            />
                          </label>
                          <label>
                            Equipo / vehículo
                            <DropdownSelect
                              value=""
                              onChange={() => {}}
                              options={[]}
                              placeholder="Sin equipos disponibles"
                              disabled
                            />
                          </label>
                          <label>
                            Ubicación
                            <input value={review.ubicacion} onChange={(event) => changeReview(order, 'ubicacion', event.target.value)} />
                          </label>
                        </div>
                        <label>
                          Observaciones
                          <textarea rows={3} value={review.observaciones} onChange={(event) => changeReview(order, 'observaciones', event.target.value)} />
                        </label>
                        <div className="work-order-actions">
                          <button className="button" type="button" disabled={saving} onClick={() => void reviewOrder(order)}>
                            Guardar cambios
                          </button>
                          <button className="button primary" type="button" disabled={saving} onClick={() => void reviewOrder(order, 'ACEPTADA')}>
                            Aceptar
                          </button>
                          <button className="button danger" type="button" disabled={saving} onClick={() => void reviewOrder(order, 'RECHAZADA')}>
                            Rechazar
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              <form className="work-order-filters" onSubmit={(event) => void loadHistory(event)}>
                <DatePicker
                  label="Desde"
                  value={historyFilters.desde}
                  onChange={(desde) => setHistoryFilters({ ...historyFilters, desde })}
                />
                <DatePicker
                  label="Hasta"
                  value={historyFilters.hasta}
                  onChange={(hasta) => setHistoryFilters({ ...historyFilters, hasta })}
                />
                <label>
                  Cliente
                  <input
                    value={historyFilters.cliente}
                    onChange={(event) => setHistoryFilters({ ...historyFilters, cliente: event.target.value })}
                    placeholder="Buscar cliente"
                  />
                </label>
                <label>
                  Operario
                  <input
                    value={historyFilters.operario}
                    onChange={(event) => setHistoryFilters({ ...historyFilters, operario: event.target.value })}
                    placeholder="Buscar operario"
                  />
                </label>
                <label className="campaign-filter">
                  Campaña
                  <DropdownSelect
                    value={historyFilters.campaniaId}
                    onChange={(campaniaId) => setHistoryFilters({ ...historyFilters, campaniaId })}
                    iconOnly
                    menuMinWidth={220}
                    options={[
                      { value: '', label: 'Todas las campañas' },
                      ...campaigns.map((campaign) => ({
                        value: String(campaign.id),
                        label: campaign.nombre,
                      })),
                    ]}
                  />
                </label>
                <button className="button primary" type="submit" disabled={historyLoading}>
                  {historyLoading ? 'Buscando...' : 'Buscar'}
                </button>
              </form>
              {historyLoading ? (
                <div className="empty">Cargando historial...</div>
              ) : history.length === 0 ? (
                <div className="empty">No hay órdenes para esos filtros.</div>
              ) : (
                <div className="work-order-list">
                  {history.map((order) => (
                    <article className="work-order-card history-order-card" key={order.id}>
                      <div className="work-order-card-header">
                        <strong>Orden #{order.id}</strong>
                        <span className={order.estado === 'ACEPTADA' ? 'status done' : order.estado === 'RECHAZADA' ? 'status rejected' : 'status pending'}>
                          {order.estado === 'REVISION' ? 'En revisión' : order.estado}
                        </span>
                      </div>
                      <dl>
                        <div><dt>Fecha</dt><dd>{order.fecha ? new Date(order.fecha).toLocaleDateString('es-AR') : '—'}</dd></div>
                        <div><dt>Cliente</dt><dd>{order.cliente}</dd></div>
                        <div><dt>Realizada por:</dt><dd>{order.realizada_por}</dd></div>
                        <div><dt>Trabajo realizado</dt><dd>{order.tipo_trabajo || '—'}</dd></div>
                        {TIPOS_SIEMBRA.includes(order.tipo_trabajo ?? '') && (
                          <>
                            <div><dt>Variedad de semilla</dt><dd>{order.variedad_semilla || '—'}</dd></div>
                            <div><dt>Fertilización de semilla</dt><dd>{order.fertilizacion_semilla === 'SIN_FERTILIZACION' ? 'Sin fertilización' : order.fertilizacion_semilla === 'SIMPLE' ? 'Fertilización simple' : order.fertilizacion_semilla === 'DOBLE' ? 'Fertilización doble' : '—'}</dd></div>
                            {order.fertilizacion_semilla && order.fertilizacion_semilla !== 'SIN_FERTILIZACION' && <div><dt>Kg/ha</dt><dd>{order.kg_fertilizante_ha ?? '—'}</dd></div>}
                          </>
                        )}
                        <div><dt>Revisada por:</dt><dd>{order.revisada_por || '—'}</dd></div>
                        <div><dt>Tipo de aplicación</dt><dd>{order.tipo_aplicacion}</dd></div>
                        <div><dt>Cultivo</dt><dd>{order.cultivo}</dd></div>
                        <div><dt>Hectáreas</dt><dd>{order.hectareas}</dd></div>
                        <div><dt>Precio por hectárea</dt><dd>{order.precio_por_hectarea ?? '—'}</dd></div>
                        <div><dt>Equipo / vehículo</dt><dd>{order.equipo ?? '—'}</dd></div>
                        <div><dt>Ubicación</dt><dd>{order.ubicacion || '—'}</dd></div>
                        <div><dt>Observaciones</dt><dd>{order.observaciones || '—'}</dd></div>
                      </dl>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </section>
  )
}
