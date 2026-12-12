import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usarPreferencia } from '../../../platform/preferencias'
import { usarEvento } from '../../../eventos/usarEvento'
import { useCapa } from '../../../platform/capas'
import { fogonazo, LuzQueSeApaga } from '../../../eventos/comun/encendibles'
import { Humo } from '../../../eventos/comun/piezas'
import { IconPlanta } from '../../../ui/icons'
import HojaInferior, { useHoja } from '../HojaInferior'
import { buscarHueco, usarArrastre } from './arrastre'
import { GRUPOS, PIEZAS } from './piezas'
import './decoracion.css'

// PRUEBA (rama prueba/estanteria-cozy, issue #129): la decoración que cada uno
// pone en su estantería. Solo con el estilo «Biblioteca» y la vista de lomos.
//
// Va con la cuenta, en la preferencia `decoracion`: una lista de piezas
//   { id, p, v, t, e, off, der, s, a }
//   p    qué es (clave de PIEZAS)      v    variante de color
//   t    talla: 0, 1 o 2               e    1 si está girada (espejo)
//   off  1 si es una luz apagada       der  1 si se aparta a la derecha
//   s    la sección donde está ('read:2025', 'want'…)
//   a    detrás de qué libro: el id de su entrada y, por si ese libro se va de
//        la sección, los de los anteriores. Vacía, al principio.
//
// Se ancla a libros y no a una posición: así aguanta que entren y salgan
// libros, que se filtre (la pieza se esconde con su libro) y que se reordene.
// Dos piezas detrás del mismo libro van en el orden de la lista.

const TALLAS = [0.74, 1, 1.28]
const NOMBRE_TALLAS = ['Pequeño', 'Mediano', 'Grande']
const ALTO_MAX = 178          // que quepa en la balda (ALTO_FILA, 190)
const ANTERIORES = 5          // cuántos libros de detrás se recuerdan
const SIN_PIEZAS = []

// Lo que se puede poner y ver ahora: lo de un evento, solo en su temporada.
const deAhora = (c, evento) => !c.evento || c.evento === evento

function medidas(pieza) {
  const c = PIEZAS[pieza.p]
  const escala = Math.min(TALLAS[pieza.t] ?? 1, ALTO_MAX / c.h)
  return { w: Math.round(c.w * escala), h: Math.round(c.h * escala) }
}

// La lista sin una pieza. Si era la que se apartaba a la derecha y llevaba otras
// detrás, la siguiente ocupa su papel: si no, se irían todas a la izquierda.
function sinPieza(lista, id) {
  const ida = lista.find(x => x.id === id)
  const resto = lista.filter(x => x.id !== id)
  if (!ida?.der) return resto
  const i = resto.findIndex((x, n) => n >= lista.indexOf(ida) && x.s === ida.s && x.a?.[0] === ida.a?.[0])
  if (i >= 0) resto[i] = { ...resto[i], der: 1 }
  return resto
}

// En qué sección cae un libro: las mismas que monta agruparEstanteria.
function seccionDe(e) {
  if (e.status === 'read') return `read:${e.finished_at ? e.finished_at.slice(0, 4) : 'sin-fecha'}`
  if (e.status === 'want_to_read') return 'want'
  if (e.status === 'dropped') return 'dropped'
  return 'reading'
}

const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

const DecoracionContext = createContext(null)
export const usarDecoracion = () => useContext(DecoracionContext)

// Los cambios se ven al momento y se guardan cuando se deja de tocar: cada
// guardado son dos viajes al servidor, y probando tallas y colores seguidos
// podían llegar desordenados.
function usarLista() {
  const [guardada, guardar] = usarPreferencia('decoracion', SIN_PIEZAS)
  const [borrador, setBorrador] = useState(null)
  const lista = borrador ?? guardada
  const ref = useRef({})
  ref.current = { lista: ref.current.lista ?? lista, guardar, reloj: ref.current.reloj, pendiente: ref.current.pendiente }
  if (!ref.current.pendiente) ref.current.lista = lista
  const volcar = useCallback(() => {
    clearTimeout(ref.current.reloj)
    if (!ref.current.pendiente) return
    ref.current.pendiente = false
    ref.current.guardar(ref.current.lista)
    setBorrador(null)
  }, [])
  const cambiar = useCallback(fn => {
    const nueva = fn(ref.current.lista)
    ref.current.lista = nueva
    ref.current.pendiente = true
    setBorrador(nueva)
    clearTimeout(ref.current.reloj)
    ref.current.reloj = setTimeout(volcar, 700)
  }, [volcar])
  useEffect(() => {
    const alOcultar = () => { if (document.visibilityState === 'hidden') volcar() }
    document.addEventListener('visibilitychange', alOcultar)
    return () => { document.removeEventListener('visibilitychange', alOcultar); volcar() }
  }, [volcar])
  return [lista, cambiar]
}

// Envuelve la Luniteca. El estado vive aquí y no en ella: lo que lleva dentro
// llega como `children`, así que decorar no la vuelve a renderizar entera,
// solo las baldas (que leen el contexto).
export function ProveedorDecoracion({ shelf, activa, children }) {
  const [lista, cambiar] = usarLista()
  const modo = useCapa()
  const catalogo = useHoja()
  const edicion = useHoja()
  const [moviendo, setMoviendo] = useState(null)
  const evento = usarEvento()?.id

  const decorando = activa && !!modo.abierta
  const cerrarModo = modo.cerrar
  useEffect(() => { if (!activa && modo.abierta) cerrarModo() }, [activa, modo.abierta, cerrarModo])
  useEffect(() => { if (!decorando) setMoviendo(null) }, [decorando])

  // Detrás de qué libro va cada pieza AHORA: el primero de los suyos que siga
  // en su sección.
  const porAncla = useMemo(() => {
    const donde = new Map((shelf || []).map(e => [e.id, seccionDe(e)]))
    const mapa = new Map()
    for (const pieza of lista) {
      if (!PIEZAS[pieza.p] || !deAhora(PIEZAS[pieza.p], evento)) continue
      const libro = pieza.a?.find(id => donde.get(id) === pieza.s)
      const clave = libro ?? `ini:${pieza.s}`
      if (!mapa.has(clave)) mapa.set(clave, [])
      mapa.get(clave).push(pieza)
    }
    return mapa
  }, [lista, shelf, evento])

  // `hueco`: { s, a, antesDe } — antesDe, la pieza delante de la que va.
  const colocar = useCallback((pieza, { hueco, der }) => cambiar(l => {
    const puesta = { ...(l.find(x => x.id === pieza.id) || pieza), s: hueco.s, a: hueco.a, der: der ? 1 : 0 }
    const resto = sinPieza(l, pieza.id)
    const i = hueco.antesDe ? resto.findIndex(x => x.id === hueco.antesDe) : -1
    // Si se pone delante de una apartada a la derecha, es ella la que se
    // aparta ahora, y la otra va detrás.
    if (der && i >= 0 && resto[i].der) resto[i] = { ...resto[i], der: 0 }
    return i < 0 ? [...resto, puesta] : [...resto.slice(0, i), puesta, ...resto.slice(i)]
  }), [cambiar])
  const retocar = useCallback((id, cambios) => cambiar(l => l.map(x => (x.id === id ? { ...x, ...cambios } : x))), [cambiar])
  const quitar = useCallback(id => cambiar(l => sinPieza(l, id)), [cambiar])

  const abrirCatalogo = catalogo.abrir, abrirEdicion = edicion.abrir
  const tocarHueco = useCallback(sitio => {
    if (moviendo) {
      colocar(moviendo, sitio)
      setMoviendo(null)
    } else abrirCatalogo(sitio)
  }, [moviendo, colocar, abrirCatalogo])
  const tocarPieza = useCallback((pieza, final) => abrirEdicion({ id: pieza.id, final }), [abrirEdicion])

  const abrirModo = modo.abrir
  const valor = useMemo(() => ({
    porAncla, decorando, moviendo, eligiendo: !!catalogo.abierta, activa,
    tocarHueco, tocarPieza, retocar, colocar, abrirModo, cerrarModo,
  }), [porAncla, decorando, moviendo, catalogo.abierta, activa, tocarHueco, tocarPieza, retocar, colocar, abrirModo, cerrarModo])

  // Lo último que enseñaron las hojas, para que no se vacíen mientras bajan.
  const ultima = useRef(null)
  if (edicion.abierta) ultima.current = edicion.abierta
  const editada = lista.find(x => x.id === ultima.current?.id)
  const ultimaPieza = useRef(null)
  if (editada) ultimaPieza.current = editada

  return (
    <DecoracionContext.Provider value={valor}>
      {children}
      {activa && (
        <>
          <BarraDecorar
            abierta={decorando}
            moviendo={moviendo}
            hayPiezas={lista.length > 0}
            onListo={() => (moviendo ? setMoviendo(null) : cerrarModo())}
            onSola={() => cambiar(() => decorarSola(shelf || [], evento))}
            onVaciar={() => cambiar(() => [])}
          />
          <HojaInferior abierta={!!catalogo.abierta} titulo="¿Qué ponemos aquí?" onCerrar={catalogo.cerrar}>
            <Catalogo
              evento={evento}
              onElegir={p => {
                const sitio = catalogo.abierta
                if (!sitio) return
                // Al principio de la balda, el sujetalibros va mirando al otro lado.
                colocar({ id: nuevoId(), p, v: 0, t: 1, e: p === 'sujetalibros' && !sitio.hueco.a.length ? 1 : 0 }, sitio)
                catalogo.cerrar()
              }}
            />
          </HojaInferior>
          <HojaInferior abierta={!!edicion.abierta} titulo={ultimaPieza.current ? PIEZAS[ultimaPieza.current.p].nombre : ''} onCerrar={edicion.cerrar}>
            {ultimaPieza.current && (
              <Edicion
                pieza={ultimaPieza.current}
                final={ultima.current?.final}
                onRetocar={cambios => retocar(ultimaPieza.current.id, cambios)}
                onMover={() => { setMoviendo(ultimaPieza.current); edicion.cerrar() }}
                onQuitar={() => { quitar(ultimaPieza.current.id); edicion.cerrar() }}
              />
            )}
          </HojaInferior>
        </>
      )}
    </DecoracionContext.Provider>
  )
}

// Para quien no quiera empezar de cero: unas cuantas piezas repartidas por
// todas las secciones, sin repetir hasta gastar el catálogo.
function decorarSola(shelf, evento) {
  const mezclar = l => l.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1])
  let bolsa = []
  const sacar = () => { if (!bolsa.length) bolsa = mezclar(Object.keys(PIEZAS).filter(p => p !== 'sujetalibros' && deAhora(PIEZAS[p], evento))); return bolsa.pop() }
  const secciones = new Map()
  for (const e of shelf) {
    const s = seccionDe(e)
    if (!secciones.has(s)) secciones.set(s, [])
    secciones.get(s).push(e)
  }
  const piezas = []
  for (const [s, libros] of secciones) {
    // El orden en que se ven, que en «Por leer» no es el de llegada, da igual:
    // salen repartidas de todas formas.
    for (let i = 2 + Math.floor(Math.random() * 4); i < libros.length; i += 7 + Math.floor(Math.random() * 5)) {
      const p = sacar()
      piezas.push({ id: nuevoId(), p, v: Math.floor(Math.random() * PIEZAS[p].colores), t: Math.random() < 0.3 ? 0 : 1, e: Math.random() < 0.4 ? 1 : 0, s, a: [libros[i].id] })
    }
  }
  return piezas
}

// ── En la balda ─────────────────────────────────────────────────────────

// Las piezas que van detrás de un libro (o al principio de la sección).
export function PiezasDe({ ancla, alto, final = false }) {
  const deco = usarDecoracion()
  const piezas = deco?.porAncla.get(ancla)
  if (!piezas) return null
  return piezas.map(p => (
    <PiezaEnBalda key={p.id} pieza={p} alto={alto} final={final} decorando={deco.decorando} moviendose={deco.moviendo?.id === p.id} onEditar={deco.tocarPieza} onRetocar={deco.retocar} onColocar={deco.colocar} />
  ))
}

const PiezaEnBalda = memo(function PiezaEnBalda({ pieza, alto, final, decorando, moviendose, onEditar, onRetocar, onColocar }) {
  const { nombre, luz, dura, dice, humo, Dibujo } = PIEZAS[pieza.p]
  const { w, h } = medidas(pieza)
  const encendida = !pieza.off
  const capaLuz = useRef(null)
  // Al tocarla hace lo suyo: mientras dura lleva .deco-toque (ver G en
  // piezas.jsx). Las que no son luces no se interrumpen a medias.
  const [tocada, setTocada] = useState(0)
  const [apagones, setApagones] = useState([])
  // Mantenida pulsada, se arrastra a otro sitio.
  const [arrastrada, setArrastrada] = useState(false)
  const arrastre = usarArrastre(pieza.id, { onCambio: setArrastrada, onSoltar: sitio => onColocar(pieza, sitio) })
  useEffect(() => {
    if (!tocada) return
    const id = setTimeout(() => setTocada(0), dura)
    return () => clearTimeout(id)
  }, [tocada, dura])
  const dibujo = (
    <span className="block h-full w-full" style={pieza.e ? { transform: 'scaleX(-1)' } : undefined}>
      <Dibujo v={pieza.v || 0} encendida={encendida} />
    </span>
  )
  return (
    <div
      data-pieza-deco={pieza.id}
      className="deco pointer-events-none relative z-[1] flex shrink-0 items-end px-0.5"
      style={{ height: alto, marginLeft: final && pieza.der ? 'auto' : undefined }}
    >
      <span className="deco-pie relative block" style={{ width: w, height: h }}>
        {luz && (
          <LuzQueSeApaga capa={capaLuz} encendida={encendida} x={pieza.e ? `${100 - parseFloat(luz.x)}%` : luz.x} y={luz.y} tam={h * luz.tam} />
        )}
        <button
          {...arrastre}
          type="button"
          aria-label={decorando ? `Cambiar ${nombre}` : luz ? `${encendida ? 'Apagar' : 'Encender'} ${nombre}` : dice}
          onClick={() => {
            if (decorando) return onEditar(pieza, final)
            if (!luz) return tocada || setTocada(Date.now())
            setTocada(Date.now())
            if (!encendida) fogonazo(capaLuz)
            else if (humo) setApagones(l => [...l, Date.now()])
            onRetocar(pieza.id, { off: encendida ? 1 : 0 })
          }}
          className={`pointer-events-auto relative block h-full w-full [touch-action:manipulation] ${decorando ? 'deco-marcada' : tocada ? `deco-toque ${encendida ? 'deco-on' : 'deco-off'}` : ''} ${moviendose || arrastrada ? 'deco-moviendose' : ''} deco-agarre`}
        >
          {dibujo}
        </button>
        {apagones.map(id => humo.map(([x, y], i) => (
          <Humo key={`${id}-${i}`} style={{ left: x, top: y }} onFin={i ? undefined : () => setApagones(l => l.filter(n => n !== id))} />
        )))}
      </span>
    </div>
  )
})

// Decorando, la balda entera se toca: donde caiga el dedo, el hueco más
// cercano entre dos cosas. Los huecos de verdad miden 6px y no hay quien los
// acierte, y abrir sitio para un botón en cada uno movería todos los libros.
// Devuelve lo que hay que ponerle al contenedor y la marca de dónde va.
export function usarHuecos() {
  const deco = usarDecoracion()
  const marca = useRef(null)
  const decorando = !!deco?.decorando
  const eligiendo = !!deco?.eligiendo

  // En coordenadas de la balda, que es donde está la marca.
  const buscar = (caja, x, y) => {
    const base = caja.getBoundingClientRect()
    const sitio = buscarHueco(caja, x, y, { sin: deco.moviendo?.id, anteriores: ANTERIORES })
    return sitio && { ...sitio, x: sitio.x - base.left, y: sitio.y - base.top }
  }
  const marcar = sitio => {
    const m = marca.current
    if (!m) return
    m.style.opacity = sitio ? 1 : 0
    if (sitio) m.style.transform = `translate(${sitio.x}px, ${sitio.y}px)`
  }
  useEffect(() => { if (!eligiendo) marcar(null) }, [eligiendo, decorando])

  if (!decorando) return { caja: null, marca: null }
  return {
    caja: {
      // En captura: el toque no llega al libro, que se abriría.
      onClickCapture: ev => {
        if (!deco.moviendo && ev.target.closest('[data-pieza-deco] button')) return
        ev.preventDefault()
        ev.stopPropagation()
        let x = ev.clientX, y = ev.clientY
        if (!ev.detail) {   // con el teclado no hay coordenadas: detrás de lo enfocado
          const r = ev.target.getBoundingClientRect()
          x = r.right; y = r.bottom - 1
        }
        const sitio = buscar(ev.currentTarget, x, y)
        if (!sitio) return
        marcar(sitio)
        deco.tocarHueco(sitio)
      },
      onPointerMove: ev => { if (ev.pointerType === 'mouse' && !eligiendo) marcar(buscar(ev.currentTarget, ev.clientX, ev.clientY)) },
      onPointerLeave: ev => { if (ev.pointerType === 'mouse' && !eligiendo) marcar(null) },
    },
    marca: <span ref={marca} aria-hidden className="deco-marca"><i>+</i></span>,
  }
}

// El adorno que acompaña al libro en su ficha (BookDetail.jsx): uno pequeño,
// siempre el mismo para cada libro. Hace lo suyo al tocarlo, y nada más.
const DE_FICHA = ['palmatoria', 'cactus', 'taza', 'arena', 'suculenta', 'buho', 'reloj']
export function AdornoDeFicha({ libroId }) {
  const p = DE_FICHA[libroId % DE_FICHA.length]
  const { w, h, luz, dura, dice, colores, nombre, Dibujo } = PIEZAS[p]
  const [tocada, setTocada] = useState(false)
  const [apagada, setApagada] = useState(false)
  useEffect(() => {
    if (!tocada) return
    const id = setTimeout(() => setTocada(false), dura)
    return () => clearTimeout(id)
  }, [tocada, dura])
  return (
    <span className="deco deco-pie ficha-adorno" style={{ width: w, height: h }}>
      {luz && <LuzQueSeApaga encendida={!apagada} x={luz.x} y={luz.y} tam={h * luz.tam} />}
      <button
        type="button"
        aria-label={luz ? `${apagada ? 'Encender' : 'Apagar'} ${nombre}` : dice}
        onClick={() => { setTocada(true); if (luz) setApagada(!apagada) }}
        className={`relative block h-full w-full [touch-action:manipulation] ${tocada ? 'deco-toque deco-on' : ''}`}
      >
        <Dibujo v={Math.floor(libroId / DE_FICHA.length) % colores} encendida={!apagada} />
      </button>
    </span>
  )
}

// ── Los mandos ──────────────────────────────────────────────────────────

export function BotonDecorar({ Boton }) {
  const deco = usarDecoracion()
  if (!deco?.activa) return null
  return (
    <Boton activo={deco.decorando} onClick={() => (deco.decorando ? deco.cerrarModo() : deco.abrirModo())} etiqueta="Decorar la estantería" className="deco-boton ml-1">
      <IconPlanta className="h-[19px] w-[19px]" />
    </Boton>
  )
}

function BarraDecorar({ abierta, moviendo, hayPiezas, onListo, onSola, onVaciar }) {
  const [seguro, setSeguro] = useState(false)
  useEffect(() => {
    if (!seguro) return
    const id = setTimeout(() => setSeguro(false), 3500)
    return () => clearTimeout(id)
  }, [seguro])
  return createPortal(
    <div className="deco-barra pb-kb-fijo" data-abierta={abierta || undefined} inert={!abierta}>
      <div className="mini-reproductor mx-auto mb-3 flex max-w-[460px] items-center gap-2 rounded-[22px] py-2.5 pl-4 pr-2.5">
        <p className="min-w-0 flex-1 text-[13px] leading-snug text-ink-dim">
          {moviendo ? 'Toca dónde quieres ponerlo.' : hayPiezas ? 'Toca entre dos libros para poner algo, o un adorno para cambiarlo. Para moverlo, mantenlo pulsado y arrástralo.' : 'Toca entre dos libros para poner algo.'}
        </p>
        {!moviendo && (hayPiezas ? (
          <button
            onClick={() => { if (seguro) onVaciar(); setSeguro(!seguro) }}
            className={`shrink-0 rounded-full px-3 py-2 text-[13px] font-semibold ${seguro ? 'bg-danger/15 text-danger' : 'text-ink-mute active:bg-surface-2'}`}
          >
            {seguro ? '¿Seguro?' : 'Quitar todo'}
          </button>
        ) : (
          <button onClick={onSola} className="shrink-0 rounded-full px-3 py-2 text-[13px] font-semibold text-accent active:bg-accent/10">Hazlo por mí</button>
        ))}
        <button onClick={onListo} className="shrink-0 rounded-full bg-accent px-4 py-2 text-[13px] font-semibold text-on-accent active:bg-accent/90">
          {moviendo ? 'Cancelar' : 'Listo'}
        </button>
      </div>
    </div>,
    document.body,
  )
}

const ficha = 'shrink-0 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors'
const puesta = 'bg-accent text-on-accent'
const suelta = 'bg-surface-2 text-ink-dim'

function Catalogo({ onElegir, evento }) {
  const [grupo, setGrupo] = useState(null)
  return (
    <div className="mx-auto max-w-[760px]">
      <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-3 [scrollbar-width:none]">
        {[{ id: null, nombre: 'Todo' }, ...GRUPOS.filter(g => deAhora(g, evento))].map(g => (
          <button key={g.nombre} onClick={() => setGrupo(g.id)} aria-pressed={grupo === g.id} className={`${ficha} ${grupo === g.id ? puesta : suelta}`}>{g.nombre}</button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {Object.entries(PIEZAS).filter(([, c]) => deAhora(c, evento) && (!grupo || c.grupo === grupo)).map(([p, c]) => (
          <button key={p} onClick={() => onElegir(p)} className="text-center active:opacity-75">
            {/* Todas a la misma escala: lo que se ve aquí es lo grande que es. */}
            <span className="deco deco-vitrina flex h-[126px] items-end justify-center">
              <span className="deco-pie relative block" style={{ width: c.w * 0.66, height: c.h * 0.66 }}><c.Dibujo v={0} encendida /></span>
            </span>
            <span className="mt-1 block truncate text-xs text-ink-dim">{c.nombre}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function Edicion({ pieza, final, onRetocar, onMover, onQuitar }) {
  const { colores, Dibujo } = PIEZAS[pieza.p]
  const { w, h } = medidas(pieza)
  return (
    <div className="mx-auto max-w-[560px] space-y-4">
      <div className="deco deco-vitrina flex h-[196px] items-end justify-center">
        <span className="deco-pie relative block" style={{ width: w, height: h, transform: pieza.e ? 'scaleX(-1)' : undefined }}><Dibujo v={pieza.v || 0} encendida={!pieza.off} /></span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {NOMBRE_TALLAS.map((n, t) => (
          <button key={n} onClick={() => onRetocar({ t })} aria-pressed={pieza.t === t} className={`${ficha} ${pieza.t === t ? puesta : suelta}`}>{n}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {colores > 1 && <button onClick={() => onRetocar({ v: ((pieza.v || 0) + 1) % colores })} className={`${ficha} ${suelta}`}>Otro color</button>}
        <button onClick={() => onRetocar({ e: pieza.e ? 0 : 1 })} className={`${ficha} ${suelta}`}>Girar</button>
        {final && <button onClick={() => onRetocar({ der: pieza.der ? 0 : 1 })} aria-pressed={!!pieza.der} className={`${ficha} ${pieza.der ? puesta : suelta}`}>A la derecha del todo</button>}
      </div>
      <div className="flex gap-2 border-t border-line pt-4">
        <button onClick={onMover} className="flex-1 rounded-full bg-accent/12 py-2.5 text-sm font-semibold text-accent active:bg-accent/20">Mover</button>
        <button onClick={onQuitar} className="flex-1 rounded-full bg-danger/10 py-2.5 text-sm font-semibold text-danger active:bg-danger/20">Quitar</button>
      </div>
    </div>
  )
}
