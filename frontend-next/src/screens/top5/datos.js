import { useEffect, useMemo, useState } from 'react'
import { api } from '../../platform/api'
import { trasArranque } from '../../platform/arranque'
import { useAuth } from '../../platform/auth'
import { usarPreferencia } from '../../platform/preferencias'
import { totalPages } from '../luniteca/shelf'

// El top 5 de cada uno: sus libros favoritos, en orden. Va en la cuenta
// (customization.next.top5), que de los demás ya llega con /players, así que no
// necesita nada nuevo en el servidor.
//
//   top5: [{ libro: id del libro, frase, tapa: 'dura' | 'blanda' | nada }]
//   contraportadas: { [id del libro]: url de la foto }
export const CUANTOS = 5
const NADA = []
const VACIO = {}

export const usarMiTop = () => usarPreferencia('top5', NADA)
export const usarMisContraportadas = () => usarPreferencia('contraportadas', VACIO)

// Los elegidos que siguen en su estantería, con su registro.
export function librosDelTop(top, shelf) {
  if (!shelf || !Array.isArray(top)) return NADA
  return top.map(x => ({ ...x, entry: shelf.find(e => e.book?.id === x.libro) })).filter(x => x.entry).slice(0, CUANTOS)
}

// La foto de una contraportada vale para quien tenga ese libro: manda la de la
// persona a la que se mira y, si no tiene, la de cualquiera.
let jugadores = null
export function pedirJugadores(deNuevo = false) {
  if (deNuevo) jugadores = null
  return (jugadores ||= api('/players').catch(() => { jugadores = null; return [] }))
}
export function usarContraportadas(idQuien) {
  const { player } = useAuth()
  const [mias] = usarMisContraportadas()
  const [todas, setTodas] = useState(VACIO)
  useEffect(() => {
    let vale = true
    trasArranque(() => pedirJugadores().then(l => { if (vale) setTodas(Object.fromEntries(l.map(j => [j.id, j.customization?.next?.contraportadas || VACIO]))) }))
    return () => { vale = false }
  }, [])
  return useMemo(() => {
    const deEl = player?.id === idQuien ? mias : todas[idQuien]
    return Object.assign({}, ...Object.values(todas), mias, deEl)
  }, [todas, mias, idQuien, player?.id])
}

// Cómo es el libro de verdad, en milímetros: el alto es el de su ficha
// (Tamaño) y el grosor sale de las páginas. La tapa, la que se haya dicho en el
// top; si no, dura cuando mide como una tapa dura o cuando es un tocho del que no
// se sabe el tamaño.
export const esTapaDura = (entry, tapa) => {
  const mm = entry.book.height_mm
  return tapa ? tapa === 'dura' : mm ? mm >= 230 : (totalPages(entry) || 0) >= 500
}
export function medidasReales(entry, tapa) {
  const dura = esTapaDura(entry, tapa)
  const alto = entry.book.height_mm || (dura ? 235 : 212)
  const grosor = Math.min(72, Math.max(9, (totalPages(entry) || 300) * .062 + (dura ? 6 : 1)))
  return { dura, alto, grosor }
}

// Las barras del código, del ISBN de verdad (EAN-13), en un solo trazado.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const PARIDAD = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
export function codigoDeBarras(isbn) {
  let n = (isbn || '').replace(/[^\dXx]/g, '')
  if (n.length === 10) n = '978' + n.slice(0, 9)
  if (n.length !== 12 && n.length !== 13) return null
  n = n.slice(0, 12)
  if (!/^\d{12}$/.test(n)) return null
  n += (10 - [...n].reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10) % 10
  const alReves = s => [...s].reverse().join(''), negado = s => s.replace(/./g, b => 1 - b)
  const izq = [...n.slice(1, 7)].map((d, i) => (PARIDAD[n[0]][i] === 'L' ? L[d] : alReves(negado(L[d])))).join('')
  const der = n.slice(7).replace(/./g, d => negado(L[d]))
  const trazo = [...`101${izq}01010${der}101`].map((b, i) => (b === '1' ? `M${i} 0h1.05v46h-1.05z` : '')).join('')
  return { numero: n, trazo }
}
