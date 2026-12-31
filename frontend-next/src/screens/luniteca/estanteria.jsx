import { Component, memo, useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { flushSync } from 'react-dom'
import { usarPreferencia } from '../../platform/preferencias'
import { ponerBarraDePantalla } from '../../platform/tema'
import { IconChevron, IconEreader, IconFilter, IconGrid, IconLibroFisico, IconList, IconLomos, IconSearch, IconX } from '../../ui/icons'
import { FORMATO_LABEL, progressPct, readingDatesLabel, totalPages } from './shelf'
import { Cover } from './piezas'
import { colorConocido, colorDePortada } from './colorPortada'
import { COLOR_DE_ESTADO } from './secciones'
import Lomos from './Lomos'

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
export function usarCambioDeVista() {
  const [vista, setVista] = usarPreferencia('vista', 'grid')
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
  const urls = entries.map(e => e.book.cover_url)
  const { colores, deEntrada } = usarColores(urls)
  const raiz = useRef(null)
  const primero = colores?.[0]
  // La barra de estado del iPhone sigue a la cabecera mientras se ve.
  useEffect(() => {
    if (!raiz.current || muestra) return
    const ojo = new IntersectionObserver(([x]) => ponerBarraDePantalla(x.isIntersecting ? oscurecer(primero || SIN_COLOR) : null), { rootMargin: '-24px 0px 0px' })
    ojo.observe(raiz.current)
    return () => { ojo.disconnect(); ponerBarraDePantalla(null) }
  }, [primero, muestra])
  const n = entries.length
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
      <div className="relative px-5">{children}</div>
      {n > 0 ? (
        <div className="mesa" data-n={Math.min(n, 4)}>
          {entries.map(e => <LibroEnMesa key={e.id} entry={e} onAbrir={onAbrir} />)}
        </div>
      ) : <p className="relative px-5 pt-3 text-[15px] text-white/80">{vacia}</p>}
    </section>
    </>
  )
}

const SIN_COLOR = '#4a3f44'
// El velo de la cabecera, 30 % de negro, sobre un color cualquiera de CSS.
let lienzo = null
function oscurecer(color) {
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
const prepararColor = entry => { colorDePortada(entry.book.cover_url, { urgente: true }) }

const LibroEnMesa = memo(function LibroEnMesa({ entry, onAbrir }) {
  const total = totalPages(entry)
  const pct = Math.round(progressPct(entry) || 0)
  return (
    <button data-libro={entry.id} onPointerDown={() => prepararColor(entry)} onClick={ev => onAbrir(entry, ev.currentTarget)} aria-label={`${entry.book.title}${total ? `, ${pct} %` : ''}`}>
      <span className="mesa-libro"><span data-tapa className="block w-full"><Cover url={entry.book.cover_url} title={entry.book.title} priority urgente ajustar /></span></span>
      <span className="mesa-dice">
        <b>{entry.book.title}</b>
        <small>{entry.book.author}</small>
        {total > 0 && (
          <>
            <span className="mesa-avance"><i style={{ transform: `scaleX(${pct / 100})` }} /></span>
            <em>{pct} %<span> · pág. {entry.current_page || 0}</span></em>
          </>
        )}
      </span>
    </button>
  )
})

// ─── Mandos ────────────────────────────────────────────────────────────────
// Buscar, filtrar y las tres vistas. Se quedan arriba al bajar.
const VISTAS = [['grid', IconGrid, 'Portadas'], ['list', IconList, 'Lista'], ['lomos', IconLomos, 'Lomos']]

// Hasta dónde hay que bajar para que los mandos queden justo arriba, con los
// listados debajo.
function alTope(zona, mandos, listados) {
  return Math.ceil(zona.scrollTop + listados.getBoundingClientRect().top - mandos.offsetHeight - parseFloat(getComputedStyle(mandos).top || 0))
}

export function Mandos({ vista, onVista, query, onQuery, onAbrirHoja, filtrado, etiqueta = 'Buscar en tu estantería' }) {
  const raiz = useRef(null)
  const campo = useRef(null)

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
      <div role="group" aria-label="Cómo se ven" className="mandos-vistas" style={{ '--i': Math.max(0, VISTAS.findIndex(([m]) => m === vista)) }}>
        <i aria-hidden />
        {VISTAS.map(([modo, Icono, nombre]) => (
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

  getSnapshotBeforeUpdate(antes) {
    if (antes.clave === this.props.clave || !this.raiz || quieto()) return null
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

export function Titulo({ children, cuenta, estado = null, accion = null }) {
  return (
    <div className="flex min-h-11 items-center gap-2.5 pb-2 pt-6" data-seccion={estado || undefined}>
      <h3 className="font-display text-2xl font-bold leading-none tracking-[-0.02em]">{children}</h3>
      {cuenta != null && <span className="text-[17px] font-semibold tabular-nums" style={{ color: COLOR_DE_ESTADO[estado] || 'var(--color-ink-mute)' }}>{cuenta}</span>}
      {accion && <span className="ml-auto">{accion}</span>}
    </div>
  )
}

// Una sección a la vista. `fila`: en portadas, una sola fila que se desliza de
// lado, para que lo pendiente no entierre lo demás.
export const Seccion = memo(function Seccion({ titulo, estado, entries, vista, fila = false, conNota = false, onAbrir, generosDeAutor, accion = null }) {
  return (
    <section className="seccion">
      <Titulo estado={estado} cuenta={entries.length} accion={accion}>{titulo}</Titulo>
      {fila && vista === 'grid'
        ? <div className="fila-libros">{entries.map(e => <PortadaLibro key={e.id} entry={e} onAbrir={onAbrir} />)}</div>
        : <Coleccion entries={entries} vista={vista} conNota={conNota} onAbrir={onAbrir} generosDeAutor={generosDeAutor} />}
    </section>
  )
})

// Un año de lo leído (o lo dejado a medias): plegado enseña un montón con sus
// primeras portadas, que al abrirlo vuelan a su sitio. Lo de debajo se aparta
// solo con transform.
export const Plegado = memo(function Plegado({ titulo, detalle, estado = null, grande = false, abiertoDeEntrada = false, entries, vista, onAbrir, generosDeAutor }) {
  const [estadoLista, ponerLista] = useState(abiertoDeEntrada ? 'abierta' : 'cerrada')
  const raiz = useRef(null)
  const abierta = estadoLista === 'abierta'

  function alternar() {
    const sec = raiz.current
    const antes = sec.offsetHeight
    const desde = [...sec.querySelectorAll('[data-monton] > *')].map(m => m.getBoundingClientRect())
    const abre = !abierta
    flushSync(() => ponerLista(abre ? 'abierta' : quieto() ? 'cerrada' : 'cerrando'))
    if (quieto()) return
    const dy = antes - sec.offsetHeight
    // Todo lo que va detrás, hasta el final de los listados.
    for (let e = sec; e && !e.matches('[data-listados]'); e = e.parentElement) {
      for (let s = e.nextElementSibling; s; s = s.nextElementSibling) s.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 480, easing: MUELLE })
    }
    const lote = sec.querySelector('[data-lote]')
    if (!abre) {
      lote.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).onfinish = () => ponerLista(x => (x === 'cerrando' ? 'cerrada' : x))
      return
    }
    const cajas = [...lote.querySelectorAll('[data-tapa]')].slice(0, 15).map(e => [e, e.getBoundingClientRect()])
    cajas.forEach(([e, z], i) => {
      const a = desde[i], suyo = e.style.transform || ''
      if (a) moverDesde(e, vista === 'lomos' ? { left: a.left, top: a.top, width: z.width, height: z.height } : a, z, { duration: 520 })
      else e.animate([{ opacity: 0, transform: `translateY(-30px) scale(.9) ${suyo}` }, { opacity: 1, transform: suyo || 'none' }], { duration: 520, delay: 60 + i * 16, easing: MUELLE, fill: 'backwards' })
    })
  }

  return (
    <section ref={raiz} className="seccion" data-seccion={grande ? estado : undefined}>
      <button onClick={alternar} aria-expanded={abierta} className={`plegado-cabeza ${grande ? 'mt-3' : ''}`}>
        <b className={`font-display font-bold leading-none tracking-[-0.02em] ${grande ? 'text-2xl' : 'text-[22px]'}`}>{titulo}</b>
        <span className="text-[15px] text-ink-dim">{detalle}</span>
        <span data-monton className="monton">
          {entries.slice(0, 4).map(e => <Cover key={e.id} url={e.book.cover_url} priority realce={false} className="!rounded-[4px]" />)}
        </span>
        <IconChevron className={`h-[22px] w-[22px] shrink-0 text-ink-dim transition-transform duration-[450ms] ease-out-soft ${abierta ? 'rotate-180' : ''}`} />
      </button>
      {estadoLista !== 'cerrada' && (
        <div data-lote className="pb-5" style={estadoLista === 'cerrando' ? { position: 'absolute', left: 20, right: 20, top: '100%', pointerEvents: 'none' } : undefined}>
          <Coleccion entries={entries} vista={vista} conNota onAbrir={onAbrir} generosDeAutor={generosDeAutor} />
        </div>
      )}
    </section>
  )
})

const cuantos = n => `${n} ${n === 1 ? 'libro' : 'libros'}`

// Lo leído, por años. El más reciente, abierto.
export const Leidos = memo(function Leidos({ anos, vista, onAbrir, generosDeAutor }) {
  const total = anos.reduce((n, g) => n + g.items.length, 0)
  return (
    <div className="seccion">
      <Titulo estado="read" cuenta={total}>Leídos</Titulo>
      {anos.map(({ year, items }, i) => (
        <Plegado key={year} titulo={year === 'sin-fecha' ? 'Sin fecha' : year} detalle={cuantos(items.length)} abiertoDeEntrada={i === 0} entries={items} vista={vista} onAbrir={onAbrir} generosDeAutor={generosDeAutor} />
      ))}
    </div>
  )
})

// Todo junto, para una estantería personal. Buscando se enseña plano, sin años
// ni montones: lo que se quiere es ver los resultados.
export function SeccionesDeEstanteria({ grupos, orden, vista, buscando, conFiltros, onAbrir, generosDeAutor }) {
  const comun = { vista, onAbrir, generosDeAutor }
  if (buscando) {
    const read = grupos.readYearGroups.flatMap(g => g.items)
    const planas = { reading: ['Leyendo', grupos.reading], want: ['Por leer', grupos.want], read: ['Leídos', read], dropped: ['Dropeados', grupos.dropped] }
    return ['reading', ...orden.filter(id => id !== 'reading')].map(id => planas[id][1].length > 0 && (
      <Seccion key={`b-${id}`} titulo={planas[id][0]} estado={id} entries={planas[id][1]} conNota={id === 'read'} {...comun} />
    ))
  }
  return orden.map(id => {
    if (id === 'want' && grupos.want.length) return <Seccion key={id} titulo="Por leer" estado="want" entries={grupos.want} fila={!conFiltros} {...comun} />
    if (id === 'read' && grupos.readYearGroups.length) return <Leidos key={id} anos={grupos.readYearGroups} {...comun} />
    if (id === 'dropped' && grupos.dropped.length) return <Plegado key={id} grande titulo="Dropeados" estado="dropped" detalle={grupos.dropped.length} entries={grupos.dropped} {...comun} />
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
    <div aria-hidden className="pt-[68px]">
      <div className="rejilla-libros">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="aspect-[2/3] animate-pulse rounded-tapa bg-surface-2" />)}</div>
    </div>
  )
}

export const Coleccion = memo(function Coleccion({ entries, vista, onAbrir, generosDeAutor = null, conNota = false }) {
  if (vista === 'lomos') return <Lomos entries={entries} onAbrir={onAbrir} generosDeAutor={generosDeAutor} />
  if (vista === 'list') return <div>{entries.map(e => <FilaLibro key={e.id} entry={e} onAbrir={onAbrir} />)}</div>
  return <div className="rejilla-libros">{entries.map(e => <PortadaLibro key={e.id} entry={e} onAbrir={onAbrir} conNota={conNota} />)}</div>
})

const conComa = n => n.toLocaleString('es')

// Botones normales y no de Motion: con 300 libros en pantalla, 300 componentes
// de Motion cuestan 100 ms de bloqueo por cada tecla del buscador (medido).
const PortadaLibro = memo(function PortadaLibro({ entry, onAbrir, conNota = false }) {
  return (
    <button data-libro={entry.id} onPointerDown={() => prepararColor(entry)} onClick={ev => onAbrir(entry, ev.currentTarget)} aria-label={entry.book.title} className="libro-pulsa block w-full text-left">
      {/* `priority`: con carga perezosa, al bajar deprisa se veían llegar. */}
      <span data-tapa className="block"><Cover url={entry.book.cover_url} title={entry.book.title} priority /></span>
      {conNota && <span className="mt-[7px] block h-5 text-[13px] font-semibold leading-5 text-ink-dim">{entry.rating > 0 && `★ ${conComa(entry.rating)}`}</span>}
    </button>
  )
})

const FilaLibro = memo(function FilaLibro({ entry, onAbrir }) {
  const fechas = readingDatesLabel(entry), paginas = totalPages(entry)
  return (
    <button data-libro={entry.id} onPointerDown={() => prepararColor(entry)} onClick={ev => onAbrir(entry, ev.currentTarget)} className="libro-pulsa flex w-full items-center gap-4 py-2 text-left">
      <span data-tapa className="block w-[50px] shrink-0"><Cover url={entry.book.cover_url} priority /></span>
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
