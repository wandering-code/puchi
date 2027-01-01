import { useEffect, useState } from 'react'
import { trasArranque } from '../../platform/arranque'
import { useAuth } from '../../platform/auth'
import { usarPreferencia } from '../../platform/preferencias'
import { totalPages } from '../luniteca/shelf'
import { pedirJugadores } from '../top5/datos'
import { marcaDe } from './catalogo'

// El marcapáginas de cada uno va en la cuenta (customization.next.marcapaginas), y
// el de los demás llega con /players, como el top 5.
export const usarMiMarcapaginas = () => usarPreferencia('marcapaginas', null)

export function usarMarcapaginas(idQuien) {
  const { player } = useAuth()
  const [mio] = usarMiMarcapaginas()
  const esOtro = idQuien != null && idQuien !== player?.id
  const [suyo, setSuyo] = useState(null)
  useEffect(() => {
    setSuyo(null)
    if (!esOtro) return
    let vale = true
    trasArranque(() => pedirJugadores().then(l => { if (vale) setSuyo(l.find(j => j.id === idQuien)?.customization?.next?.marcapaginas || null) }))
    return () => { vale = false }
  }, [esOtro, idQuien])
  return marcaDe(esOtro ? suyo : mio)
}

// Solo en lo que se está leyendo, también si está en pausa: ahí es donde se dejó.
export const seEstaLeyendo = entry => entry.status === 'reading' || entry.status === 'rereading'
// De 0 (la primera página) a 1.
export function porDonde(entry) {
  const total = totalPages(entry)
  return Math.max(0, Math.min(1, total && entry.current_page != null ? entry.current_page / total : entry.progress || 0))
}
