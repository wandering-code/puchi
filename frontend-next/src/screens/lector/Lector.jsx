import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './lector.css'
import { api } from '../../platform/api'
import { useCapa } from '../../platform/capas'
import { usarPreferencia } from '../../platform/preferencias'
import { ponerBarraDelLector } from '../../platform/tema'
import { usarMantener } from '../../ui/mantener'
import { algoEncima } from '../../ui/barra'
import { IconCheck, IconChevron, IconList, IconMarcador, IconSearch, IconTrash } from '../../ui/icons'
import HojaInferior from '../luniteca/HojaInferior'
import { Segmentos } from '../luniteca/editores'
import { paginaDesdeLado, statusPatch } from '../luniteca/shelf'
import { COLORES, PRIMERO } from './colores'
import HojaNota from './HojaNota'
import { apuntarFrac, cambiarSubrayado, ponerSubrayados, quitarSubrayado, subrayar, usarSubrayados } from './datos'
import ListaSubrayados from './ListaSubrayados'
import { conAjuste, crearNumeracion, paginasDeLaFicha, porDondeSeAbre, enDocumento, enElIndice, enElLibro } from './numeracion'
import { crearPaginador } from './paginador'

// El lector: el libro a pantalla completa, página a página. Los lados pasan de
// página, el centro enseña los mandos. El movimiento, entero, en paginador.js.
//
// La página es la del libro (numeracion.js), la misma que la de la ficha, y lo
// que se lee aquí la va moviendo. Saltar por el índice no: eso no es leer.
const FONDOS = {
  claro:  { nombre: 'Claro',  fondo: '#ffffff', tinta: '#1b1517', suave: '#6f6669', tarjeta: '#f3eff0', acento: '#a8482c' },
  sepia:  { nombre: 'Sepia',  fondo: '#f6ecd9', tinta: '#3a2c1d', suave: '#7b6850', tarjeta: '#eadcc2', acento: '#97451f' },
  oscuro: { nombre: 'Oscuro', fondo: '#141214', tinta: '#d8d1d0', suave: '#968d8f', tarjeta: '#272326', acento: '#eb9a7b' },
}
const LETRAS = {
  clasica: ['Clásica', 'ui-serif, "New York", "Iowan Old Style", Charter, Georgia, serif'],
  limpia:  ['Limpia', 'var(--font-sans)'],
  libro:   ['Del libro', null],
}
const TAM = [14, 15, 16, 17, 18, 19.5, 21, 23, 25, 28, 32], LADOS = [14, 24, 38], LINEAS = [1.35, 1.55, 1.8]
const GUSTOS = { letra: 'clasica', tam: 4, lado: 1, linea: 1, fondo: null }
// Lo ancho que puede ser un renglón sin que cueste encontrar el siguiente.
const RENGLON = 620

// `desde`: por dónde abrirlo, si no es por donde se dejó. `onLugar`: dónde se está.
// `deLaFicha`: `desde` es algo subrayado, y no el libro abierto en 3D.
export default function Lector({ entry, abierta, desde = null, deLaFicha = false, onCerrar, onFuera, onActualizar, onLugar }) {
  const id = entry.book.id
  const [guardados, ponerGustos] = usarPreferencia('lector', null)
  const gustos = { ...GUSTOS, ...guardados }
  const cambiar = x => ponerGustos({ ...gustos, ...x })
  const color = FONDOS[gustos.fondo] || FONDOS[document.documentElement.dataset.tema === 'oscuro' ? 'oscuro' : 'claro']

  const [libro, setLibro] = useState(null)
  const [error, setError] = useState(null)
  const [lugar, setLugar] = useState(null)
  const [mandos, setMandos] = useState(false)
  const [marcas, setMarcas] = useState([])
  // Un salto se puede deshacer: { texto, sitio }.
  const [aviso, setAviso] = useState(null)
  // En qué página de su libro cae cada punto, dicho a mano (numeracion.js).
  const [ajustes, setAjustes] = useState([])
  const subrayados = usarSubrayados(id)
  const [elegido, setElegido] = useState(null)
  const indice = useCapa(), buscar = useCapa(), aspecto = useCapa(), nota = useCapa(), ajustar = useCapa(), fin = useCapa()
  const caja = useRef(null), motor = useRef(null)
  const { lado: ladoFicha, paginas } = paginasDeLaFicha(entry)
  const numeros = useMemo(() => libro && crearNumeracion(libro, paginas, ajustes), [libro, paginas, ajustes])

  // ── Entrar y salir ──
  const [dentro, setDentro] = useState(false)
  useEffect(() => {
    if (!abierta) { setDentro(false); const t = setTimeout(onFuera, 360); return () => clearTimeout(t) }
    const t = requestAnimationFrame(() => requestAnimationFrame(() => setDentro(true)))
    return () => cancelAnimationFrame(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta])
  useEffect(() => (abierta ? algoEncima() : undefined), [abierta])
  useEffect(() => { if (!dentro) return; ponerBarraDelLector(color.fondo); return () => ponerBarraDelLector(null) }, [dentro, color.fondo])
  // Leyendo no se toca la pantalla en un buen rato: que no se apague.
  useEffect(() => {
    if (!abierta || !navigator.wakeLock) return
    let candado = null, vivo = true
    const coger = () => { if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').then(c => { if (vivo) candado = c; else c.release() }).catch(() => {}) }
    coger()
    document.addEventListener('visibilitychange', coger)
    return () => { vivo = false; document.removeEventListener('visibilitychange', coger); candado?.release().catch(() => {}) }
  }, [abierta])

  // ── Guardar por dónde se va ──
  const porGuardar = useRef(null), reloj = useRef(0)
  const guardar = useCallback(() => {
    clearTimeout(reloj.current)
    const x = porGuardar.current
    porGuardar.current = null
    if (!x) return
    apuntarFrac(id, x.frac)
    api(`/epubs/book/${id}/position`, { method: 'PUT', body: x.body, keepalive: true }).catch(e => {
      // Sin red se guarda con la siguiente página. Si el EPUB es otro, ya no vale.
      if (e.status !== 409) porGuardar.current ||= x
    })
  }, [id])
  useEffect(() => {
    const alOcultar = () => { if (document.visibilityState === 'hidden') guardar() }
    document.addEventListener('visibilitychange', alOcultar)
    return () => { document.removeEventListener('visibilitychange', alOcultar); guardar() }
  }, [guardar])
  useEffect(() => { if (!abierta) guardar() }, [abierta, guardar])

  // ── El libro ──
  useEffect(() => {
    let vivo = true
    api(`/epubs/book/${id}`).then(l => { if (vivo) { setLibro(l); setMarcas(l.bookmarks); ponerSubrayados(id, l.highlights || []); setAjustes(l.page_anchors || []) } }).catch(e => { if (vivo) setError(e.message) })
    return () => { vivo = false }
  }, [id])

  const vivos = useRef({})
  vivos.current = { gustos, color, numeros, libro, subrayados }
  const alPasar = useRef(null)
  alPasar.current = l => {
    setLugar(l)
    onLugar?.(l)
    const g = enElLibro(libro, l), pagina = l.final ? numeros.total : numeros.pagina(g)
    porGuardar.current = { frac: g / libro.total, body: { v: libro.v, doc: l.doc, car: l.car, page: l.leyendo ? paginaDesdeLado(entry, ladoFicha, pagina) : undefined } }
    clearTimeout(reloj.current)
    reloj.current = setTimeout(guardar, 1500)
    if (l.leyendo) { setMandos(false); setAviso(a => (a && --a.quedan > 0 ? a : null)) }
  }
  const ir = useRef(null)
  ir.current = async (sitio, { deshacer = true, senal } = {}) => {
    const antes = motor.current.donde()
    setMandos(false)
    try {
      await motor.current.ir(sitio.doc, sitio.car, { senal })
      setAviso(deshacer ? { texto: `Volver a la página ${numeros.pagina(enElLibro(libro, antes))}`, sitio: antes, quedan: 2 } : null)
    } catch (e) { setError(e.message) }
  }

  useEffect(() => {
    if (!libro) return
    const el = caja.current
    const traidos = new Map()
    const m = crearPaginador({
      caja: el, docs: libro.docs.length,
      cargar: n => {
        if (!traidos.has(n)) traidos.set(n, api(`/epubs/book/${id}/doc/${n}?v=${libro.v}`).catch(e => { traidos.delete(n); throw e }))
        return traidos.get(n)
      },
      urlDe: p => `/api/epubs/book/${id}/image?path=${encodeURIComponent(p)}&v=${libro.v}`,
      medidas: () => {
        const { gustos: g, color: c } = vivos.current, ancho = Math.floor(el.clientWidth), e = getComputedStyle(el)
        return {
          ancho, alto: Math.floor(el.clientHeight), arriba: parseFloat(e.getPropertyValue('padding-top')), abajo: parseFloat(e.getPropertyValue('padding-bottom')),
          lado: Math.max(LADOS[g.lado], Math.round((ancho - RENGLON) / 2)), letra: TAM[g.tam], interlineado: LINEAS[g.linea],
          fuente: LETRAS[g.letra]?.[1], tinta: 'var(--lec-tinta)', fondo: 'transparent', papel: 'var(--lec-fondo)', mezcla: c === FONDOS.sepia ? 'multiply' : 'normal', acento: 'var(--lec-acento)',
        }
      },
      alPasar: l => alPasar.current(l),
      alTocar: () => setMandos(x => !x),
      alEnlace: (doc, car) => ir.current({ doc, car }),
      alElegir: x => { setElegido(x); if (x) setMandos(false) },
      alLimite: lado => { if (lado > 0) fin.abrir() },
    })
    motor.current = m
    m.subrayar(vivos.current.subrayados)
    const n = crearNumeracion(libro, paginas, libro.page_anchors), empieza = desde || porDondeSeAbre(libro, n, entry)
    m.ir(empieza.doc, empieza.car, { animar: false })
      .then(() => {
        // Se ha seguido en papel, y se ha abierto por ahí: se puede volver.
        if ((!desde || deLaFicha) && libro.pos && empieza !== libro.pos) setAviso({ texto: `${desde ? '' : 'Como en tu ficha. '}Volver a la página ${n.pagina(enElLibro(libro, libro.pos))}`, sitio: libro.pos, quedan: 2 })
      })
      .catch(e => setError(e.message))
    let antes = `${el.clientWidth}x${el.clientHeight}`, t = 0
    const mira = new ResizeObserver(() => {
      const ahora = `${el.clientWidth}x${el.clientHeight}`
      if (ahora === antes) return
      antes = ahora
      clearTimeout(t); t = setTimeout(() => m.recolocar(), 80)
    })
    mira.observe(el)
    return () => { clearTimeout(t); mira.disconnect(); m.quitar(); motor.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libro, id])
  useEffect(() => { motor.current?.subrayar(subrayados) }, [subrayados])
  const reparto = [gustos.letra, gustos.tam, gustos.lado, gustos.linea, color.fondo].join()
  const repartido = useRef(reparto)
  useEffect(() => { if (repartido.current === reparto) return; repartido.current = reparto; motor.current?.recolocar() }, [reparto])

  const hojas = indice.abierta || buscar.abierta || aspecto.abierta || nota.abierta || ajustar.abierta || fin.abierta
  useEffect(() => {
    if (!abierta || hojas) return
    const alPulsar = ev => {
      if (ev.target.closest?.('input, textarea, [role="slider"]')) return
      if (['ArrowRight', 'PageDown', ' '].includes(ev.key)) { ev.preventDefault(); motor.current?.pasar(1) } else if (['ArrowLeft', 'PageUp'].includes(ev.key)) { ev.preventDefault(); motor.current?.pasar(-1) }
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [abierta, hojas])

  // ── Lo que se enseña ──
  const listo = !!(libro && lugar && numeros)
  const g = listo ? enElLibro(libro, lugar) : 0
  const pagina = listo ? (lugar.final ? numeros.total : numeros.pagina(g)) : 0
  const cap = listo ? enElIndice(libro, lugar) : -1
  const siguiente = listo ? libro.toc.slice(cap + 1).find(x => x.doc > lugar.doc || x.car > lugar.car) : null
  const quedan = listo ? (siguiente ? numeros.pagina(enElLibro(libro, siguiente)) : numeros.total) - pagina : 0
  // Un marcador es de esta pantalla si empieza en ella.
  const marcaAqui = listo ? marcas.findIndex(x => x.doc === lugar.doc && x.car === lugar.car) : -1
  const guardarMarcas = nuevas => {
    const antes = marcas
    setMarcas(nuevas)
    api(`/epubs/book/${id}/bookmarks`, { method: 'PUT', body: { v: libro.v, bookmarks: nuevas } }).catch(e => { setMarcas(antes); setError(e.message) })
  }
  const tinta = COLORES[gustos.tinta] ? gustos.tinta : PRIMERO
  const alSubrayar = async (elegido, color, note = null) => {
    const { doc } = elegido, pisa = subrayados.filter(x => x.doc === doc && x.car < elegido.fin && x.fin > elegido.car)
    // Si pisa otros, se hace uno solo.
    const car = Math.min(elegido.car, ...pisa.map(x => x.car)), fin = Math.max(elegido.fin, ...pisa.map(x => x.fin))
    const nuevo = { doc, car, fin, texto: motor.current.texto(car, fin), page: numeros.pagina(enElLibro(libro, { doc, car })), color, note }, antes = subrayados
    ponerSubrayados(id, [...subrayados.filter(x => !pisa.includes(x)), { ...nuevo, id: 'nuevo' }])
    motor.current.soltar()
    try { await subrayar(id, { v: libro.v, ...nuevo }) } catch (e) { ponerSubrayados(id, antes); setError(e.message) }
  }
  const alTinta = color => {
    if (color !== tinta) cambiar({ tinta: color })
    if (!elegido.id) return alSubrayar(elegido, color)
    motor.current.soltar()
    cambiarSubrayado(id, elegido.id, { color }).catch(e => setError(e.message))
  }
  const alNota = (x, note) => { if (x.id) cambiarSubrayado(id, x.id, { note }).catch(e => setError(e.message)); else alSubrayar(x, tinta, note) }
  const alQuitar = x => { motor.current?.soltar(); quitarSubrayado(id, x.id).catch(e => setError(e.message)) }
  const guardarAjustes = nuevos => {
    const antes = ajustes
    setAjustes(nuevos)
    const suyas = crearNumeracion(libro, paginas, nuevos), pages = {}
    const puestos = subrayados.map(x => { if (x.doc == null) return x; const page = suyas.pagina(enElLibro(libro, x)); pages[x.id] = page; return { ...x, page } })
    ponerSubrayados(id, puestos)
    api(`/epubs/book/${id}/page-anchors`, { method: 'PUT', body: { v: libro.v, page_anchors: nuevos, pages } }).catch(e => { setAjustes(antes); ponerSubrayados(id, subrayados); setError(e.message) })
  }
  const marcar = () => guardarMarcas(marcaAqui >= 0 ? marcas.filter((_, i) => i !== marcaAqui)
    : [...marcas, { doc: lugar.doc, car: lugar.car, texto: motor.current.muestra() }].sort((a, b) => a.doc - b.doc || a.car - b.car))

  return createPortal(
    <div
      className="lector" data-sobre-3d={desde && !deLaFicha ? '' : undefined} role="dialog" aria-label={`Leyendo ${entry.book.title}`} inert={!abierta || undefined} data-dentro={dentro || undefined} data-mandos={mandos || undefined} data-aviso={(listo && (aviso || error)) ? '' : undefined}
      style={{ '--lec-fondo': color.fondo, '--lec-tinta': color.tinta, '--lec-suave': color.suave, '--lec-tarjeta': color.tarjeta, '--lec-acento': color.acento, ...Object.fromEntries(Object.entries(COLORES).map(([k, c]) => [`--lec-m-${k}`, c[Object.keys(FONDOS).find(f => FONDOS[f] === color)]])) }}
    >
      <p className="lec-cabeza" aria-hidden>{libro?.toc[cap]?.t || entry.book.title}</p>
      <div ref={caja} className="lec-caja" data-listo={listo || undefined} />
      {!listo && !error && <p className="lec-espera" role="status">Abriendo el libro…</p>}
      {error && !listo && <div className="lec-espera" role="alert"><p>{error}</p><button onClick={onCerrar}>Volver</button></div>}
      {listo && (
        <p className="lec-pie" aria-live="off">
          <span>{pagina} de {numeros.total}</span>
          <span>{quedan > 0 ? `${quedan === 1 ? 'Queda 1 página' : `Quedan ${quedan} páginas`} del capítulo` : ''}</span>
        </p>
      )}

      <div className="lec-arriba" inert={!mandos || undefined}>
        <button onClick={onCerrar} aria-label="Cerrar el lector"><IconChevron className="h-5 w-5" /></button>
        <strong>{entry.book.title}</strong>
        <button onClick={() => buscar.abrir()} disabled={!listo} aria-label="Buscar en el libro"><IconSearch className="h-5 w-5" /></button>
        <button onClick={marcar} disabled={!listo} aria-pressed={marcaAqui >= 0} aria-label={marcaAqui >= 0 ? 'Quitar el marcador' : 'Poner un marcador aquí'}><IconMarcador className="h-5 w-5" /></button>
      </div>
      {listo && (
        <div className="lec-abajo" inert={!mandos || undefined}>
          <Regla pagina={pagina} total={numeros.total} onIr={n => ir.current(enDocumento(libro, numeros.sitio(n)))} capitulo={n => libro.toc[enElIndice(libro, enDocumento(libro, numeros.sitio(n)))]?.t} />
          <div className="lec-botones">
            <button onClick={() => indice.abrir()}><IconList className="h-5 w-5" />Índice</button>
            <button onClick={() => aspecto.abrir()}><b aria-hidden>Aa</b>Letra y fondo</button>
          </div>
          <button className="lec-ajustar" onClick={() => ajustar.abrir()}>¿No es la página de tu libro? Ajustar</button>
        </div>
      )}
      {aviso && listo && <button key={aviso.texto} className="lec-aviso" onClick={() => ir.current(aviso.sitio, { deshacer: false })}>{aviso.texto}</button>}
      {error && listo && <button className="lec-aviso" role="alert" onClick={() => setError(null)}>{error}</button>}

      {elegido && listo && <MenuElegido key={`${elegido.doc}-${elegido.car}-${elegido.fin}`} elegido={elegido} suyo={subrayados.find(x => x.id === elegido.id)} onTinta={alTinta} onNota={x => { nota.abrir(x); motor.current.soltar() }} onQuitar={() => alQuitar(elegido)} onCopiado={() => motor.current?.soltar()} />}

      {listo && <>
        <HojaNota capa={nota} onGuardar={alNota} />
        <HojaIndice capa={indice} libro={libro} numeros={numeros} cap={cap} marcas={marcas} subrayados={subrayados} onBorrar={alQuitar} onNota={x => nota.abrir(x)} onIr={s => { indice.cerrar(); ir.current(s) }} onQuitar={i => guardarMarcas(marcas.filter((_, j) => j !== i))} />
        <HojaBuscar capa={buscar} id={id} libro={libro} numeros={numeros} onIr={h => { buscar.cerrar(); ir.current(h, { senal: h.fin }) }} />
        <HojaAspecto capa={aspecto} gustos={gustos} color={color} cambiar={cambiar} />
        <HojaAjustar
          capa={ajustar} libro={libro} pagina={pagina} total={numeros.total} ajustes={ajustes} capitulo={x => libro.toc[enElIndice(libro, x)]?.t}
          onPoner={page => guardarAjustes(conAjuste(libro, ajustes, { doc: lugar.doc, car: lugar.car, page }))} onQuitar={i => guardarAjustes(ajustes.filter((_, j) => j !== i))}
        />
        <HojaInferior abierta={!!fin.abierta} titulo="Has llegado al final" onCerrar={fin.cerrar}>
          {entry.status === 'read' ? <p className="pb-2 text-[15px] text-ink-dim">Ya lo tienes como leído.</p> : (
            <button data-pulsa="0.98" className="mb-1 h-14 w-full rounded-xl2 bg-accent text-[17px] font-bold text-on-accent" onClick={async () => { porGuardar.current = null; clearTimeout(reloj.current); fin.cerrar(); await onActualizar(statusPatch('read', entry)) }}>
              Marcar como leído
            </button>
          )}
        </HojaInferior>
      </>}
    </div>,
    document.body,
  )
}

// A cualquier página: se arrastra, y al soltar se va.
function Regla({ pagina, total, onIr, capitulo }) {
  const [previa, setPrevia] = useState(null)
  const desde = useRef(null)
  const en = x => Math.max(1, Math.min(total, Math.round(desde.current.pagina + (x - desde.current.x) / desde.current.ancho * total)))
  const [gesto, nodo] = usarMantener({
    coger: x => { desde.current = { x, pagina, ancho: nodo.current.clientWidth }; setPrevia(pagina) },
    mover: x => setPrevia(en(x)),
    soltar: (vale, x) => { const n = en(x); setPrevia(null); if (vale && n !== pagina) onIr(n) },
  })
  const n = previa ?? pagina
  return (
    <div>
      <p className="lec-donde"><span>{capitulo(n) || ''}</span><b>{n}</b></p>
      <div
        {...gesto} className="regla" role="slider" tabIndex={0} aria-label="Ir a la página" aria-valuemin={1} aria-valuemax={total} aria-valuenow={n}
        data-coge={previa != null || undefined} style={{ '--p': total > 1 ? (n - 1) / (total - 1) : 0 }}
        onKeyDown={ev => { const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key]; if (k) { ev.preventDefault(); onIr(Math.max(1, Math.min(total, pagina + k))) } }}
      ><i /><b /></div>
    </div>
  )
}

const FILA = 'flex w-full items-baseline gap-3 py-3 text-left text-[16px] leading-snug'
function HojaIndice({ capa, libro, numeros, cap, marcas, subrayados, onIr, onQuitar, onNota, onBorrar }) {
  const [que, setQue] = useState('indice')
  const actual = useRef(null)
  useEffect(() => { if (capa.abierta && que === 'indice') actual.current?.scrollIntoView({ block: 'center' }) }, [capa.abierta, que])
  return (
    <HojaInferior abierta={!!capa.abierta} titulo={{ indice: 'Índice', marcas: 'Marcadores', subrayados: 'Subrayados' }[que]} onCerrar={capa.cerrar}>
      <Segmentos etiqueta="Qué ver" opciones={[['indice', 'Índice'], ['marcas', 'Marcadores'], ['subrayados', 'Subrayados']]} elegida={que} onElegir={setQue} className="mb-2" />
      {que === 'indice' ? (libro.toc.length ? (
        <ul className="divide-y divide-line">
          {libro.toc.map((x, i) => (
            <li key={i} ref={i === cap ? actual : undefined}>
              <button className={`${FILA} ${i === cap ? 'font-bold text-accent' : ''}`} style={{ paddingLeft: x.nivel * 18 }} aria-current={i === cap || undefined} onClick={() => onIr(x)}>
                <span className="min-w-0 flex-1">{x.t}</span><span className="text-[14px] tabular-nums text-ink-dim">{numeros.pagina(enElLibro(libro, x))}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="py-4 text-[15px] text-ink-dim">Este EPUB no trae índice. Puedes moverte con la barra de abajo.</p>)
        : que === 'subrayados' ? (subrayados.length ? <ListaSubrayados lista={subrayados} onIr={onIr} onNota={onNota} onQuitar={onBorrar} />
          : <p className="py-4 text-[15px] text-ink-dim">Todavía no hay ninguno. Mantén pulsado un párrafo y elige un color.</p>)
        : marcas.length ? (
          <ul className="divide-y divide-line">
            {marcas.map((x, i) => (
              <li key={`${x.doc}-${x.car}`} className="flex items-center gap-1">
                <button className={FILA} onClick={() => onIr(x)}>
                  <span className="line-clamp-2 min-w-0 flex-1">{x.texto || 'Una imagen'}</span><span className="text-[14px] tabular-nums text-ink-dim">{numeros.pagina(enElLibro(libro, x))}</span>
                </button>
                <button onClick={() => onQuitar(i)} aria-label="Quitar este marcador" className="grid h-11 w-11 shrink-0 place-items-center text-ink-dim"><IconTrash className="h-[18px] w-[18px]" /></button>
              </li>
            ))}
          </ul>
        ) : <p className="py-4 text-[15px] text-ink-dim">Todavía no hay ninguno. Se ponen con el marcador de arriba, a la derecha.</p>}
    </HojaInferior>
  )
}

// Qué hacer con lo elegido. Encima, y si no cabe, debajo.
function MenuElegido({ elegido, suyo, onTinta, onNota, onQuitar, onCopiado }) {
  const [copiado, setCopiado] = useState(null), reloj = useRef(0)
  useEffect(() => () => clearTimeout(reloj.current), [])
  const espera = elegido.id === 'nuevo', encima = elegido.arriba > (suyo?.note ? 200 : 130), debajo = !encima && elegido.abajo < innerHeight - 150
  const copiar = async () => {
    const va = await alPortapapeles(elegido.texto)
    setCopiado(va ? 'Copiado' : 'No se ha podido')
    reloj.current = setTimeout(onCopiado, 900)
  }
  return (
    <div className="lec-menu" role="toolbar" aria-label="Texto elegido" style={{ ...(encima ? { bottom: innerHeight - elegido.arriba + 30 } : { top: debajo ? elegido.abajo + 30 : '45%' }) }}>
      {suyo?.note && <button className="lec-nota" onClick={() => onNota(suyo)} aria-label="Cambiar la nota"><span>{suyo.note}</span></button>}
      <div>
        {Object.entries(COLORES).map(([k, c]) => (
          <button key={k} className="lec-tinta" onClick={() => onTinta(k)} disabled={espera} aria-pressed={suyo ? suyo.color === k : undefined} aria-label={`${suyo ? 'Cambiar a' : 'Subrayar en'} ${c.nombre.toLowerCase()}`}><i style={{ background: c.punto }} /></button>
        ))}
        <button onClick={() => onNota(suyo || elegido)} disabled={espera}>Nota</button>
        <button onClick={copiar} aria-live="polite">{copiado || 'Copiar'}</button>
        {suyo && <button onClick={onQuitar} disabled={espera} aria-label="Quitar subrayado"><IconTrash className="h-[18px] w-[18px]" /></button>}
      </div>
    </div>
  )
}
async function alPortapapeles(texto) {
  try { await navigator.clipboard.writeText(texto); return true } catch { /* sin https no lo hay: a la antigua */ }
  const x = document.createElement('textarea')
  x.value = texto; x.readOnly = true; x.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'
  document.body.append(x); x.select()
  try { return document.execCommand('copy') } catch { return false } finally { x.remove() }
}

// Cuadrar las páginas con las del libro de papel: se dice en cuál está lo que se ve.
function HojaAjustar({ capa, pagina, total, ajustes, capitulo, onPoner, onQuitar }) {
  const abierta = !!capa.abierta
  const [valor, setValor] = useState(String(pagina)), [antes, setAntes] = useState(false)
  if (abierta !== antes) { setAntes(abierta); if (abierta) setValor(String(pagina)) }
  const n = Number(valor), vale = n >= 1 && n <= total
  const mover = d => setValor(String(Math.max(1, Math.min(total, (n || pagina) + d))))
  const redondo = 'h-[58px] w-[58px] shrink-0 rounded-full bg-surface text-3xl leading-none'
  const poner = () => { capa.cerrar(); onPoner(n) }
  return (
    <HojaInferior abierta={abierta} titulo="¿En qué página está en tu libro?" onCerrar={capa.cerrar}>
      <p className="text-[15px] leading-snug text-ink-dim">Busca en tu libro lo que ves ahora en la pantalla y pon su página. Lo más fácil es hacerlo al empezar un capítulo.</p>
      <form onSubmit={ev => { ev.preventDefault(); if (vale) poner() }}>
        <div className="flex items-center justify-between gap-3 py-4">
          <button type="button" className={redondo} data-pulsa="0.88" onClick={() => mover(-1)} aria-label="Una menos">−</button>
          <input
            data-grande value={valor} onChange={ev => setValor(ev.target.value.replace(/\D/g, '').slice(0, 5))} onFocus={ev => ev.target.select()} inputMode="numeric" enterKeyHint="done" aria-label="Página de tu libro"
            className="w-full min-w-0 bg-transparent text-center font-display text-[4.25rem] font-bold leading-none tracking-[-0.04em] tabular-nums outline-none"
          />
          <button type="button" className={redondo} data-pulsa="0.88" onClick={() => mover(1)} aria-label="Una más">+</button>
        </div>
        <button disabled={!vale} data-pulsa="0.98" className="mb-1 h-14 w-full rounded-xl2 bg-accent text-[17px] font-bold text-on-accent disabled:opacity-40">{vale || !valor ? 'Guardar' : `Tu libro tiene ${total} páginas`}</button>
      </form>
      {ajustes.length > 0 && (
        <ul className="mt-3 divide-y divide-line">
          {ajustes.map((x, i) => (
            <li key={`${x.doc}-${x.car}`} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate py-3 text-[16px]">{capitulo(x) || 'Ajuste'}</span>
              <span className="text-[14px] tabular-nums text-ink-dim">página {x.page}</span>
              <button onClick={() => onQuitar(i)} aria-label="Quitar este ajuste" className="grid h-11 w-11 shrink-0 place-items-center text-ink-dim"><IconTrash className="h-[18px] w-[18px]" /></button>
            </li>
          ))}
        </ul>
      )}
    </HojaInferior>
  )
}

function HojaBuscar({ capa, id, libro, numeros, onIr }) {
  const [texto, setTexto] = useState('')
  const [hay, setHay] = useState(null)
  const [error, setError] = useState(null)
  const q = texto.trim()
  useEffect(() => {
    setError(null)
    if (q.length < 2) { setHay(null); return }
    let vivo = true
    const t = setTimeout(() => api(`/epubs/book/${id}/search?q=${encodeURIComponent(q)}`).then(r => { if (vivo) setHay(r) }).catch(e => { if (vivo) setError(e.message) }), 300)
    return () => { vivo = false; clearTimeout(t) }
  }, [q, id])
  return (
    <HojaInferior abierta={!!capa.abierta} titulo="Buscar en el libro" onCerrar={capa.cerrar}>
      <input
        data-foco type="search" value={texto} onChange={ev => setTexto(ev.target.value)} placeholder="Una palabra o una frase" enterKeyHint="search" aria-label="Qué buscar"
        onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur() }}
        className="h-12 w-full rounded-xl2 bg-surface px-3.5 text-[16px] text-ink outline-none placeholder:text-ink-mute"
      />
      {error && <p role="alert" className="py-4 text-[15px] text-danger">{error}</p>}
      {hay && !error && <p role="status" className="px-1 pt-3 text-[14px] text-ink-dim">{hay.length === 0 ? 'No sale en el libro.' : hay.length >= 80 ? 'Las primeras 80 veces que sale' : `Sale ${hay.length} ${hay.length === 1 ? 'vez' : 'veces'}`}</p>}
      {hay?.length > 0 && (
        <ul className="divide-y divide-line">
          {hay.map((h, i) => (
            <li key={i}>
              <button className={FILA} onClick={() => onIr(h)}>
                <span className="min-w-0 flex-1 text-[15px]">{h.antes}<mark className="rounded-[3px] bg-accent-soft font-semibold text-ink">{h.eso}</mark>{h.luego}</span>
                <span className="text-[14px] tabular-nums text-ink-dim">{numeros.pagina(enElLibro(libro, h))}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </HojaInferior>
  )
}

function HojaAspecto({ capa, gustos, color, cambiar }) {
  const titulo = 'mb-2 mt-5 text-[14px] text-ink-dim'
  const paso = 'h-14 rounded-xl2 bg-surface disabled:opacity-40'
  const tam = n => cambiar({ tam: Math.max(0, Math.min(TAM.length - 1, gustos.tam + n)) })
  return (
    <HojaInferior abierta={!!capa.abierta} titulo="Letra y fondo" onCerrar={capa.cerrar}>
      <div className="grid grid-cols-2 gap-2">
        <button data-pulsa="0.96" className={`${paso} text-[15px]`} disabled={!gustos.tam} onClick={() => tam(-1)} aria-label="Letra más pequeña">A</button>
        <button data-pulsa="0.96" className={`${paso} text-[24px]`} disabled={gustos.tam === TAM.length - 1} onClick={() => tam(1)} aria-label="Letra más grande">A</button>
      </div>
      <p className={titulo}>Tipo de letra</p>
      <Segmentos etiqueta="Tipo de letra" opciones={Object.entries(LETRAS).map(([k, [n]]) => [k, n])} elegida={gustos.letra} onElegir={letra => cambiar({ letra })} />
      <p className={titulo}>Márgenes</p>
      <Segmentos etiqueta="Márgenes" opciones={[[0, 'Estrechos'], [1, 'Normales'], [2, 'Anchos']]} elegida={gustos.lado} onElegir={lado => cambiar({ lado })} />
      <p className={titulo}>Entre renglones</p>
      <Segmentos etiqueta="Entre renglones" opciones={[[0, 'Juntos'], [1, 'Normal'], [2, 'Separados']]} elegida={gustos.linea} onElegir={linea => cambiar({ linea })} />
      <p className={titulo}>Fondo</p>
      <div className="mb-2 grid grid-cols-3 gap-2">
        {Object.entries(FONDOS).map(([k, f]) => (
          <button key={k} data-pulsa="0.96" aria-pressed={f === color} onClick={() => cambiar({ fondo: k })} className="flex h-14 items-center justify-center gap-1.5 rounded-xl2 text-[15px] font-semibold" style={{ background: f.fondo, color: f.tinta, boxShadow: `inset 0 0 0 ${f === color ? '2.5px var(--color-accent)' : '1px rgb(128 128 128 / .35)'}` }}>
            {f === color && <IconCheck className="h-4 w-4" />}{f.nombre}
          </button>
        ))}
      </div>
    </HojaInferior>
  )
}
