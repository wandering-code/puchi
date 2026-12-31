import { useEffect, useRef, useState } from 'react'
import { api } from '../../platform/api'
import { IconArrowLeft } from '../../ui/icons'
import { STATUS_LABEL } from './shelf'
import { useDeshacerAlta } from './deshacerAlta'

// Apuntar un libro a mano, una pregunta cada vez y con el libro formándose al
// lado. El campo es siempre el mismo y no pierde el foco entre pasos: así el
// teclado no baja y vuelve a subir. Quien quiera poner más (portada, género,
// fechas…) pasa al formulario entero con lo que lleve escrito.
const PASOS = [
  { clave: 'title', pregunta: '¿Cómo se titula?', ayuda: 'Título' },
  { clave: 'author', pregunta: '¿Quién lo ha escrito?', ayuda: 'Autor', opcional: true },
  { clave: 'num_pages', pregunta: '¿Cuántas páginas tiene?', ayuda: 'Páginas', numero: true, opcional: true },
]
const DONDE = ['want_to_read', 'reading', 'read']
const COLORES = ['#8f2433', '#2c4f6b', '#4b3b78', '#1f5a4c']

export default function AltaPorPasos({ titulo, alClub, onAnadido, onHecho, onAtras, onCompleto, cerrar }) {
  const [datos, setDatos] = useState({ title: titulo || '', author: '', num_pages: '', status: 'want_to_read' })
  const [i, setI] = useState(0)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)
  const [color] = useState(() => COLORES[Math.floor(Math.random() * COLORES.length)])
  const avisarAlta = useDeshacerAlta()
  // La palabra más larga manda: que quepa entera en la portada, sin partirse.
  const larga = Math.max(...(datos.title || 'Título').split(/\s+/).map(p => p.length))
  const letra = Math.max(8, Math.min(14, 96 / larga))
  const mueve = useRef(null)
  const sentido = useRef(0)
  // En el club no hay estado que elegir: se propone y ya.
  const pasos = alClub ? PASOS.length : PASOS.length + 1
  const paso = PASOS[i]
  const ultimo = i === pasos - 1
  const valor = paso ? datos[paso.clave] : ''

  useEffect(() => {
    if (!sentido.current) return
    for (const e of mueve.current.querySelectorAll('[data-paso]')) {
      e.animate([{ opacity: 0, transform: `translateX(${sentido.current * 44}px)` }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22,1,.3,1)' })
    }
  }, [i])

  function ir(a) {
    sentido.current = Math.sign(a - i)
    if (!PASOS[a]) document.activeElement?.blur?.()
    setError(null)
    setI(a)
  }

  async function seguir() {
    if (guardando || (paso && !paso.opcional && !valor.trim())) return
    if (!ultimo) return ir(i + 1)
    setGuardando(true); setError(null)
    const libro = { title: datos.title.trim(), author: datos.author.trim() || null, num_pages: datos.num_pages ? Number(datos.num_pages) : null }
    try {
      const entrada = alClub
        ? await api('/shelf/club', { method: 'POST', body: libro })
        : await api('/shelf/personal', { method: 'POST', body: { ...libro, status: datos.status, origin: 'search' } })
      onAnadido(entrada)
      if (!alClub) avisarAlta(entrada)
      onHecho()
    } catch (err) {
      setError(err?.status === 409 ? (alClub ? 'Ese libro ya está en el club' : 'Ese libro ya está en tu estantería') : (err?.message || 'No se ha podido añadir'))
      setGuardando(false)
    }
  }

  return (
    <div ref={mueve} className="mx-auto flex w-full max-w-md flex-col px-5 pb-kb">
      <div className="flex items-center gap-4 py-2">
        <button onClick={() => (i ? ir(i - 1) : onAtras())} aria-label="Atrás" data-pulsa="0.9" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface"><IconArrowLeft className="h-5 w-5" /></button>
        <div className="flex flex-1 gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={pasos} aria-valuenow={i + 1}>
          {Array.from({ length: pasos }).map((_, n) => (
            <span key={n} className="relative h-[5px] flex-1 overflow-hidden rounded-full bg-surface-2">
              <i className="absolute inset-0 rounded-full bg-accent transition-transform duration-[420ms] ease-out-soft" style={{ transform: n <= i ? 'none' : 'translateX(-101%)' }} />
            </span>
          ))}
        </div>
        {cerrar}
      </div>

      <div className="mt-3 flex items-center gap-5">
        <div className="flex h-[123px] w-[82px] shrink-0 flex-col justify-between overflow-hidden rounded-tapa py-[11px] pl-3.5 pr-2 text-white shadow-[inset_6px_0_0_#0002,0_14px_24px_-12px_#0009]" style={{ background: color }} aria-hidden>
          <b className="line-clamp-5 font-display font-bold leading-[1.08] [overflow-wrap:anywhere]" style={{ fontSize: letra }}>{datos.title || 'Título'}</b>
          <small className="truncate text-[10px] opacity-85">{datos.author || 'Autor'}</small>
        </div>
        <h2 data-paso className="flex-1 font-display text-[1.875rem] font-bold leading-[1.05] tracking-[-0.02em] text-balance">{paso ? paso.pregunta : '¿Dónde lo pongo?'}</h2>
      </div>

      <label data-paso className={`mandos-campo mt-5 !h-[62px] !flex-none !pr-[17px] ${paso ? '' : '!hidden'}`}>
        <input
          id="alta-paso"
          value={valor}
          onChange={e => { if (paso) setDatos(d => ({ ...d, [paso.clave]: paso.numero ? e.target.value.replace(/\D/g, '').slice(0, 5) : e.target.value })) }}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); seguir() } }}
          placeholder={paso?.ayuda}
          aria-label={paso?.pregunta}
          inputMode={paso?.numero ? 'numeric' : 'text'}
          enterKeyHint={ultimo ? 'done' : 'next'}
          autoComplete="off"
          className="h-full w-full min-w-0 bg-transparent text-center text-xl text-ink outline-none placeholder:text-ink-mute"
        />
      </label>
      {!paso && (
        <div data-paso role="radiogroup" aria-label="Dónde lo pongo" className="mt-5 grid gap-2.5">
          {DONDE.map(id => (
            <button key={id} role="radio" aria-checked={datos.status === id} data-pulsa="0.98" onClick={() => setDatos(d => ({ ...d, status: id }))} className={`h-[58px] rounded-xl2 text-[17px] font-semibold ${datos.status === id ? 'bg-accent text-on-accent' : 'bg-surface text-ink'}`}>
              {STATUS_LABEL[id]}
            </button>
          ))}
        </div>
      )}

      {error && <p className="mt-3 text-center text-[15px] text-danger">{error}</p>}

      <button
        // Sin esto el campo perdería el foco y el teclado bajaría y subiría.
        onPointerDown={e => e.preventDefault()}
        onClick={seguir}
        disabled={guardando || (paso && !paso.opcional && !valor.trim())}
        data-pulsa="0.97"
        className="mt-3 h-14 w-full rounded-xl2 bg-accent text-[17px] font-bold text-on-accent transition-opacity disabled:opacity-40"
      >
        {ultimo ? (guardando ? 'Añadiendo…' : alClub ? 'Proponer al club' : 'Añadir a la Luniteca') : paso?.opcional && !valor.trim() ? 'No lo sé' : 'Siguiente'}
      </button>
      <button onClick={() => onCompleto(datos)} className="mt-2 h-12 w-full text-[15px] font-semibold text-ink-dim">
        Poner la portada, el género y más datos
      </button>
    </div>
  )
}
