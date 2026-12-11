// PRUEBA (rama prueba/estanteria-cozy): medidor de la animación del buscador
// en el propio iPhone, donde no llega el inspector. Solo con ?medir en la URL:
// al tocar la lupa apunta cuánto dura cada fotograma durante 1,5 s y cuándo
// llegan el foco, el teclado (visualViewport) y el arranque del campo, y lo
// deja escrito en una caja abajo de la pantalla para hacerle captura.
// Con ?medir&sinteclado el campo se abre sin darle el foco: sin teclado.
// Se borra entero cuando la lupa vaya bien.

const params = () => new URLSearchParams(window.location.search)
export const midiendo = () => params().has('medir')
export const sinTeclado = () => params().has('medir') && (params().has('sinteclado') || apagado('teclado'))

// ── Interruptores ─────────────────────────────────────────────────────────
// Para buscar en el iPhone qué hace caro el foco: cada uno apaga una cosa en
// vivo (un atributo en <html>, data-sin-*), sin recargar. Ver el bloque
// [data-sin-*] al final de index.css y el de viewport.js para «medidas».
const INTERRUPTORES = [
  ['madera', 'madera'],
  ['navidad', 'Navidad'],
  ['medidas', 'medidas'],
  ['teclado', 'teclado'],
]
const apagado = que => document.documentElement.hasAttribute(`data-sin-${que}`)

export function montarPanel() {
  if (!midiendo() || document.getElementById('medir-panel')) return
  const panel = document.createElement('div')
  panel.id = 'medir-panel'
  Object.assign(panel.style, {
    position: 'fixed', left: '8px', right: '8px', top: 'calc(env(safe-area-inset-top) + 64px)', zIndex: 99999,
    display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center',
  })
  for (const [que, nombre] of INTERRUPTORES) {
    const b = document.createElement('button')
    const pintar = () => {
      const off = apagado(que)
      b.textContent = `${off ? 'sin' : 'con'} ${nombre}`
      Object.assign(b.style, {
        font: '600 12px/1 ui-monospace, Menlo, monospace', padding: '8px 10px', borderRadius: '999px',
        border: '1px solid rgba(255,255,255,.4)', color: '#fff',
        background: off ? 'rgba(170,30,30,.9)' : 'rgba(0,0,0,.75)',
      })
    }
    b.onclick = () => { document.documentElement.toggleAttribute(`data-sin-${que}`); pintar() }
    pintar()
    panel.appendChild(b)
  }
  document.body.appendChild(panel)
}

let actual = null

export function empezarMedida() {
  if (!midiendo()) return
  const t0 = performance.now()
  const vv = window.visualViewport
  const m = { t0, fotos: [], marcas: [], alto0: vv?.height }
  actual = m
  const alCambiar = () => marcar(`vv ${Math.round(vv.height)}`)
  const alMover = () => marcar(`pan ${Math.round(vv.offsetTop)}`)
  vv?.addEventListener('resize', alCambiar)
  vv?.addEventListener('scroll', alMover)
  let antes = t0
  const paso = t => {
    m.fotos.push(Math.round(t - antes))
    antes = t
    if (t - t0 < 1500) requestAnimationFrame(paso)
    else {
      vv?.removeEventListener('resize', alCambiar)
      vv?.removeEventListener('scroll', alMover)
      pintar(m)
    }
  }
  requestAnimationFrame(paso)
}

export function marcar(nombre) {
  if (!actual) return
  actual.marcas.push(`${nombre} @${Math.round(performance.now() - actual.t0)}`)
}

function pintar(m) {
  let caja = document.getElementById('medir-lupa')
  if (!caja) {
    caja = document.createElement('pre')
    caja.id = 'medir-lupa'
    Object.assign(caja.style, {
      position: 'fixed', left: '8px', right: '8px', bottom: '8px', zIndex: 99999,
      margin: 0, padding: '8px', borderRadius: '8px', whiteSpace: 'pre-wrap',
      font: '11px/1.35 ui-monospace, Menlo, monospace', background: 'rgba(0,0,0,.82)', color: '#fff',
      pointerEvents: 'none',
    })
    document.body.appendChild(caja)
  }
  const lentos = m.fotos.filter(f => f > 20).length
  const peor = Math.max(...m.fotos)
  caja.textContent =
    `${INTERRUPTORES.filter(([q]) => apagado(q)).map(([, n]) => `SIN ${n}`).join(' · ') || 'todo puesto'} · ${m.fotos.length} fotogramas en 1,5 s · ${lentos} de más de 20 ms · peor ${peor} ms\n` +
    `${m.marcas.join(' · ')}\n` +
    m.fotos.join(' ')
}
