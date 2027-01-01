import { formatoPrecio, totalPages } from '../luniteca/shelf'

// Las cuentas de «Tu año» (Inicio) y de «Tus números». Todo sale de la
// estantería que ya se tiene cargada: no se pide nada más al servidor.
export const esp = n => n.toLocaleString('es-ES', { useGrouping: 'always' })
const DIA = 864e5
const NOMBRES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const plural = (n, uno, varios) => `${esp(n)} ${n === 1 ? uno : varios}`
const fecha = iso => { const [a, m, d] = iso.slice(0, 10).split('-').map(Number); return new Date(a, m - 1, d) }
const deDia = d => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const entre = (a, b) => Math.round((deDia(b) - deDia(a)) / DIA)
const suma = (lista, f) => lista.reduce((s, x) => s + (f(x) || 0), 0)
export const anoDe = iso => (iso ? Number(iso.slice(0, 4)) : null)

export const leidosDe = shelf => shelf.filter(e => e.status === 'read')

export function resumen(libros) {
  const notas = libros.filter(e => e.rating > 0)
  return {
    libros: libros.length,
    paginas: suma(libros, totalPages),
    media: notas.length ? (suma(notas, e => e.rating) / notas.length).toFixed(1).replace('.', ',') : null,
  }
}

// Cómo va el año frente al anterior, contando hasta el mismo día.
export function comparar(shelf, ano, hoy = new Date()) {
  const enCurso = ano === hoy.getFullYear()
  const dia = `${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
  const de = a => leidosDe(shelf).filter(e => anoDe(e.finished_at) === a)
  if (!de(ano - 1).length) return null
  const antes = de(ano - 1).filter(e => !enCurso || e.finished_at.slice(5, 10) <= dia).length
  const van = de(ano).length - antes, cola = `que en ${ano - 1}${enCurso ? ' a estas alturas' : ''}`
  return van ? `${plural(Math.abs(van), 'libro', 'libros')} ${van > 0 ? 'más' : 'menos'} ${cola}` : `Los mismos libros ${cola}`
}

// Páginas al día en los últimos doce meses, o desde el primer libro si hay menos.
function alDia(shelf, hoy) {
  const ultimos = leidosDe(shelf).filter(e => e.finished_at && entre(fecha(e.finished_at), hoy) >= 0 && entre(fecha(e.finished_at), hoy) < 365)
  if (!ultimos.length) return null
  const desde = Math.max(...ultimos.map(e => entre(fecha(e.started_at || e.finished_at), hoy) + 1))
  const dias = Math.min(365, Math.max(30, desde))
  return { paginas: suma(ultimos, totalPages) / dias, libros: ultimos.length / dias }
}

export function ritmo(shelf, leyendo, hoy = new Date()) {
  const medio = alDia(shelf, hoy)
  if (!medio || medio.paginas < 1) return null
  const dice = `${plural(Math.round(medio.paginas), 'página', 'páginas')} al día`
  const total = leyendo && totalPages(leyendo), van = leyendo?.current_page || 0
  if (!total || van >= total) return { dice }
  // El ritmo de ese libro, si ya lleva un par de días; si no, el de siempre.
  const dias = leyendo.started_at ? entre(fecha(leyendo.started_at), hoy) + 1 : 0
  const suyo = dias >= 2 && van / dias >= 1 ? van / dias : medio.paginas
  const faltan = Math.ceil((total - van) / suyo)
  if (faltan > 365) return { dice }
  const fin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + faltan)
  const cuando = faltan === 1 ? 'mañana' : faltan < 7
    ? `el ${fin.toLocaleDateString('es', { weekday: 'long' })}`
    : `hacia el ${fin.toLocaleDateString('es', { day: 'numeric', month: 'long' })}`
  return { dice, fin: `Terminas «${leyendo.book.title}» ${cuando}` }
}

// Veces que sale cada cosa, de más a menos.
export function contar(lista, que) {
  const m = new Map()
  for (const e of lista) { const k = que(e); if (k) m.set(k, (m.get(k) || 0) + 1) }
  return [...m].map(([nombre, n]) => ({ nombre, n })).sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, 'es'))
}

// En qué año se compró un libro, más o menos: no se guarda. Si ya se estaba
// leyendo antes de añadirlo a Puchi, el año en que se empezó; si no, el de
// añadirlo. De uno leído sin fechas no se sabe (null).
function anoDeCompra(e) {
  const lectura = anoDe(e.started_at || e.finished_at), alta = anoDe(e.added_at)
  if (!lectura) return e.status === 'read' ? null : alta
  return alta ? Math.min(lectura, alta) : lectura
}

// Lo gastado, contando solo los libros con precio.
export function gasto(shelf) {
  const con = shelf.filter(e => e.price > 0)
  const anos = new Map()
  for (const e of con) { const a = anoDeCompra(e) || 0; anos.set(a, (anos.get(a) || 0) + e.price) }
  return {
    cuantos: con.length,
    total: suma(con, e => e.price),
    anos: [...anos].sort((a, b) => b[0] - a[0]).map(([ano, n]) => ({ nombre: ano ? String(ano) : 'Sin año', n, dice: euros(n) })),
  }
}
export const euros = n => formatoPrecio(Math.round(n * 100) / 100)

// `ajeno`: la estantería de otra persona, contada en tercera persona.
export function curiosidades(shelf, ano, ajeno = false, hoy = new Date()) {
  const tu = ajeno ? 'su' : 'tu', te = ajeno ? 'le' : 'te'
  const leidos = leidosDe(shelf), libros = leidos.filter(e => anoDe(e.finished_at) === ano), r = []
  const largo = libros.filter(totalPages).sort((a, b) => totalPages(b) - totalPages(a))[0]
  if (largo && libros.length > 1) r.push(`El libro más largo de ${tu} ${ano}: «${largo.book.title}», con ${esp(totalPages(largo))} páginas.`)
  // Empezado y terminado el mismo día suele ser un libro apuntado a posteriori.
  const [veloz] = libros.filter(e => e.started_at).map(e => ({ e, dias: entre(fecha(e.started_at), fecha(e.finished_at)) + 1 }))
    .filter(x => x.dias > 1).sort((a, b) => a.dias - b.dias)
  if (veloz && libros.length > 1) r.push(`El que menos ${te} duró en ${ano}: «${veloz.e.book.title}», ${veloz.dias} días.`)
  const [mes, otro] = contar(libros, e => NOMBRES[Number(e.finished_at.slice(5, 7)) - 1])
  if (mes?.n > 1 && mes.n > (otro?.n || 0)) r.push(`${ajeno ? 'Su' : 'Tu'} mejor mes de ${ano} fue ${mes.nombre}, con ${mes.n} libros.`)
  const [autor, segundo] = contar(leidos, e => e.book.author)
  if (autor?.n > 1 && autor.n > (segundo?.n || 0)) r.push(`A quien más ${ajeno ? 'ha' : 'has'} leído: ${autor.nombre}, ${autor.n} de ${tu}s ${leidos.length} libros.`)
  const quedan = shelf.filter(e => e.status === 'want_to_read').length, medio = alDia(shelf, hoy)
  if (quedan > 1 && medio) {
    const meses = Math.max(1, Math.round(quedan / medio.libros / 30.4))
    const tiempo = meses < 18 ? plural(meses, 'mes', 'meses') : plural(Math.round(meses / 12), 'año', 'años')
    r.push(`${ajeno ? 'Tiene' : 'Tienes'} ${quedan} libros por leer: a ${tu} ritmo, para ${tiempo}.`)
  }
  const pagado = gasto(shelf), este = pagado.anos.find(a => a.nombre === String(ano))
  if (este && !ajeno) r.push(`En ${ano} ${ano === hoy.getFullYear() ? 'llevas gastados' : 'gastaste'} unos ${este.dice} en libros, contando los que tienen precio.`)
  return r
}

// Una distinta cada día, la misma durante todo el día.
export function laDeHoy(lista, hoy = new Date()) {
  return lista.length ? lista[Math.floor(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) / DIA) % lista.length] : null
}
