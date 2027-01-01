import { Component, memo, useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { flushSync } from 'react-dom'
import { trasArranque } from '../../platform/arranque'
import { usarPresente } from '../../platform/presente'
import { usarPreferencia } from '../../platform/preferencias'
import { ponerBarraDePantalla } from '../../platform/tema'
import { IconChevron, IconEreader, IconFilter, IconGrid, IconLibroFisico, IconList, IconLomos, IconPila, IconSearch, IconX } from '../../ui/icons'
import { FORMATO_LABEL, progressPct, readingDatesLabel, ritmoDe, totalPages } from './shelf'
import { Cover } from './piezas'
import { colorConocido, colorDePortada } from './colorPortada'
import { precargarImagenes } from './imagenesListas'
import FondoDePortada from './FondoDePortada'
import { COLOR_DE_ESTADO } from './secciones'
import Lomos, { prepararLomos } from './Lomos'
import { usarCantos } from '../../platform/diseno'
import { Pila } from '../cantos/Tira'

// Las piezas de una estantería: la cabecera con lo que se está leyendo, los
// mandos y los listados. Las comparten la tuya, la de cualquiera y la del club.
//
// Lo que se mueve va siempre con animaciones del navegador (WAAPI) y solo con
// transform y opacity. Cada libro lleva data-libro (su entrada) y, dentro, lo
// que vuela lleva data-tapa: con eso funcionan el vuelo a la ficha (vuelo.js) y
// el reparto de los libros al cambiar de vista o al buscar (Listados).
const MUELLE = 'cubic-bezier(.22,1,.3,1)'
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const seVe = r => r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth

// Lleva un elemento de la caja `a` a la suya `z`, respetando el giro que ya
// tenga (los lomos torcidos) y su punto de apoyo.
function moverDesde(e, a, z, opciones) {
  const suyo = e.style.transform || ''
  const [ox, oy] = getComputedStyle(e).transformOrigin.split(' ').map(parseFloat)
  const sx = a.width / z.width, sy = a.height / z.height
  const dx = a.left - z.left - ox * (1 - sx), dy = a.top - z.top - oy * (1 - sy)
  return e.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy}) ${suyo}` }, { transform: suyo || 'none' }], { easing: MUELLE, ...opciones })
}

// ─── La vista ──────────────────────────────────────────────────────────────
// Hay dos: la pedida, que mueve la pastilla al instante, y la pintada, que
// llega en una transición de React para no bloquear el gesto.
// Cada diseño tiene las suyas, y recuerda la que se eligió en él.
export function usarVista() {
  const cantos = usarCantos()
  return usarPreferencia(cantos ? 'vistaCantos' : 'vista', cantos ? 'pila' : 'grid')
}

export function usarCambioDeVista() {
  const [vista, setVista] = usarVista()
  const [pedida, setPedida] = useState(null)
  const [cambiando, empezar] = useTransition()
  useEffect(() => { if (!cambiando) setPedida(null) }, [cambiando])
  const cambiarVista = useCallback(modo => {
    setPedida(modo)
    // Con llaves, sin devolver nada: setVista devuelve la promesa de guardarla
    // en la cuenta, y React daría la vista por «cambiando» hasta que
    // contestara el servidor.
    empezar(() => { setVista(modo) })
  }, [setVista])
  return { vista, vistaPedida: pedida ?? vista, cambiarVista }
}

// ─── Cabecera ──────────────────────────────────────────────────────────────
// Teñida con los colores de las portadas de lo que se está leyendo, de un
// libro al siguiente. `children` es lo que va arriba (el Techo).
export function CabeceraLeyendo({ entries, onAbrir, vacia = 'No tienes ningún libro empezado.', muestra = false, children }) {
  const n = entries.length
  return (
    <CabeceraTenida urls={entries.map(e => e.book.cover_url)} muestra={muestra} techo={children} fondo={n === 1 ? entries[0].book.cover_url : null}>
      {n > 0 ? (
        <div className="mesa" data-n={Math.min(n, 4)}>
          {entries.map(e => <LibroEnMesa key={e.id} entry={e} onAbrir={onAbrir} conMas={n < 3} sinopsis={n === 1} />)}
        </div>
      ) : <p className="relative px-5 pt-3 text-[15px] text-white/80">{vacia}</p>}
    </CabeceraTenida>
  )
}

// Solo el fondo, con los colores de esas portadas y la barra de estado a juego.
export function CabeceraTenida({ urls, muestra = false, techo, children, fondo = null }) {
  const { colores, deEntrada } = usarColores(urls)
  const raiz = useRef(null)
  const primero = colores?.[0]
  const presente = usarPresente()
  // La barra de estado del iPhone sigue a la cabecera mientras se ve.
  useEffect(() => {
    if (!raiz.current || muestra || !presente) return
    const ojo = new IntersectionObserver(([x]) => ponerBarraDePantalla(x.isIntersecting ? oscurecer(primero || SIN_COLOR) : null), { rootMargin: '-24px 0px 0px' })
    ojo.observe(raiz.current)
    return () => { ojo.disconnect(); ponerBarraDePantalla(null) }
  }, [primero, muestra, presente])
  return (
    <>
    {/* Lo que asoma por encima al tirar hacia abajo: del color de la cabecera. */}
    {!muestra && <i aria-hidden className="cabecera-rebote" style={{ background: `color-mix(in srgb, ${primero || SIN_COLOR} 70%, #000)` }} />}
    <section ref={raiz} data-cabecera className="cabecera-leyendo">
      {colores && (
        <span
          aria-hidden
          className={`cabecera-tono ${deEntrada ? '' : 'entra'}`}
          style={{
            '--entra-desde': 'none', '--entra-dura': '450ms',
            '--c1': colores[0],
            '--tono': colores.length > 1 ? `linear-gradient(100deg in oklab, ${colores.join(', ')})` : `linear-gradient(${colores[0]}, ${colores[0]})`,
          }}
        />
      )}
      {fondo && <span aria-hidden className="cabecera-foto" style={{ '--c1': primero }}><FondoDePortada url={fondo} /></span>}
      <div className="relative px-5">{techo}</div>
      {children}
    </section>
    </>
  )
}

const SIN_COLOR = '#4a3f44'
// El velo de la cabecera, 30 % de negro, sobre un color cualquiera de CSS.
let lienzo = null
export function oscurecer(color) {
  lienzo ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  lienzo.fillStyle = color
  lienzo.fillRect(0, 0, 1, 1)
  const [r, g, b] = lienzo.getImageData(0, 0, 1, 1).data
  return `rgb(${[r, g, b].map(x => Math.round(x * 0.7)).join(', ')})`
}

// Los colores de varias portadas, cuando se saben todos. `deEntrada`: ya se
// sabían al montar y no hace falta que aparezcan con un fundido.
function usarColores(urls) {
  const clave = urls.join('|')
  const ya = () => {
    const c = urls.map(u => (u ? colorConocido(u) : null))
    return c.length && c.every(x => x !== undefined) ? c.map(x => x?.color || SIN_COLOR) : null
  }
  const [deEntrada] = useState(() => !!ya())
  const [, repintar] = useState(0)
  useEffect(() => {
    let vigente = true
    Promise.all(urls.filter(Boolean).map(u => colorDePortada(u, { urgente: true }))).then(() => { if (vigente) repintar(n => n + 1) })
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return { colores: ya(), deEntrada }
}

// El color de la ficha, pedido al posar el dedo: así llega antes que ella.
const prepararColor = entry => { colorDePortada(entry.book.cover_url, { ahora: true }) }

export const LibroEnMesa = memo(function LibroEnMesa({ entry, onAbrir, sinAvance = false, conMas = false, sinopsis = false }) {
  const total = sinAvance ? 0 : totalPages(entry)
  const pct = Math.round(progressPct(entry) || 0)
  return (
    <button data-libro={entry.id} onPointerDown={() => prepararColor(entry)} onClick={ev => onAbrir(entry, ev.currentTarget)} aria-label={`${entry.book.title}${total ? `, ${pct} %` : ''}`}>
      <span className="mesa-libro"><Cover url={entry.book.cover_url} title={entry.book.title} priority urgente enHueco /></span>
      <span className="mesa-dice">
        <b>{entry.book.title}</b>
        <small>{entry.book.author}</small>
        {/* Solo en pantallas anchas: en el móvil no hay hueco que llenar. */}
        {sinopsis && entry.book.synopsis && <span className="mesa-sinopsis">{entry.book.synopsis}</span>}
        {total > 0 && (
          <>
            <span className="mesa-avance"><i style={{ transform: `scaleX(${pct / 100})` }} /></span>
            <em>{pct} %<span> · pág. {entry.current_page || 0}</span></em>
            {conMas && <span className="mesa-ritmo">{ritmoDe(entry).map(c => <span key={c.que}><strong>{c.n}</strong>{c.dice}</span>)}</span>}
          </>
        )}
      </span>
    </button>
  )
})

// ─── Mandos ────────────────────────────────────────────────────────────────
// Buscar, filtrar y las tres vistas. Se quedan arriba al bajar.
export const VISTAS = [['grid', IconGrid, 'Portadas'], ['list', IconList, 'Lista'], ['lomos', IconLomos, 'Lomos']]
export const VISTAS_CANTOS = [['pila', IconPila, 'Pila'], ['lomos', IconLomos, 'Lomos'], ['grid', IconGrid, 'Portadas']]

// Hasta dónde hay que bajar para que los mandos queden justo arriba, con los
// listados debajo.
function alTope(zona, mandos, listados) {
  return Math.ceil(zona.scrollTop + listados.getBoundingClientRect().top - mandos.offsetHeight - parseFloat(getComputedStyle(mandos).top || 0))
}

export function Mandos({ vista, onVista, query, onQuery, onAbrirHoja, filtrado, etiqueta = 'Buscar en tu estantería' }) {
  const raiz = useRef(null)
  const campo = useRef(null)
  const vistas = usarCantos() ? VISTAS_CANTOS : VISTAS

  // Al buscar se ve un desplazamiento normal, pero el campo de verdad ya está
  // arriba y quieto desde ANTES de enfocarlo: si se moviera (aunque sea con
  // transform) mientras sale el teclado, Safari lo daría por tapado y movería
  // la página. Lo que sube es la cabecera, los listados y una COPIA de los
  // mandos, todo a la vez; las dos primeras tapan el campo hasta que la copia
  // llega encima de él.
  useEffect(() => {
    const real = raiz.current, input = campo.current
    const zona = real.closest('[data-scroll="pantalla"]')
    if (!zona) return
    const hermanos = () => [...real.parentElement.children].filter(e => e !== real)
    const antesDeEnfocar = () => {
      if (innerWidth >= 900) return
      zona.classList.add('buscando')
      const listados = real.parentElement.querySelector('[data-listados]')
      const antes = zona.scrollTop, y = alTope(zona, real, listados), dy = y - antes
      if (dy <= 1) return
      const mueve = hermanos()
      zona.scrollTop = y
      if (quieto()) return
      const r = real.getBoundingClientRect(), copia = real.cloneNode(true)
      copia.classList.add('mandos-copia')
      copia.inert = true
      copia.querySelector('input').value = input.value
      Object.assign(copia.style, { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px` })
      real.parentElement.append(copia)
      const sube = [...mueve, copia].map(e => e.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.33,.1,.15,1)' }))
      sube.at(-1).onfinish = sube.at(-1).oncancel = () => copia.remove()
    }
    // Al posar el dedo se preparan ya las capas, para que el primer fotograma
    // no espere a dibujarlas.
    let reloj = 0
    const preparar = v => { for (const e of hermanos()) e.style.willChange = v }
    const alPosar = () => { preparar('transform'); clearTimeout(reloj); reloj = setTimeout(preparar, 1200, '') }
    // Bajar por los resultados quita el teclado.
    const alMover = ev => { if (document.activeElement === input && !real.contains(ev.target)) input.blur() }
    const alSalir = () => { if (!input.value) zona.classList.remove('buscando') }
    input.addEventListener('antes-de-enfocar', antesDeEnfocar)
    input.parentElement.addEventListener('touchstart', alPosar, { passive: true })
    input.addEventListener('blur', alSalir)
    zona.addEventListener('touchmove', alMover, { passive: true })
    return () => {
      clearTimeout(reloj)
      zona.classList.remove('buscando')
      input.removeEventListener('antes-de-enfocar', antesDeEnfocar)
      input.parentElement?.removeEventListener('touchstart', alPosar)
      input.removeEventListener('blur', alSalir)
      zona.removeEventListener('touchmove', alMover)
    }
  }, [])

  return (
    <div ref={raiz} data-mandos className="mandos">
      <label className="mandos-campo">
        <IconSearch className="h-[22px] w-[22px] shrink-0" />
        <input
          ref={campo}
          value={query}
          onChange={ev => onQuery(ev.target.value)}
          onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur() }}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Buscar"
          aria-label={etiqueta}
          className="h-full w-full min-w-0 bg-transparent text-[17px] text-ink outline-none placeholder:text-ink-mute"
        />
        {query
          ? <button type="button" onClick={() => onQuery('')} aria-label="Borrar la búsqueda" className="mandos-boton"><IconX className="h-5 w-5" /></button>
          : (
            <button type="button" onClick={() => onAbrirHoja()} aria-label={filtrado ? 'Filtrar y ordenar, con filtros puestos' : 'Filtrar y ordenar'} className={`mandos-boton ${filtrado ? 'bg-accent !text-on-accent' : ''}`}>
              <IconFilter className="h-5 w-5" />
            </button>
          )}
      </label>
      <div role="group" aria-label="Cómo se ven" className="mandos-vistas" style={{ '--i': Math.max(0, vistas.findIndex(([m]) => m === vista)) }}>
        <i aria-hidden />
        {vistas.map(([modo, Icono, nombre]) => (
          <button key={modo} type="button" onClick={() => onVista(modo)} aria-label={nombre} aria-pressed={vista === modo}>
            <Icono className="h-5 w-5" />
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Listados ──────────────────────────────────────────────────────────────
// Al cambiar `clave` (la vista, la búsqueda, un filtro, el orden) cada libro va
// de su sitio de antes al de ahora. Es una clase porque hace falta medir justo
// antes de que React toque el DOM, y eso solo lo da getSnapshotBeforeUpdate.
export class Listados extends Component {
  raiz = null
  poner = e => { this.raiz = e }

  tapas() {
    const m = new Map()
    for (const e of this.raiz.querySelectorAll('[data-libro]')) {
      const t = e.matches('[data-tapa]') ? e : e.querySelector('[data-tapa]')
      if (t) m.set(e.dataset.libro, [t, t.getBoundingClientRect()])
    }
    return m
  }

  secciones() {
    return [...this.raiz.querySelectorAll('[data-seccion]')].map(e => [e, e.getBoundingClientRect()])
  }

  getSnapshotBeforeUpdate(antes) {
    if (antes.clave === this.props.clave || !this.raiz || quieto()) return null
    this.antes = new Map(this.secciones().map(([e, r]) => [e.dataset.seccion, r]))
    return new Map([...this.tapas()].filter(([, [, r]]) => seVe(r)).map(([k, [, r]]) => [k, r]))
  }

  componentDidUpdate(_p, _s, antes) {
    if (!antes) return
    const zona = this.raiz.closest('[data-scroll="pantalla"]')
    const mandos = this.raiz.parentElement.querySelector('[data-mandos]')
    if (zona?.classList.contains('buscando') && mandos) {
      const y = alTope(zona, mandos, this.raiz)
      if (zona.scrollTop > y) zona.scrollTop = y
    }
    const ms = this.props.dura || 480
    for (const [e, z] of this.secciones()) {
      const a = this.antes.get(e.dataset.seccion)
      if (!seVe(z) && !(a && seVe(a))) continue
      const cabeza = e.querySelector('.plegado-cabeza')
      if (a) {
        // Lo que cae por debajo de la pantalla no se recorre: sería ir a toda
        // velocidad para nada.
        const tope = r => Math.min(r.height, Math.max(2 * CANTO, innerHeight + 80 - r.top))
        moverFondo(e, tope(a), z.height, a.top - z.top, ms, tope(z))
        cabeza.animate([{ transform: `translateY(${a.top - z.top}px)` }, { transform: 'none' }], { duration: ms, easing: MUELLE })
      } else for (const x of [e.querySelector('.fondo-seccion'), cabeza]) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'backwards' })
    }
    let i = 0
    for (const [k, [t, z]] of [...this.tapas()].filter(([, [, r]]) => seVe(r))) {
      const a = antes.get(k), n = i++
      if (a) moverDesde(t, a, z, { duration: ms })
      else {
        const suyo = t.style.transform || ''
        t.animate([{ opacity: 0, transform: `translateY(24px) ${suyo}` }, { opacity: 1, transform: suyo || 'none' }], { duration: 380, delay: Math.min(n, 14) * 14, easing: MUELLE, fill: 'backwards' })
      }
      if (!t.matches('[data-libro]')) for (const x of t.parentElement.children) if (x !== t) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 140, fill: 'backwards' })
    }
  }

  render() {
    return <div ref={this.poner} data-listados className={`listados ${this.props.className || ''}`} style={this.props.style}>{this.props.children}</div>
  }
}

// ─── Secciones ─────────────────────────────────────────────────────────────
// Cada sección es una hoja un poco levantada de la página. Su fondo son tres
// piezas (arriba, medio y abajo) para que crezca y encoja solo con transform:
// la altura no se puede animar a la frecuencia de la pantalla.
function Fondo() {
  return <span aria-hidden className="fondo-seccion"><i /><i /><i /></span>
}
const CANTO = 27   // lo que ocupan las piezas de arriba y de abajo, menos el píxel que se solapan

// De la altura `antes` a `hasta` (o la suya, `ahora`), empezando `dy` más abajo.
function moverFondo(seccion, antes, ahora, dy, duration, hasta = ahora, easing = MUELLE) {
  const piezas = seccion.querySelector(':scope > .fondo-seccion')?.children
  if (!piezas) return []
  const escala = alto => Math.max(0, alto - 2 * CANTO) / Math.max(1, ahora - 2 * CANTO)
  const desde = [`translateY(${dy}px)`, `translateY(${dy}px) scaleY(${escala(antes)})`, `translateY(${dy + antes - ahora}px)`]
  const fin = ['none', `scaleY(${escala(hasta)})`, `translateY(${hasta - ahora}px)`]
  return desde.map((transform, i) => piezas[i].animate([{ transform }, { transform: fin[i] }], { duration, easing }))
}

export function Titulo({ children, cuenta, estado = null }) {
  return (
    <div className="plegado-cabeza">
      <Rotulo cuenta={cuenta} estado={estado}>{children}</Rotulo>
    </div>
  )
}

function Rotulo({ children, cuenta, estado }) {
  return (
    <>
      <b role="heading" aria-level={3} className="font-display text-2xl font-bold leading-none tracking-[-0.02em]">{children}</b>
      {cuenta != null && <span className="text-[17px] font-semibold tabular-nums" style={{ color: COLOR_DE_ESTADO[estado] || 'var(--color-ink-mute)' }}>{cuenta}</span>}
    </>
  )
}

// Una sección siempre abierta: los resultados de buscar o filtrar.
export const Seccion = memo(function Seccion({ titulo, estado, entries, vista, conNota = false, onAbrir, generosDeAutor }) {
  return (
    <section className="seccion" data-seccion={estado}>
      <Fondo />
      <Titulo estado={estado} cuenta={entries.length}>{titulo}</Titulo>
      <div className="seccion-lote"><Coleccion entries={entries} vista={vista} conNota={conNota} onAbrir={onAbrir} generosDeAutor={generosDeAutor} /></div>
    </section>
  )
})

// Si una sección está abierta. Con `clave` se recuerda en la cuenta; sin ella
// (la estantería de otra persona), solo mientras se mira.
function usarAbierta(clave, deEntrada) {
  const [guardadas, guardar] = usarPreferencia('secciones_abiertas', null)
  const [abierta, poner] = useState(() => (clave && guardadas?.[clave]) ?? deEntrada)
  return [abierta, si => { poner(si); if (clave) guardar({ ...guardadas, [clave]: si }) }]
}

// ─── Plegar y desplegar ────────────────────────────────────────────────────
// Un solo camino, y se recorre en los dos sentidos: los libros que se ven salen
// del montón de la cabecera al abrir y vuelven a él al cerrar. Los del montón, a
// su sitio exacto en él; los demás, detrás del último.
const VUELVE = 'cubic-bezier(.35, 0, .1, 1)'
const VUELAN = 48
const SIN_LIBROS = '.fondo-seccion, .plegado-cabeza, .hueco-fondo, .lista-libros [data-libro] > :nth-child(n + 2), .balda-lomos > :not(:has([data-libro]))'

// Lo que hay que ponerle a `e` para que su parte `z` caiga en la caja `a`.
function encajar(e, z, a) {
  const [ox, oy] = getComputedStyle(e).transformOrigin.split(' ').map(parseFloat)
  const r = e === z.e ? z.r : e.getBoundingClientRect()
  let sx = a.width / z.r.width
  const sy = a.height / z.r.height
  if (Math.abs(sx / sy - 1) > .08) sx = sy
  const x = a.left + a.width / 2 - z.r.width * sx / 2, y = a.top
  const cx = r.left + ox, cy = r.top + oy
  return `translate(${x - cx - sx * (z.r.left - cx)}px, ${y - cy - sy * (z.r.top - cy)}px) scale(${sx}, ${sy}) ${e.style.transform || ''}`
}

// Lleva los libros de `lote` del montón a su sitio, o al revés. `corrido`: lo que
// la página está desplazada en este momento. `estaban`: dónde iba cada uno, si se
// ha tocado a mitad. `anotar` guarda cada animación, para poder deshacerlas.
function moverLibros({ sec, lote, abre, entries, corrido, estaban, anotar }) {
  const cabeza = sec.querySelector(':scope > .plegado-cabeza')
  const monton = [...cabeza.querySelectorAll('.monton > *')].map(m => m.getBoundingClientRect()).filter(r => r.width)
  // Sin montón (en «Cantos»), a la flecha.
  const flecha = cabeza.lastElementChild.getBoundingClientRect()
  const punto = { left: flecha.left + flecha.width / 2 - 8, top: flecha.top + flecha.height / 2 - 12, width: 16, height: 24 }
  const ultimo = monton.at(-1)
  const detras = ultimo ? { left: ultimo.left + 2, top: ultimo.top + 3, width: ultimo.width - 4, height: ultimo.height - 6 } : punto
  const puesto = new Map(entries.slice(0, monton.length).map((e, i) => [String(e.id), i]))

  const libros = []
  for (const b of lote.querySelectorAll('[data-libro]')) {
    const tapa = b.matches('[data-tapa]') ? b : b.querySelector('[data-tapa]')
    if (!tapa) continue
    const r = tapa.getBoundingClientRect(), ve = seVe({ ...r.toJSON(), top: r.top - corrido, bottom: r.bottom - corrido })
    if (ve && libros.length < VUELAN) libros.push({ e: tapa.closest('.hueco-tapa') || tapa, z: { e: tapa, r }, id: b.dataset.libro, canto: 'canto' in tapa.dataset })
    else if (!abre) anotar(null, tapa, 'visibility', 'hidden')
  }
  libros.forEach(({ e, z, id, canto }, n) => {
    const k = canto ? undefined : puesto.get(id), quieta = e.style.transform || 'none'
    const caja = k != null ? monton[k] : canto && ultimo ? monton[Math.min(n, monton.length - 1)] : detras
    const enMonton = encajar(e, z, caja), iba = estaban?.get(z.e)
    const desde = iba ? encajar(e, z, iba) : abre ? enMonton : quieta
    anotar(null, e, 'zIndex', k != null ? 60 + k : Math.max(0, VUELAN - n))
    // Un lomo no se parece a la portada del montón: se funde con ella al llegar.
    const funde = canto || !ultimo
    const t = abre ? { duration: 560, delay: iba ? 0 : Math.min(n * 9, 130), easing: MUELLE, fill: 'backwards' } : { duration: 500, delay: k != null ? 40 : Math.max(0, 40 - n * 2), easing: VUELVE, fill: 'both' }
    anotar(e.animate([{ transform: desde }, { transform: abre ? quieta : enMonton }], t))
    if (funde) anotar(e.animate(abre ? [{ opacity: iba ? 1 : 0 }, { opacity: 1, offset: .22 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 1, offset: .62 }, { opacity: 0 }], { ...t, easing: 'linear' }))
  })
  if (abre && ultimo && libros.some(l => l.canto)) anotar(cabeza.querySelector('.monton').animate([{ opacity: 1 }, { opacity: 0 }], 180))
  const nota = abre ? [[{ opacity: 0 }, { opacity: 0, offset: .7 }, { opacity: 1 }], { duration: 640 }] : [[{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }]
  for (const x of lote.querySelectorAll('.nota-tapa')) anotar(x.animate(...nota))
  // Lo que no son libros (los textos de la lista, las baldas, las hojas de los
  // años de dentro) no viaja: se va el primero y llega el último.
  const resto = abre ? [[{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 90, fill: 'backwards' }] : [[{ opacity: 1 }, { opacity: 0 }], { duration: 170, fill: 'forwards' }]
  for (const x of lote.querySelectorAll(SIN_LIBROS)) anotar(x.animate(...resto))
  for (const x of lote.querySelectorAll('.seccion-ano')) for (const pseudoElement of ['::before', '::after']) anotar(x.animate(resto[0], { ...resto[1], pseudoElement }))
}

// Una sección que se pliega. Plegada enseña un montón con sus primeras
// portadas. Con `children` lleva dentro otras (los años de lo leído). `dentro`:
// es una de esas.
export const Plegado = memo(function Plegado({ clave = null, titulo, detalle = null, cuenta = null, estado = null, dentro = false, abiertoDeEntrada = false, entries, vista, conNota = false, onAbrir, generosDeAutor, children = null }) {
  const [abierta, ponerAbierta] = usarAbierta(clave, abiertoDeEntrada)
  const [saliendo, ponerSaliendo] = useState(false)
  const raiz = useRef(null)
  // Plegada, sus portadas se van trayendo: al abrir salían en gris del montón.
  useEffect(() => {
    if (abierta || vista === 'pila') return
    trasArranque(() => {
      if (vista === 'lomos') prepararLomos(entries, generosDeAutor)
      precargarImagenes(entries.slice(0, 24).map(e => e.book.cover_url).filter(Boolean))
    })
  }, [abierta, vista, entries, generosDeAutor])
  // Deshace lo que se esté moviendo; null si no se mueve nada.
  const enMarcha = useRef(null)

  function alternar() {
    const sec = raiz.current
    const abre = !abierta
    if (quieto()) { ponerAbierta(abre); return }
    const listados = sec.closest('[data-listados]'), zona = sec.closest('[data-scroll="pantalla"]')
    // Las hojas que cambian de alto: la suya y, en un año, también la de «Leídos».
    const hojas = [], siguientes = []
    for (let e = sec; e && e !== listados; e = e.parentElement) {
      if (e.matches('.seccion, .seccion-ano')) hojas.push([e, e.offsetHeight])
      for (let s = e.nextElementSibling; s; s = s.nextElementSibling) if (!s.matches('.seccion-cola')) siguientes.push(s)
    }
    const alto = sec.offsetHeight, bajado = zona?.scrollTop ?? 0
    // Si se toca a mitad, todo sigue desde donde va.
    let iban = null
    if (enMarcha.current) {
      iban = {
        libros: new Map([...sec.querySelectorAll(':scope > [data-lote] [data-tapa]')].map(e => [e, e.getBoundingClientRect()])),
        sitios: siguientes.map(e => e.getBoundingClientRect().top), arriba: sec.getBoundingClientRect().top,
        altos: hojas.map(([e]) => { const f = e.querySelector(':scope > .fondo-seccion'); return f ? f.lastElementChild.getBoundingClientRect().bottom - f.firstElementChild.getBoundingClientRect().top : 0 }),
      }
      enMarcha.current()
    }
    const arriba = sec.getBoundingClientRect().top
    flushSync(() => { ponerAbierta(abre); ponerSaliendo(!abre) })
    const lote = sec.querySelector(':scope > [data-lote]')
    const cambio = alto - sec.offsetHeight
    // Cuánto se recorre: hasta que lo de detrás sale por debajo de la pantalla.
    // El resto, que ya no se ve, no se anima: serían miles de píxeles de golpe.
    const recorre = Math.min(Math.abs(cambio), Math.max(0, innerHeight + 80 - arriba - Math.min(alto, sec.offsetHeight)))
    // Las franjas salen por donde entraron, y lo de abajo sube según van dejando
    // el sitio: por eso arranca más despacio.
    const pila = vista === 'pila', salen = !abre && pila
    const t = salen ? { duration: 560, easing: 'cubic-bezier(.6, 0, .2, 1)' } : abre ? { duration: 480, easing: MUELLE } : { duration: 540, easing: VUELVE }

    const anims = [], estilos = []
    const anotar = (anim, e, prop, valor) => {
      if (anim) return anims.push(anim)
      estilos.push([e, prop, e.style[prop]])
      e.style[prop] = valor
    }
    const deshacer = () => {
      enMarcha.current = null
      for (const a of anims) { a.onfinish = null; a.cancel() }
      for (const [e, prop, antes] of estilos) e.style[prop] = antes
      cola.remove()
    }

    // Al plegar puede no quedar página para lo que se había bajado: se coloca ya
    // y se llega deslizando, en vez de dar un salto al final.
    let corrido = 0
    if (!abre && zona) {
      lote.style.display = 'none'
      // Contra lo bajado ANTES de plegar: al medir, el navegador ya lo ha recortado.
      const tope = Math.max(0, zona.scrollHeight - zona.clientHeight)
      if (zona.scrollTop > tope) zona.scrollTop = tope
      corrido = Math.max(0, bajado - zona.scrollTop)
      lote.style.display = ''
    }

    if (!pila) {
      // Los libros vuelan por encima de lo que sube o baja detrás.
      for (const [e] of hojas) {
        anotar(null, e, 'zIndex', 2)
        anotar(e.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 700, pseudoElement: '::after' }))
      }
      moverLibros({ sec, lote, abre, entries, corrido, estaban: iban?.libros, anotar })
    }

    const sitios = iban && siguientes.map(e => e.getBoundingClientRect().top)
    const cola = document.createElement('i')
    cola.className = 'seccion-cola'
    listados.append(cola)
    if (corrido > 0) for (const e of listados.parentElement.children) if (!e.matches('[data-mandos]')) anotar(e.animate([{ transform: `translateY(${-corrido}px)` }, { transform: 'none' }], t))
    hojas.forEach(([e, antes], i) => {
      const ahora = e.offsetHeight
      for (const a of moverFondo(e, iban?.altos[i] || (abre ? antes : ahora + recorre), ahora, 0, t.duration, abre ? antes + recorre : ahora, t.easing)) anotar(a)
    })
    // Todo lo que va detrás, hasta el final. Y una cola lisa que tapa lo que
    // asome por debajo de la última hoja mientras se mueve.
    const sale = abre ? cambio : recorre, llega = abre ? cambio + recorre : 0
    const pasos = y => [{ transform: `translateY(${y}px)` }, { transform: `translateY(${llega}px)` }]
    siguientes.forEach((e, i) => anotar(e.animate(pasos(iban ? (iban.sitios[i] - iban.arriba) - (sitios[i] - arriba) : sale), t)))
    anotar(cola.animate(pasos(sale), t))
    enMarcha.current = deshacer

    const iba = e => { const r = iban?.libros.get(e); return r ? `translateX(${r.left - e.getBoundingClientRect().left}px)` : null }
    const h = lote.offsetHeight, hasta = y => ({ clipPath: `inset(0 -100vw ${h - y}px -100vw)` })
    if (salen) {
      // Lo que ya ha pasado por encima las tapa del todo, también entre sección y
      // sección: el recorte sube con ello.
      anotar(lote.animate([hasta(Math.min(h, recorre)), hasta(0)], { ...t, fill: 'forwards' }))
      // Primero las de abajo, que son las que antes estorban.
      const tiras = [...lote.querySelectorAll('.tira')].filter(e => e.getBoundingClientRect().top - corrido < innerHeight)
      const desde = tiras.map(iba)
      tiras.forEach((e, i) => anotar(e.animate([{ transform: desde[i] || 'none' }, { transform: 'translateX(-102%)' }], { duration: 300, delay: (tiras.length - 1 - i) * Math.min(18, 160 / tiras.length), easing: 'cubic-bezier(.5, 0, .8, .5)', fill: 'both' })))
    } else if (pila) {
      // Las franjas entran por el borde, una tras otra.
      const tiras = [...lote.querySelectorAll('.tira')].slice(0, 15), desde = tiras.map(iba)
      tiras.forEach((e, i) => anotar(e.animate([{ transform: desde[i] || 'translateX(-102%)' }, { transform: 'none' }], { duration: 480, delay: desde[i] ? 0 : i * 26, easing: MUELLE, fill: 'backwards' })))
    }
    // Y al acabar todo, se recoge.
    const reloj = lote.animate([{ opacity: 1 }, { opacity: 1 }], { duration: abre ? (pila ? 860 : 700) : salen ? 560 : 600, fill: 'forwards' })
    anotar(reloj)
    reloj.onfinish = () => {
      if (!abre) flushSync(() => ponerSaliendo(false))
      deshacer()
    }
  }

  return (
    <section ref={raiz} className={dentro ? 'seccion-ano' : 'seccion'} data-seccion={dentro ? `ano-${titulo}` : estado}>
      <Fondo />
      <button onClick={alternar} aria-expanded={abierta} className="plegado-cabeza">
        {dentro ? <b className="font-display text-xl font-bold leading-none tracking-[-0.02em]">{titulo}</b> : <Rotulo cuenta={cuenta} estado={estado}>{titulo}</Rotulo>}
        {detalle && <span className="text-[15px] text-ink-dim">{detalle}</span>}
        <span className="monton">
          {entries.slice(0, 4).map(e => <Cover key={e.id} url={e.book.cover_url} priority realce={false} className="!rounded-[4px]" />)}
        </span>
        <IconChevron className={`h-[22px] w-[22px] shrink-0 text-ink-dim transition-transform duration-[450ms] ease-out-soft ${abierta ? 'rotate-180' : ''}`} />
      </button>
      {(abierta || saliendo) && (
        <div data-lote className="seccion-lote" data-saliendo={(saliendo && !abierta) || undefined}>
          {children || <Coleccion entries={entries} vista={vista} conNota={conNota} onAbrir={onAbrir} generosDeAutor={generosDeAutor} />}
        </div>
      )}
    </section>
  )
})

const cuantos = n => `${n} ${n === 1 ? 'libro' : 'libros'}`

// Lo leído, por años. El más reciente, abierto. `guarda`: con qué prefijo se
// recuerda lo que está abierto; null, no se recuerda.
export const Leidos = memo(function Leidos({ anos, guarda = null, vista, onAbrir, generosDeAutor }) {
  const todos = useMemo(() => anos.flatMap(g => g.items), [anos])
  const comun = { vista, onAbrir, generosDeAutor, conNota: true }
  const de = id => (guarda == null ? null : guarda + id)
  return (
    <Plegado clave={de('read')} titulo="Leídos" estado="read" cuenta={todos.length} abiertoDeEntrada entries={todos} {...comun}>
      {anos.map(({ year, items }, i) => (
        <Plegado key={year} dentro clave={de(`read-${year}`)} titulo={year === 'sin-fecha' ? 'Sin fecha' : year} detalle={cuantos(items.length)} abiertoDeEntrada={i === 0} entries={items} {...comun} />
      ))}
    </Plegado>
  )
})

// Todo junto, para una estantería personal. Buscando o con filtros se enseña
// plano y abierto: lo que se quiere es ver los resultados.
export function SeccionesDeEstanteria({ grupos, orden, vista, buscando, conFiltros, guarda = null, onAbrir, generosDeAutor }) {
  const comun = { vista, onAbrir, generosDeAutor }
  if (buscando || conFiltros) {
    const read = grupos.readYearGroups.flatMap(g => g.items)
    const planas = { reading: ['Leyendo', grupos.reading], paused: ['En pausa', grupos.paused], want: ['Por leer', grupos.want], read: ['Leídos', read], dropped: ['Dropeados', grupos.dropped] }
    return ['reading', ...orden.filter(id => id !== 'reading')].map(id => planas[id][1].length > 0 && (
      <Seccion key={`b-${id}`} titulo={planas[id][0]} estado={id} entries={planas[id][1]} conNota={id === 'read'} {...comun} />
    ))
  }
  const clave = id => (guarda == null ? null : guarda + id)
  return orden.map(id => {
    if (id === 'paused' && grupos.paused.length) return <Plegado key={id} clave={clave(id)} titulo="En pausa" estado="paused" cuenta={grupos.paused.length} abiertoDeEntrada entries={grupos.paused} {...comun} />
    if (id === 'want' && grupos.want.length) return <Plegado key={id} clave={clave(id)} titulo="Por leer" estado="want" cuenta={grupos.want.length} abiertoDeEntrada entries={grupos.want} {...comun} />
    if (id === 'read' && grupos.readYearGroups.length) return <Leidos key={id} guarda={guarda} anos={grupos.readYearGroups} {...comun} />
    if (id === 'dropped' && grupos.dropped.length) return <Plegado key={id} clave={clave(id)} titulo="Dropeados" estado="dropped" cuenta={grupos.dropped.length} entries={grupos.dropped} {...comun} />
    return null
  })
}

export function Aviso({ titulo, texto }) {
  return (
    <div className="mt-6 rounded-xl2 bg-surface px-5 py-6">
      <p className="font-display text-xl font-bold tracking-[-0.02em]">{titulo}</p>
      <p className="mt-1.5 text-[15px] leading-relaxed text-ink-dim">{texto}</p>
    </div>
  )
}

// Mientras cargan los libros, los huecos de una fila de portadas.
export function ListadosCargando() {
  return (
    <div aria-hidden className="seccion">
      <Fondo />
      <div className="plegado-cabeza" />
      <div className="seccion-lote rejilla-libros">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="aspect-[.65] animate-pulse rounded-tapa bg-surface-2" />)}</div>
    </div>
  )
}

export const Coleccion = memo(function Coleccion({ entries, vista, onAbrir, generosDeAutor = null, conNota = false }) {
  if (vista === 'pila') return <Pila entries={entries} onAbrir={onAbrir} />
  if (vista === 'lomos') return <Lomos entries={entries} onAbrir={onAbrir} generosDeAutor={generosDeAutor} />
  if (vista === 'list') return <div className="lista-libros">{entries.map(e => <FilaLibro key={e.id} entry={e} onAbrir={onAbrir} />)}</div>
  return <div className="rejilla-libros">{entries.map(e => <PortadaLibro key={e.id} entry={e} onAbrir={onAbrir} conNota={conNota} />)}</div>
})

const conComa = n => n.toLocaleString('es')

// Botones normales y no de Motion: con 300 libros en pantalla, 300 componentes
// de Motion cuestan 100 ms de bloqueo por cada tecla del buscador (medido).
const PortadaLibro = memo(function PortadaLibro({ entry, onAbrir, conNota = false }) {
  return (
    <button data-libro={entry.id} onPointerDown={() => prepararColor(entry)} onClick={ev => onAbrir(entry, ev.currentTarget)} aria-label={entry.book.title} className="libro-pulsa block w-full text-left">
      {/* `priority`: con carga perezosa, al bajar deprisa se veían llegar. */}
      <Cover url={entry.book.cover_url} title={entry.book.title} priority enHueco nota={conNota ? entry.rating : 0} />
    </button>
  )
})

const FilaLibro = memo(function FilaLibro({ entry, onAbrir }) {
  const fechas = readingDatesLabel(entry), paginas = totalPages(entry)
  return (
    <button data-libro={entry.id} onPointerDown={() => prepararColor(entry)} onClick={ev => onAbrir(entry, ev.currentTarget)} className="libro-pulsa flex w-full items-center gap-4 py-2 text-left">
      <span className="block w-[50px] shrink-0"><Cover url={entry.book.cover_url} priority enHueco /></span>
      <span className="min-w-0 flex-1">
        <b className="line-clamp-2 text-base font-semibold leading-tight">{entry.book.title}</b>
        <span className="mt-0.5 block truncate text-sm text-ink-dim">{entry.book.author || 'Sin autor'}</span>
        {fechas && <span className="mt-0.5 block truncate text-[13px] text-ink-mute">{fechas}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-ink-dim">
        <IconosFormato formato={entry.reading_format} />
        {entry.rating > 0 ? `★ ${conComa(entry.rating)}` : paginas > 0 && `${paginas} pág.`}
      </span>
    </button>
  )
})

// Dónde se lee, solo si se ha dicho algo.
function IconosFormato({ formato }) {
  if (!formato) return null
  return (
    <span className="flex items-center gap-1 text-ink-mute" title={FORMATO_LABEL[formato]}>
      {(formato === 'fisico' || formato === 'ambos') && <IconLibroFisico className="h-3.5 w-3.5" />}
      {(formato === 'ereader' || formato === 'ambos') && <IconEreader className="h-3.5 w-3.5" />}
    </span>
  )
}
