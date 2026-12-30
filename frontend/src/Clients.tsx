import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import DropdownSelect from './DropdownSelect'

type Associate = {
  nombre: string
  cuit: string
  direccion: string
  localidad: string
  telefono: string
}

type Client = {
  id: number
  nombre: string
  cuit: string
  posicion_fiscal: string | null
  localidad: string | null
  direccion: string | null
  telefono: string | null
  email: string | null
  grupo_economico: boolean
  cliente_asociado: Associate[]
}

type ClientForm = {
  nombre: string
  cuit: string
  posicionFiscal: string
  localidad: string
  direccion: string
  telefono: string
  email: string
  grupoEconomico: boolean
  asociados: Associate[]
}

const EMPTY_ASSOCIATE: Associate = {
  nombre: '',
  cuit: '',
  direccion: '',
  localidad: '',
  telefono: '',
}

const EMPTY_CLIENT: ClientForm = {
  nombre: '',
  cuit: '',
  posicionFiscal: '',
  localidad: '',
  direccion: '',
  telefono: '',
  email: '',
  grupoEconomico: false,
  asociados: [],
}

function formatCuit(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits
  if (digits.length <= 10) return `${digits.slice(0, 2)}-${digits.slice(2)}`
  return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`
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

function formFromClient(client: Client): ClientForm {
  return {
    nombre: client.nombre,
    cuit: client.cuit,
    posicionFiscal: client.posicion_fiscal ?? '',
    localidad: client.localidad ?? '',
    direccion: client.direccion ?? '',
    telefono: client.telefono ?? '',
    email: client.email ?? '',
    grupoEconomico: client.grupo_economico,
    asociados: client.cliente_asociado.map((associate) => ({ ...associate })),
  }
}

async function fetchClients(token: string): Promise<Client[]> {
  const response = await fetch('/api/clientes', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error(await responseError(response))
  return await response.json() as Client[]
}

export default function Clients({ token }: { token: string }) {
  const [clients, setClients] = useState<Client[]>([])
  const [selected, setSelected] = useState<Client | null>(null)
  const [query, setQuery] = useState('')
  const [form, setForm] = useState<ClientForm>(EMPTY_CLIENT)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const loadClients = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setClients(await fetchClients(token))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los clientes')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    let active = true
    async function loadInitialClients() {
      try {
        const result = await fetchClients(token)
        if (active) setClients(result)
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'No se pudieron cargar los clientes')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadInitialClients()
    return () => {
      active = false
    }
  }, [token])

  async function selectClient(id: number) {
    setError('')
    try {
      const response = await fetch(`/api/clientes/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await responseError(response))
      setSelected(await response.json() as Client)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el cliente')
    }
  }

  function startCreate() {
    setEditingId(null)
    setForm(EMPTY_CLIENT)
    setModalOpen(true)
    setError('')
  }

  function startEdit() {
    if (!selected) return
    setEditingId(selected.id)
    setForm(formFromClient(selected))
    setModalOpen(true)
    setError('')
  }

  function setAssociate(index: number, field: keyof Associate, value: string) {
    setForm((current) => ({
      ...current,
      asociados: current.asociados.map((associate, associateIndex) =>
        associateIndex === index
          ? {
              ...associate,
              [field]: field === 'cuit' ? formatCuit(value) : value,
            }
          : associate,
      ),
    }))
  }

  async function saveClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    const payload = {
      ...form,
      cuit: formatCuit(form.cuit),
      asociados: form.grupoEconomico
        ? form.asociados.map((associate) => ({
            ...associate,
            cuit: formatCuit(associate.cuit),
          }))
        : [],
    }
    try {
      const response = await fetch(
        editingId ? `/api/clientes/${editingId}` : '/api/clientes',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        },
      )
      if (!response.ok) throw new Error(await responseError(response))
      const saved = await response.json() as Client
      setSelected(saved)
      setModalOpen(false)
      await loadClients()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cliente')
    } finally {
      setSaving(false)
    }
  }

  async function removeClient() {
    if (!selected || !window.confirm(`¿Eliminar al cliente ${selected.nombre}?`)) return
    setError('')
    try {
      const response = await fetch(`/api/clientes/${selected.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await responseError(response))
      setSelected(null)
      await loadClients()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el cliente')
    }
  }

  const filteredClients = clients.filter((client) =>
    client.nombre.toLocaleLowerCase('es-AR').includes(query.trim().toLocaleLowerCase('es-AR')),
  )

  return (
    <main className="clients-layout">
      {error && <div className="alert" role="alert">{error}</div>}
      <section className="panel clients-list-panel">
        <div className="table-toolbar clients-toolbar">
          <div>
            <h2>Clientes</h2>
            <p className="muted">Buscá, consultá y administrá la información de tus clientes.</p>
          </div>
          <button className="button primary" type="button" onClick={startCreate}>
            Crear cliente
          </button>
        </div>
        <div className="clients-search">
          <label htmlFor="client-search">Buscar por nombre</label>
          <input
            id="client-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nombre del cliente"
          />
        </div>
        {loading ? (
          <div className="empty">Cargando clientes...</div>
        ) : filteredClients.length === 0 ? (
          <div className="empty">
            {query ? 'No hay clientes que coincidan con la búsqueda.' : 'Todavía no hay clientes registrados.'}
          </div>
        ) : (
          <div className="client-list">
            {filteredClients.map((client) => (
              <div className="client-list-entry" key={client.id}>
              <button
                className={selected?.id === client.id ? 'client-list-item active' : 'client-list-item'}
                type="button"
                onClick={() => void selectClient(client.id)}
              >
                <span className="client-list-copy">
                  <strong>{client.nombre}</strong>
                  <small>{client.cuit}</small>
                </span>
                {client.grupo_economico && <span className="role">Grupo económico</span>}
              </button>
              {selected?.id === client.id && (
                <ClientDetailsPanel
                  client={selected}
                  onEdit={startEdit}
                  onDelete={() => void removeClient()}
                />
              )}
              </div>
            ))}
          </div>
        )}
      </section>

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModalOpen(false)
          }}
        >
          <section className="job-modal client-modal" role="dialog" aria-modal="true" aria-labelledby="client-modal-title">
            <div className="modal-header">
              <div>
                <span className="eyebrow">Clientes</span>
                <h2 id="client-modal-title">{editingId ? 'Modificar cliente' : 'Crear cliente'}</h2>
              </div>
              <button className="modal-close" type="button" onClick={() => setModalOpen(false)} aria-label="Cerrar">×</button>
            </div>
            <form className="modal-form" onSubmit={saveClient}>
              <label>
                <span>Nombre <span className="required-marker" aria-hidden="true">*</span></span>
                <input
                  value={form.nombre}
                  onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                  maxLength={200}
                  required
                />
              </label>
              <label>
                <span>CUIT <span className="required-marker" aria-hidden="true">*</span></span>
                <input
                  value={form.cuit}
                  onChange={(event) => setForm({ ...form, cuit: formatCuit(event.target.value) })}
                  placeholder="XX-XXXXXXXX-X"
                  inputMode="numeric"
                  maxLength={13}
                  required
                />
              </label>
              <label>
                Posición fiscal
                <DropdownSelect
                  value={form.posicionFiscal}
                  onChange={(posicionFiscal) => setForm({ ...form, posicionFiscal })}
                  placeholder="Seleccionar"
                  options={[
                    { value: 'Monotributista', label: 'Monotributista' },
                    { value: 'Consumidor final', label: 'Consumidor final' },
                    { value: 'Responsable inscripto', label: 'Responsable inscripto' },
                    { value: 'Exento', label: 'Exento' },
                  ]}
                />
              </label>
              <label>
                Localidad
                <input
                  value={form.localidad}
                  onChange={(event) => setForm({ ...form, localidad: event.target.value })}
                  maxLength={120}
                />
              </label>
              <label>
                Dirección
                <input
                  value={form.direccion}
                  onChange={(event) => setForm({ ...form, direccion: event.target.value })}
                  maxLength={300}
                />
              </label>
              <label>
                <span>Teléfono{!editingId && <> <span className="required-marker" aria-hidden="true">*</span></>}</span>
                <input
                  value={form.telefono}
                  onChange={(event) => setForm({ ...form, telefono: event.target.value })}
                  maxLength={50}
                  required={!editingId}
                />
              </label>
              <label className="client-form-wide">
                Email
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  maxLength={254}
                />
              </label>
              <fieldset className="client-group-field client-form-wide">
                <legend>¿Pertenece a un grupo económico?</legend>
                <div className="client-toggle-buttons">
                  <button
                    className={form.grupoEconomico ? 'client-toggle active' : 'client-toggle'}
                    type="button"
                    aria-pressed={form.grupoEconomico}
                    onClick={() => setForm((current) => ({
                      ...current,
                      grupoEconomico: true,
                      asociados: current.asociados.length ? current.asociados : [{ ...EMPTY_ASSOCIATE }],
                    }))}
                  >
                    Sí
                  </button>
                  <button
                    className={!form.grupoEconomico ? 'client-toggle active' : 'client-toggle'}
                    type="button"
                    aria-pressed={!form.grupoEconomico}
                    onClick={() => setForm((current) => ({
                      ...current,
                      grupoEconomico: false,
                      asociados: [],
                    }))}
                  >
                    No
                  </button>
                </div>
              </fieldset>
              {form.grupoEconomico && (
                <section className="client-associates-form client-form-wide">
                  <div className="associate-form-heading">
                    <h3>Empresas asociadas</h3>
                    <button
                      className="button small"
                      type="button"
                      onClick={() => setForm((current) => ({
                        ...current,
                        asociados: [...current.asociados, { ...EMPTY_ASSOCIATE }],
                      }))}
                    >
                      + Agregar asociado
                    </button>
                  </div>
                  {form.asociados.map((associate, index) => (
                    <fieldset className="associate-form-card" key={index}>
                      <legend>Asociado {index + 1}</legend>
                      <div className="associate-form-grid">
                        <label>
                          <span>Nombre <span className="required-marker" aria-hidden="true">*</span></span>
                          <input
                            value={associate.nombre}
                            onChange={(event) => setAssociate(index, 'nombre', event.target.value)}
                            maxLength={200}
                            required
                          />
                        </label>
                        <label>
                          <span>CUIT <span className="required-marker" aria-hidden="true">*</span></span>
                          <input
                            value={associate.cuit}
                            onChange={(event) => setAssociate(index, 'cuit', event.target.value)}
                            placeholder="XX-XXXXXXXX-X"
                            inputMode="numeric"
                            maxLength={13}
                            required
                          />
                        </label>
                        <label>
                          Dirección
                          <input
                            value={associate.direccion}
                            onChange={(event) => setAssociate(index, 'direccion', event.target.value)}
                            maxLength={300}
                          />
                        </label>
                        <label>
                          Localidad
                          <input
                            value={associate.localidad}
                            onChange={(event) => setAssociate(index, 'localidad', event.target.value)}
                            maxLength={120}
                          />
                        </label>
                        <label>
                          <span>Teléfono <span className="required-marker" aria-hidden="true">*</span></span>
                          <input
                            value={associate.telefono}
                            onChange={(event) => setAssociate(index, 'telefono', event.target.value)}
                            maxLength={50}
                            required
                          />
                        </label>
                      </div>
                      {form.asociados.length > 1 && (
                        <button
                          className="button small danger"
                          type="button"
                          onClick={() => setForm((current) => ({
                            ...current,
                            asociados: current.asociados.filter((_, itemIndex) => itemIndex !== index),
                          }))}
                        >
                          Quitar asociado
                        </button>
                      )}
                    </fieldset>
                  ))}
                </section>
              )}
              {error && <div className="alert client-form-wide" role="alert">{error}</div>}
              <div className="form-actions client-form-wide">
                <button className="button secondary" type="button" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button className="button primary" type="submit" disabled={saving}>
                  {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Crear cliente'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}

function ClientDetailsPanel({
  client,
  onEdit,
  onDelete,
}: {
  client: Client
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <section className="panel client-details-panel">
      <div className="table-toolbar client-details-toolbar">
        <div>
          <span className="eyebrow">Ficha del cliente</span>
          <h2>{client.nombre}</h2>
        </div>
        <div className="client-detail-actions">
          <button className="button" type="button" onClick={onEdit}>Modificar</button>
          <button className="button danger" type="button" onClick={onDelete}>Eliminar</button>
        </div>
      </div>
      <dl className="client-details">
        <div><dt>CUIT</dt><dd>{client.cuit}</dd></div>
        <div><dt>Posición fiscal</dt><dd>{client.posicion_fiscal || '—'}</dd></div>
        <div><dt>Localidad</dt><dd>{client.localidad || '—'}</dd></div>
        <div><dt>Dirección</dt><dd>{client.direccion || '—'}</dd></div>
        <div><dt>Teléfono</dt><dd>{client.telefono || '—'}</dd></div>
        <div><dt>Email</dt><dd>{client.email || '—'}</dd></div>
        <div>
          <dt>Grupo económico</dt>
          <dd>{client.grupo_economico ? 'Sí' : 'No'}</dd>
        </div>
      </dl>
      {client.grupo_economico && (
        <section className="client-associates-details">
          <h3>Empresas asociadas</h3>
          {client.cliente_asociado.length === 0 ? (
            <p className="muted">No hay empresas asociadas registradas.</p>
          ) : (
            <div className="associate-list">
              {client.cliente_asociado.map((associate) => (
                <article className="associate-card" key={`${associate.cuit}-${associate.nombre}`}>
                  <strong>{associate.nombre}</strong>
                  <span>CUIT: {associate.cuit}</span>
                  <span>
                    {associate.direccion || '—'}
                    {associate.localidad ? `, ${associate.localidad}` : ''}
                  </span>
                  <span>Teléfono: {associate.telefono}</span>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </section>
  )
}
