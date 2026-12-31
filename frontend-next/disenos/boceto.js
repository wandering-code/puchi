// Tres propuestas para el aspecto nuevo de Puchi, sobre los mismos datos y los mismos gestos:
//   a · Portada   el libro que lees llena la pantalla con su color
//   b · Cantos    los lomos, en grande y en plano, son la interfaz
//   c · Luna      la luna de Puchi se llena según lo que llevas leído
// Lo que se cambia aquí no se guarda en ningún sitio. Diskordkito va con personas y mensajes inventados.
import { vigilarTeclado, enfocar } from './teclado.js'
import { pantallas } from './inicio-club.js'
import { abrirCapa, vueloDe } from './capas.js'

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const vista = $('#vista'), barra = $('#barra')
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(`bocetos_${k}`)) ?? d } catch { return d } }
const guardar = (k, v) => { try { localStorage.setItem(`bocetos_${k}`, JSON.stringify(v)) } catch { /* privado */ } }
const muelle = 'cubic-bezier(.22,1,.3,1)'

const TRAZOS = {
  campana: 'M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21h4', filtro: 'M4 7h16M7 12h10M10 17h4', portadas: 'M4.500 4.500h6v6h-6zM13.500 4.500h6v6h-6zM4.500 13.500h6v6h-6zM13.500 13.500h6v6h-6z', lista: 'M4.500 6h15M4.500 12h15M4.500 18h15', lomos: 'M5 5h3.500v15H5zM8.500 8H12v12H8.500zM15 5.500l3.200-.8 2.300 14.500-3.200.8z',
  casa: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  libros: 'M5 4h3v16H5zM10 4h3v16h-3zM15.2 5.2l2.9-.8 3.6 14.4-2.9.8z',
  mas: 'M12 5v14M5 12h14', club: 'M12 7c-2-1.7-5-2-8-1.5V18c3-.5 6-.2 8 1.5 2-1.7 5-2 8-1.5V5.500c-3-.5-6-.2-8 1.500zM12 7v12.500',
  chat: 'M5 5h14a1.500 1.500 0 0 1 1.500 1.500v9A1.500 1.500 0 0 1 19 17h-7l-5 4v-4H5a1.500 1.500 0 0 1-1.500-1.500v-9A1.500 1.500 0 0 1 5 5z',
  pulso: 'M3 12h4l3-7 4 14 3-7h4', ajustes: 'M4 8h10M18 8h2M4 16h2M10 16h10M16 6v4M8 14v4', lupa: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16.200 16.200 21 21',
  codigo: 'M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M8 8v8M11 8v8M14 8v8M16.500 8v8', lapiz: 'M4 20l1-4L16 5l3 3L8 19z', x: 'M6 6l12 12M18 6 6 18',
  ok: 'M5 12.500 10 17.500 19.500 7', enviar: 'M12 20V5M6 11l6-6 6 6', tel: 'M6 4h3l1.500 5-2 1.500a11 11 0 0 0 5 5l1.500-2 5 1.500v3a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2z',
  atras: 'M14.500 5 8 12l6.500 7', cam: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10.500a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
}
const ico = (n) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${TRAZOS[n]}"/></svg>`
const estrella = 'M12 3.200l2.700 5.500 6 .9-4.350 4.250 1 6L12 17l-5.350 2.850 1-6L3.300 9.600l6-.9z'

// ─── Datos ────────────────────────────────────────────────────────────────
const LIBROS = await fetch('./libros.json').then((r) => r.json())
const claro = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) > 150 }
for (const b of LIBROS) {
  b.n ||= 320
  b.r ||= 0
  b.cp = Math.min(b.cp || 0, b.n)
  b.sobre = claro(b.c) ? '#16110f' : '#fff'
}
// En local solo hay un libro empezado: se añaden dos a medias para ver cómo queda con varios.
LIBROS.filter((b) => b.s === 'want_to_read' && b.p && !claro(b.c)).filter((_, i) => i === 2 || i === 9).forEach((b, i) => { b.s = 'reading'; b.cp = Math.round(b.n * [0.71, 0.18][i]) })
LIBROS.filter((b) => b.s === 'reading' && !b.cp).forEach((b) => { b.cp = Math.round(b.n * 0.42) })
const libro = (id) => LIBROS.find((b) => b.id === +id)
const de = (s) => LIBROS.filter((b) => b.s === s)
const leidos = () => de('read').sort((a, b) => (b.f || '').localeCompare(a.f || ''))
const deEsteAño = () => leidos().filter((b) => b.f?.startsWith('2026'))
const pct = (b) => Math.round((b.cp / b.n) * 100)
const ESTADOS = [['want_to_read', 'Por leer'], ['reading', 'Leyendo'], ['read', 'Leído'], ['dropped', 'Dropeado']]

const GENTE = [
  { id: 1, n: 'Lola', f: 'frog-nervous', on: true, u: 2, h: '10:42', m: 'He llorado en el capítulo 12, aviso' },
  { id: 2, n: 'Bruno', f: 'octopus-cool', on: true, u: 0, h: '9:15', m: 'Te paso el epub esta tarde' },
  { id: 3, n: 'Inés', f: 'owl-drowsy', on: true, u: 0, h: 'ayer', m: 'Tú: ¿quedamos el jueves?' },
  { id: 4, n: 'Marcos', f: 'ghost-cheeky', on: false, u: 1, h: 'ayer', m: 'Voy por la 40 y ya sospecho de todos' },
  { id: 5, n: 'Paula', f: 'panda-sleepy', on: false, u: 0, h: 'lun', m: 'Ese me lo apunto' },
]
const CHARLA = [
  { q: 1, t: '¿Hasta dónde hay que llegar para el jueves?' }, { q: 2, t: 'Hasta el final de la segunda parte' },
  { q: 2, t: 'Pero se lee de una sentada, no os agobiéis' }, { q: 0, t: 'Yo voy justo, pero llego' },
  { q: 4, t: 'Voy por la 40 y ya sospecho de todos', r: ['😂', 3] }, { q: 1, t: 'He llorado en el capítulo 12, aviso', r: ['❤️', 2] },
  { q: 0, t: 'Nadie me avisó de que era de esos' },
]
const cara = (p, c = '') => `<span class="cara ${c}${p.on ? ' on' : ''}"><img src="/avatars/${p.f}.svg" alt=""></span>`

// ─── Estado de la prueba ──────────────────────────────────────────────────
const params = new URLSearchParams(location.search)
let d = params.get('d') || leer('d', 'a')
let club = params.has('club') ? params.get('club') === '1' : leer('club', true)
let tema = leer('tema', 'auto')
let primero = leer('primero', 'porleer')
let vistaLibros = leer('vista', 'portadas'), orden = 'añadido', genero = ''
let ruta = params.get('ver') || 'luniteca'
const aspecto = () => {
  document.body.dataset.d = d || 'portal'
  document.documentElement.style.colorScheme = tema === 'auto' ? 'light dark' : tema
}

const portada = (b, c = '') => b.p
  ? `<img class="tapa ${c}" src="${esc(b.p)}" alt="" loading="lazy" style="--q:${b.q};--c:${b.c}">`
  : `<span class="tapa sin ${c}" style="--q:.66;--c:${b.c};--s:${b.sobre}"><b>${esc(b.t)}</b></span>`
const boton = (b, dentro, c = '') => `<button class="${c}" data-libro="${b.id}" aria-label="${esc(b.t)}">${dentro}</button>`

/** Luna de radio 50 con una fracción iluminada, de 0 a 1. */
const fase = (f) => {
  f = Math.max(0.004, Math.min(0.996, f))
  return `M0-50A50 50 0 0 1 0 50A${Math.abs(50 * (1 - 2 * f)).toFixed(2)} 50 0 0 ${f < 0.5 ? 0 : 1} 0-50Z`
}
const luna = (f, c = '') => `<svg class="luna ${c}" viewBox="-51 -51 102 102" aria-hidden="true"><circle class="sombra" r="50"/><path class="luz" d="${fase(f)}"/>${c.includes('grande') ? '<g class="crater"><circle cx="17" cy="-22" r="9"/><circle cx="-14" cy="12" r="13"/><circle cx="25" cy="17" r="6"/><circle cx="-22" cy="-21" r="5.500"/><circle cx="6" cy="33" r="4"/></g>' : ''}</svg>`

const abiertos = new Set(['2026'])
// ─── Las tres vistas: portadas, lista y lomos ─────────────────────────────
const VISTAS = [['portadas', 'Portadas'], ['lista', 'Lista'], ['lomos', 'Lomos']]
const nota = (b) => b.r ? `★ ${String(b.r).replace('.', ',')}` : ''
const lomoDe = (b) => {
  const alto = b.mm ? Math.round(134 + ((Math.min(250, Math.max(170, b.mm)) - 170) / 80) * 46) : 138 + (b.id * 37) % 42
  // Los lomos generados son solo la textura; el título se escribe encima. Los de foto ya lo traen.
  if (b.l && !b.k) return `<span class="tapa canto generado${b.lc ? ' claro' : ''}" style="--q:${Math.max(b.lq, 0.13)};--c:${b.c};height:${alto}px;background-image:url(${esc(b.l)})"><b>${esc(b.t)}</b></span>`
  return b.l ? `<img class="tapa canto" src="${esc(b.l)}" alt="" loading="lazy" style="--q:${b.lq};--c:${b.c};height:${alto}px">`
    : `<span class="tapa canto sin" style="--q:${(Math.min(46, 22 + b.n / 28) / alto).toFixed(3)};--c:${b.c};--s:${b.sobre};height:${alto}px"><b>${esc(b.t)}</b></span>`
}
const PINTA = {
  portadas: (b) => boton(b, `${portada(b)}<span class="nota">${nota(b)}</span>`),
  lista: (b) => boton(b, `${portada(b)}<span><b>${esc(b.t)}</b><small>${esc(b.a)}</small></span><em>${nota(b) || `${b.n} pág.`}</em>`, 'renglon'),
  lomos: (b) => boton(b, lomoDe(b)),
}
const lote = (B) => `<div class="lote ${vistaLibros}">${B.map(PINTA[vistaLibros]).join('')}</div>`
const mandos = () => `<div class="vistas" role="group" aria-label="Cómo se ven" style="--i:${VISTAS.findIndex(([v]) => v === vistaLibros)}"><i></i>${VISTAS.map(([v, t]) => `<button data-vista="${v}" aria-pressed="${v === vistaLibros}" aria-label="${t}">${ico(v)}</button>`).join('')}</div>`
const ORDENES = { añadido: ['Añadido', () => 0], titulo: ['Título', (a, b) => a.t.localeCompare(b.t, 'es')], autor: ['Autor', (a, b) => (a.a || '').localeCompare(b.a || '', 'es')], nota: ['Nota', (a, b) => b.r - a.r], paginas: ['Páginas', (a, b) => b.n - a.n] }
// Lo escrito en el buscador. Si alguna palabra de tus libros empieza así, solo esos; si no, los que lo llevan dentro.
let texto = '', casan = null
const palabras = (b) => ` ${sinTildes(`${b.t} ${b.a}`)}`
function casar() {
  const q = sinTildes(texto.trim()), mios = LIBROS.filter((b) => b.s)
  if (!q) { casan = null; return }
  const empiezan = mios.filter((b) => palabras(b).includes(` ${q}`))
  casan = new Set(empiezan.length ? empiezan : mios.filter((b) => palabras(b).includes(q)))
}
const cribar = (B) => { const L = B.filter((b) => (!genero || b.g === genero) && (!casan || casan.has(b))); return orden === 'añadido' ? L : [...L].sort(ORDENES[orden][1]) }
const añoDe = (b) => b.f?.slice(0, 4) || 'Sin fecha'

function resto() {
  casar()
  if (casan) {
    const grupos = [['Leyendo', de('reading')], ...[['Por leer', de('want_to_read')], ['Leídos', leidos()]][primero === 'leidos' ? 'reverse' : 'slice'](), ['Dropeados', de('dropped')]].map(([t, B]) => [t, cribar(B)]).filter(([, B]) => B.length)
    return grupos.map(([t, B]) => titulo(t, B.length) + lote(B)).join('') || `<p class="vacio">No tienes ningún libro${genero ? ` de ${esc(genero)}` : ''} que se llame así.</p>`
  }
  const años = new Map(), P = cribar(de('want_to_read')), D = cribar(de('dropped')), R = leidos().filter((b) => !genero || b.g === genero)
  for (const b of R) años.has(añoDe(b)) ? años.get(añoDe(b)).push(b) : años.set(añoDe(b), [b])
  const porLeer = vistaLibros === 'portadas' && !genero ? `<div class="fila">${P.map((b) => boton(b, portada(b))).join('')}</div>` : lote(P)
  if (!P.length && !R.length && !D.length) return `<p class="vacio">No tienes libros de ${esc(genero)}.</p>`
  const bloques = [P.length ? titulo('Por leer', P.length) + porLeer : '',
    `${R.length ? `${titulo('Leídos', R.length)}<div class="años">${[...años].map(([k, B]) => `<section class="año" data-año="${k}"><button class="cabeza-año" data-abre-año="${k}" aria-expanded="${abiertos.has(k)}"><b>${k}</b><small>${B.length} ${B.length === 1 ? 'libro' : 'libros'}</small><span class="monton">${B.slice(0, 4).map((b) => portada(b)).join('')}</span><svg class="ico" viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6"/></svg></button>${abiertos.has(k) ? lote(cribar(B)) : ''}</section>`).join('')}</div>` : ''}`]
  if (primero === 'leidos') bloques.reverse()
  return `${bloques.join('')}${D.length ? titulo('Dropeados', D.length) + lote(D) : ''}`
}

// Al cambiar de vista cada libro va de su sitio de antes al de ahora. Solo los que se ven.
function cambiarVista(hacer, ms = 480) {
  const cajas = () => new Map($$('#resto [data-libro], #lote-club [data-libro]').map((e) => [e.dataset.libro, $('.tapa', e)]).filter(([, t]) => t).map(([k, t]) => [k, [t, t.getBoundingClientRect()]]))
  const seVe = (r) => r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
  const antes = cajas()
  hacer()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  let i = 0
  for (const [k, [t, z]] of cajas()) {
    if (!seVe(z)) continue
    const a = antes.get(k)?.[1], n = i++
    if (a && seVe(a)) { t.style.transformOrigin = '0 0'; t.animate([{ transform: `translate(${a.left - z.left}px, ${a.top - z.top}px) scale(${a.width / z.width}, ${a.height / z.height})` }, { transform: 'none' }], { duration: ms, easing: muelle }) }
    else t.animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: Math.min(n, 14) * 14, easing: muelle, fill: 'backwards' })
    for (const x of t.parentElement.children) if (x !== t) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 140, fill: 'backwards' })
  }
}
function ponerVista(v) {
  if (v === vistaLibros) return
  cambiarVista(() => {
    vistaLibros = v; guardar('vista', v)
    const caja = $('.vistas'); caja.style.setProperty('--i', VISTAS.findIndex(([x]) => x === v)); $$('button', caja).forEach((b) => b.setAttribute('aria-pressed', b.dataset.vista === v))
    if ($('#lote-club')) $('#lote-club').innerHTML = lote(P.leidosClub()); else pintarResto()
  })
}
function pintarResto() { const r = $('#resto'); conservando(r, () => { r.innerHTML = resto() }); marcarFiltro() }
// Las imágenes que siguen se reutilizan: si se crean de nuevo, parpadean mientras se decodifican.
function conservando(raiz, pintar) {
  const había = new Map()
  for (const i of $$('img.tapa', raiz)) { const k = i.getAttribute('src'); había.has(k) ? había.get(k).push(i) : había.set(k, [i]) }
  pintar()
  for (const i of $$('img.tapa', raiz)) { const v = había.get(i.getAttribute('src'))?.shift(); if (v) { v.getAnimations().forEach((x) => x.cancel()); v.className = i.className; v.style.cssText = i.style.cssText; i.replaceWith(v) } }
}
// Hasta dónde hay que bajar para que el buscador quede justo arriba, con los listados debajo.
function alTope() {
  const m = $('.mandos-libros'), arriba = parseFloat(getComputedStyle(m).top)
  return Math.ceil(vista.scrollTop + $('#resto').getBoundingClientRect().top - m.offsetHeight - arriba)
}
function buscarEnSitio(t) {
  texto = t
  const campo = $('#filtro')
  if (campo.value !== t) campo.value = t
  campo.closest('.campo').classList.toggle('con-texto', !!t)
  cambiarVista(() => { pintarResto(); if (vista.classList.contains('buscando')) vista.scrollTop = Math.min(vista.scrollTop, alTope()) }, 300)
}
const marcarFiltro = () => $('.boton-filtro')?.classList.toggle('puesto', !!genero || orden !== 'añadido')

function abrirFiltros() {
  const G = [...new Set(LIBROS.filter((b) => b.s && b.g).map((b) => b.g))].sort((a, b) => a.localeCompare(b, 'es'))
  const chips = (k, L, v) => `<div class="chips">${L.map(([x, t]) => `<button data-${k}="${esc(x)}" aria-pressed="${x === v}">${esc(t)}</button>`).join('')}</div>`
  abrirCapa(`<div class="perfil"><h1>Filtrar y ordenar</h1><h2>Ver primero</h2>${chips('primero', [['porleer', 'Por leer'], ['leidos', 'Leídos']], primero)}<h2>Ordenar por</h2>${chips('orden', Object.entries(ORDENES).map(([k, [t]]) => [k, t]), orden)}<h2>Género</h2>${chips('genero', [['', 'Todos'], ...G.map((g) => [g, g])], genero)}<p class="aviso-boceto">En la app siguen estando también carpeta, autor, páginas y nota.</p><button class="principal" data-cerrar>Ver los libros</button></div>`, {
    clase: 'baja',
    alMontar(h) {
      h.addEventListener('click', (e) => {
        const b = e.target.closest('.chips button')
        if (!b) return
        $$('button', b.parentElement).forEach((x) => x.setAttribute('aria-pressed', x === b))
        cambiarVista(() => { if ('primero' in b.dataset) { primero = b.dataset.primero; guardar('primero', primero) } else if ('orden' in b.dataset) orden = b.dataset.orden; else genero = b.dataset.genero; pintarResto() })
      })
    },
  })
}

// Apuntar por dónde vas, sin abrir la ficha.
function abrirPagina(b) {
  abrirCapa(`<div class="perfil apunta" style="--c:${b.c}"><div class="cual">${portada(b)}<div><h1>${esc(b.t)}</h1><p>de ${b.n} páginas</p></div></div>
    <div class="contador"><button data-mas="-1" aria-label="Una menos">−</button><strong>${b.cp}</strong><button data-mas="1" aria-label="Una más">+</button></div>
    <div class="regla" data-propio><i></i><b></b></div><div class="chips">${[5, 10, 25, 50].map((n) => `<button data-mas="${n}">+${n}</button>`).join('')}</div><button class="principal" data-cerrar>Listo</button></div>`, {
    clase: 'baja', alCerrar: () => pintarVista(true),
    alMontar(h) {
      const regla = $('.regla', h), pintar = () => { $('strong', h).textContent = b.cp; regla.style.setProperty('--p', b.cp / b.n) }, a = (n) => { b.cp = Math.max(0, Math.min(b.n, n)); pintar() }
      pintar()
      h.addEventListener('click', (e) => { const m = e.target.closest('[data-mas]'); if (m) { a(b.cp + +m.dataset.mas); $('strong', h).animate([{ transform: `translateY(${+m.dataset.mas > 0 ? 9 : -9}px)` }, { transform: 'none' }], { duration: 260, easing: muelle }) } })
      regla.addEventListener('pointerdown', (e) => {
        regla.setPointerCapture(e.pointerId); regla.classList.add('coge')
        const x0 = e.clientX, p0 = b.cp, ir = (m) => a(Math.round(p0 + ((m.clientX - x0) / regla.clientWidth) * b.n))
        const fin = () => { regla.classList.remove('coge'); regla.removeEventListener('pointermove', ir) }
        regla.addEventListener('pointermove', ir); regla.addEventListener('pointerup', fin, { once: true }); regla.addEventListener('pointercancel', fin, { once: true })
      })
    },
  })
}

// Abrir un año: las portadas del montón vuelan a su sitio y lo de debajo se aparta, solo con transform.
function abrirAño(k) {
  const sec = $(`[data-año="${k}"]`), cab = $('button', sec), mini = $$('.monton .tapa', cab), abre = !abiertos.has(k)
  const despues = []
  for (let e = sec.nextElementSibling; e; e = e.nextElementSibling) despues.push(e)
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
  const antes = sec.offsetHeight, desde = mini.map((m) => m.getBoundingClientRect())
  cab.setAttribute('aria-expanded', abre)
  const correr = (dy) => { if (!quieto) despues.forEach((e) => e.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 480, easing: muelle })) }
  if (abre) {
    abiertos.add(k)
    sec.insertAdjacentHTML('beforeend', lote(cribar(leidos().filter((b) => añoDe(b) === k && (!genero || b.g === genero)))))
    correr(antes - sec.offsetHeight)
    if (!quieto) $$('.lote > button', sec).slice(0, 15).forEach((e, i) => {
      const a = desde[i], z = ($('.tapa', e) ?? e).getBoundingClientRect()
      e.style.transformOrigin = '0 0'
      e.animate(a ? [{ transform: `translate(${a.left - z.left}px, ${a.top - z.top}px) scale(${vistaLibros === 'lomos' ? 1 : a.width / z.width})` }, { transform: 'none' }] : [{ opacity: 0, transform: 'translateY(-30px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: a ? 0 : 60 + i * 16, easing: muelle, fill: 'backwards' })
    })
  } else {
    abiertos.delete(k)
    const g = $('.lote', sec)
    // La rejilla se queda pintada encima mientras lo de debajo sube a taparla.
    Object.assign(g.style, { position: 'absolute', left: 0, right: 0, top: `${g.offsetTop}px`, pointerEvents: 'none' })
    correr(antes - sec.offsetHeight)
    if (quieto) g.remove(); else g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).onfinish = () => g.remove()
  }
}

// ─── Luniteca ─────────────────────────────────────────────────────────────
const buscador = () => d === 'a'
  ? `<label class="campo buscar${texto ? ' con-texto' : ''}">${ico('lupa')}<input id="filtro" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" placeholder="Buscar" value="${esc(texto)}"><button type="button" class="boton-filtro borrar" data-borrar aria-label="Borrar la búsqueda">${ico('x')}</button><button type="button" class="boton-filtro${genero || orden !== 'añadido' ? ' puesto' : ''}" data-filtros aria-label="Filtrar y ordenar">${ico('filtro')}</button></label>`
  : `<label class="campo buscar">${ico('lupa')}<input id="filtro" type="search" enterkeyhint="search" autocomplete="off" placeholder="Buscar"></label>`
const yo = () => `<button class="yo" data-perfil aria-label="Tu perfil"><img src="/avatars/cat-surprised.svg" alt=""></button>`
const techo = (t) => `<header class="techo"><b>${t}</b><span><button class="campana" data-luego aria-label="Avisos, 1 sin ver">${ico('campana')}<i></i></button>${yo()}</span></header>`
const titulo = (t, n) => `<h2>${t}<small>${n}</small></h2>`

const LUNITECA = {
  a() {
    const L = de('reading')
    const tono = L.map((b, i) => `${b.c} ${L.length > 1 ? Math.round((i / (L.length - 1)) * 100) : 0}%`)
    return `<section class="leyendo" style="--tono:${L.length > 1 ? `linear-gradient(100deg in oklab, ${tono.join(', ')})` : L[0]?.c ?? 'var(--ac)'}">${techo('Luniteca')}
      ${L.length ? `<div class="mesa n${Math.min(L.length, 4)}">${L.map((b) => boton(b, `<span class="pie-libro">${portada(b)}</span><span class="dice"><b>${esc(b.t)}</b><small>${esc(b.a)}</small><span class="avance"><i style="transform:scaleX(${b.cp / b.n})"></i></span><em>${pct(b)} %<small> · pág. ${b.cp}</small></em></span>`)).join('')}</div>` : '<p class="nada-abierto">No tienes ningún libro empezado.</p>'}</section>
    <div class="cuerpo"><div class="mandos-libros">${buscador()}${mandos()}</div><div id="resto">${resto()}</div></div>`
  },
  b() {
    const alto = (b) => 76 + (b.id * 37) % 25
    const lomo = (b) => boton(b, `<span>${esc(b.t)}</span>`, 'lomo').replace('<button', `<button style="--c:${b.c};--s:${b.sobre};--w:${Math.round(34 + Math.min(b.n, 1100) / 26)}px;--h:${alto(b)}%"`)
    const balda = (t, L, n = L.length) => `${titulo(t, n)}<div class="balda">${L.map(lomo).join('')}</div>`
    return `<header class="techo"><h1><b>${LIBROS.filter((b) => b.s).length}</b><span>libros en<br>tu estantería</span></h1>${yo()}</header>
    <div class="cuerpo"><div class="pila">${de('reading').map((b) => boton(b, `<i style="transform:scaleX(${b.cp / b.n})"></i><span>${esc(b.t)}</span><em>${pct(b)}<small> %</small></em>`, 'tumbado').replace('<button', `<button style="--c:${b.c}"`)).join('')}</div>
    ${buscador()}<div id="resto">${balda('Por leer', de('want_to_read').slice(0, 30), de('want_to_read').length)}${balda('Leídos en 2026', deEsteAño())}${balda('Antes', leidos().filter((b) => !b.f?.startsWith('2026')))}</div></div>`
  },
  c() {
    const L = de('reading'), meses = 'EFMAMJJASOND'
    const porMes = [...meses].map((_, i) => deEsteAño().filter((b) => +b.f.slice(5, 7) === i + 1).length), tope = Math.max(3, ...porMes)
    const fila = (b) => boton(b, `${portada(b)}<span><b>${esc(b.t)}</b><small>${esc(b.a)}</small></span>${luna(b.s === 'read' ? 1 : b.s === 'reading' ? b.cp / b.n : 0)}`, 'renglon')
    return `<header class="techo"><b>Luniteca</b>${yo()}</header>
    <div class="carril" data-carril>${L.map((b) => `<article class="heroe" data-b="${b.id}"><div class="orbita" data-mover="${b.id}">${luna(b.cp / b.n, 'grande')}<strong>${pct(b)}<small>%</small></strong>${boton(b, portada(b), 'libro-heroe')}</div>
      <h1>${esc(b.t)}</h1><p class="resta">Página ${b.cp} de ${b.n}</p></article>`).join('')}</div>
    <div class="puntos">${L.map(() => '<i></i>').join('')}</div>
    <div class="cuerpo">${buscador()}<div id="resto"><section class="meses">${titulo('Tu 2026', `${deEsteAño().length} leídos`)}<div>${porMes.map((n, i) => `<span class="${n ? '' : 'nada'}">${luna(n / tope)}<b>${meses[i]}</b><small>${n || ''}</small></span>`).join('')}</div></section>
      ${titulo('Por leer', de('want_to_read').length)}<div class="renglones">${de('want_to_read').slice(0, 12).map(fila).join('')}</div>
      ${titulo('Leídos', leidos().length)}<div class="renglones">${leidos().slice(0, 14).map(fila).join('')}</div></div></div>`
  },
}

function carril() {
  const c = $('[data-carril]')
  if (!c) return
  const fondos = $$('.fondos i'), puntos = $$('.puntos i'), piezas = $$('.heroe > :first-child', c)
  let pedido = 0
  const pintar = () => {
    pedido = 0
    const p = c.scrollLeft / c.clientWidth
    piezas.forEach((e, i) => { const k = Math.max(-1, Math.min(1, i - p)); e.style.transform = `translateX(${k * -14}%) scale(${1 - Math.abs(k) * 0.22}) rotate(${d === 'a' ? k * 5 : 0}deg)` })
    fondos.forEach((e, i) => { e.style.opacity = i === 0 ? 1 : Math.max(0, Math.min(1, p - i + 1)) })
    puntos.forEach((e, i) => { const k = Math.max(0, 1 - Math.abs(i - p)); e.style.opacity = 0.35 + k * 0.65; e.style.transform = `scale(${1 + k * 0.5})` })
  }
  c.addEventListener('scroll', () => { pedido ||= requestAnimationFrame(pintar) }, { passive: true })
  pintar()
}

function filtrar() {
  const resto_ = $('#resto'), campo = $('#filtro')
  if (!campo) return
  if (d === 'a') {
    // Se ve un desplazamiento normal, pero el campo de verdad ya está arriba, quieto, desde ANTES de enfocarlo: si se
    // moviera (aunque sea con transform) al salir el teclado, Safari lo daría por tapado y movería la página.
    // Lo que sube es la cabecera, los listados y una copia del buscador, todo a la vez; entre las dos primeras
    // tapan el campo hasta que la copia llega encima de él.
    // Al posar el dedo ya se preparan las capas, para que el primer fotograma no espere a dibujarlas.
    const preparar = (v) => { for (const e of [$('.leyendo'), resto_]) if (e) e.style.willChange = v }
    campo.closest('.campo').addEventListener('touchstart', () => { preparar('transform'); setTimeout(preparar, 1200, '') }, { passive: true })
    campo.addEventListener('antes-de-enfocar', () => {
      if (innerWidth >= 900) return
      vista.classList.add('buscando')
      const y = alTope(), antes = vista.scrollTop
      if (y <= antes + 1) return
      const real = $('.mandos-libros'), copia = real.cloneNode(true), dy = y - antes
      vista.scrollTop = y
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const r = real.getBoundingClientRect()
      copia.classList.add('copia'); copia.inert = true
      $('input', copia).removeAttribute('id'); $('input', copia).value = campo.value
      Object.assign(copia.style, { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px` })
      real.parentElement.append(copia)
      const sube = [$('.leyendo'), resto_, copia].map((e) => e.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.33, .1, .15, 1)' }))
      sube[2].onfinish = sube[2].oncancel = () => copia.remove()
    })
    campo.addEventListener('input', () => buscarEnSitio(campo.value))
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') campo.blur() })
    resto_.addEventListener('touchmove', () => { if (document.activeElement === campo) campo.blur() }, { passive: true })
    return
  }
  const inicial = resto_.innerHTML
  campo.addEventListener('input', () => {
    const q = sinTildes(campo.value.trim())
    if (!q) { resto_.innerHTML = inicial; return }
    const L = hallar(q)
    resto_.innerHTML = L.length ? renglones(L) : `<p class="vacio">No tienes ningún libro que se llame así.</p>`
  })
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') campo.blur() })
}
// Primero lo que empieza por lo escrito (de cualquier palabra); luego lo que lo lleva dentro.
function hallar(texto) {
  const q = sinTildes(texto.trim()), de_ = (b) => ` ${sinTildes(`${b.t} ${b.a}`)}`, empieza = (b) => de_(b).includes(` ${q}`)
  return LIBROS.filter((b) => b.s && de_(b).includes(q)).sort((a, b) => empieza(b) - empieza(a)).slice(0, 30)
}
const renglones = (L) => `<div class="resultados">${L.map((b) => boton(b, `${portada(b)}<span><b>${esc(b.t)}</b><small>${esc(b.a)}</small></span>`, 'renglon')).join('')}</div>`
const sinTildes = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

// ─── Ficha ────────────────────────────────────────────────────────────────
function abrirFicha(b, origen) {
  document.activeElement?.blur()
  // Dónde está ahora su portada: la misma que se tocó o, si la lista ha cambiado, la nueva.
  const enLista = () => origen?.isConnected ? origen : [...$$(`#vista [data-libro="${b.id}"]`)].map((e) => $('.tapa', e) ?? e)[0]
  const huella = () => [b.s, b.cp, b.r].join()
  const alAbrir = huella()
  const avance = () => d === 'c' ? luna(b.cp / b.n, 'media') : ''
  abrirCapa(`<div class="fondo" style="--c:${b.c}"></div><div class="rueda ficha" style="--c:${b.c};--s:${b.sobre}">
    <button class="redondo cerrar" data-cerrar aria-label="Cerrar">${ico('x')}</button>
    <div class="cartel"><i class="tinte"></i><div class="gran-portada">${portada(b)}</div></div>
    <div class="papel"><h1 >${esc(b.t)}</h1><p class="autor">${esc(b.a)}</p>
      <p class="datos">${[b.g, `${b.n} páginas`, b.y].filter(Boolean).map(esc).join(' · ')}</p>
      <div class="segmentos cuatro" style="--n:4" role="group" aria-label="Estado"><i></i>${ESTADOS.map(([v, t]) => `<button data-estado="${v}" aria-pressed="${b.s === v}">${t}</button>`).join('')}</div>
      <div class="progreso" data-propio><div class="lectura">${avance()}<div><strong><span class="pag">${b.cp}</span><small> de ${b.n}</small></strong><small class="por">${pct(b)} %</small></div></div>
        <div class="regla" role="slider" tabindex="0" aria-label="Página" aria-valuemin="0" aria-valuemax="${b.n}" aria-valuenow="${b.cp}"><i></i><b></b></div></div>
      <div class="nota-libro"><div class="estrellas" data-propio role="slider" tabindex="0" aria-label="Tu nota" aria-valuemin="0" aria-valuemax="5"><svg viewBox="0 0 120 24"><g>${[0, 1, 2, 3, 4].map((n) => `<path transform="translate(${n * 24})" d="${estrella}"/>`).join('')}</g><svg class="llenas" x="0" y="0" width="0" height="24">${[0, 1, 2, 3, 4].map((n) => `<path transform="translate(${n * 24})" d="${estrella}"/>`).join('')}</svg></svg></div><strong></strong></div>
      <p class="sinopsis">${esc(b.x) || 'Este libro todavía no tiene sinopsis.'}${b.x?.length >= 420 ? '…' : ''}</p>
      <label class="campo nota-campo"><span>Tus notas, que solo ves tú</span><textarea rows="3" placeholder="Escribe lo que quieras recordar"></textarea></label><div class="hueco"></div></div></div>`, {
    clase: 'entera suelta', vuelo: vueloDe(enLista),
    alCerrar: () => { if (huella() !== alAbrir) pintarVista(true) },
    alMontar(h) {
      const seg = $('.segmentos', h), prog = $('.progreso', h), regla = $('.regla', h), est = $('.estrellas', h)
      const pintar = () => {
        const i = ESTADOS.findIndex(([v]) => v === b.s)
        seg.style.setProperty('--i', Math.max(0, i)); seg.classList.toggle('ninguno', i < 0)
        $$('[data-estado]', h).forEach((e) => e.setAttribute('aria-pressed', e.dataset.estado === b.s))
        $('.llenas', est).setAttribute('width', b.r * 24); est.setAttribute('aria-valuenow', b.r); $('.nota-libro strong', h).textContent = b.r ? String(b.r).replace('.', ',') : 'Sin nota'
        prog.classList.toggle('fuera', b.s !== 'reading')
        $('.pag', h).textContent = b.cp; $('.por', h).textContent = `${pct(b)} %`
        regla.style.setProperty('--p', b.cp / b.n); regla.setAttribute('aria-valuenow', b.cp)
        $('.lectura .luz', h)?.setAttribute('d', fase(b.cp / b.n))
      }
      pintar()
      h.addEventListener('click', (e) => {
        const s = e.target.closest('[data-estado]')
        if (s) { b.s = s.dataset.estado; if (b.s === 'read') { b.cp = b.n; b.f ||= '2026-12-31' } else if (b.s === 'reading' && b.cp >= b.n) b.cp = 0; pintar() }
      })
      // Medias estrellas: mantener pulsado o arrastrar de lado. Un toque suelto no cambia nada,
      // para no puntuar sin querer al bajar por la ficha.
      let g = null
      const nota = (x) => { const c = est.getBoundingClientRect(), v = Math.max(0, Math.min(5, Math.ceil(((x - c.left) / c.width) * 10) / 2)); if (v !== b.r) { b.r = v; pintar() } }
      const coger = (x) => { g.va = true; est.classList.add('coge'); nota(x) }
      const soltar = () => { if (!g) return; clearTimeout(g.t); g = null; est.classList.remove('coge') }
      est.addEventListener('pointerdown', (e) => { const x = e.clientX; g = { x, va: false, t: setTimeout(() => g && coger(g.x), 180) }; est.setPointerCapture(e.pointerId) })
      est.addEventListener('pointermove', (e) => { if (!g) return; if (g.va) nota(e.clientX); else if (Math.abs(e.clientX - g.x) > 6) coger(e.clientX) })
      est.addEventListener('pointerup', soltar); est.addEventListener('pointercancel', soltar)
      est.addEventListener('contextmenu', (e) => e.preventDefault())
      est.addEventListener('keydown', (e) => { const m = { ArrowRight: 0.5, ArrowLeft: -0.5 }[e.key]; if (m) { b.r = Math.max(0, Math.min(5, b.r + m)); pintar() } })
      regla.addEventListener('pointerdown', (e) => {
        regla.setPointerCapture(e.pointerId); regla.classList.add('coge')
        const x0 = e.clientX, p0 = b.cp, w = regla.clientWidth
        const ir = (m) => { b.cp = Math.max(0, Math.min(b.n, Math.round(p0 + ((m.clientX - x0) / w) * b.n))); pintar() }
        const fin = () => { regla.classList.remove('coge'); regla.removeEventListener('pointermove', ir) }
        regla.addEventListener('pointermove', ir)
        regla.addEventListener('pointerup', fin, { once: true }); regla.addEventListener('pointercancel', fin, { once: true })
      })
      regla.addEventListener('keydown', (e) => { const m = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (m) { b.cp = Math.max(0, Math.min(b.n, b.cp + m)); pintar() } })
    },
  })
}

// La luna grande de la Luniteca también se puede arrastrar para apuntar la página.
function lunas() {
  for (const o of $$('[data-mover]')) {
    const b = libro(o.dataset.mover), art = o.closest('.heroe')
    let espera = 0, coge = null
    o.addEventListener('contextmenu', (e) => e.preventDefault())
    o.addEventListener('touchstart', (e) => {
      if (e.target.closest('button')) return
      const x = e.touches[0].clientX
      espera = setTimeout(() => { coge = { x, p: b.cp }; art.classList.add('coge') }, 180)
    }, { passive: true })
    o.addEventListener('touchmove', (e) => {
      if (!coge) { clearTimeout(espera); return }
      e.preventDefault()
      b.cp = Math.max(0, Math.min(b.n, Math.round(coge.p + (e.touches[0].clientX - coge.x) * (b.n / 260))))
      $('.luz', o).setAttribute('d', fase(b.cp / b.n)); $('strong', o).firstChild.data = pct(b)
      $('.resta', art).textContent = `Página ${b.cp} de ${b.n}`
    }, { passive: false })
    const fin = () => { clearTimeout(espera); coge = null; art.classList.remove('coge') }
    o.addEventListener('touchend', fin); o.addEventListener('touchcancel', fin)
  }
}

// ─── Añadir libro ─────────────────────────────────────────────────────────
function abrirAlta() {
  const muro = LIBROS.filter((b) => b.p).slice(8, 26)
  abrirCapa(`<header class="cabeza"><h1>Añadir libro</h1><button class="redondo" data-cerrar aria-label="Cerrar">${ico('x')}</button>
      <div class="linea-buscar"><label class="campo">${ico('lupa')}<input id="alta" type="search" enterkeyhint="search" autocomplete="off" placeholder="Título, autor o ISBN"></label><button class="escaner" data-escanear aria-label="Escanear el código de barras">${ico('codigo')}</button></div></header>
    <div class="rueda alta"><div id="hallados"></div><div class="hueco"></div></div>`, {
    clase: 'entera',
    alMontar(h, cerrar) {
      const campo = $('#alta', h), caja = $('#hallados', h)
      const inicio = `<h2>Lo último que ha añadido la gente</h2><div class="muro">${muro.map((b, i) => `<button data-poner="${b.id}" style="--i:${i}" aria-label="Añadir ${esc(b.t)}">${portada(b)}</button>`).join('')}</div>
        <button class="fila-ancha" data-mano>${ico('lapiz')}<span><b>Apuntarlo a mano</b><small>Para lo que no salga en la búsqueda</small></span></button>`
      caja.innerHTML = inicio
      const buscar = () => {
        const q = sinTildes(campo.value.trim())
        if (q.length < 2) { if (!$('.muro', caja)) caja.innerHTML = inicio; return }
        const L = LIBROS.filter((b) => sinTildes(`${b.t} ${b.a}`).includes(q)).slice(0, 14), habia = new Set($$('.hallado', caja).map((e) => +e.dataset.id))
        caja.innerHTML = `${L.map((b) => `<article class="hallado${habia.has(b.id) ? '' : ' nuevo'}" data-id="${b.id}">${portada(b)}<div><b>${esc(b.t)}</b><small>${esc(b.a)}</small><small>${[b.y, `${b.n} páginas`].filter(Boolean).join(' · ')}</small></div>${b.s && !b.reciente ? '<em>Ya lo tienes</em>' : `<button class="poner${b.reciente ? ' hecho' : ''}" data-poner="${b.id}" aria-label="Añadir">${ico(b.reciente ? 'ok' : 'mas')}</button>`}</article>`).join('')}
          <button class="fila-ancha" data-mano>${ico('lapiz')}<span><b>Apuntar «${esc(campo.value.trim())}» a mano</b><small>${L.length ? 'Si no es ninguno de estos' : 'No lo hemos encontrado'}</small></span></button>`
        $$('.nuevo', caja).forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 360, delay: Math.min(i, 7) * 26, easing: muelle, fill: 'backwards' }))
      }
      campo.addEventListener('input', buscar)
      campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') campo.blur() })
      h.addEventListener('click', (e) => {
        const p = e.target.closest('[data-poner]')
        if (p) {
          const b = libro(p.dataset.poner)
          if (!b.s) { b.s = 'want_to_read'; b.reciente = true }
          if (p.classList.contains('poner')) { p.innerHTML = ico('ok'); p.classList.add('hecho'); p.animate([{ transform: 'scale(.7)' }, { transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 420, easing: muelle }) } else { abrirFicha(b, p.firstElementChild); return }
          aviso(`«${b.t}» está en Por leer`)
        }
        if (e.target.closest('[data-mano]')) abrirMano(campo.value.trim(), cerrar)
        if (e.target.closest('[data-escanear]')) abrirEscaner()
      })
    },
    alCerrar: () => pintarVista(true),
  })
}

const PASOS = [
  { k: 't', q: '¿Cómo se titula?', ph: 'Título' }, { k: 'a', q: '¿Quién lo ha escrito?', ph: 'Autor' },
  { k: 'n', q: '¿Cuántas páginas tiene?', ph: 'Páginas', num: true, opcional: true }, { k: 's', q: '¿Dónde lo pongo?', fin: true },
]
function abrirMano(t, cerrarAlta) {
  const b = { t, a: '', n: '', c: ['#8f2433', '#2c4f6b', '#4b3b78', '#1f5a4c'][Math.floor(Math.random() * 4)], s: 'want_to_read', q: 0.66 }
  let i = 0
  abrirCapa(`<header class="cabeza simple"><button class="redondo" data-previo aria-label="Atrás">${ico('atras')}</button><div class="pasos">${PASOS.map(() => '<i></i>').join('')}</div><button class="redondo" data-cerrar aria-label="Cerrar">${ico('x')}</button></header>
    <div class="mano"><div class="pregunta"><div class="maqueta" style="--c:${b.c}"><b></b><small></small></div><h1></h1></div><label class="campo grande"><input id="paso" autocomplete="off" enterkeyhint="next"></label><div class="opciones" hidden>${ESTADOS.slice(0, 3).map(([v, x]) => `<button data-v="${v}" aria-pressed="${v === b.s}">${x}</button>`).join('')}</div><button class="principal" data-seguir>Siguiente</button></div>`, {
    clase: 'entera mano-capa',
    alMontar(h, cerrar) {
      const campo = $('#paso', h), sigue = $('[data-seguir]', h)
      const maqueta = () => { $('.maqueta b', h).textContent = b.t || 'Título'; $('.maqueta small', h).textContent = b.a || 'Autor' }
      const valido = () => { const p = PASOS[i]; sigue.disabled = !p.fin && !p.opcional && !b[p.k]; sigue.textContent = p.fin ? 'Añadir a la Luniteca' : p.opcional && !b[p.k] ? 'No lo sé' : 'Siguiente' }
      const pintar = (dir) => {
        const p = PASOS[i], q = $('.mano h1', h)
        q.textContent = p.q
        $('.campo', h).hidden = !!p.fin; $('.opciones', h).hidden = !p.fin
        if (p.fin) campo.blur()
        else { campo.value = b[p.k]; campo.placeholder = p.ph; campo.inputMode = p.num ? 'numeric' : 'text' }
        $$('.pasos i', h).forEach((e, n) => e.classList.toggle('hecho', n <= i))
        $('[data-previo]', h).style.visibility = i ? '' : 'hidden'
        maqueta(); valido()
        if (dir) for (const e of [q, $('.campo', h), $('.opciones', h)]) e.animate([{ opacity: 0, transform: `translateX(${dir * 44}px)` }, { opacity: 1, transform: 'none' }], { duration: 380, easing: muelle })
      }
      const seguir = () => {
        if (sigue.disabled) return
        if (!PASOS[i].fin) { i++; pintar(1); return }
        LIBROS.unshift({ ...b, id: Date.now(), n: +b.n || 320, cp: 0, r: 0, y: '', g: '', x: '', p: null, sobre: '#fff', f: b.s === 'read' ? '2026-12-31' : null })
        cerrar(); setTimeout(() => cerrarAlta(), 60)
        aviso(`«${b.t}» está en ${ESTADOS.find(([v]) => v === b.s)[1]}`)
      }
      campo.addEventListener('input', () => { b[PASOS[i].k] = campo.value.trim(); maqueta(); valido() })
      campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') seguir() })
      // Sin quitarle el foco al campo, el teclado no baja y vuelve a subir entre paso y paso.
      sigue.addEventListener('pointerdown', (e) => e.preventDefault())
      sigue.addEventListener('click', seguir)
      h.addEventListener('click', (e) => {
        if (e.target.closest('[data-previo]')) { i--; pintar(-1) }
        const o = e.target.closest('[data-v]')
        if (o) { b.s = o.dataset.v; $$('[data-v]', h).forEach((x) => x.setAttribute('aria-pressed', x === o)) }
      })
      pintar()
      if (!matchMedia('(pointer: coarse)').matches) enfocar(campo)
    },
  })
}

function abrirEscaner() {
  abrirCapa(`<div class="camara"><button class="redondo" data-cerrar aria-label="Cerrar">${ico('x')}</button><div class="visor"><svg viewBox="0 0 200 90">${Array.from({ length: 30 }, (_, i) => `<rect x="${18 + i * 5.5}" y="12" width="${[1.5, 3, 2, 3.6][(i * 7) % 4]}" height="66"/>`).join('')}</svg><i></i></div><h1>Apunta al código de barras</h1><p>En el boceto la cámara es un dibujo. En la app sale en cuanto tocas el botón, y puedes ir pasando libros uno detrás de otro.</p></div>`, { clase: 'entera negra' })
}

// ─── Diskordkito ──────────────────────────────────────────────────────────
function diskordkito() {
  const on = GENTE.filter((p) => p.on), l = de('reading')[1] ?? de('reading')[0]
  return `${techo('Diskordkito')}<div class="cuerpo chat">
    <button class="canal" data-charla="0" style="--c:${l.c}"><span class="caras">${GENTE.slice(0, 4).map((p) => cara({ ...p, on: false })).join('')}</span><b>El club</b><span class="ultimo"><strong>Lola:</strong> He llorado en el capítulo 12, aviso</span><em>4</em></button>
    <h2>Conectados<small>${on.length}</small></h2><div class="conectados">${on.map((p) => `<button data-charla="${p.id}">${cara(p, 'g')}<span>${p.n}</span></button>`).join('')}</div>
    <h2>Mensajes</h2><div class="charlas">${GENTE.map((p) => `<button data-charla="${p.id}" class="${p.u ? 'sin-leer' : ''}">${cara(p)}<span><b>${p.n}</b><small>${esc(p.m)}</small></span><time>${p.h}</time>${p.u ? `<em>${p.u}</em>` : ''}</button>`).join('')}</div>
    <p class="aviso-boceto">Personas y mensajes de ejemplo.</p></div>`
}
function abrirCharla(id) {
  const p = GENTE.find((x) => x.id === id), quien = (q) => GENTE.find((x) => x.id === q)
  const L = p ? [{ q: 0, t: '¿Qué tal vas con el del club?' }, { q: id, t: p.m.replace(/^Tú: /, '') }] : CHARLA
  const burbuja = (m, prev, i) => `<div class="msj ${m.q ? '' : 'mio'}${prev?.q === m.q ? ' sigue' : ''}" data-m="${i}">${!p && m.q && prev?.q !== m.q ? `<small>${quien(m.q).n}</small>` : ''}<div class="burbuja">${m.c ? `<q>${esc(m.c)}</q>` : ''}${esc(m.t)}${m.r ? `<span class="reac">${m.r[0]} ${m.r[1]}</span>` : ''}</div></div>`
  abrirCapa(`<header class="cabeza charla"><button class="redondo" data-cerrar aria-label="Volver">${ico('atras')}</button>${p ? cara(p) : `<span class="caras">${GENTE.slice(0, 3).map((x) => cara({ ...x, on: false })).join('')}</span>`}<div><b>${p ? p.n : 'El club'}</b><small>${p ? (p.on ? 'En línea' : 'Desconectado') : '3 en línea'}</small></div><button class="redondo" data-llamar aria-label="Llamar">${ico('tel')}</button></header>
    <div class="tramo"><div class="lamina sube"><div class="rueda mensajes"><div class="hueco"></div>${L.map((m, i) => burbuja(m, L[i - 1], i)).join('')}</div>
    <form class="redactar"><div class="cita" hidden><span></span><button type="button" aria-label="Quitar">${ico('x')}</button></div><div><textarea rows="1" enterkeyhint="send" placeholder="Escribe ${p ? `a ${p.n}` : 'al club'}"></textarea><button class="mandar" aria-label="Enviar" disabled>${ico('enviar')}</button></div></form></div></div>`, {
    clase: 'entera charla-capa',
    alMontar(h) {
      const lista = $('.mensajes', h), campo = $('textarea', h), mandar = $('.mandar', h), cita = $('.cita', h)
      let c = ''
      lista.scrollTop = 1e6
      const alto = () => { campo.style.height = 'auto'; campo.style.height = `${Math.min(campo.scrollHeight, 120)}px` }
      const citar = (t) => { c = t; cita.hidden = !t; $('span', cita).textContent = t }
      campo.addEventListener('input', () => { mandar.disabled = !campo.value.trim(); alto() })
      campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('form', h).requestSubmit() } })
      mandar.addEventListener('pointerdown', (e) => e.preventDefault())
      $('button', cita).addEventListener('click', () => citar(''))
      $('form', h).addEventListener('submit', (e) => {
        e.preventDefault()
        const t = campo.value.trim()
        if (!t) return
        L.push({ q: 0, t, c }); lista.insertAdjacentHTML('beforeend', burbuja(L.at(-1), L.at(-2), L.length - 1))
        campo.value = ''; mandar.disabled = true; citar(''); alto()
        const n = lista.lastElementChild, sube = n.offsetHeight
        lista.scrollTop = 1e6
        $$('.msj', lista).slice(-9, -1).forEach((x) => x.animate([{ transform: `translateY(${sube}px)` }, { transform: 'none' }], { duration: 380, easing: muelle }))
        n.animate([{ opacity: 0, transform: 'translateY(50px) scale(.86)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: muelle })
      })
      $('[data-llamar]', h).addEventListener('click', () => aviso('Las llamadas se rediseñan después de elegir'))
      // Deslizar un mensaje hacia la derecha lo cita; dos toques, un corazón.
      let g = null, ultimo = 0
      lista.addEventListener('touchstart', (e) => { const m = e.target.closest('.msj'), t = e.touches[0]; g = m && { m, x: t.clientX, y: t.clientY, d: 0, va: false } }, { passive: true })
      lista.addEventListener('touchmove', (e) => {
        if (!g) return
        const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y
        if (!g.va) { if (Math.abs(dy) > 9) { g = null; return } if (dx < 10) return; g.va = true }
        e.preventDefault(); g.d = Math.min(74, dx * 0.6); g.m.style.transform = `translateX(${g.d}px)`
      }, { passive: false })
      lista.addEventListener('touchend', () => {
        if (!g?.va) return
        g.m.style.transform = ''; g.m.animate([{ transform: `translateX(${g.d}px)` }, { transform: 'none' }], { duration: 380, easing: muelle })
        if (g.d > 40) { citar(L[+g.m.dataset.m].t); enfocar(campo) }
        g = null
      })
      lista.addEventListener('click', (e) => {
        const m = e.target.closest('.msj'), ahora = e.timeStamp
        if (!m) return
        if (ahora - ultimo < 320) {
          const b = $('.burbuja', m); $('.reac', b)?.remove(); b.insertAdjacentHTML('beforeend', '<span class="reac">❤️ 1</span>')
          b.lastElementChild.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.3)' }, { transform: 'none' }], { duration: 420, easing: muelle })
        }
        ultimo = ahora
      })
    },
  })
}

// ─── Perfil y mandos del boceto ───────────────────────────────────────────
function abrirPerfil() {
  const op = (n, k, L, v) => `<div class="mando"><span>${n}</span><div class="segmentos" style="--n:${L.length};--i:${L.findIndex(([x]) => x === v)}"><i></i>${L.map(([x, t]) => `<button data-${k}="${x}" aria-pressed="${x === v}">${t}</button>`).join('')}</div></div>`
  abrirCapa(`<div class="perfil"><h1>wander</h1><div class="accesos">${(club ? ['Actividad', 'Ajustes', 'Administración'] : ['Ajustes']).map((t) => `<button data-luego>${ico(t === 'Actividad' ? 'pulso' : t === 'Ajustes' ? 'ajustes' : 'casa')}<b>${t}</b></button>`).join('')}</div>
    <h2>Mandos del boceto</h2>${op('Diseño', 'dis', [['a', 'Portada'], ['b', 'Cantos'], ['c', 'Luna']], d)}${op('Se ve como', 'club', [['1', 'Con club'], ['0', 'Sin club']], club ? '1' : '0')}${op('Tema', 'tema', [['auto', 'Móvil'], ['light', 'Claro'], ['dark', 'Oscuro']], tema)}</div>`, {
    clase: 'baja',
    alMontar(h) {
      h.addEventListener('click', (e) => {
        const b = e.target.closest('button')
        if (!b || b.hasAttribute('data-cerrar')) return
        const s = b.closest('.segmentos')
        if (s) { const T = $$('button', s); s.style.setProperty('--i', T.indexOf(b)); T.forEach((x) => x.setAttribute('aria-pressed', x === b)) } else { aviso('Esta pantalla después de elegir'); return }
        if (b.dataset.dis) { d = b.dataset.dis; guardar('d', d) }
        if (b.dataset.club) { club = b.dataset.club === '1'; guardar('club', club); if (!club && ['club', 'chat'].includes(ruta)) ruta = 'luniteca' }
        if (b.dataset.tema) { tema = b.dataset.tema; guardar('tema', tema) }
        aspecto(); pintarBarra(); pintarVista()
      })
    },
  })
}
let quitar = 0
function aviso(t) {
  let e = $('.aviso')
  if (!e) { e = document.createElement('div'); e.className = 'aviso'; e.setAttribute('role', 'status'); document.body.append(e) }
  e.textContent = t
  e.animate([{ opacity: 0, transform: 'translate(-50%, -24px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 380, easing: muelle })
  clearTimeout(quitar); quitar = setTimeout(() => { e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 }).onfinish = () => e.remove() }, 2200)
}

const P = pantallas({ LIBROS, GENTE, de, leidos, deEsteAño, pct, esc, portada, boton, cara, ico, titulo, techo, lote, mandos, club: () => club })

// ─── Barra y pantallas ────────────────────────────────────────────────────
const secciones = () => [['inicio', 'Inicio', 'casa'], ['luniteca', 'Luniteca', 'libros'], ['', 'Añadir', 'mas'], ...(club ? [['club', 'Club', 'club'], ['chat', 'Chat', 'chat']] : [['actividad', 'Actividad', 'pulso'], ['ajustes', 'Ajustes', 'ajustes']])]
function pintarBarra() {
  barra.innerHTML = `<i class="marca"></i>${secciones().map(([r, t, i]) => r ? `<button data-ir="${r}">${ico(i)}<span>${t}</span></button>` : `<button class="poner-libro" data-alta aria-label="Añadir libro">${ico(i)}</button>`).join('')}`
  señalar()
}
function señalar() {
  const i = secciones().findIndex(([r]) => r === ruta)
  barra.style.setProperty('--i', i)
  $$('[data-ir]', barra).forEach((b) => b.dataset.ir === ruta ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'))
}
function pintarVista(quieta) {
  const s = vista.scrollTop, x = $('[data-carril]')?.scrollLeft, filtro = $('#filtro')?.value
  if (quieta && filtro && d !== 'a') return
  if (!quieta) { texto = ''; vista.classList.remove('buscando') }
  const nombre = secciones().find(([r]) => r === ruta)?.[1]
  vista.dataset.ruta = ruta
  const pintar = () => {
    vista.innerHTML = ruta === 'luniteca' ? LUNITECA[d]() : ruta === 'chat' ? diskordkito() : P[ruta] ? P[ruta]()
      : `<header class="techo"><b>${nombre}</b>${yo()}</header><div class="cuerpo"><p class="vacio">${nombre} se dibuja cuando hayas elegido diseño. En el boceto funcionan Luniteca, el botón + y ${club ? 'Chat' : 'las fichas'}.</p></div>`
  }
  if (quieta) conservando(vista, pintar); else pintar()
  if (quieta) { vista.scrollTop = s; const c = $('[data-carril]'); if (c && x) c.scrollLeft = x } else {
    vista.scrollTop = 0
    vista.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: muelle })
  }
  carril(); filtrar(); if (d === 'c') lunas()
}
function portal() {
  vista.innerHTML = `<div class="portal"><h1>Tres Puchis</h1><p>Toca una y úsala un rato: escribe, arrastra, abre libros. Para cambiar de diseño, toca tu foto arriba a la derecha.</p>
    ${[['a', 'Portada', 'El libro que lees llena la pantalla con su color'], ['b', 'Cantos', 'Los lomos, en grande, son la app'], ['c', 'Luna', 'La luna se llena según lo que llevas leído']].map(([k, t, x]) => `<button data-elige="${k}" class="p-${k}"><b>${t}</b><span>${x}</span></button>`).join('')}</div>`
}

document.addEventListener('click', (e) => {
  const c = (s) => e.target.closest(s)
  let b
  if ((b = c('[data-elige]'))) { d = b.dataset.elige; guardar('d', d); aspecto(); pintarBarra(); pintarVista() }
  else if ((b = c('#vista [data-libro]'))) abrirFicha(libro(b.dataset.libro), $('.tapa', b) ?? b)
  else if ((b = c('[data-abre-año]'))) abrirAño(b.dataset.abreAño)
  else if ((b = c('[data-vista]'))) ponerVista(b.dataset.vista)
  else if (c('[data-borrar]')) { e.preventDefault(); buscarEnSitio('') }
  else if (c('[data-filtros]')) { e.preventDefault(); abrirFiltros() }
  else if ((b = c('[data-apuntar]'))) abrirPagina(libro(b.dataset.apuntar))
  else if (c('#vista [data-luego]')) aviso('Esto llega al pasarlo a la app')
  else if (c('[data-perfil]')) abrirPerfil()
  else if (c('[data-alta]')) abrirAlta()
  else if ((b = c('[data-charla]'))) abrirCharla(+b.dataset.charla)
  else if ((b = c('[data-ir]'))) { if (b.dataset.ir === ruta) vista.scrollTo({ top: 0, behavior: 'smooth' }); else { ruta = b.dataset.ir; señalar(); pintarVista() } }
})
// iOS rebota la página entera si el dedo no está sobre algo que se desplace.
document.addEventListener('touchmove', (e) => { if (e.cancelable && !e.target.closest('#vista, .rueda, .mano, [data-propio], textarea')) e.preventDefault() }, { passive: false })
document.addEventListener('gesturestart', (e) => e.preventDefault())

aspecto()
vigilarTeclado()
if (d) { pintarBarra(); pintarVista() } else portal()
