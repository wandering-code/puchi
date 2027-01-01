// Manejo de viewport/teclado en móvil. Costó la issue #13 y, después, varias
// rondas de bocetos en un iPhone (#134). Las reglas que no se rompen:
//
//   1. No se compensa el paneo de iOS. Safari sube la página al enfocar un
//      campo tapado por el teclado; cancelarlo (translateY sobre #root) daba
//      dos mecanismos moviendo lo mismo en sentidos opuestos, y de ahí salían
//      el doble salto al enfocar y las franjas de fondo entre contenido y
//      teclado. Lo que sube con el teclado, se oculta; no se pelea.
//   2. Solo se publican medidas (--vvh, --vvtop, --kb); nadie las usa para
//      contrarrestar al navegador.
//   3. El contenido se aparta del teclado con padding-bottom, nunca
//      encogiendo la caja: encogiéndola el fondo se corta y asoma lo que hay
//      detrás.
//   4. En iPhone la página NO se encoge con el teclado (resizes-visual, lo
//      pone index.html): encogiéndola, Safari dejaba una franja blanca encima
//      y tardaba en recuperarla. En Android sí (resizes-content).
//   5. Un campo no se mueve mientras sale el teclado. Se enfoca con
//      preventScroll, y lo que haya que colocar se coloca ANTES (evento
//      `antes-de-enfocar`): si Safari lo ve moverse, sube la página él.
import { useEffect, useState } from 'react'

// Bloquea el rebote elástico del documento sin romper los scrolls internos.
// Cancela touchmove salvo que el dedo esté dentro de un contenedor que de
// verdad scrollea, detectado en vivo — no por una clase concreta, que fue el
// primer intento y dejó sin scroll a media app.
export function useLockBackgroundScroll() {
  useEffect(() => {
    function isScrollable(el) {
      const style = getComputedStyle(el)
      return /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight
    }
    function findScrollableAncestor(el) {
      while (el && el !== document.body && el !== document.documentElement) {
        if (isScrollable(el)) return el
        el = el.parentElement
      }
      return null
    }
    let scrollableAncestor = null
    function onTouchStart(ev) { scrollableAncestor = findScrollableAncestor(ev.target) }
    function onTouchMove(ev) { if (!scrollableAncestor) ev.preventDefault() }
    document.addEventListener('touchstart', onTouchStart, { passive: true })
    document.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      document.removeEventListener('touchstart', onTouchStart)
      document.removeEventListener('touchmove', onTouchMove)
    }
  }, [])
}

// Escribir una variable CSS en la raíz invalida el estilo de TODA la página,
// así que solo se escribe la que de verdad cambia. Sin esta guarda, cada
// evento del teclado reescribía las tres.
const ultimos = {}
function poner(nombre, valor) {
  if (ultimos[nombre] === valor) return
  ultimos[nombre] = valor
  document.documentElement.style.setProperty(nombre, valor)
}

function setKb(px) {
  poner('--kb', `${px}px`)
}

// Cuánto tapa el teclado, contado desde el borde inferior de #root. El umbral
// descarta los cambios de la barra de Safari, que se encoge y se estira sola.
// Restar vv.offsetTop es imprescindible: si Safari ya subió la página para
// enseñar el campo, esa subida YA aparta el contenido y no descontarla lo
// aparta el doble (se veía como una franja de fondo sobre el teclado).
// Con resizes-content (Android) vale 0; en iPhone, lo que mide el teclado.
function measureKb() {
  const vv = window.visualViewport
  const root = document.getElementById('root')
  if (!vv || !root) return 0
  const overlap = root.offsetHeight - vv.height - vv.offsetTop
  return overlap > 100 ? Math.round(overlap) : 0
}

const CAMPOS = 'input, textarea, [contenteditable=""], [contenteditable="true"]'
// Las horas y las fechas sacan su propia ruedecita, no el teclado.
const SIN_TECLADO = '[type=checkbox], [type=radio], [type=range], [type=file], [type=button], [type=submit], [type=time], [type=date]'
const escribiendo = () => !!document.activeElement?.matches?.(CAMPOS) && !document.activeElement.matches(SIN_TECLADO)
const tactil = window.matchMedia?.('(pointer: coarse)').matches
const enIOS = 'standalone' in navigator && tactil

// Lo que midió el teclado la última vez, para apartarse en el mismo toque y no
// cuando Safari avise, que es bastante después. El de números y el de letras no
// miden lo mismo: cada uno, lo suyo, o la hoja subiría a un sitio y se corregiría.
const claveKb = campo => (campo?.matches?.('[inputmode=numeric], [inputmode=decimal]') ? 'puchi_kb_num' : 'puchi_kb')
function kbRecordado(campo) {
  try { return +localStorage.getItem(claveKb(campo)) || (enIOS ? (screen.height > 700 ? 336 : 260) : 0) } catch { return 0 }
}

let comprobar = 0
export function enfocar(campo) {
  campo.dispatchEvent(new Event('antes-de-enfocar', { bubbles: true }))
  campo.focus({ preventScroll: true })
  if (!enIOS || campo.matches(SIN_TECLADO)) return
  if (!measureKb()) setKb(kbRecordado(campo))
  // Con un teclado de verdad conectado no sale ninguno en pantalla.
  clearTimeout(comprobar)
  comprobar = setTimeout(() => setKb(measureKb()), 900)
}

// El toque sobre un campo lo enfocamos nosotros, con preventScroll. También al
// tocar la caja que lo envuelve (un <label>).
function useEnfocarSinMover() {
  useEffect(() => {
    if (!tactil) return
    let desde = null, devolver = 0
    const alTocar = ev => { const t = ev.touches[0]; desde = { x: t.clientX, y: t.clientY } }
    const alSoltar = ev => {
      const t = ev.changedTouches[0]
      const campo = ev.target.closest?.(CAMPOS) ?? (ev.target.closest?.('button') ? null : ev.target.closest?.('label')?.querySelector(CAMPOS))
      if (!campo || campo.matches(SIN_TECLADO) || campo.disabled || campo.readOnly) return
      if (!desde || document.activeElement === campo || Math.hypot(t.clientX - desde.x, t.clientY - desde.y) > 10) return
      ev.preventDefault()
      enfocar(campo)
    }
    // iOS 26 a veces no devuelve la página a su sitio al cerrar el teclado. Con
    // él ya fuera, se le recuerda.
    const alSalir = () => {
      clearTimeout(devolver)
      devolver = setTimeout(() => { if (!escribiendo() && (window.visualViewport?.offsetTop > 0 || window.scrollY > 0)) window.scrollTo(0, 0) }, 450)
    }
    document.addEventListener('touchstart', alTocar, { passive: true })
    document.addEventListener('touchend', alSoltar, { passive: false })
    document.addEventListener('focusout', alSalir)
    return () => {
      clearTimeout(devolver)
      document.removeEventListener('touchstart', alTocar)
      document.removeEventListener('touchend', alSoltar)
      document.removeEventListener('focusout', alSalir)
    }
  }, [])
}

export function usePublishViewportVars() {
  useEffect(() => {
    const vv = window.visualViewport
    const root = document.getElementById('root')
    if (!vv || !root) return
    // translateY(0px) y no '': un transform vacío hace que #root deje de ser
    // el containing block de sus descendientes position:fixed. Es 0 fijo —
    // aquí ya no se compensa nada, solo se conserva esa propiedad.
    root.style.transform = 'translateY(0px)'
    // Al subir el teclado, visualViewport dispara resize y scroll a la vez, y
    // encima el ResizeObserver de abajo avisa por su cuenta: hasta tres
    // publicaciones en el mismo fotograma, cada una invalidando el estilo de
    // la página entera. Se agrupan en una por fotograma.
    let pedido = false
    function publish() {
      if (pedido) return
      pedido = true
      requestAnimationFrame(() => {
        pedido = false
        poner('--vvh', `${vv.height}px`)
        poner('--vvtop', `${vv.offsetTop}px`)
        const kb = measureKb()
        if (kb && escribiendo()) { try { localStorage.setItem(claveKb(document.activeElement), kb) } catch { /* privado */ } }
        // A medio salir, Safari avisa todavía con 0: no se deshace lo que ya
        // se ha apartado en el toque.
        if (kb || !escribiendo()) setKb(kb)
      })
    }
    publish()
    vv.addEventListener('resize', publish)
    vv.addEventListener('scroll', publish)
    // Y cada vez que #root cambia de alto: con resizes-content el navegador
    // encoge el viewport de layout al abrirse el teclado, pero visualViewport
    // avisa ANTES de que eso se refleje en #root. Sin este observer quedaba un
    // teclado fantasma de ~100px hasta que cualquier gesto lo recalculaba.
    const ro = new ResizeObserver(publish)
    ro.observe(root)
    const alSalir = () => setTimeout(() => { if (!escribiendo()) setKb(0) }, 60)
    document.addEventListener('focusout', alSalir)
    return () => {
      document.removeEventListener('focusout', alSalir)
      ro.disconnect()
      vv.removeEventListener('resize', publish)
      vv.removeEventListener('scroll', publish)
      root.style.transform = ''
      document.documentElement.style.removeProperty('--vvh')
      document.documentElement.style.removeProperty('--vvtop')
      document.documentElement.style.removeProperty('--kb')
      // Se olvida lo último escrito, que si no la guarda de "solo si cambia"
      // creería que sigue puesto lo que se acaba de quitar.
      delete ultimos['--vvh']
      delete ultimos['--vvtop']
      delete ultimos['--kb']
    }
  }, [])
}

// Si el campo queda tapado por el teclado, se desplaza SOLO su lista, una vez
// y suave, cuando el teclado ya ha terminado de salir. Si ya se ve, nada.
export function useScrollFocusedIntoView() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    let espera = 0
    const revelar = () => {
      clearTimeout(espera)
      espera = setTimeout(() => {
        const el = document.activeElement
        if (!escribiendo()) return
        let lista = el.parentElement
        while (lista && !(/(auto|scroll)/.test(getComputedStyle(lista).overflowY) && lista.scrollHeight > lista.clientHeight)) lista = lista.parentElement
        if (!lista || lista === document.documentElement || lista === document.body) return
        const r = el.getBoundingClientRect(), c = lista.getBoundingClientRect()
        const abajo = Math.min(c.bottom, vv.offsetTop + vv.height) - 16
        const arriba = Math.max(c.top, 0) + 12
        if (r.bottom > abajo && r.top > arriba) lista.scrollBy({ top: Math.min(r.bottom - abajo, r.top - arriba), behavior: 'smooth' })
        else if (r.top < arriba && r.bottom < abajo) lista.scrollBy({ top: r.top - arriba, behavior: 'smooth' })
      }, 90)
    }
    vv.addEventListener('resize', revelar)
    document.addEventListener('focusin', revelar)
    // Una hoja larga se acorta con el teclado (.hoja-panel): hasta que no acaba
    // no se sabe si el campo queda a la vista.
    const alAcortarse = ev => { if (ev.propertyName === 'max-height') revelar() }
    document.addEventListener('transitionend', alAcortarse)
    return () => {
      clearTimeout(espera)
      vv.removeEventListener('resize', revelar)
      document.removeEventListener('focusin', revelar)
      document.removeEventListener('transitionend', alAcortarse)
    }
  }, [])
}

// Todos juntos, que es como se usan siempre.
export function useMobileViewport() {
  useLockBackgroundScroll()
  usePublishViewportVars()
  useScrollFocusedIntoView()
  useEnfocarSinMover()
}

// ¿Está el usuario escribiendo? Cualquier barra anclada abajo sube con el
// teclado en iOS (no se compensa el paneo, ver arriba), y la solución adoptada
// es ocultarla mientras se escribe, como hacen las apps nativas. Se mira el foco
// y no --kb: en Android vale 0.
export function useIsTyping() {
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    function onFocusIn() { if (escribiendo()) setTyping(true) }
    function onFocusOut() {
      // En el siguiente tick: al saltar de un campo a otro hay un instante sin
      // foco, y sin esto la barra parpadearía en cada salto.
      setTimeout(() => setTyping(escribiendo()), 0)
    }
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [])
  return typing
}
