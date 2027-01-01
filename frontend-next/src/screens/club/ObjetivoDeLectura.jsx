import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import HojaInferior, { useHoja } from '../luniteca/HojaInferior'
import { IconPencil } from '../../ui/icons'
import { diaDeSesion } from './clubShelf'
import { SALIDA } from '../../ui/curvas'

// Hasta qué página hay que llevar leído para la próxima quedada.
//
// Es el dato que más se consulta de un club mientras hay un libro en marcha
// —"¿por dónde íbamos?"—, así que va a la vista en los dos sitios donde se mira
// el libro que se está leyendo: la tarjeta de la estantería del club y su
// ficha. Lo pone el admin (el backend solo se lo deja a él) y lo lee todo el
// mundo.
//
// **El número vive en el libro** (`club_shelf.next_page`), no colgado de una
// sesión. Se intentó lo segundo y no vale: al estrenar un libro todavía no hay
// ninguna quedada a la que engancharlo, y el objetivo hace falta desde el
// primer día — "empezamos este, para la primera sesión hasta la 120".
//
// Lo que sí guarda cada sesión es SU objetivo (`sessions.next_page`): el
// registro de lo que se acordó aquel día. No son dos verdades distintas —
// guardar una sesión con página escribe las dos, porque cerrar una quedada es
// justo el momento en que se decide (ver `_apuntar_objetivo` en el backend).
//
// El mismo componente en los dos sitios: en la cabecera del club, una línea
// sobre el color del libro; en la ficha, una banda con su título. Sin objetivo
// solo lo ve el admin, para ponerlo.
//
// Guardar no espera al servidor: la hoja se va en el acto y, ya cerrada, cambia
// el número (y lo que depende de él: lo que te falta, la marca de la carrera).
// Todo a la vez se veía atropellado.

export default function ObjetivoDeLectura({ club, libro, esAdmin, onObjetivo, variante = 'ficha' }) {
  const hoja = useHoja()
  const [fallo, setFallo] = useState(false)
  const pagina = club.next_page
  const cuando = diaDeSesion(club.next_session?.date)
  const total = libro?.num_pages || null

  if (!pagina && !esAdmin) return null

  const editable = esAdmin

  function guardar(valor) {
    hoja.cerrar()
    setFallo(false)
    if (valor === (pagina || null)) return
    setTimeout(() => onObjetivo(club.id, valor).catch(() => setFallo(true)), SALIDA.duration * 1000 + 40)
  }

  // Un <span role="button"> y no un <button>: en la tarjeta esto vive DENTRO
  // del botón que abre el libro, y un botón dentro de otro no es HTML válido —
  // el navegador lo deshace por su cuenta. El stopPropagation es lo que evita
  // que el toque llegue a la tarjeta y abra la ficha en vez de esto. Es el
  // mismo apaño que ya usa la etiqueta de páginas de "Leyendo" en tu
  // estantería.
  const gestos = editable
    ? {
        role: 'button',
        tabIndex: 0,
        title: 'Cambiar hasta qué página',
        onClick: ev => { ev.stopPropagation(); hoja.abrir() },
        onKeyDown: ev => {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); hoja.abrir() }
        },
      }
    : {}

  return (
    <>
      {variante === 'cabecera' ? (
        <span {...gestos} data-pulsa={editable ? '0.97' : undefined} className={`-my-2 inline-flex min-h-11 items-center gap-2 py-2 text-[17px] font-semibold ${editable ? 'cursor-pointer' : ''}`}>
          <Releva clave={`${pagina}${fallo}`}>{fallo ? 'No se ha guardado. Toca para repetir' : pagina ? `Hasta la página ${pagina}` : 'Marcar hasta qué página'}</Releva>
          {editable && <IconPencil className="h-4 w-4 shrink-0" />}
        </span>
      ) : (
        <span
          {...gestos}
          data-pulsa={editable ? '0.98' : undefined}
          className={`flex items-center gap-2 rounded-xl2 bg-surface px-4 py-3.5 text-left ${editable ? 'cursor-pointer' : ''}`}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] text-ink-dim">
              Para la próxima{cuando ? ` · ${cuando}` : ''}
            </span>
            <Releva clave={`${pagina}${fallo}`} className="mt-0.5 text-[17px] font-semibold text-ink">
              {fallo ? 'No se ha guardado. Toca para repetir'
                : pagina ? <>Hasta la página {pagina}{total ? <span className="font-normal text-ink-dim"> de {total}</span> : null}</>
                  : <span className="font-normal text-ink-dim">Sin marcar todavía</span>}
            </Releva>
          </span>
          {editable && <IconPencil className="h-4 w-4 shrink-0 text-accent" />}
        </span>
      )}

      {/* Este <span> no pinta nada: está para cortar la propagación de lo que
          se pulse DENTRO de la hoja.

          La hoja se dibuja con createPortal en <body>, así que en el DOM no
          está dentro de la tarjeta — pero React reparte sus eventos por el
          árbol de COMPONENTES, no por el del documento, y aquí ese árbol dice
          que la hoja cuelga del botón de la tarjeta. Sin esto, pulsar
          "Guardar" guardaba el número y además abría la ficha del libro, que
          es justo lo que el stopPropagation de la etiqueta evita al abrirla.
          Visto en una captura: la hoja se cerraba y detrás había aparecido la
          ficha.

          `contents` para que no genere caja: en la tarjeta esto cuelga de la
          fila de señas del libro, que es un flex con gap, y un hijo vacío
          abriría un hueco después del número. */}
      {editable && (
        <span className="contents" onClick={ev => ev.stopPropagation()}>
          <HojaInferior abierta={hoja.abierta} titulo="Hasta qué página" onCerrar={hoja.cerrar}>
            <FormularioObjetivo abierta={hoja.abierta} pagina={pagina} total={total} onGuardar={guardar} />
          </HojaInferior>
        </span>
      )}
    </>
  )
}

// Un texto que no salta al cambiar: el que llega entra por abajo mientras el que
// estaba sale por arriba, los dos en la misma celda de la rejilla, así que la
// caja no cambia de alto.
export function Releva({ clave, className = '', children }) {
  return (
    <span className={`grid ${className}`}>
      <AnimatePresence initial={false}>
        <motion.span
          key={clave}
          className="[grid-area:1/1]"
          initial={{ opacity: 0, transform: 'translateY(8px)' }}
          animate={{ opacity: 1, transform: 'translateY(0px)' }}
          exit={{ opacity: 0, transform: 'translateY(-8px)' }}
          transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

// La página dentro del formulario de una sesión (ver Sesiones.jsx): un campo más
// entre otros, con el total del libro como referencia. Se escribe a mano: hubo
// atajos (+25, +50…) y solo ocupaban sitio, porque el número se sabe.
export function CampoPagina({ valor, onCambiar, total }) {
  return (
    <span className="flex items-center gap-3">
      <input
        value={valor}
        onChange={ev => onCambiar(soloPagina(ev.target.value))}
        inputMode="numeric"
        enterKeyHint="done"
        placeholder="—"
        aria-label="Página"
        className="h-12 w-24 shrink-0 rounded-xl2 bg-surface px-3 text-center text-base font-semibold tabular-nums text-ink outline-none transition-shadow placeholder:font-normal placeholder:text-ink-mute focus:shadow-[inset_0_0_0_2px_var(--color-accent)]"
      />
      {total && <span className="min-w-0 text-[15px] text-ink-dim">de {total} páginas</span>}
    </span>
  )
}

const soloPagina = texto => texto.replace(/\D/g, '').slice(0, 5)
// Que tocar un botón no recoja el teclado: la hoja bajaría justo bajo el dedo.
const sinSoltarElCampo = { onPointerDown: ev => ev.preventDefault(), onMouseDown: ev => ev.preventDefault() }

// El número en grande, como en «¿Por dónde vas?» de la ficha de un libro, pero
// con el teclado ya fuera: aquí es lo único que se viene a poner. El aviso ocupa
// el sitio del total: la hoja no cambia de alto con el teclado puesto.
function FormularioObjetivo({ abierta, pagina, total, onGuardar }) {
  const [texto, setTexto] = useState('')
  const [abiertaAntes, setAbiertaAntes] = useState(false)
  if (abierta !== abiertaAntes) { setAbiertaAntes(abierta); if (abierta) setTexto(pagina ? String(pagina) : '') }
  const pasada = !!total && Number(texto) > total

  return (
    <form onSubmit={ev => { ev.preventDefault(); if (!pasada) onGuardar(Number(texto) || null) }}>
      <input
        data-foco
        data-grande
        value={texto}
        onChange={ev => setTexto(soloPagina(ev.target.value))}
        inputMode="numeric"
        enterKeyHint="done"
        placeholder="0"
        aria-label="Página"
        className="block w-full bg-transparent text-center font-display text-[4.25rem] font-bold leading-none tracking-[-0.04em] tabular-nums outline-none placeholder:text-ink-mute/50"
      />
      <p className={`mt-1 text-center text-[15px] transition-colors ${pasada ? 'text-danger' : 'text-ink-dim'}`}>
        {pasada ? `Este libro tiene ${total} páginas` : total ? `de ${total} páginas` : 'Lo ve todo el club'}
      </p>
      <button {...sinSoltarElCampo} type="submit" disabled={pasada || (!texto && !pagina)} data-pulsa="0.97" className="mt-5 h-14 w-full rounded-xl2 bg-accent text-[17px] font-bold text-on-accent transition-opacity disabled:opacity-40">
        Guardar
      </button>
      {pagina && (
        <button {...sinSoltarElCampo} type="button" onClick={() => onGuardar(null)} className="mt-1 h-11 w-full text-[15px] text-ink-dim">
          Quitar la página
        </button>
      )}
    </form>
  )
}
