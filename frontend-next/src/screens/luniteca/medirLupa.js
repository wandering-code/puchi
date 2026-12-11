// PRUEBA (rama prueba/estanteria-cozy): medidor de la animación del buscador
// en el propio iPhone, donde no llega el inspector. Solo con ?medir en la URL:
// al tocar la lupa apunta cuánto dura cada fotograma durante 1,5 s y cuándo
// llegan el foco, el teclado (visualViewport) y el arranque del campo, y lo
// deja escrito en una caja abajo de la pantalla para hacerle captura.
// Con ?medir&sinteclado el campo se abre sin darle el foco: sin teclado.
// Se borra entero cuando la lupa vaya bien.

const params = () => new URLSearchParams(window.location.search)
export const midiendo = () => params().has('medir')
export const sinTeclado = () => params().has('medir') && params().has('sinteclado')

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
    `${sinTeclado() ? 'SIN teclado' : 'con teclado'}${params().has('sinvars') ? ' · SIN vars' : ''} · ${m.fotos.length} fotogramas en 1,5 s · ${lentos} de más de 20 ms · peor ${peor} ms\n` +
    `${m.marcas.join(' · ')}\n` +
    m.fotos.join(' ')
}
