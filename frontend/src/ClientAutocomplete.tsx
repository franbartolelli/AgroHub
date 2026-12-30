import { useId, useMemo } from 'react'

type ClientOption = { id: number; nombre: string }

function normalize(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .trim()
}

function editDistance(left: string, right: string) {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = row[0]
    row[0] = i
    for (let j = 1; j <= right.length; j += 1) {
      const above = row[j]
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        diagonal + (left[i - 1] === right[j - 1] ? 0 : 1),
      )
      diagonal = above
    }
  }
  return row[right.length]
}

function similarity(query: string, name: string) {
  if (name.startsWith(query)) return 2 + query.length / name.length
  if (name.includes(query)) return 1 + query.length / name.length
  const distance = editDistance(query, name)
  return 1 - distance / Math.max(query.length, name.length)
}

export default function ClientAutocomplete({
  clients,
  value,
  onChange,
  maxLength = 200,
}: {
  clients: ClientOption[]
  value: string
  onChange: (value: string) => void
  maxLength?: number
}) {
  const listId = useId()
  const suggestions = useMemo(() => {
    const query = normalize(value)
    if (query.length < 2) return []

    return clients
      .map((client) => ({ client, score: similarity(query, normalize(client.nombre)) }))
      .filter(({ score, client }) => score >= 0.4 && normalize(client.nombre) !== query)
      .sort((left, right) => right.score - left.score || left.client.nombre.localeCompare(right.client.nombre))
      .slice(0, 6)
  }, [clients, value])

  return (
    <div className="client-autocomplete">
      <label>
        <span>Cliente <span className="required-marker" aria-hidden="true">*</span></span>
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={maxLength}
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={suggestions.length > 0}
          aria-controls={listId}
          required
        />
      </label>
      {suggestions.length > 0 && (
        <div className="client-autocomplete-menu" id={listId} role="listbox">
          {suggestions.map(({ client }, index) => (
            <button
              className="client-autocomplete-option"
              type="button"
              role="option"
              aria-selected="false"
              key={client.id}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onChange(client.nombre)}
            >
              {index === 0 && <span>Mejor coincidencia</span>}
              <strong>{client.nombre}</strong>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
