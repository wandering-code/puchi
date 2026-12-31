import { useEffect, useRef } from 'react'
import { IconPlus } from '../ui/icons'
import { CARAS, COLORES, recortarCuadrada } from './caras'

// La cara y el color de una cuenta: al crearla (Registro) y al cambiarla
// (ajustes/TuPerfil). `cara` puede ser null si lo puesto no es de la galería.
export default function ElegirCara({ color, setColor, cara, setCara, foto, setFoto, onError }) {
  const fichero = useRef(null)

  // La previsualización es un object URL: hay que soltarlo al cambiarla o al
  // salir, o se queda la foto entera retenida en memoria.
  useEffect(() => () => { if (foto?.url) URL.revokeObjectURL(foto.url) }, [foto])

  async function elegirFoto(ev) {
    const f = ev.target.files?.[0]
    ev.target.value = ''   // permite volver a elegir la MISMA foto
    if (!f) return
    onError('')
    try {
      const blob = await recortarCuadrada(f)
      setFoto(previa => {
        if (previa?.url) URL.revokeObjectURL(previa.url)
        return { blob, url: URL.createObjectURL(blob) }
      })
    } catch {
      onError('No se ha podido leer esa imagen')
    }
  }

  return (
    <>
      {/* La cara, lo primero: es lo que se elige con gusto, y engancha más que
          empezar por un campo de texto. */}
      <p className="mb-2 px-1 text-[13px] text-ink-dim">Tu cara</p>
      <div className="mb-5 grid grid-cols-5 gap-2">
        {CARAS.map(c => {
          const puesta = !foto && cara?.id === c.id
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => { setFoto(null); setCara(c) }}
              aria-label={c.label}
              aria-pressed={puesta}
              className={`relative aspect-square overflow-hidden rounded-xl2 border-2 transition-colors ${
                puesta ? 'border-accent' : 'border-line'
              }`}
              style={{ background: puesta ? color : 'var(--color-surface)' }}
            >
              <img src={c.ver} alt="" className="h-full w-full object-cover" />
            </button>
          )
        })}

      </div>

      {/* Tu foto, en su propia fila y no como una celda más de la rejilla: diez
          caras llenan dos filas justas, y la celda once se quedaba sola en una
          tercera media vacía. Así además se puede decir con palabras lo que es. */}
      <button
        type="button"
        onClick={() => fichero.current?.click()}
        aria-label="Usar una foto tuya"
        aria-pressed={!!foto}
        className={`mb-5 flex w-full items-center gap-3 rounded-xl2 border-2 px-3 py-2.5 text-left transition-colors ${
          foto ? 'border-accent bg-accent-soft' : 'border-dashed border-line'
        }`}
      >
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full ${foto ? '' : 'bg-surface-2 text-ink-mute'}`}>
          {foto
            ? <img src={foto.url} alt="" className="h-full w-full object-cover" />
            : <IconPlus className="h-5 w-5" />}
        </span>
        <span className={`text-sm ${foto ? 'font-semibold text-accent' : 'text-ink-dim'}`}>
          {foto ? 'Usando una foto tuya · toca para cambiarla' : 'O usa una foto tuya'}
        </span>
      </button>
      <input ref={fichero} type="file" accept="image/*" onChange={elegirFoto} className="hidden" />

      <p className="mb-2 px-1 text-[13px] text-ink-dim">Tu color</p>
      <div className="mb-5 flex flex-wrap gap-2">
        {(COLORES.includes(color) ? COLORES : [color, ...COLORES]).map(c => (
          <button
            key={c}
            type="button"
            onClick={() => setColor(c)}
            aria-label={`Color ${c}`}
            aria-pressed={color === c}
            className={`h-9 w-9 rounded-full border-2 transition-transform ${
              color === c ? 'scale-110 border-ink' : 'border-transparent'
            }`}
            style={{ background: c }}
          />
        ))}
      </div>
    </>
  )
}
