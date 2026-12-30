import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'

type Crop = {
  id: number
  nombre: string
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

async function fetchCrops(token: string): Promise<Crop[]> {
  const response = await fetch('/api/cultivos', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error(await responseError(response))
  return await response.json() as Crop[]
}

export default function Crops({ token }: { token: string }) {
  const [crops, setCrops] = useState<Crop[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Crop | null>(null)
  const [name, setName] = useState('')

  const loadCrops = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setCrops(await fetchCrops(token))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los cultivos')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    let active = true
    async function loadInitialCrops() {
      try {
        const result = await fetchCrops(token)
        if (active) setCrops(result)
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'No se pudieron cargar los cultivos')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadInitialCrops()
    return () => {
      active = false
    }
  }, [token])

  function openCreate() {
    setEditing(null)
    setName('')
    setError('')
    setModalOpen(true)
  }

  function openEdit(crop: Crop) {
    setEditing(crop)
    setName(crop.nombre)
    setError('')
    setModalOpen(true)
  }

  async function saveCrop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const response = await fetch(
        editing ? `/api/cultivos/${editing.id}` : '/api/cultivos',
        {
          method: editing ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ nombre: name }),
        },
      )
      if (!response.ok) throw new Error(await responseError(response))
      setModalOpen(false)
      await loadCrops()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cultivo')
    } finally {
      setSaving(false)
    }
  }

  async function removeCrop(crop: Crop) {
    if (!window.confirm(`¿Eliminar el cultivo ${crop.nombre}?`)) return
    setError('')
    try {
      const response = await fetch(`/api/cultivos/${crop.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error(await responseError(response))
      await loadCrops()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el cultivo')
    }
  }

  return (
    <main className="crops-layout">
      {error && <div className="alert" role="alert">{error}</div>}
      <section className="panel crops-panel">
        <div className="table-toolbar crops-toolbar">
          <div>
            <h2>Cultivos</h2>
            <p className="muted">Catálogo usado en trabajos y órdenes.</p>
          </div>
          <button className="button primary" type="button" onClick={openCreate}>
            Crear cultivo
          </button>
        </div>
        {loading ? (
          <div className="empty">Cargando cultivos...</div>
        ) : crops.length === 0 ? (
          <div className="empty">No hay cultivos registrados.</div>
        ) : (
          <div className="crop-list">
            {crops.map((crop) => (
              <article className="crop-item" key={crop.id}>
                <strong>{crop.nombre}</strong>
                <div className="crop-actions">
                  <button className="button small" type="button" onClick={() => openEdit(crop)}>
                    Modificar
                  </button>
                  <button className="button small danger" type="button" onClick={() => void removeCrop(crop)}>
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
          <section className="job-modal crop-modal" role="dialog" aria-modal="true" aria-labelledby="crop-modal-title">
            <div className="modal-header">
              <div>
                <span className="eyebrow">Cultivos</span>
                <h2 id="crop-modal-title">{editing ? 'Modificar cultivo' : 'Crear cultivo'}</h2>
              </div>
              <button className="modal-close" type="button" onClick={() => setModalOpen(false)} aria-label="Cerrar">×</button>
            </div>
            <form className="crop-form" onSubmit={(event) => void saveCrop(event)}>
              <label>
                Nombre del cultivo
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={100}
                  required
                />
              </label>
              {error && <div className="alert" role="alert">{error}</div>}
              <div className="form-actions">
                <button className="button secondary" type="button" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button className="button primary" type="submit" disabled={saving}>
                  {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Crear cultivo'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}
