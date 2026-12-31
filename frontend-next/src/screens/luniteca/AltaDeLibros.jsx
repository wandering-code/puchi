import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { api } from '../../platform/api'
import { useAuth } from '../../platform/auth'
import { recordado } from '../../platform/memoria'
import AnadirLibro from './AnadirLibro'

// Añadir un libro desde el + de la barra, se esté donde se esté. La Luniteca se
// entera por un evento, si es la pantalla que hay puesta: el libro nuevo
// aparece al momento. Sin entrada (`null`) es que han entrado muchos de golpe.
const ALTA = 'puchi:alta'
const avisar = entrada => window.dispatchEvent(new CustomEvent(ALTA, { detail: entrada }))

export function usarAltas(alAnadir) {
  useEffect(() => {
    const oir = ev => alAnadir(ev.detail)
    window.addEventListener(ALTA, oir)
    return () => window.removeEventListener(ALTA, oir)
  }, [alAnadir])
}

export default function AltaDeLibros({ abierta, onCerrar }) {
  const { player } = useAuth()
  // La estantería hace falta para avisar de lo que ya tienes y para ofrecer tus
  // géneros. Si ya se ha visto en esta sesión, sale de la memoria.
  const [estanteria, setEstanteria] = useState([])
  useEffect(() => {
    if (!abierta) return
    let vigente = true
    const vista = recordado(`luniteca:${player.id}`)
    if (vista) setEstanteria(vista)
    api(`/shelf/personal?player_id=${player.id}`).then(l => { if (vigente && Array.isArray(l)) setEstanteria(l) }).catch(() => {})
    return () => { vigente = false }
  }, [abierta, player.id])
  const anadido = useCallback(entrada => {
    setEstanteria(l => [...l, entrada])
    avisar(entrada)
  }, [])

  return (
    <AnimatePresence>
      {abierta && <AnadirLibro onCerrar={onCerrar} onAnadido={anadido} onImportado={() => avisar(null)} estanteria={estanteria} />}
    </AnimatePresence>
  )
}
