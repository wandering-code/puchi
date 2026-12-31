import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { loMismo, recordado, recordar } from '../../platform/memoria'
import { esperarA, trasArranque } from '../../platform/arranque'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../platform/auth'
import { api } from '../../platform/api'
import { useLiveUpdates } from '../../platform/live'
import { EMPTY_FILTERS, agruparEstanteria, generosDeAutores, opcionesDeFiltro, subirLomo, subirPortada } from './shelf'
import BookDetail from './BookDetail'
import HojaFiltros from './HojaFiltros'
import { usarAltas } from './AltaDeLibros'
import { precargarColores } from './colorPortada'
import { precargarProporciones } from './proporcionLomo'
import { generarYSubirLomo } from './generarLomo'
import { usarVuelo } from './usarVuelo'
import { usarOrdenDeSecciones } from './secciones'
import { Aviso, CabeceraLeyendo, Listados, ListadosCargando, Mandos, SeccionesDeEstanteria, usarCambioDeVista } from './estanteria'
import Techo from '../Techo'
import { useHoja } from './HojaInferior'
import { useCapa } from '../../platform/capas'
import { usarLibrosConAudio } from '../kokito/escuchar/librosConAudio'

export default function Luniteca() {
  const { player } = useAuth()
  // Si ya se estuvo aquí en esta sesión, se arranca con lo de entonces (ver
  // platform/memoria) y cargar() lo refresca por detrás. null = cargando.
  const claveMemoria = `luniteca:${player.id}`
  const [shelf, setShelf] = useState(() => recordado(claveMemoria) ?? null)
  // Si se llegó a enseñar la pantalla vacía, lo que llega entra con un fundido
  // de todo el bloque, no de golpe.
  const huboEspera = useRef(shelf === null)
  const ficha = useCapa(null)            // la entrada abierta, o null
  const abierto = ficha.abierta
  // La última ficha que se ha abierto: sigue puesta mientras se cierra y
  // después, para no volver a construirla en la siguiente apertura.
  const ultimaFicha = useRef(null)
  if (abierto) ultimaFicha.current = abierto
  const enFicha = abierto || ultimaFicha.current
  const [error, setError] = useState(null)
  useEffect(() => { if (shelf && !error) recordar(claveMemoria, shelf, { enDisco: true }) }, [shelf, error, claveMemoria])

  // La vista es de la cuenta, no del navegador: si eliges lomos, los ves aquí
  // y en la estantería de cualquiera, entres desde donde entres.
  const { vista, vistaPedida, cambiarVista } = usarCambioDeVista()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState({ field: '', dir: 'asc' })
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const hojaFiltros = useHoja()
  const [secciones, cambiarSecciones] = usarOrdenDeSecciones()
  const cargar = useCallback(async () => {
    try {
      const datos = await api(`/shelf/personal?player_id=${player.id}`)
      const lista = Array.isArray(datos) ? datos : []
      setShelf(previa => (loMismo(previa, lista) ? previa : lista))
      // Si la ficha abierta se ha borrado desde otro sitio, se cierra sola; si
      // ha cambiado, se resincroniza con la versión fresca.
      ficha.reemplazar(prev => prev ? (lista.find(x => x.id === prev.id) || null) : prev)
      setError(null)
    } catch (err) {
      setShelf(previa => previa || [])
      setError(err.message || 'No se pudo cargar la estantería')
    }
  }, [player.id])

  // Al abrir la app con copia guardada, se da un momento a que llegue lo de
  // ahora; sin copia, se espera.
  useEffect(() => { esperarA(cargar(), recordado(claveMemoria) ? 700 : undefined) }, [cargar, claveMemoria])

  // Un cambio hecho desde otro dispositivo — o desde la Puchi actual, que
  // escribe en la misma base de datos — se ve aquí sin recargar.
  useLiveUpdates(['shelf', 'books'], cargar)

  // Optimista: la tarjeta y la ficha reflejan el cambio al instante (importa
  // sobre todo al puntuar arrastrando el dedo), y si el PATCH falla se
  // revierte — nunca se queda enseñando un dato que no llegó a guardarse.
  const actualizarEntrada = useCallback(async (id, patch) => {
    const anterior = shelf?.find(x => x.id === id)
    const aplicar = (lista) => lista.map(x => x.id === id ? { ...x, ...patch } : x)
    setShelf(prev => prev && aplicar(prev))
    ficha.reemplazar(prev => prev?.id === id ? { ...prev, ...patch } : prev)
    try {
      const fresca = await api(`/shelf/personal/${id}`, { method: 'PATCH', body: patch })
      setShelf(prev => prev && prev.map(x => x.id === id ? fresca : x))
      ficha.reemplazar(prev => prev?.id === id ? fresca : prev)
    } catch {
      if (!anterior) return
      setShelf(prev => prev && prev.map(x => x.id === id ? anterior : x))
      ficha.reemplazar(prev => prev?.id === id ? anterior : prev)
    }
  }, [shelf])

  // Los datos del LIBRO son compartidos con todo el club, a diferencia de los
  // de la entrada (estado, fechas, notas…). Mismo patrón optimista: se aplica
  // al momento y se revierte si el servidor dice que no.
  const actualizarLibro = useCallback(async (bookId, patch) => {
    const anterior = shelf?.find(x => x.book.id === bookId)?.book
    const aplicar = (lista, libro) => lista.map(x => x.book.id === bookId ? { ...x, book: libro(x) } : x)
    setShelf(prev => prev && aplicar(prev, x => ({ ...x.book, ...patch })))
    ficha.reemplazar(prev => prev?.book.id === bookId ? { ...prev, book: { ...prev.book, ...patch } } : prev)
    try {
      const fresco = await api(`/books/${bookId}`, { method: 'PATCH', body: patch })
      // La respuesta del libro no incluye la portada propia de cada jugador:
      // se reaplica, o elegir una portada dejaría de verse al guardar.
      const conPortadaPropia = (x) => ({ ...fresco, cover_url: x.own_cover_url || fresco.cover_url })
      setShelf(prev => prev && aplicar(prev, conPortadaPropia))
      ficha.reemplazar(prev => prev?.book.id === bookId ? { ...prev, book: conPortadaPropia(prev) } : prev)
    } catch {
      if (!anterior) return
      setShelf(prev => prev && aplicar(prev, () => anterior))
      ficha.reemplazar(prev => prev?.book.id === bookId ? { ...prev, book: anterior } : prev)
    }
  }, [shelf])

  // El lomo generado, en cuanto hay portada de la que sacarlo — al añadir un
  // libro que ya trae portada (de la búsqueda) o al ponerle/cambiarle una a
  // uno que no la tenía. Si el libro ya tiene un lomo SUBIDO A MANO
  // (spine_custom) no se toca — eso lo decide ya el propio backend
  // (POST /books/{id}/spine), aquí solo se intenta. Nunca bloquea ni avisa
  // de un fallo: sin lomo generado, Lomos.jsx lo sigue dibujando en vivo
  // como hace hoy con todos, que es exactamente el estado de "no ha pasado
  // nada todavía".
  const regenerarLomoSiToca = useCallback(async (entrada) => {
    const libro = entrada?.book
    if (!libro?.cover_url || libro.spine_custom) return
    const generado = await generarYSubirLomo(libro.id, entrada)
    if (!generado) return
    const aplicar = (lista) => lista.map(x => x.book.id === libro.id ? { ...x, book: { ...x.book, ...generado } } : x)
    setShelf(prev => prev && aplicar(prev))
    ficha.reemplazar(prev => prev?.book.id === libro.id ? { ...prev, book: { ...prev.book, ...generado } } : prev)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Guardar la edición: lo que ha cambiado del libro va al libro; la portada
  // va a TU entrada, porque cada jugador ve la que ha elegido.
  const guardarLibro = useCallback(async (entrada, borrador) => {
    const b = entrada.book
    const patch = {}
    if (borrador.title !== (b.title || '')) patch.title = borrador.title
    if (borrador.author !== (b.author || '')) patch.author = borrador.author
    if (borrador.genre !== (b.genre || '')) patch.genre = borrador.genre
    const anio = borrador.year === '' ? null : Number(borrador.year)
    const paginas = borrador.num_pages === '' ? null : Number(borrador.num_pages)
    if (anio !== (b.year ?? null)) patch.year = anio
    if (paginas !== (b.num_pages ?? null)) patch.num_pages = paginas
    // El alto del libro en mm. El 0 no es un tamaño: es cómo se dice "quítalo"
    // (un null en el PATCH significa "este campo no se toca", ver
    // BookUpdateRequest en main.py).
    const alturaMm = borrador.height_mm === '' ? null : Number(borrador.height_mm)
    if (alturaMm !== (b.height_mm ?? null)) patch.height_mm = alturaMm ?? 0
    if (borrador.synopsis !== (b.synopsis || '')) patch.synopsis = borrador.synopsis
    if (Object.keys(patch).length) await actualizarLibro(b.id, patch)
    if (borrador.cover_url !== (entrada.own_cover_url || '')) {
      await actualizarEntrada(entrada.id, { cover_url: borrador.cover_url })
    }
    if (borrador.spine_url !== (entrada.own_spine_url || '')) {
      await actualizarEntrada(entrada.id, { spine_url: borrador.spine_url })
    }
    // El grosor/alto del lomo generado depende de página/título, y el color
    // de la portada que se vea AHORA MISMO (la tuya, si has elegido una) —
    // cualquiera de los dos cambios de arriba puede dejarlo desactualizado,
    // así que se intenta de nuevo con los datos frescos.
    regenerarLomoSiToca({
      ...entrada,
      book: { ...b, ...patch, cover_url: borrador.cover_url || b.cover_url },
      own_cover_url: borrador.cover_url,
    })
  }, [actualizarLibro, actualizarEntrada, regenerarLomoSiToca])

  const eliminarEntrada = useCallback(async (id) => {
    const anterior = shelf
    cerrarFicha()
    setShelf(prev => prev && prev.filter(x => x.id !== id))
    try {
      await api(`/shelf/personal/${id}`, { method: 'DELETE' })
    } catch {
      setShelf(anterior)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shelf])

  // La animación de abrir un libro desde la vista de lomos vive en su propio
  // hook, porque la comparten esta estantería y la de cualquiera (ver
  // luniteca/usarVuelo).
  const { vuelo, abrirLibro, abrirSinVuelo, cambiarSinVuelo, cerrarFicha } = usarVuelo(ficha)

  // ?libro=ID abre esa ficha al entrar: es como la actividad te trae a "tu
  // registro" de un libro.
  const [params, setParams] = useSearchParams()

  const libroAnadido = useCallback((entrada) => {
    setShelf(prev => (prev || []).some(x => x.id === entrada.id) ? prev : [...(prev || []), entrada])
    // Si ya trae portada (lo normal, viene de la búsqueda), el lomo se
    // genera de una vez — así no queda ni un instante dibujándose en vivo.
    regenerarLomoSiToca(entrada)
  }, [regenerarLomoSiToca])
  // Lo que se añade desde el + de la barra. Sin entrada, han entrado muchos.
  usarAltas(useCallback(entrada => { if (entrada) libroAnadido(entrada); else cargar() }, [libroAnadido, cargar]))

  // Solo una vez: abrir la ficha mete una entrada en el historial, así que al
  // cerrarla se vuelve a la URL que traía el parámetro y se reabría sola.
  const libroPedido = params.get('libro')
  const yaAbierto = useRef(false)
  useEffect(() => {
    if (!libroPedido || !shelf || yaAbierto.current) return
    yaAbierto.current = true
    const entrada = shelf.find(e => String(e.book?.id) === libroPedido)
    if (entrada) abrirSinVuelo(entrada)
    setParams(p => { const q = new URLSearchParams(p); q.delete('libro'); return q }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libroPedido, shelf])

  // Qué libros tienen audiolibro (solo /kokito; en la raíz es null).
  const conAudio = usarLibrosConAudio()
  // Lo escrito se ve al momento; los listados le siguen en cuanto pueden.
  const buscado = useDeferredValue(query.trim())
  const grupos = useMemo(
    () => agruparEstanteria(shelf, { filters, query: buscado, sort, conAudio }),
    [shelf, filters, buscado, sort, conAudio],
  )
  const opciones = useMemo(() => opcionesDeFiltro(shelf), [shelf])
  // Sobre la estantería ENTERA, no sobre lo que se ve: si se calculara por
  // sección, un autor con libros leídos y pendientes saldría con dos letras.
  const generosDeAutor = useMemo(() => generosDeAutores(shelf), [shelf])

  // Los colores de los lomos se van leyendo en cuanto se sabe qué libros hay,
  // aunque la vista sea otra: si se hace al aparecer cada lomo, se ve llegar
  // el color mientras bajas.
  useEffect(() => {
    if (!shelf?.length) return
    trasArranque(() => precargarColores(shelf.map(e => e.book?.cover_url)))
  }, [shelf])

  // Mismo motivo que arriba, pero con la forma de los lomos subidos a mano
  // (ver proporcionFoto en proporcionLomo.js): que no se vea a cada libro
  // ensancharse o afinarse uno a uno al bajar por la balda.
  useEffect(() => {
    if (!shelf?.length) return
    trasArranque(() => precargarProporciones(
      shelf.filter(e => e.book?.spine_url && e.book?.spine_custom).map(e => e.book.spine_url),
    ))
  }, [shelf])

  // Y la de las portadas: el libro que vuela desde la balda a la ficha tiene
  // que saber la forma de su portada antes de despegar para aterrizar con su
  // tamaño exacto (ver usarVuelo). Queda guardada, así que solo cuesta la
  // primera visita.
  useEffect(() => {
    if (!shelf?.length) return
    trasArranque(() => precargarProporciones(shelf.map(e => e.book?.cover_url)))
  }, [shelf])

  // Mientras carga se pinta la misma pantalla, no un esqueleto aparte: al
  // llegar los datos no se recoloca nada.
  const cargando = shelf === null
  const conCabecera = !secciones.ocultas.includes('reading')
  // Sobre la estantería entera: la cabecera no cambia al buscar ni al filtrar.
  const leyendo = useMemo(() => (shelf || []).filter(e => e.status === 'reading' || e.status === 'rereading'), [shelf])
  const orden = useMemo(() => secciones.visibles.filter(id => id !== 'reading'), [secciones])
  const primero = secciones.orden.indexOf('want') < secciones.orden.indexOf('read') ? 'want' : 'read'
  const ponerPrimero = id => {
    if (id === primero) return
    const cambio = { want: 'read', read: 'want' }
    cambiarSecciones({ orden: secciones.orden.map(x => cambio[x] || x) })
  }

  return (
    <div className="pb-6">
      {conCabecera && !cargando
        ? <CabeceraLeyendo entries={leyendo} onAbrir={abrirLibro}><Techo sobreColor titulo="Luniteca" /></CabeceraLeyendo>
        : <Techo titulo="Luniteca" />}

      <Mandos
        vista={vistaPedida} onVista={cambiarVista}
        query={query} onQuery={setQuery}
        onAbrirHoja={hojaFiltros.abrir}
        filtrado={grupos.filtrosActivos || !!sort.field}
      />

      <Listados
        clave={JSON.stringify([vista, buscado, sort, filters, orden])}
        dura={buscado ? 300 : 480}
        className={!cargando && huboEspera.current ? 'entra' : ''}
        style={{ '--entra-desde': 'none', '--entra-dura': '220ms' }}
      >
        {error && <p className="mt-4 text-sm text-danger">{error}</p>}
        {cargando && <ListadosCargando />}
        {!cargando && grupos.vacia && !error && (
          <Aviso titulo="Todavía no hay nada aquí" texto="Toca el + de la barra para buscar tu primer libro y añadirlo." />
        )}
        {!cargando && grupos.ningunoVisible && (
          <Aviso titulo={buscado ? 'No tienes ningún libro que se llame así' : 'Ningún libro coincide'} texto={buscado ? 'Si quieres añadirlo, búscalo con el + de la barra.' : 'Prueba a quitar algún filtro.'} />
        )}
        {!cargando && (
          <SeccionesDeEstanteria
            grupos={grupos} orden={orden} vista={vista}
            buscando={!!buscado} conFiltros={grupos.filtrosActivos}
            onAbrir={abrirLibro} generosDeAutor={generosDeAutor}
          />
        )}
      </Listados>

      <HojaFiltros
        abierta={hojaFiltros.abierta}
        onCerrar={hojaFiltros.cerrar}
        sort={sort} onSort={setSort}
        filters={filters} onFilters={setFilters}
        opciones={opciones}
        visibles={grupos.visible.length}
        primero={primero} onPrimero={ponerPrimero}
        conAudio={conAudio && shelf ? shelf.filter(e => conAudio.has(e.book?.id)).length : null}
      />

      {/* La ficha no se desmonta al cerrarla, se queda con el último libro y
          se aparta: volver a abrir otra ya no tiene que levantar el armazón,
          que es lo que costaba un frame en cada toque (ver PantallaInferior). */}
      {enFicha && (
        <BookDetail
          entry={enFicha}
          abierta={!!abierto}
          carpetas={opciones.carpetas}
          generos={opciones.generos}
          onGuardarLibro={(borrador) => guardarLibro(enFicha, borrador)}
          onSubirPortada={(fichero) => subirPortada(enFicha.book.id, fichero)}
          onSubirLomo={(blob) => subirLomo(enFicha.book.id, blob)}
          onEliminar={() => eliminarEntrada(enFicha.id)}
          onCerrar={cerrarFicha}
          onActualizar={patch => actualizarEntrada(enFicha.id, patch)}
          vuelo={vuelo}
          onLibroAnadido={libroAnadido}
          onAbrirLibro={(bookId) => {
            const entrada = shelf?.find(e => e.book?.id === bookId)
            if (entrada) cambiarSinVuelo(entrada)
          }}
        />
      )}
    </div>
  )
}
