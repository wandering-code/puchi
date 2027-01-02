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

// Lo subrayado, por libro. Lo cambia el lector y lo enseña también la ficha.
const NADA = []
let subrayados = {}, suyos = null
const miran = new Set()
const mirar = f => { miran.add(f); return () => miran.delete(f) }
export const ponerSubrayados = (libroId, lista) => { subrayados = { ...subrayados, [libroId]: lista }; miran.forEach(f => f()) }
export function usarSubrayados(libroId, pedirlos = false) {
  const { player } = useAuth(), quien = player?.id
  const todos = useSyncExternalStore(mirar, () => subrayados)
  useEffect(() => {
    if (!quien || !pedirlos) return
    if (suyos !== quien) { suyos = quien; subrayados = {} }
    api(`/epubs/book/${libroId}/highlights`).then(l => { if (suyos === quien) ponerSubrayados(libroId, l) }).catch(() => {})
  }, [quien, libroId, pedirlos])
  return (suyos === quien && todos[libroId]) || NADA
}
export async function subrayar(libroId, body) {
  ponerSubrayados(libroId, await api(`/epubs/book/${libroId}/highlights`, { method: 'POST', body }))
}
export async function cambiarSubrayado(libroId, id, cambio) {
  const antes = subrayados[libroId] || NADA
  ponerSubrayados(libroId, antes.map(x => (x.id === id ? { ...x, ...cambio } : x)))
  try { await api(`/epubs/highlights/${id}`, { method: 'PATCH', body: cambio }) } catch (e) { ponerSubrayados(libroId, antes); throw e }
}
export async function quitarSubrayado(libroId, id) {
  const antes = subrayados[libroId] || NADA
  ponerSubrayados(libroId, antes.filter(x => x.id !== id))
  try { await api(`/epubs/highlights/${id}`, { method: 'DELETE' }) } catch (e) { ponerSubrayados(libroId, antes); throw e }
}
