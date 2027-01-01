import { BORDE, conElDedo, frenada, seDesplazaDeLado } from '../deslizar'

// Pasar de un libro a otro deslizando la ficha de lado, en el móvil. La del
// libro de al lado va pegada a la de ahora y las dos siguen al dedo; al soltar,
// acaban el recorrido o vuelven. Sin libro al lado, cede un poco y vuelve.
//
// Hacia abajo se cierra (PantallaFicha): manda el gesto que empiece antes.
//
//   puede()        si ahora se puede empezar.
//   vecina(lado)   su hoja, ya montada (1, el siguiente; -1, el anterior), o null.
//   bajando()      si ya se está tirando de la ficha hacia abajo.
//   alSoltar(lado) se va a pasar: el movimiento acaba de empezar.
//   alPasar(lado)  ha llegado: la ficha de verdad cambia de libro debajo de la
//                  que se ve. Devuelve una promesa: cuándo se puede quitar esta.
export function crearPaso(capa, hoja, { puede, vecina, bajando, alSoltar, alPasar }) {
  let ini = null, g = null, marcha = null
  const poner = (e, x) => { e.style.transform = `translate3d(${x}px,0,0)` }
  const guardar = e => { if (e) { e.style.visibility = ''; e.style.transform = '' } }

  // Todo a su sitio, haya lo que haya en marcha.
  function cortar() {
    ini = null
    if (g) { hoja.style.transform = ''; guardar(g.nueva); g = null }
    if (!marcha) return
    const { animaciones, nueva } = marcha
    marcha = null
    animaciones.forEach(a => { a.onfinish = null; a.cancel() })
    guardar(nueva)
    delete capa.dataset.pasando
  }

  const posar = ev => {
    if (g) return
    ini = null
    const t = ev.touches[0]
    if (ev.touches.length > 1 || innerWidth >= 900 || !puede()) return
    if (t.clientX < BORDE || t.clientX > innerWidth - BORDE) return
    if (document.activeElement?.matches('input, textarea, [contenteditable]')) return
    if (ev.target.closest('[data-propio], input, textarea, select') || seDesplazaDeLado(ev.target, capa)) return
    ini = { x: t.clientX, y: t.clientY, ult: t.clientX, t: ev.timeStamp, v: 0 }
  }

  const mover = ev => {
    if (!ini) return
    if (!g && (bajando() || ev.touches.length > 1)) { ini = null; return }
    const t = ev.touches[0], dt = ev.timeStamp - ini.t, antes = ini.ult
    if (dt > 0) { ini.v = ini.v * 0.3 + ((t.clientX - ini.ult) / dt) * 0.7; ini.ult = t.clientX; ini.t = ev.timeStamp }
    ini.dx = t.clientX - ini.x; ini.dy = t.clientY - ini.y
    if (marcha) return   // aún está llegando el de antes
    if (!g) {
      const dx = t.clientX - ini.x, dy = t.clientY - ini.y
      if (Math.abs(dy) > 9 && Math.abs(dy) * 1.3 > Math.abs(dx)) { ini = null; return }
      if (Math.abs(dx) < 9 || Math.abs(dx) <= Math.abs(dy) * 1.3) return
      if (!ev.cancelable) { ini = null; return }
      ev.preventDefault()
      const lado = dx < 0 ? 1 : -1, nueva = vecina(lado), ancho = hoja.offsetWidth
      if (nueva) { poner(nueva, lado * ancho); nueva.style.visibility = 'visible' }
      g = { lado, nueva, ancho, resto: null, x: 0 }
      return
    }
    ev.preventDefault()
    // Solo hacia el lado por el que se ha empezado.
    const andado = (ini.x - t.clientX) * g.lado
    g.resto ??= Math.max(8, andado - Math.abs(t.clientX - antes))
    g.x = -g.lado * conElDedo(andado, g.resto, g.ancho, g.nueva)
    poner(hoja, g.x)
    if (g.nueva) poner(g.nueva, g.x + g.lado * g.ancho)
  }

  const soltar = ev => {
    if (g && ev.touches.length) return
    const { v = 0, t: cuando, dx = 0, dy = 0 } = ini || {}
    // Un tirón entero mientras llegaba el de antes: se da en cuanto llegue.
    if (marcha && ev.type !== 'touchcancel' && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) marcha.luego = dx < 0 ? 1 : -1
    ini = null
    if (!g) return
    const { lado, nueva, ancho, x } = g
    g = null
    // Parado antes de soltar no es un tirón.
    const hacia = ev.timeStamp - cuando > 90 ? 0 : -v * lado
    const pasa = nueva && ev.type !== 'touchcancel' && (hacia > 0.35 || (-dx * lado > ancho * 0.3 && hacia > -0.2))
    acabar({ lado, nueva, ancho, x, hacia, pasa })
  }

  function acabar({ lado, nueva, ancho, x, hacia, pasa }) {
    const fin = pasa ? -lado * ancho : 0
    const como = frenada(Math.max(1, Math.abs(fin - x)), ancho, Math.max(0, pasa ? hacia : -hacia))
    const llevar = (e, de, a) => e.animate([{ transform: `translate3d(${de}px,0,0)` }, { transform: `translate3d(${a}px,0,0)` }], como)
    const mia = llevar(hoja, x, fin), suya = nueva && llevar(nueva, x + lado * ancho, fin + lado * ancho)
    hoja.style.transform = ''
    const esta = marcha = { animaciones: [mia, suya].filter(Boolean), nueva }
    // Con la ficha fuera de su sitio, un toque daría en el velo y la cerraría.
    capa.dataset.pasando = ''
    if (pasa) alSoltar(lado)
    mia.onfinish = async () => {
      if (pasa) {
        const listo = alPasar(lado)
        mia.cancel()   // la de verdad, ya con el libro nuevo, debajo de la que ha llegado
        await listo
      }
      if (marcha !== esta) return
      cortar()
      const otra = esta.luego && vecina(esta.luego), a = hoja.offsetWidth
      if (!otra) return
      otra.style.visibility = 'visible'
      acabar({ lado: esta.luego, nueva: otra, ancho: a, x: 0, hacia: 1, pasa: true })
    }
  }

  capa.addEventListener('touchstart', posar, { passive: true })
  capa.addEventListener('touchmove', mover, { passive: false })
  capa.addEventListener('touchend', soltar)
  capa.addEventListener('touchcancel', soltar)
  return {
    cortar,
    quitar() {
      cortar()
      capa.removeEventListener('touchstart', posar)
      capa.removeEventListener('touchmove', mover)
      capa.removeEventListener('touchend', soltar)
      capa.removeEventListener('touchcancel', soltar)
    },
  }
}
