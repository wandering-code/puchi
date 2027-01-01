// Reglas de la estantería. Portadas desde LunitecaV3.jsx (la Luniteca nueva de
// la Puchi actual), que a su vez las calcó de LunitecaV2.jsx: son reglas de
// negocio ya validadas contra el uso real, y cambiarlas aquí desincronizaría
// las dos Lunitecas, que escriben en la MISMA base de datos. Lo que sí cambia
// en esta versión es la presentación, no esto.

import { api } from '../../platform/api'

export const STATUS_LABEL = {
  reading:      'Leyendo',
  rereading:    'Releyendo',
  read:         'Leído',
  want_to_read: 'Por leer',
  dropped:      'Dropeado',
  paused:       'En pausa',
}

export const STATUS_ORDER = ['want_to_read', 'reading', 'rereading', 'read', 'dropped']

// El color con el que se marca cada estado. Los tres primeros salen de la
// paleta de Luniteca (--luni3-read/want/dropped); "leyendo" usa el acento.
export const STATUS_COLOR = {
  reading:      'var(--color-accent)',
  rereading:    'var(--color-accent)',
  read:         'var(--color-read)',
  want_to_read: 'var(--color-want)',
  dropped:      'var(--color-danger)',
  paused:       'var(--color-seccion-paused)',
}

// En pausa no es un estado en la base de datos, sino una marca sobre «leyendo» o
// «releyendo» (backend/pausa.py). Para enseñarlo, este; para saber si se está
// leyendo de verdad, `seLeeAhora`.
const ABIERTO = ['reading', 'rereading']
export const enPausa = e => !!e.paused_at && ABIERTO.includes(e.status)
export const estadoDe = e => (enPausa(e) ? 'paused' : e.status)
export const seLeeAhora = e => ABIERTO.includes(e.status) && !e.paused_at
export const pausaPatch = si => ({ paused: si, paused_at: si ? new Date().toISOString() : null })

export function progressPct(e) {
  const total = totalPages(e)
  if (total && e.current_page != null) return Math.min(Math.round(e.current_page / total * 100), 100)
  return Math.round((e.progress || 0) * 100)
}

export function totalPages(e) {
  return e.custom_total_pages || e.book.num_pages || e.ereader_total_pages || null
}

// ─── Dónde se lee: físico, eReader o los dos ────────────────────────────────
//
// `current_page` sigue siendo UNA sola cifra (la de siempre): las páginas del
// físico si se conocen, y solo si no hay ninguna referencia física cae en las
// del eReader — nunca las dos guardadas a la vez. Pasar de un lado a otro es
// una regla de tres entre los dos totales, así que mover la página en un
// formato se nota en el otro sin guardar nada aparte.
export const FORMATO_LABEL = { fisico: 'Físico', ereader: 'eReader', ambos: 'Físico + eReader' }

// El formato con el audiolibro sumado (/kokito, audiolibros #67): "eReader +
// audio", o "Audiolibro" si solo se escucha. Null si no hay nada.
export function etiquetaFormato(e, conAudio) {
  const base = e.reading_format ? FORMATO_LABEL[e.reading_format] : null
  if (!conAudio || !e.listening) return base
  return base ? `${base} + audio` : 'Audiolibro'
}

export function totalFisico(e) {
  return e.custom_total_pages || e.book.num_pages || null
}

export function totalEreader(e) {
  return e.ereader_total_pages || null
}

// La página "base" en la que vive current_page: físico si se conoce, si no
// eReader. Un libro marcado leído sin página guardada (se pudo marcar por
// otra vía) se da por terminado del todo, igual que hacía `paginaDe` antes de
// que hubiera dos formatos que elegir.
function paginaBaseDe(e) {
  const base = totalFisico(e) || totalEreader(e)
  if (!base) return null
  return e.current_page ?? (e.status === 'read' ? base : 0)
}

// La página actual, convertida al lado que se pida ('fisico' o 'ereader').
export function paginaEnLado(e, lado) {
  const fisico = totalFisico(e), ereader = totalEreader(e)
  const base = fisico || ereader
  const enBase = paginaBaseDe(e)
  const destino = lado === 'ereader' ? ereader : fisico
  if (enBase == null || !destino) return null
  return destino === base ? enBase : Math.round(enBase / base * destino)
}

// Y al revés: de una página escrita o arrastrada en un lado concreto, la
// página equivalente en la base que de verdad se guarda como current_page.
export function paginaDesdeLado(e, lado, pagina) {
  const fisico = totalFisico(e), ereader = totalEreader(e)
  const base = fisico || ereader
  const origen = lado === 'ereader' ? ereader : fisico
  if (!base || !origen) return pagina
  return origen === base ? pagina : Math.round(pagina / origen * base)
}

// Lo que costó una copia, en euros. Sin decimales cuando son un número
// redondo (12 €, no 12,00 €) — que es como se dice un precio en voz alta.
export function formatoPrecio(n) {
  return n.toLocaleString('es', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 === 0 ? 0 : 2 })
}

// `audio` solo lo enseña /kokito (audiolibros, #74): 'si' = solo los que
// tienen un audiolibro que ya se puede escuchar.
export const EMPTY_FILTERS = { genre: '', folder: '', author: '', maxPages: '', minRating: '', audio: '' }

// De 50 en 50: nadie filtra "máximo 437 páginas".
export const MAX_PAGES_OPTIONS = Array.from({ length: 20 }, (_, i) => String((i + 1) * 100))

// Todas las notas que se pueden poner, medias incluidas: se puntúa a medias
// estrellas (ver EditableRating), así que un filtro que solo llegara a los
// enteros no podría pedir "de 3,5 para arriba", que es justo el corte que se
// quiere hacer. Empieza en 0,5, la nota más baja que existe — filtrar por ahí
// es, en la práctica, "solo los que tienen nota".
export const MIN_RATING_OPTIONS = Array.from({ length: 10 }, (_, i) => String((i + 1) / 2))

// Se aplica sobre toda la estantería ANTES de repartir por estado, así que un
// filtro por género o carpeta se nota en todas las secciones a la vez.
export function matchesFilters(e, filters, conAudio = null) {
  if (filters.genre  && e.book.genre  !== filters.genre)  return false
  if (filters.folder && e.folder      !== filters.folder) return false
  if (filters.author && e.book.author !== filters.author) return false
  if (filters.maxPages) {
    const total = totalPages(e)
    if (!total || total > Number(filters.maxPages)) return false
  }
  if (filters.minRating && !(e.rating >= Number(filters.minRating))) return false
  if (filters.audio && !conAudio?.has(e.book.id)) return false
  return true
}

// Busca dentro de una estantería, por título o autor y sin tildes. Si alguna
// palabra de sus libros empieza así, solo esos; si no, los que lo llevan dentro.
const sinTildes = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function buscarEn(lista, query) {
  const q = sinTildes(query).trim()
  if (!q) return lista
  const texto = new Map(lista.map(e => [e, ` ${sinTildes(`${e.book.title} ${e.book.author}`).replace(/[^\p{L}\p{N}]+/gu, ' ')}`]))
  const empiezan = lista.filter(e => texto.get(e).includes(` ${q}`))
  return empiezan.length ? empiezan : lista.filter(e => texto.get(e).includes(q))
}

export const SORT_FIELDS = [
  { field: 'title',  label: 'Título' },
  { field: 'author', label: 'Autor' },
  { field: 'genre',  label: 'Género' },
  { field: 'date',   label: 'Fecha' },
  { field: 'size',   label: 'Tamaño' },
]

// El tamaño de un libro para ordenar: su alto de verdad (el campo Tamaño de
// la ficha) y, entre dos del mismo alto, su grosor, que sale de las páginas.
// Los que no tienen alto van al final en los dos sentidos: el que se les ve
// en la balda es inventado (sale del título), y colocarlos por él sería
// ordenar por azar.
function compararTamano(a, b, dir) {
  const ha = a.book.height_mm || null
  const hb = b.book.height_mm || null
  if ((ha == null) !== (hb == null)) return ha == null ? 1 : -1
  const signo = dir === 'asc' ? 1 : -1
  if (ha !== hb) return (ha - hb) * signo
  const pa = totalPages(a) || 0
  const pb = totalPages(b) || 0
  if (pa !== pb) return (pa - pb) * signo
  return (a.book.title || '').localeCompare(b.book.title || '', 'es')
}

// Cuando hay un orden elegido sustituye al de por defecto DENTRO de cada
// sección o año; nunca cambia qué libro cae en qué sección, que eso lo decide
// el estado.
export function compareEntries(a, b, sort) {
  if (!sort.field) return 0
  if (sort.field === 'size') return compararTamano(a, b, sort.dir)
  let va, vb
  if (sort.field === 'title')  { va = a.book.title?.toLowerCase()  || ''; vb = b.book.title?.toLowerCase()  || '' }
  if (sort.field === 'author') { va = a.book.author?.toLowerCase() || ''; vb = b.book.author?.toLowerCase() || '' }
  if (sort.field === 'genre')  { va = a.book.genre?.toLowerCase()  || ''; vb = b.book.genre?.toLowerCase()  || '' }
  if (sort.field === 'date')   { va = a.finished_at || a.started_at || ''; vb = b.finished_at || b.started_at || '' }
  if (va < vb) return sort.dir === 'asc' ? -1 : 1
  if (va > vb) return sort.dir === 'asc' ? 1 : -1
  return 0
}

export function fmtDate(iso) {
  return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })
}

// "inicio – fin" al terminar (o "… – dropeado …" si se dejó). La fecha que
// falte simplemente no se escribe: un libro que estás leyendo pone cuándo lo
// empezaste y ya está, sin un "¿?" recordando que todavía no lo has acabado.
// Y si no hay ninguna de las dos, no hay etiqueta. Nunca fechas para "por
// leer".
export function readingDatesLabel(e) {
  const tracksDates = ['reading', 'rereading', 'read', 'dropped'].includes(e.status)
  if (!tracksDates || (!e.started_at && !e.finished_at)) return null
  const start = e.started_at ? fmtDate(e.started_at) : ''
  if (!e.finished_at) return start
  const end = fmtDate(e.finished_at)
  const fin = e.status === 'dropped' ? `dropeado ${end}` : end
  // Sin inicio no hay rango que escribir: solo el final.
  return start ? `${start} – ${fin}` : fin
}

// Al pasar a "leyendo"/"leído"/"dropeado" se rellenan las fechas que falten
// con la de hoy, sin pisar las que ya hubiera; "leído" además marca la página
// actual al total y suma una lectura; "releyendo" reinicia la fecha de inicio
// y borra la de fin; cualquier otro cambio reinicia el progreso.
export function statusPatch(newStatus, entry) {
  const today = new Date().toISOString().slice(0, 10)
  const total = totalPages(entry)
  const patch = { status: newStatus, paused_at: null }
  const deHoy = f => f?.slice(0, 10) === today
  if (newStatus === 'reading' && !entry.started_at) patch.started_at = today
  // Terminado hoy y devuelto a leyendo: no estaba terminado.
  if (newStatus === 'reading' && deHoy(entry.finished_at)) patch.finished_at = ''
  if (newStatus === 'rereading') { patch.started_at = today; patch.finished_at = '' }
  if (newStatus === 'read') {
    if (!entry.started_at)  patch.started_at  = today
    if (!entry.finished_at) patch.finished_at = today
    if (total) patch.current_page = total
    // Solo suma lectura al venir de "Releyendo" (una relectura de verdad) o al
    // terminarlo por primera vez. Terminarlo, corregir a mano que en realidad
    // seguías leyendo y volver a terminarlo NO cuenta como lectura nueva.
    if (entry.status === 'rereading' || !(entry.times_read > 0)) {
      patch.times_read = (entry.times_read || 0) + 1
    }
  } else if (newStatus === 'dropped') {
    if (!entry.started_at)  patch.started_at  = today
    if (!entry.finished_at) patch.finished_at = today
  } else if (newStatus !== 'reading') {
    patch.current_page = 0
    // De vuelta a «por leer»: si se empezó o terminó hoy mismo, fue sin querer y
    // no deja ni fechas ni lectura. Lo de otros días se respeta.
    if (deHoy(entry.started_at)) patch.started_at = ''
    if (entry.status === 'read' && deHoy(entry.finished_at)) {
      patch.finished_at = ''
      patch.times_read = Math.max(0, (entry.times_read || 0) - 1)
    }
  }
  return patch
}

// Reparte la estantería en las secciones que se pintan, ya filtrada y
// ordenada. Se llama desde un useMemo: sin él, cada sección recibe arrays
// nuevos en cada render y se reconcilian cientos de portadas por nada.
export function agruparEstanteria(shelf, { filters, query, sort, conAudio = null }) {
  const s = shelf || []
  const visible = buscarEn(s.filter(e => matchesFilters(e, filters, conAudio)), query)

  const reading = visible.filter(seLeeAhora)
  // Lo último que se dejó, lo primero.
  const paused  = visible.filter(enPausa).sort((a, b) => (sort.field ? compareEntries(a, b, sort) : b.paused_at.localeCompare(a.paused_at)))
  const read    = visible.filter(e => e.status === 'read')
  const dropped = visible.filter(e => e.status === 'dropped')
  // "Por leer" se ordena por autor y luego título cuando no hay orden
  // elegido: es una lista para decidir qué coger, y agrupada por autor se
  // decide mejor. Los que no tienen autor caen al final.
  const want = [...visible.filter(e => e.status === 'want_to_read')].sort((a, b) => {
    if (sort.field) return compareEntries(a, b, sort)
    const autorA = a.book.author?.toLowerCase() || '', autorB = b.book.author?.toLowerCase() || ''
    if (!autorA && autorB) return 1
    if (autorA && !autorB) return -1
    if (autorA !== autorB) return autorA < autorB ? -1 : 1
    return (a.book.title || '').toLowerCase() < (b.book.title || '').toLowerCase() ? -1 : 1
  })
  if (sort.field) {
    reading.sort((a, b) => compareEntries(a, b, sort))
    dropped.sort((a, b) => compareEntries(a, b, sort))
  }

  // Los leídos se agrupan por año de fin, del más reciente al más antiguo, y
  // los que no tienen fecha van al final en su propio grupo.
  const porAno = {}
  for (const e of read) {
    const year = e.finished_at ? e.finished_at.slice(0, 4) : 'sin-fecha'
    ;(porAno[year] ||= []).push(e)
  }
  const years = Object.keys(porAno).filter(y => y !== 'sin-fecha').sort((a, b) => b.localeCompare(a))
  if (porAno['sin-fecha']) years.push('sin-fecha')
  for (const y of years) {
    porAno[y].sort((a, b) => sort.field ? compareEntries(a, b, sort) : (b.finished_at || '').localeCompare(a.finished_at || ''))
  }

  return {
    visible,
    reading,
    paused,
    want,
    dropped,
    readYearGroups: years.map(year => ({ year, items: porAno[year] })),
    years,
    filtrosActivos: Object.keys(EMPTY_FILTERS).some(k => filters[k] !== EMPTY_FILTERS[k]),
    vacia: s.length === 0,
    ningunoVisible: s.length > 0 && visible.length === 0,
  }
}

// Valores distintos que hay en la estantería para cada filtro desplegable.
export function opcionesDeFiltro(shelf) {
  const unicos = (fn) => [...new Set((shelf || []).map(fn).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))
  return {
    generos: unicos(e => e.book.genre),
    carpetas: unicos(e => e.folder),
    autores: unicos(e => e.book.author),
  }
}

// Copiar a mi estantería un libro que estoy viendo en la de otra persona (o en
// la actividad). Va aquí y no suelto en cada pantalla porque el alta tiene su
// forma: el backend exige `title` aunque se le pase `book_id` —comparte el
// endpoint con el alta a mano, donde el libro todavía no existe—, y el estado
// de "pendiente" se llama `want_to_read`, no `to_read`. Con las dos cosas mal,
// que era como estaba, la petición se iba en un 422 y el botón no hacía nada.
export function copiarAMiEstanteria(libro) {
  return api('/shelf/personal', {
    method: 'POST',
    body: {
      book_id: libro.id,
      title: libro.title,
      author: libro.author,
      cover_url: libro.cover_url,
      num_pages: libro.num_pages,
      genre: libro.genre,
      year: libro.year,
      synopsis: libro.synopsis,
      status: 'want_to_read',
      // Para distinguir en los datos lo copiado de lo buscado por su cuenta.
      origin: 'copied',
    },
  })
}

// El género que mejor describe a un autor, mirando TODOS sus libros.
//
// La tipografía del lomo se elige por autor para que sus libros parezcan una
// colección, pero el género tenía la última palabra, y el género lo trae el
// catálogo libro a libro: "Antes de que los cuelguen" venía como Fantasía y
// "La mejor venganza", del mismo Abercrombie, como Ficción, así que salían con
// letras distintas en la misma balda. Ahora el género se decide una vez por
// autor —el que más se repite entre sus libros— y todos van iguales. De paso,
// un libro suyo al que le falte el género hereda el de los demás.
export function generosDeAutores(entries) {
  const cuentas = new Map()
  for (const e of entries || []) {
    const autor = claveDeAutor(e.book?.author)
    const genero = (e.book?.genre || '').trim()
    if (!autor || !genero) continue
    const suyos = cuentas.get(autor) || new Map()
    suyos.set(genero, (suyos.get(genero) || 0) + 1)
    cuentas.set(autor, suyos)
  }
  const mandan = new Map()
  for (const [autor, suyos] of cuentas) {
    // El más repetido; a igualdad, el primero por orden alfabético, que si no
    // el resultado dependería del orden en que llegaran los libros.
    const mejor = [...suyos.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
    mandan.set(autor, mejor[0])
  }
  return mandan
}

// El apellido, en minúsculas y sin tildes: es la clave con la que se agrupan
// los libros de un mismo autor (misma cuenta que usa el lomo para elegir letra).
export function claveDeAutor(autor) {
  if (!autor) return ''
  const partes = autor.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/)
  return partes[partes.length - 1]
}

// ─── Subir una foto de portada o de lomo ────────────────────────────────────
//
// Las dos suben a la GALERÍA del libro (compartida, con atribución) y
// devuelven la URL; quién se queda con esa foto lo decide quien llama,
// poniéndola en su propia entrada de la estantería. Aquí y no en la pantalla
// que las usa porque son tres: la ficha de un libro, el alta a mano y lo que
// venga después.
export async function subirPortada(bookId, fichero) {
  const datos = new FormData()
  datos.append('file', fichero)
  const r = await api(`/books/${bookId}/cover`, { method: 'POST', body: datos })
  return r.url
}

// La contraportada tiene su propio sitio, fuera de la galería. Con un servidor
// que aún no lo tiene, va por el de las portadas.
export async function subirContraportada(bookId, blob) {
  const datos = new FormData()
  datos.append('file', blob, 'contraportada.jpg')
  try {
    return (await api(`/books/${bookId}/backcover`, { method: 'POST', body: datos })).url
  } catch (e) {
    if (e.status !== 404 && e.status !== 405) throw e
    const { default_url: portada } = await api(`/books/${bookId}/covers`)
    if (!portada) throw Object.assign(new Error('Ponle antes una portada al libro.'), { paraLeer: true })
    return subirPortada(bookId, blob)
  }
}

// El blob llega YA RECORTADO (ver RecortarFoto). Sin `generado=true`: una
// foto de verdad nunca pisa el lomo compartido del libro, cada uno pone la
// suya en su propia copia.
export async function subirLomo(bookId, blob) {
  const datos = new FormData()
  datos.append('file', blob, 'lomo.jpg')
  const r = await api(`/books/${bookId}/spine`, { method: 'POST', body: datos })
  return r.url
}

// Los dos números que mejor cuentan un libro según cómo lo lleves, para ponerlos
// en grande en su ficha («Cantos»). `entry` sin estado (el club): solo del libro.
export function cifrasDe(e) {
  const total = totalPages(e), n = v => v.toLocaleString('es-ES', { useGrouping: 'always' })
  const paginas = total && { que: 'paginas', n: n(total), dice: 'páginas' }
  if (e.status === 'reading' || e.status === 'rereading') {
    const pct = progressPct(e), quedan = total && Math.max(0, total - Math.round(e.current_page ?? total * pct / 100))
    return [{ que: 'leido', n: `${pct} %`, dice: 'leído' }, quedan ? { que: 'quedan', n: n(quedan), dice: quedan === 1 ? 'página queda' : 'páginas quedan' } : paginas].filter(Boolean)
  }
  if (e.status === 'read' && e.started_at && e.finished_at) {
    const dias = Math.max(1, Math.round((new Date(e.finished_at.slice(0, 10)) - new Date(e.started_at.slice(0, 10))) / 864e5))
    return [paginas, { que: 'dias', n: n(dias), dice: dias === 1 ? 'día' : 'días' }].filter(Boolean)
  }
  return [paginas, e.book.year && { que: 'ano', n: e.book.year, dice: 'publicado' }].filter(Boolean)
}

// Cómo va un libro que se está leyendo: lo que queda, desde cuándo y, si ya hay
// con qué calcularlo, el ritmo y cuándo se acabaría.
export function ritmoDe(e, hoy = new Date()) {
  const total = totalPages(e), r = []
  if (!total) return r
  const n = v => v.toLocaleString('es-ES', { useGrouping: 'always' })
  const van = Math.round(e.current_page ?? total * progressPct(e) / 100), quedan = Math.max(0, total - van)
  if (quedan) r.push({ que: 'quedan', n: n(quedan), dice: quedan === 1 ? 'página queda' : 'páginas quedan' })
  if (!e.started_at) return r
  const [a, m, d] = e.started_at.slice(0, 10).split('-').map(Number)
  const medianoche = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  const pasados = Math.round((medianoche - new Date(a, m - 1, d)) / 864e5) + 1
  if (pasados < 1) return r
  // Los que ha estado en pausa no cuentan.
  const dias = Math.max(1, pasados - (e.paused_days || 0))
  r.push({ que: 'dias', n: n(dias), dice: dias === 1 ? 'día leyéndolo' : 'días leyéndolo' })
  const alDia = van / dias
  // Con un solo día, o parado desde hace meses, el cálculo no dice nada.
  if (dias < 2 || alDia < 1) return r
  r.push({ que: 'ritmo', n: n(Math.round(alDia)), dice: Math.round(alDia) === 1 ? 'página al día' : 'páginas al día' })
  if (quedan) {
    const fin = new Date(medianoche.getFullYear(), medianoche.getMonth(), medianoche.getDate() + Math.ceil(quedan / alDia))
    r.push({ que: 'fin', n: fin.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', ''), dice: 'lo acabas a este ritmo' })
  }
  return r
}
