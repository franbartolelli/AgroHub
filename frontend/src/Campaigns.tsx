import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'

type Campaign = {
  id: number
  anio_inicio: number
  nombre: string
  fecha_inicio: string
  fecha_fin: string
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

function periodLabel(campaign: Campaign) {
  const start = new Date(`${campaign.fecha_inicio.slice(0, 10)}T12:00:00`)
  const end = new Date(`${campaign.fecha_fin.slice(0, 10)}T12:00:00`)
  const format = (date: Date) => new Intl.DateTimeFormat('es-AR').format(date)
  return `${format(start)} al ${format(end)}`
}

async function fetchCampaigns(token: string): Promise<Campaign[]> {
  const response = await fetch('/api/campanias', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error(await responseError(response))
  return await response.json() as Campaign[]
}

export default function Campaigns({ token }: { token: string }) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Campaign | null>(null)
  const [year, setYear] = useState('')

  const loadCampaigns = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setCampaigns(await fetchCampaigns(token))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las campañas')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    let active = true
    async function loadInitialCampaigns() {
      try {
        const result = await fetchCampaigns(token)
        if (active) setCampaigns(result)
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'No se pudieron cargar las campañas')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadInitialCampaigns()
    return () => {
      active = false
    }
  }, [token])

  function openCreate() {
    setEditing(null)
    setYear('')
    setError('')
    setModalOpen(true)
  }

  function openEdit(campaign: Campaign) {
    setEditing(campaign)
    setYear(String(campaign.anio_inicio))
    setError('')
    setModalOpen(true)
  }

  async function saveCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const response = await fetch(
        editing ? `/api/campanias/${editing.id}` : '/api/campanias',
        {
          method: editing ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ anioInicio: Number(year) }),
        },
      )
      if (!response.ok) throw new Error(await responseError(response))
      setModalOpen(false)
      await loadCampaigns()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la campaña')
    } finally {
      setSaving(false)
    }
  }

  async function removeCampaign(campaign: Campaign) {
    if (!window.confirm(`¿Eliminar la campaña ${campaign.nombre}?`)) return
    setError('')
    try {
      const response = await fetch(`/api/campanias/${campaign.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await responseError(response))
      await loadCampaigns()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la campaña')
    }
  }

  return (
    <main className="campaigns-layout">
      {error && <div className="alert" role="alert">{error}</div>}
      <section className="panel campaigns-panel">
        <div className="table-toolbar campaigns-toolbar">
          <div>
            <h2>Campañas</h2>
            <p className="muted">Temporadas de trabajo del 1 de mayo al 30 de abril.</p>
          </div>
          <button className="button primary" type="button" onClick={openCreate}>
            Crear campaña
          </button>
        </div>
        {loading ? (
          <div className="empty">Cargando campañas...</div>
        ) : campaigns.length === 0 ? (
          <div className="empty">Todavía no hay campañas registradas.</div>
        ) : (
          <div className="campaign-list">
            {campaigns.map((campaign) => (
              <article className="campaign-item" key={campaign.id}>
                <div>
                  <strong>Campaña {campaign.nombre}</strong>
                  <span>{periodLabel(campaign)}</span>
                </div>
                <div className="campaign-actions">
                  <button className="button small" type="button" onClick={() => openEdit(campaign)}>
                    Modificar
                  </button>
                  <button className="button small danger" type="button" onClick={() => void removeCampaign(campaign)}>
                    Eliminar
                  </button>
                </div>
              </article>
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
          <section className="job-modal campaign-modal" role="dialog" aria-modal="true" aria-labelledby="campaign-modal-title">
            <div className="modal-header">
              <div>
                <span className="eyebrow">Campañas</span>
                <h2 id="campaign-modal-title">{editing ? 'Modificar campaña' : 'Crear campaña'}</h2>
              </div>
              <button className="modal-close" type="button" onClick={() => setModalOpen(false)} aria-label="Cerrar">×</button>
            </div>
            <form className="campaign-form" onSubmit={(event) => void saveCampaign(event)}>
              <label>
                Año de inicio
                <input
                  type="number"
                  min="2000"
                  max="9998"
                  step="1"
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                  placeholder="2025"
                  required
                />
              </label>
              <p className="campaign-period-preview">
                {year && Number.isInteger(Number(year)) && Number(year) >= 2000 && Number(year) <= 9998
                  ? `Período: 1 de mayo de ${year} al 30 de abril de ${Number(year) + 1} (${String(year).slice(-2)}/${String(Number(year) + 1).slice(-2)})`
                  : 'La campaña abarca del 1 de mayo al 30 de abril del año siguiente.'}
              </p>
              {error && <div className="alert" role="alert">{error}</div>}
              <div className="form-actions">
                <button className="button secondary" type="button" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button className="button primary" type="submit" disabled={saving}>
                  {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Crear campaña'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}
