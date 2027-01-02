import { useState } from 'react'
import HojaInferior from '../luniteca/HojaInferior'
import { colorDe } from './colores'

// La nota de un subrayado. `capa.abierta` es el subrayado, o lo elegido que aún no lo es.
export default function HojaNota({ capa, onGuardar }) {
  // Mientras baja sigue puesta la de antes.
  const [x, setX] = useState(null), [antes, setAntes] = useState(null), [texto, setTexto] = useState('')
  const ahora = capa.abierta || null
  if (ahora !== antes) { setAntes(ahora); if (ahora) { setX(ahora); setTexto(ahora.note || '') } }
  const guardar = () => { capa.cerrar(); if (texto.trim() !== (x.note || '')) onGuardar(x, texto.trim()) }
  return (
    <HojaInferior abierta={!!ahora} titulo="Nota" onCerrar={capa.cerrar}>
      {x && <>
        <p className="line-clamp-3 whitespace-pre-line border-l-[3px] pl-3 text-[15px] leading-relaxed text-ink-dim" style={{ borderColor: colorDe(x).punto }}>{x.texto}</p>
        <textarea
          data-foco={x.note ? undefined : ''} value={texto} onChange={ev => setTexto(ev.target.value)} rows={4} maxLength={5000} aria-label="Tu nota" placeholder="Lo que te ha hecho pensar"
          className="mt-4 block w-full resize-none rounded-xl2 bg-surface px-[17px] py-3.5 text-base leading-relaxed outline-none placeholder:text-ink-mute"
        />
        <button data-pulsa="0.98" onClick={guardar} className="mb-1 mt-3 h-14 w-full rounded-xl2 bg-accent text-[17px] font-bold text-on-accent">Guardar</button>
      </>}
    </HojaInferior>
  )
}
