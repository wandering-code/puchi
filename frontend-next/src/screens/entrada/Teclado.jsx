import { useEffect, useRef } from 'react'

// El PIN se escribe con teclado propio y no con el del iPhone: el suyo sube
// tarde, tapa media pantalla y trae encima la barra de contraseñas. Este forma
// parte de la pantalla, así que no se mueve nada. En el ordenador valen además
// las teclas de siempre.
const MAXIMO = 8
const MINIMO = 4

export default function Teclado({ valor, onCambiar, onSeguir, textoSeguir, ocupado = false }) {
  const listo = valor.length >= MINIMO && !ocupado
  const ahora = useRef(null)
  ahora.current = {
    poner: n => { if (!ocupado && valor.length < MAXIMO) onCambiar(valor + n) },
    borrar: () => { if (!ocupado) onCambiar(valor.slice(0, -1)) },
    seguir: () => { if (listo) onSeguir() },
  }

  useEffect(() => {
    const alPulsar = ev => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.target.matches?.('input, textarea')) return
      if (/^\d$/.test(ev.key)) ahora.current.poner(ev.key)
      else if (ev.key === 'Backspace') ahora.current.borrar()
      // Con un botón enfocado, Intro es pulsar ese botón.
      else if (ev.key === 'Enter' && !ev.target.closest?.('button')) ahora.current.seguir()
      else return
      ev.preventDefault()
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [])

  // Al posar el dedo y no al levantarlo: escribiendo deprisa se solapan, y el
  // clic del primero se perdía. El clic queda para el teclado y VoiceOver.
  const tecla = hacer => ({
    type: 'button',
    onPointerDown: ev => { if (ev.button === 0) { ev.currentTarget.dataset.dedo = ''; hacer() } },
    onClick: ev => { if ('dedo' in ev.currentTarget.dataset) delete ev.currentTarget.dataset.dedo; else hacer() },
    onPointerCancel: ev => { delete ev.currentTarget.dataset.dedo },
    onPointerLeave: ev => { if (ev.pointerType === 'mouse') delete ev.currentTarget.dataset.dedo },
  })

  return (
    <>
      <div className="teclado" role="group" aria-label="Números">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
          <button key={n} data-pulsa="0.92" className="tecla" {...tecla(() => ahora.current.poner(String(n)))}>{n}</button>
        ))}
        <span />
        <button data-pulsa="0.92" className="tecla" {...tecla(() => ahora.current.poner('0'))}>0</button>
        <button data-pulsa="0.92" className="tecla tecla-borrar" aria-label="Borrar" disabled={!valor} {...tecla(() => ahora.current.borrar())}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z" /><path d="m11.5 9.5 5 5m0-5-5 5" /></svg>
        </button>
      </div>
      <button type="button" data-pulsa="0.97" className="entrada-seguir" disabled={!listo} onClick={() => ahora.current.seguir()}>{textoSeguir}</button>
    </>
  )
}

// Un hueco por número: los cuatro que lleva como poco y los que se vayan sumando.
export function Puntos({ cuantos, refNodo }) {
  return (
    <div ref={refNodo} className="puntos" role="status" aria-label={`${cuantos} ${cuantos === 1 ? 'número' : 'números'}`}>
      {Array.from({ length: MAXIMO }, (_, n) => <i key={n} data-esta={n < Math.max(MINIMO, cuantos) || undefined} data-puesto={n < cuantos || undefined} />)}
    </div>
  )
}
