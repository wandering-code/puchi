import { ponerBarraDelEvento } from '../platform/tema'
import halloween from './halloween'
import navidad from './navidad'
import { api } from '../platform/api'

// Eventos de temporada: Halloween, y los que vengan (Navidad, el aniversario
// del club…). Cada uno es una carpeta aquí al lado con tres cosas:
//
//   index.jsx  la ficha del evento: nombre, cuándo está puesto, el color de la
//              barra de estado y sus `adornos` (ver más abajo).
//   *.css      su paleta, como una capa encima del tema de cada uno:
//              `:root[data-evento="<id>"]` para el claro y
//              `:root[data-evento="<id>"][data-tema="oscuro"]` para el oscuro.
//              Así el evento se adapta al tema elegido en vez de sustituirlo.
//   piezas     los dibujos (SVG) que pone en cada sitio de la app.
//
// Para añadir uno: copiar la carpeta de navidad (o la de halloween), cambiarle
// id, fechas, paleta y piezas, e importarlo en EVENTOS. Lo que sirve para
// más de uno (la vela, su luz, encender y apagar con un toque, lo de la balda)
// está en comun/. Nada más: Ajustes, el interruptor,
// la paleta, los sitios donde se cuelgan los adornos y la Administración ya
// lo recogen solos.
//
// Los sitios donde un evento puede colgar algo (ver <Adorno sitio="…">):
//   fondo      capa fija a la pantalla, por encima del contenido y sin
//              poder tocarse (telarañas en las esquinas…). También en el login.
//   contenido  capa pegada a la PÁGINA: se va con el scroll (murciélagos).
//              Recibe `alto`, lo que mide el contenido. También en el login.
//   cabecera   colgando de la barra de arriba.
//   logo       encima del logo, allí donde salga (menú, Inicio, login, splash).
//   menu       debajo del nombre "Puchi" en el menú lateral.
//   menuFondo  dentro del panel del menú, detrás de las entradas.
//   inicio     una tarjeta al principio de Inicio.
//   balda      lo que se apoya al final de la estantería de lomos.
//   entreLibros  se llama detrás de CADA lomo con su `indice`; devuelve algo
//              solo en los sitios que quiera (velas cada tantos libros…).
//              Detrás del último libro no se llama: ese sitio es de `balda`.
// Con `enCatalogo: true` en su ficha, esos dos (balda y entreLibros) no salen
// en el estilo Biblioteca: sus piezas están en el catálogo de decoración y las
// pone cada uno (screens/luniteca/decoracion/temporada.jsx).
// Un evento no tiene por qué llenarlos todos: el que no traiga, no se pinta.
export const EVENTOS = [halloween, navidad]

// "MM-DD" → número comparable (1031 para el 31 de octubre).
const dia = mmdd => Number(mmdd.replace('-', ''))

// ¿Cae `fecha` dentro de la temporada del evento? Las fechas son de calendario,
// sin año, así que vale cada año sin tocar nada. Una temporada puede cruzar el
// fin de año (Navidad: 12-01 → 01-06).
export function enTemporada(evento, fecha = new Date()) {
  const hoy = (fecha.getMonth() + 1) * 100 + fecha.getDate()
  const desde = dia(evento.desde)
  const hasta = dia(evento.hasta)
  return desde <= hasta ? hoy >= desde && hoy <= hasta : hoy >= desde || hoy <= hasta
}

// Para probar un evento fuera de su fecha (o ver la app sin ninguno):
// `?evento=halloween` o `?evento=ninguno` en la URL. Dura lo que la pestaña.
const CLAVE_FORZADO = 'puchi_evento_forzado'
function forzado() {
  try {
    const pedido = new URLSearchParams(location.search).get('evento')
    if (pedido) sessionStorage.setItem(CLAVE_FORZADO, pedido)
    return sessionStorage.getItem(CLAVE_FORZADO)
  } catch {
    return null
  }
}

// ── Cuál es el evento de ahora ─────────────────────────────────────────
// Por orden, manda lo primero que diga algo:
//   1. `?evento=` en la URL (para probar; dura lo que la pestaña).
//   2. Lo que el admin ha elegido ver SOLO ÉL (`evento_propio`, en su
//      cuenta): un evento, o "ninguno". Para mirarlo fuera de fecha sin que
//      les salga a los demás.
//   3. Lo que el admin ha puesto PARA TODOS (backend, /eventos): cada evento
//      en "calendario" (por defecto), "siempre" (ya, sea la fecha que sea) o
//      "nunca" (ni en sus fechas).
// Encima de eso, cada uno puede quitarse la decoración en Ajustes.
//
// Las dos últimas tardan en llegar del servidor, así que se arranca con una
// copia local (como el tema) y se corrige al llegar: el splash y el login ya
// salen bien. Quien quiera enterarse de los cambios usa usarEventoDeTemporada.
const CLAVE_MODOS = 'puchi_eventos_modos'
const CLAVE_PROPIO = 'puchi_evento_propio'
const leer = (clave, pordefecto) => {
  try { return JSON.parse(localStorage.getItem(clave)) ?? pordefecto } catch { return pordefecto }
}
const escribir = (clave, valor) => {
  try { localStorage.setItem(clave, JSON.stringify(valor)) } catch { /* Safari privado */ }
}

let modos = leer(CLAVE_MODOS, {})
let propio = leer(CLAVE_PROPIO, null)

function resolver() {
  const f = forzado()
  if (f === 'ninguno') return { evento: null, motivo: 'url' }
  if (f) return { evento: EVENTOS.find(e => e.id === f) || null, motivo: 'url' }
  if (propio === 'ninguno') return { evento: null, motivo: 'propio' }
  if (propio) {
    const e = EVENTOS.find(x => x.id === propio)
    if (e) return { evento: e, motivo: 'propio' }
  }
  const siempre = EVENTOS.find(e => modos[e.id] === 'siempre')
  if (siempre) return { evento: siempre, motivo: 'siempre' }
  return { evento: EVENTOS.find(e => modos[e.id] !== 'nunca' && enTemporada(e)) || null, motivo: 'calendario' }
}

let actual = resolver()
const oyentes = new Set()
function recalcular() {
  const nuevo = resolver()
  if (nuevo.evento === actual.evento && nuevo.motivo === actual.motivo) return
  actual = nuevo
  oyentes.forEach(f => f())
}

// { evento, motivo }: el evento de ahora (o null) y por qué está puesto
// ('calendario', 'siempre', 'propio' o 'url'). Se haya apagado o no su
// decoración: eso es cosa de cada uno (ver usarEvento).
export const eventoActual = () => actual
export function suscribirEvento(f) {
  oyentes.add(f)
  return () => oyentes.delete(f)
}

export const modosDeEventos = () => modos
export const eventoPropioGuardado = () => propio

// Lo que el admin ha puesto para todos. Se pide al abrir la app (main.jsx);
// si falla, se queda la copia de la última vez.
export async function cargarModos() {
  try {
    const r = await api('/eventos')
    ponerModos(r?.modos || {})
  } catch { /* sin red: la copia */ }
}
export function ponerModos(nuevos) {
  modos = nuevos || {}
  escribir(CLAVE_MODOS, modos)
  recalcular()
}

// El de ver solo uno mismo. Viene de la cuenta (usarEventoEnDocumento).
export function ponerEventoPropio(id) {
  propio = id || null
  escribir(CLAVE_PROPIO, propio)
  recalcular()
}

// Si cada uno quiere la decoración o no va con la cuenta (usarPreferencia),
// pero la cuenta tarda en llegar. Esta copia local es solo para acertar en el
// primer fotograma —splash y login incluidos—, igual que la del tema.
const CLAVE_COPIA = 'puchi_decoracion'
function copia() {
  try { return JSON.parse(localStorage.getItem(CLAVE_COPIA)) || {} } catch { return {} }
}
export function decoracionGuardada(evento) {
  const v = copia()[evento.id]
  return v === undefined ? true : v !== false
}
function guardarCopia(evento, puesta) {
  try { localStorage.setItem(CLAVE_COPIA, JSON.stringify({ ...copia(), [evento.id]: puesta })) } catch { /* Safari privado */ }
}

// Pone el evento (o ninguno) en el documento: la paleta sale del CSS del
// evento a partir de este atributo, y la barra de estado se tiñe a juego.
export function aplicarEvento(evento, puesta) {
  if (evento) guardarCopia(evento, puesta)
  const activo = evento && puesta ? evento : null
  if (activo) document.documentElement.dataset.evento = activo.id
  else delete document.documentElement.dataset.evento
  ponerBarraDelEvento(activo?.barra)
  return activo
}
