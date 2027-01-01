import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { ponerFicha } from '../../ui/barra'
import { movimientoReducido } from '../../ui/telon'
import { usarPantallaQuieta } from '../../ui/quieto'
import { IconX } from '../../ui/icons'
import { ponerBarraDeFicha } from '../../platform/tema'
import { usarPaletaDePortada } from './colorPortada'
import { proporcionConocida, proporcionFoto } from './proporcionLomo'
import { caida, crearVuelo } from './vuelo'
import { crearPaso } from './pasarLibro'
import FondoDePortada, { EstampaDePortada } from './FondoDePortada'

// La ficha de un libro, a pantalla completa: arriba el color de la portada con
// la portada en grande, y debajo un papel que sube con todo lo demás. La usan
// la de tu estantería (BookDetail) y la del club (ClubBookDetail).
//
// Se queda montada con el último libro al cerrarse: abrir otra no tiene que
// construir nada. El movimiento lo lleva vuelo.js; si no hay libro del que
// salir (o no se ve), sube y baja como cualquier hoja.
//
// Se cierra tirando hacia abajo desde cualquier punto cuando está arriba del
// todo. Lo que tenga su propio gesto (estrellas, la regla de páginas) lleva
// data-propio y se queda fuera.
//
// Con `paso`, deslizando de lado se cambia de libro sin cerrarla (pasarLibro.js):
//   vecino(lado)   la entrada de al lado, o null.
//   entrada(id)    esa entrada, como esté ahora.
//   ir(entrada)    pasar a ella.
//   pintar(entrada) lo que lleva su ficha: las mismas piezas que esta.
const MUELLE = 'cubic-bezier(.22,1,.3,1)'

// Para en seco el desplazamiento de la ficha antes de cerrarla. Con la inercia o
// el rebote del iPhone aún en marcha, lo que hay dentro seguía moviéndose después
// de medirlo, y el color del libro no caía en su franja. Lo que se mueva al
// pararlo se le suma a la hoja: a la vista no cambia nada.
//
// El navegador desplaza por su cuenta y lo cuenta un fotograma después: si llega
// un movimiento atrasado, se deshace antes de que se pinte. Devuelve cómo soltarla.
function parar({ hoja, cuerpo, cartel }) {
  const antes = cartel.getBoundingClientRect().top
  cuerpo.style.overflow = 'hidden'
  cuerpo.scrollTo({ top: Math.max(0, cuerpo.scrollTop), behavior: 'instant' })
  const salto = antes - cartel.getBoundingClientRect().top
  if (innerWidth < 900 && Math.abs(salto) > 0.5) hoja.style.transform = `translateY(${new DOMMatrixReadOnly(getComputedStyle(hoja).transform).m42 + salto}px)`
  const fijo = cuerpo.scrollTop
  const clavar = () => { if (Math.abs(cuerpo.scrollTop - fijo) > 0.5) cuerpo.scrollTo({ top: fijo, behavior: 'instant' }) }
  cuerpo.addEventListener('scroll', clavar)
  return () => { cuerpo.removeEventListener('scroll', clavar); cuerpo.style.overflow = '' }
}

export default function PantallaFicha({
  abierta, onCerrar, vuelo = null, portada, portadaUrl, clave, refCuerpo = null,
  cabeza = null, etiquetaCerrar = 'Cerrar', onX = onCerrar, accion = null, alPosarse, paso = null, children,
}) {
  const nodos = useRef({})
  const poner = nombre => n => { nodos.current[nombre] = n }
  const paleta = usarPaletaDePortada(portadaUrl, abierta)
  const color = paleta?.color || 'var(--color-surface-2)'
  const [moviendose, setMoviendose] = useState(false)
  usarPantallaQuieta(moviendose, 1500)

  const motor = useRef(null)
  motor.current ||= crearVuelo(() => vuelo?.buscar(), () => {
    const n = nodos.current
    return { ...n, fondos: [n.fondo, n.tinte, n.cabeza].filter(Boolean), botones: n.hoja ? [...n.hoja.querySelectorAll('[data-boton-ficha]')] : [] }
  })
  const arrastrada = useRef(false)
  const velocidad = useRef(0)
  const soltar = useRef(null)
  const alPosarseRef = useRef(alPosarse)
  alPosarseRef.current = alPosarse

  // Las fichas de los dos libros de al lado, montadas y escondidas desde que la
  // de ahora se queda quieta: así, al deslizar, no hay que construir nada.
  const [vecinas, setVecinas] = useState(null)   // { clave, 1: id, '-1': id }
  const nodosVecinas = useRef({})
  const gestoPaso = useRef(null)
  const vivo = useRef(null)
  vivo.current = { paso, clave, vecinas, moviendose }
  const montarVecinas = () => {
    const { paso: p, clave: c } = vivo.current
    setVecinas(p ? { clave: c, 1: p.vecino(1)?.id, '-1': p.vecino(-1)?.id } : null)
  }
  const conPaso = !!paso
  useEffect(() => {
    if (abierta && moviendose) return
    const espera = setTimeout(() => (abierta && innerWidth < 900 ? montarVecinas() : setVecinas(null)), abierta ? 200 : 900)
    return () => clearTimeout(espera)
  }, [abierta, moviendose, clave, conPaso])

  const antes = useRef(false)
  // Lo que se ve al cerrar. Aparte del efecto porque al soltarla arrastrando se
  // llama en el acto: esperar a que cambie la dirección y a que React pinte la
  // dejaba clavada un momento bajo el dedo.
  const recoger = useRef(null)
  recoger.current = () => {
    gestoPaso.current?.cortar()
    const { capa, hoja, velo } = nodos.current
    if (capa.style.visibility !== 'visible') { ponerFicha(null); return }
    if (capa.contains(document.activeElement)) document.activeElement.blur()
    ponerBarraDeFicha(null)
    soltar.current?.()
    soltar.current = parar(nodos.current)
    const fin = () => {
      soltar.current?.()
      capa.style.visibility = 'hidden'
      hoja.getAnimations().forEach(x => x.cancel())
      hoja.style.transform = ''
      setMoviendose(false)
    }
    // A pantalla completa el velo no se ve: se quita ya, o asomaría al irse el
    // fondo. Si se ha arrastrado sí se ve, y se funde.
    velo.style.transition = arrastrada.current || innerWidth >= 900 ? '' : 'none'
    velo.style.opacity = 0
    if (movimientoReducido()) { motor.current.cortar(); ponerFicha(null); return fin() }
    if (motor.current.volver(fin, arrastrada.current, velocidad.current)) return
    ponerFicha(null)
    const de = hoja.style.transform || 'none'
    const como = arrastrada.current ? caida(innerHeight - hoja.getBoundingClientRect().top, velocidad.current) : { duration: 340, easing: 'cubic-bezier(.4,0,.6,1)' }
    hoja.animate([{ transform: de }, { transform: innerWidth < 900 ? 'translateY(102%)' : `translateY(${innerHeight}px)` }], { ...como, fill: 'forwards' }).onfinish = () => { if (!antes.current) fin() }
  }

  // Abrir y cerrar. En un layout effect: las animaciones quedan puestas antes
  // de que se pinte el primer fotograma.
  useLayoutEffect(() => {
    if (abierta === antes.current) return
    antes.current = abierta
    const { capa, hoja, velo, cuerpo } = nodos.current
    if (abierta) {
      gestoPaso.current?.cortar()
      motor.current.cortar()
      arrastrada.current = false
      hoja.getAnimations().forEach(x => x.cancel())
      hoja.style.transform = ''
      soltar.current?.()
      cuerpo.scrollTop = 0
      let vigente = true, posada = 0
      const posar = ms => { posada = setTimeout(() => { velo.style.transition = 'none'; velo.style.opacity = 1; setMoviendose(false); alPosarseRef.current?.(true) }, ms) }
      const empezar = () => {
        if (!vigente) return
        setMoviendose(true)
        capa.style.visibility = 'visible'
        // El color de este libro, de golpe: que no venga fundiéndose desde el
        // del último que se abrió. Si llega más tarde, entonces sí se funde.
        capa.dataset.recien = ''
        requestAnimationFrame(() => requestAnimationFrame(() => { delete capa.dataset.recien }))
        ponerBarraDeFicha(color)
        // En el ordenador se ve lo de detrás: se oscurece a la vez que sube.
        if (innerWidth >= 900) { velo.style.transition = ''; velo.style.opacity = 1 }
        if (vuelo?.alAbrir() && !movimientoReducido() && motor.current.ir()) return posar(900)
        ponerFicha('abierta')
        velo.style.transition = ''
        velo.style.opacity = 1
        if (!movimientoReducido()) hoja.animate([{ transform: 'translateY(102%)' }, { transform: 'none' }], { duration: 480, easing: MUELLE })
        posar(500)
      }
      // La portada adopta la forma de su imagen: si aún no se sabe, se espera
      // un momento para aterrizar con su alto exacto y que no dé un estirón.
      if (!portadaUrl || proporcionConocida(portadaUrl)) empezar()
      else Promise.race([proporcionFoto(portadaUrl), new Promise(ok => setTimeout(ok, 150))]).then(() => requestAnimationFrame(empezar))
      return () => { vigente = false; clearTimeout(posada) }
    }
    alPosarseRef.current?.(false)
    setMoviendose(true)
    recoger.current()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta])

  // Con la ficha ya abierta, el color puede llegar después (portada nueva).
  useEffect(() => { if (abierta && !moviendose) ponerBarraDeFicha(color) }, [color, abierta, moviendose])
  // Al desmontarse con ella abierta (se navega desde dentro), todo a su sitio.
  // `antes` vuelve a su sitio por StrictMode, que en desarrollo desmonta y monta
  // otra vez: sin eso, la segunda creería que ya estaba abierta.
  useEffect(() => () => {
    motor.current.cortar()
    ponerBarraDeFicha(null)
    if (antes.current) ponerFicha(null)
    antes.current = false
  }, [])

  const bajando = useRef(() => false)
  const cerrarRef = useRef(onCerrar)
  cerrarRef.current = onCerrar
  useEffect(() => {
    const { hoja, velo, cuerpo } = nodos.current
    let ini = null, tira = false, ult = null
    bajando.current = () => tira
    const y = () => new DOMMatrixReadOnly(getComputedStyle(hoja).transform).m42
    const alPosar = ev => {
      if (ev.touches.length > 1 || !antes.current || ev.target.closest('[data-propio], input, textarea, select')) { ini = null; return }
      const t = ev.touches[0], ahora = y()
      ini = { x: t.clientX, y: t.clientY, base: ahora }
      ult = { y: t.clientY, t: ev.timeStamp, v: 0 }
      tira = false
      // Cogida a medio volver: se sigue desde donde se ve.
      if (ahora > 1) { hoja.getAnimations().forEach(x => x.cancel()); hoja.style.transform = `translateY(${ahora}px)`; tira = true }
    }
    const alMover = ev => {
      if (!ini) return
      const t = ev.touches[0], dy = t.clientY - ini.y, dx = t.clientX - ini.x
      if (!tira) {
        if (Math.abs(dx) > 8 && Math.abs(dx) > dy) { ini = null; return }
        if (dy < 7) { if (dy < -7) ini = null; return }
        if (cuerpo.scrollTop > 0) { ini = null; return }
        tira = true
        ini.y = t.clientY
        document.activeElement?.blur()
      }
      ev.preventDefault()
      const d = Math.max(0, ini.base + t.clientY - ini.y)
      ult = { y: t.clientY, t: ev.timeStamp, v: (t.clientY - ult.y) / Math.max(1, ev.timeStamp - ult.t) }
      hoja.style.transform = `translateY(${d}px)`
      velo.style.transition = 'none'
      velo.style.opacity = 1 - d / hoja.offsetHeight
    }
    const alSoltar = ev => {
      if (!ini || !tira) return
      const d = y()
      ini = null; tira = false
      // Parado un momento antes de levantar el dedo: ya no lleva impulso.
      if (ev.timeStamp - ult.t > 90) ult.v = 0
      velocidad.current = Math.max(0, ult.v)
      if (ult.v > 0.45 || d > hoja.offsetHeight * 0.3) {
        arrastrada.current = d > 0; antes.current = false; recoger.current()
        // Lo demás (la dirección, React), con la caída ya en marcha: no la frena.
        requestAnimationFrame(() => requestAnimationFrame(() => { alPosarseRef.current?.(false); cerrarRef.current() }))
        return
      }
      velo.style.transition = ''
      velo.style.opacity = 1
      const de = hoja.style.transform
      hoja.style.transform = ''
      hoja.animate([{ transform: de }, { transform: 'none' }], { duration: 420, easing: MUELLE })
    }
    hoja.addEventListener('touchstart', alPosar, { passive: true })
    hoja.addEventListener('touchmove', alMover, { passive: false })
    hoja.addEventListener('touchend', alSoltar)
    hoja.addEventListener('touchcancel', alSoltar)
    return () => {
      hoja.removeEventListener('touchstart', alPosar)
      hoja.removeEventListener('touchmove', alMover)
      hoja.removeEventListener('touchend', alSoltar)
      hoja.removeEventListener('touchcancel', alSoltar)
    }
  }, [])

  useEffect(() => {
    const { capa, hoja, cuerpo } = nodos.current
    // Dos fotogramas: lo que se acaba de poner ya está pintado.
    const pintado = () => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))
    const gesto = gestoPaso.current = crearPaso(capa, hoja, {
      puede: () => antes.current && !vivo.current.moviendose && !!vivo.current.paso,
      bajando: () => bajando.current(),
      vecina(lado) {
        const { vecinas: v, clave: c } = vivo.current
        if (v?.clave !== c) flushSync(montarVecinas)
        return nodosVecinas.current[lado] || null
      },
      // La barra de estado, con el color del que llega.
      alSoltar: lado => ponerBarraDeFicha(nodosVecinas.current[lado].style.getPropertyValue('--c')),
      async alPasar(lado) {
        const { paso: p, vecinas: v } = vivo.current, nueva = p?.entrada(v[lado])
        if (!nueva) return
        capa.dataset.recien = ''
        flushSync(() => p.ir(nueva))
        cuerpo.scrollTop = 0
        const foto = cuerpo.querySelector('[data-portada-ficha] img')
        if (foto) await Promise.race([foto.decode().catch(() => {}), new Promise(ok => setTimeout(ok, 300))])
        await pintado()
        delete capa.dataset.recien
      },
    })
    return () => { gesto.quitar(); gestoPaso.current = null }
  }, [])

  return createPortal(
    <div ref={poner('capa')} data-ficha-libro className="ficha-capa" inert={!abierta} style={{ '--c': color, pointerEvents: abierta ? 'auto' : 'none' }}>
      <div ref={poner('velo')} className="ficha-velo" onClick={() => onCerrar()} aria-hidden />
      <section ref={poner('hoja')} role="dialog" aria-modal="true" className="ficha-hoja">
        <Interior {...{ poner, refCuerpo, onX, etiquetaCerrar, accion, cabeza, paleta, color, portadaUrl, clave, portada }}>{children}</Interior>
      </section>
      {paso && vecinas && [-1, 1].map(lado => {
        const entrada = vecinas[lado] != null && paso.entrada(vecinas[lado])
        return entrada && <HojaVecina key={`${lado}:${entrada.id}`} refNodo={n => { nodosVecinas.current[lado] = n }} entrada={entrada} pintar={paso.pintar} />
      })}
    </div>,
    document.body,
  )
}

// Lo de dentro de la hoja, igual en la ficha y en las de al lado.
const nada = () => {}
function Interior({ poner = () => nada, refCuerpo, onX, etiquetaCerrar, accion, cabeza, paleta, color, portadaUrl, clave, portada, children }) {
  return (
    <>
      <div ref={poner('fondo')} className="ficha-fondo" />
      <div
        ref={n => { poner('cuerpo')(n); if (refCuerpo) refCuerpo.current = n }}
        className="ficha-cuerpo"
      >
        <div className="ficha-botones">
          <button data-boton-ficha onClick={() => onX?.()} aria-label={etiquetaCerrar} data-pulsa="0.9" className="ficha-redondo order-2"><IconX className="h-5 w-5" /></button>
        </div>
        <span data-boton-ficha className="ficha-accion">{accion}</span>
        <div ref={poner('cartel')} className="ficha-cartel">
          <i ref={poner('tinte')} className="ficha-tinte" aria-hidden>{!cabeza && <FondoDePortada url={portadaUrl} />}</i>
          {/* En «Cantos» el título va arriba, sobre el color. */}
          {cabeza && <div ref={poner('cabeza')} className="ficha-cabeza">{paleta && <EstampaDePortada url={portadaUrl} color={color} />}{cabeza}</div>}
          <div ref={poner('destino')} key={clave} data-portada-ficha className="ficha-portada">{portada}</div>
        </div>
        <div ref={poner('papel')} className="ficha-papel">
          <div className="mx-auto w-full max-w-lg">{children}</div>
        </div>
      </div>
      <span data-boton-ficha aria-hidden className="ficha-asa" />
    </>
  )
}

// La ficha del libro de al lado: solo para verse mientras se desliza. Al llegar,
// la de verdad cambia de libro debajo de ella y esta se quita. Se vuelve a pintar
// solo si cambia su libro.
const HojaVecina = memo(function HojaVecina({ refNodo, entrada, pintar }) {
  const { children, ...piezas } = pintar(entrada)
  const paleta = usarPaletaDePortada(piezas.portadaUrl, true)
  const color = paleta?.color || 'var(--color-surface-2)'
  return (
    <section ref={refNodo} data-vecina className="ficha-hoja" inert aria-hidden style={{ '--c': color }}>
      <Interior {...piezas} paleta={paleta} color={color}>{children}</Interior>
    </section>
  )
}, (a, b) => a.entrada === b.entrada)
