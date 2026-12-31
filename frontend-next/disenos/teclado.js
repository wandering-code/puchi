// Teclado del móvil para los bocetos. Un solo movimiento, nunca dos:
//  1. El campo se enfoca con preventScroll, así Safari no sube la página por su cuenta.
//  2. Lo que va pegado al teclado (.sube) sube una vez con transform. La altura del teclado se
//     recuerda, para arrancar en el mismo toque y no cuando Safari avisa.
//  3. Si el campo queda tapado, se desplaza solo su lista (.rueda), una vez y suave.
//     Solo lo usa el chat. En los formularios, el botón va debajo del campo y no se mueve nada.
//  4. La barra de abajo se va mientras se escribe.
// En Android el teclado encoge la página (interactive-widget): la altura sale 0 y nada sube. En iPhone
// se le pide que no la encoja (index.html): la página sigue entera por detrás del teclado.
const CAMPOS = 'input, textarea'
const vv = window.visualViewport
const tactil = matchMedia('(pointer: coarse)').matches
let kb = 0
const recordar = (n) => { try { localStorage.setItem('bocetos_kb', n) } catch { /* privado */ } }
// La primera vez, en iPhone, se parte de lo que suele medir. En Android siempre 0: encoge la página.
const enIOS = 'standalone' in navigator && tactil
const recordada = () => { try { return +localStorage.getItem('bocetos_kb') || (enIOS ? (screen.height > 700 ? 336 : 260) : 0) } catch { return 0 } }
let comprobar = 0

export function aplicar(raiz = document) {
  const segura = document.getElementById('segura').offsetHeight
  for (const e of raiz.querySelectorAll('.sube')) e.style.setProperty('--kb', `${kb ? kb - segura : 0}px`)
  for (const e of raiz.querySelectorAll('.hueco')) e.style.height = `${kb}px`
}
function poner(n) { if (n !== kb) { kb = n; aplicar() } }
function medir() {
  const tapa = document.getElementById('app').offsetHeight - vv.height - vv.offsetTop
  return tapa > 100 ? Math.round(tapa) : 0
}
const escribiendo = () => !!document.activeElement?.matches(CAMPOS)

// Lo que haya que colocar se coloca antes, de un salto: un campo no se mueve mientras sale el teclado.
export function enfocar(campo) {
  campo.dispatchEvent(new Event('antes-de-enfocar'))
  campo.focus({ preventScroll: true })
  if (tactil && !kb && recordada()) poner(recordada())
  // Con un teclado de verdad conectado no sale ninguno en pantalla: lo que ha subido, baja.
  clearTimeout(comprobar)
  comprobar = setTimeout(() => { if (vv) poner(medir()) }, 900)
}

export function vigilarTeclado() {
  let desde = null, espera = 0, salida = 0, devolver = 0
  const revelar = () => {
    clearTimeout(espera)
    espera = setTimeout(() => {
      const el = document.activeElement
      const lista = escribiendo() && el.closest('.rueda')
      if (!lista) return
      const r = el.getBoundingClientRect(), c = lista.getBoundingClientRect()
      const abajo = Math.min(c.bottom, vv.offsetTop + vv.height) - 16, arriba = c.top + 72
      if (r.top < arriba || r.bottom > abajo) lista.scrollBy({ top: r.bottom > abajo ? r.bottom - abajo : r.top - arriba, behavior: 'smooth' })
    }, 90)
  }
  vv?.addEventListener('resize', () => {
    const n = medir()
    if (n) recordar(n)
    if (n || !escribiendo()) poner(n)
    revelar()
  })
  vv?.addEventListener('scroll', () => { const n = medir(); if (n) poner(n) })
  document.addEventListener('focusin', (e) => {
    if (!e.target.matches?.(CAMPOS)) return
    clearTimeout(salida)
    document.body.classList.add('escribe')
    revelar()
  })
  document.addEventListener('focusout', () => {
    clearTimeout(salida)
    salida = setTimeout(() => { if (!escribiendo()) { document.body.classList.remove('escribe'); poner(0) } }, 60)
    // iOS 26 a veces no devuelve la página a su sitio al cerrar el teclado. Con él ya fuera, se le recuerda.
    clearTimeout(devolver)
    devolver = setTimeout(() => { if (!escribiendo() && (vv?.offsetTop > 0 || scrollY > 0)) scrollTo(0, 0) }, 450)
  })
  if (!tactil) return
  document.addEventListener('touchstart', (e) => { const t = e.touches[0]; desde = { x: t.clientX, y: t.clientY } }, { passive: true })
  document.addEventListener('touchend', (e) => {
    const campo = e.target.closest?.(CAMPOS) ?? (e.target.closest?.('button') ? null : e.target.closest?.('label.campo')?.querySelector(CAMPOS)), t = e.changedTouches[0]
    if (!campo || !desde || document.activeElement === campo || Math.hypot(t.clientX - desde.x, t.clientY - desde.y) > 10) return
    e.preventDefault()
    enfocar(campo)
  }, { passive: false })
}
