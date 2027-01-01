import { useEffect, useSyncExternalStore } from 'react'
import { api } from '../../platform/api'
import { trasArranque } from '../../platform/arranque'
import { useAuth } from '../../platform/auth'

// Los EPUB que has subido tú, por libro. Nadie más los ve: el servidor solo
// enseña los de quien pregunta.
const VACIO = {}
let mios = VACIO, de = null, pedidos = null
const oyentes = new Set()
const poner = x => { mios = x; oyentes.forEach(f => f()) }
const suscribir = f => { oyentes.add(f); return () => oyentes.delete(f) }

function pedir(quien) {
  if (de !== quien) { de = quien; pedidos = null; poner(VACIO) }
  return (pedidos ||= api('/epubs')
    .then(l => { if (de === quien) poner(Object.fromEntries(l.map(e => [e.book_id, e]))) })
    .catch(() => { pedidos = null }))
}

export function usarMiEpub(libroId) {
  const { player } = useAuth()
  const todos = useSyncExternalStore(suscribir, () => mios)
  useEffect(() => { if (player?.id) trasArranque(() => pedir(player.id)) }, [player?.id])
  return (player?.id === de && todos[libroId]) || null
}

const cambiar = (id, e) => { const x = { ...mios }; if (e) x[id] = e; else delete x[id]; poner(x) }

export async function subirEpub(libroId, archivo) {
  const body = new FormData()
  body.append('epub_file', archivo)
  cambiar(libroId, await api(`/epubs/book/${libroId}`, { method: 'POST', body }))
}
export async function usarElDelAudiolibro(libroId) {
  cambiar(libroId, await api(`/epubs/book/${libroId}/from-audiobook`, { method: 'POST' }))
}
export async function quitarEpub(libroId) {
  await api(`/epubs/book/${libroId}`, { method: 'DELETE' })
  cambiar(libroId, null)
}
export const apuntarFrac = (libroId, frac) => { if (mios[libroId]) cambiar(libroId, { ...mios[libroId], frac }) }
