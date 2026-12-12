import { Fragment, createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from 'react'
import { recordado, recordar } from '../../platform/memoria'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useAuth } from '../../platform/auth'
import { api } from '../../platform/api'
import { useLiveUpdates } from '../../platform/live'
import { usarPreferencia } from '../../platform/preferencias'
import { EMPTY_FILTERS, FORMATO_LABEL, agruparEstanteria, generosDeAutores, opcionesDeFiltro, readingDatesLabel, subirLomo, subirPortada } from './shelf'
import { BarraSobrePortada, Cover, NotaBadge, PagesLabel, PastillaProgreso, ProgressBar, StarRating } from './piezas'
import BookDetail from './BookDetail'
import {
  IconChevron, IconEreader, IconFilter, IconGrid, IconList, IconLibroFisico, IconLomos, IconPlegarTodo,
  IconPlus, IconSearch, IconX,
} from '../../ui/icons'
import HojaFiltros from './HojaFiltros'
import AnadirLibro from './AnadirLibro'
import Lomos, { ALTO_FILA as ALTO_BALDA } from './Lomos'
import { EstiloContext, usarEstante, usarEstilo } from './estantes'
import { BotonDecorar, ProveedorDecoracion } from './decoracion/decoracion'
import { Expositor, Fichero } from './expositor'
import { precargarColores } from './colorPortada'
import { precargarProporciones } from './proporcionLomo'
import { generarYSubirLomo } from './generarLomo'
import { usarVuelo } from './usarVuelo'
import { LunaDelPanel, usarPanel } from './panel'
import { COLOR_DE_ESTADO, CajaSeccion, MarcoDeSeccion, SECCIONES_ESTANTERIA, TituloSeccion, huecoEntreSecciones, usarOrdenDeSecciones, usarSeparacion, FORMA_MUEBLE } from './separacion'
import { LLEGADA, enCss } from '../../ui/curvas'
import { useHoja } from './HojaInferior'
import { useCapa } from '../../platform/capas'
import { usarLibrosConAudio } from '../kokito/escuchar/librosConAudio'
import { tf } from '../../ui/transformar'
import Desplegable from '../../ui/Desplegable'
import TinteDePortada from './TinteDePortada'

// La de los paneles del sistema (LLEGADA en ui/curvas.js), para el campo de buscar.
const CURVA_BUSCAR = 'cubic-bezier(0.32, 0.72, 0, 1)'
const FUNDIDO = 'opacity 0.14s cubic-bezier(0.32, 0.72, 0, 1)'

const VISTAS = [['grid', IconGrid, 'Cuadrícula'], ['list', IconList, 'Lista'], ['lomos', IconLomos, 'Estantería']]

export default function Luniteca() {
  const { player } = useAuth()
  // Si ya se estuvo aquí en esta sesión, se arranca con lo de entonces (ver
  // platform/memoria) y cargar() lo refresca por detrás. null = cargando.
  const claveMemoria = `luniteca:${player.id}`
  const [shelf, setShelf] = useState(() => recordado(claveMemoria) ?? null)
  useEffect(() => { if (shelf) recordar(claveMemoria, shelf) }, [shelf, claveMemoria])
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

  // La vista es de la cuenta, no del navegador: si eliges lomos, los ves aquí
  // y en la estantería de cualquiera, entres desde donde entres.
  const { vista, vistaPedida, cambiando, cambiarVista } = usarCambioDeVista()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState({ field: '', dir: 'asc' })
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const hojaFiltros = useHoja()
  const hojaAnadir = useHoja()
  const [plegadas, setPlegadas] = useState({ want: false, read: false, dropped: true })
  const [anosPlegados, setAnosPlegados] = useState(() => new Set())
  // Cómo se separan las secciones: se está probando cuál gusta (ver separacion.jsx).
  const [separacionElegida] = usarSeparacion()
  // PRUEBA: con el estilo «Biblioteca» y la estantería, las secciones son
  // compartimentos de un único mueble (FORMA_MUEBLE, en separacion.jsx).
  // Ronda 3: también con la cuadrícula (expositor) y la lista (fichero).
  const estilo = usarEstilo()
  const enMueble = estilo === 'biblioteca'
  const separacion = enMueble ? FORMA_MUEBLE : separacionElegida
  const [secciones] = usarOrdenDeSecciones()
  // La cabecera con panel, si está puesta (prueba, ver panel.jsx).
  // Con `true` desde el primer render: mientras carga se pinta la misma
  // cabecera (ver más abajo), así que la raíz ya existe y el fondo del rebote
  // tiene que estar puesto desde el principio, no cambiar al llegar los datos.
  const panel = usarPanel(true)
  const desdeTitulos = panel.desdeTitulos

  const cargar = useCallback(async () => {
    try {
      const datos = await api(`/shelf/personal?player_id=${player.id}`)
      const lista = Array.isArray(datos) ? datos : []
      setShelf(lista)
      // Si la ficha abierta se ha borrado desde otro sitio, se cierra sola; si
      // ha cambiado, se resincroniza con la versión fresca.
      ficha.reemplazar(prev => prev ? (lista.find(x => x.id === prev.id) || null) : prev)
      setError(null)
    } catch (err) {
      setShelf([])
      setError(err.message || 'No se pudo cargar la estantería')
    }
  }, [player.id])

  useEffect(() => { cargar() }, [cargar])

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
  const { vuelo, abrirLibro, abrirSinVuelo, cambiarSinVuelo, cerrarFicha, enVuelo, fueraId } = usarVuelo(ficha)

  // ?libro=ID abre esa ficha al entrar: es como la actividad te trae a "tu
  // registro" de un libro.
  const [params, setParams] = useSearchParams()

  const libroAnadido = useCallback((entrada) => {
    setShelf(prev => (prev || []).some(x => x.id === entrada.id) ? prev : [...(prev || []), entrada])
    // Si ya trae portada (lo normal, viene de la búsqueda), el lomo se
    // genera de una vez — así no queda ni un instante dibujándose en vivo.
    regenerarLomoSiToca(entrada)
  }, [regenerarLomoSiToca])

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
  const grupos = useMemo(
    () => agruparEstanteria(shelf, { filters, query, sort, conAudio }),
    [shelf, filters, query, sort, conAudio],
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
    return precargarColores(shelf.map(e => e.book?.cover_url))
  }, [shelf])

  // Mismo motivo que arriba, pero con la forma de los lomos subidos a mano
  // (ver proporcionFoto en proporcionLomo.js): que no se vea a cada libro
  // ensancharse o afinarse uno a uno al bajar por la balda.
  useEffect(() => {
    if (!shelf?.length) return
    return precargarProporciones(
      shelf.filter(e => e.book?.spine_url && e.book?.spine_custom).map(e => e.book.spine_url),
    )
  }, [shelf])

  // Y la de las portadas: el libro que vuela desde la balda a la ficha tiene
  // que saber la forma de su portada antes de despegar para aterrizar con su
  // tamaño exacto (ver usarVuelo). Queda guardada, así que solo cuesta la
  // primera visita.
  useEffect(() => {
    if (!shelf?.length) return
    return precargarProporciones(shelf.map(e => e.book?.cover_url))
  }, [shelf])


  // Todos estos van con useCallback porque se pasan a componentes memoizados
  // (las secciones y las tarjetas): si fueran flechas inline, serían una
  // referencia nueva en cada render de esta pantalla y el memo no serviría de
  // nada. Medido: sin esto, cambiar de vista bloqueaba 752 ms con 300 libros.
  const alternarAno = useCallback((year) => {
    setAnosPlegados(prev => {
      const siguiente = new Set(prev)
      siguiente.has(year) ? siguiente.delete(year) : siguiente.add(year)
      return siguiente
    })
  }, [])
  // Plegar o desplegar TODOS los años de golpe. Solo los años: los estados se
  // pliegan uno a uno, que son cuatro y cada uno se mira por su cuenta.
  const alternarTodosLosAnos = useCallback((anos) => {
    setAnosPlegados(prev => (anos.every(y => prev.has(y)) ? new Set() : new Set(anos)))
  }, [])
  const alternarWant    = useCallback(() => setPlegadas(p => ({ ...p, want: !p.want })), [])
  const alternarRead    = useCallback(() => setPlegadas(p => ({ ...p, read: !p.read })), [])
  const alternarDropped = useCallback(() => setPlegadas(p => ({ ...p, dropped: !p.dropped })), [])
  // abrirLibro va con useCallback por lo mismo: la tarjeta memoizada lo llama
  // como onAbrir(entrada) desde dentro.

  // Las cifras de la cabecera llevan a su sección, desplegándola si hace falta.
  // Se baja en el fotograma siguiente: si estaba plegada, primero tiene que
  // empezar a abrirse para que el título quede donde toca.
  function irASeccion(estado) {
    if (estado === 'read' || estado === 'want') setPlegadas(p => ({ ...p, [estado]: false }))
    if (estado === 'read') {
      const ano = String(new Date().getFullYear())
      setAnosPlegados(prev => { if (!prev.has(ano)) return prev; const s = new Set(prev); s.delete(ano); return s })
    }
    requestAnimationFrame(() => {
      document.querySelector(`[data-seccion="${estado}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  // Mientras carga se pinta LA MISMA pantalla, no un esqueleto aparte: la
  // cabecera, las cifras y la barra con su altura final desde el primer
  // fotograma, y las secciones con su caja. Antes era una rejilla de nueve
  // portadas que no se parecía en nada, y al llegar los datos se recolocaba
  // la pantalla entera (medido con capturas, a 440 ms de cada apertura).
  const cargando = shelf === null
  // PRUEBA: con el estilo «Biblioteca», lo que asoma por arriba al estirar
  // (el rebote de iOS) es la madera de la corona, no el tinte del panel. En
  // la estantería, también por abajo: debajo del mueble va la madera oscura
  // de la corona (ver fondo-corona), y no el papel claro.
  useEffect(() => {
    if (estilo !== 'biblioteca') return
    const zona = panel.raiz.current?.closest('[data-scroll="pantalla"]')
    if (!zona) return
    // Con su veta, no solo su color: estirando, en el iPhone se veía un
    // marrón liso por encima de la corona y por debajo del mueble, y se
    // notaba que ahí se acababa la madera.
    // Con clase y no con estilos a mano: en un monitor ancho asoma la pared
    // (ver «En el ordenador» en index.css).
    zona.classList.add('rebote-biblioteca')
    return () => zona.classList.remove('rebote-biblioteca')
  }, [estilo, panel.conPanel, panel.raiz])

  return (
    // PRUEBA: con el estilo «Biblioteca» (estantes.js) la Luniteca se viste
    // entera con sus colores, su letra y su fondo; el resto de la app no.
    <EstiloContext.Provider value={estilo}>
    <ProveedorDecoracion shelf={shelf} activa={enMueble && vista === 'lomos' && !cargando && !grupos.vacia}>
      <div
        ref={panel.raiz}
        data-estilo={estilo === 'biblioteca' ? 'biblioteca' : undefined}
        // [contain:paint] aísla el pintado de la Luniteca: sin él, cualquier
        // cambio de alto del contenido desplazable (el hueco del teclado al
        // tocar la lupa, ver hueco-kb en Shell.jsx) obligaba a Safari a
        // repintar entera la parte visible, y con la madera, las sombras y
        // los textos con sombra eran 100-150 ms (medido en el simulador:
        // de 24 teselas repintadas a 2). Recorta como overflow-clip, que se
        // queda para la prolongación del zócalo. Ojo: hace de contenedor de
        // cualquier position:fixed de dentro (el indicador de ZonaDeVista va
        // por eso en un portal).
        className={estilo === 'biblioteca' ? `-mx-5 min-h-full px-5 py-6 [contain:paint] ${enMueble ? 'fondo-corona overflow-clip' : ''}` : panel.claseRaiz}
      >
        <header className={estilo === 'biblioteca' ? 'corona relative -mx-5 -mt-6 px-5 pb-3 pt-6' : panel.claseCabecera}>
          {estilo !== 'biblioteca' && <LunaDelPanel conPanel={panel.conPanel} />}
          <h2 className="relative font-display text-[1.75rem] font-bold tracking-[-0.02em]">Luniteca</h2>
          <p className="relative mt-1 text-sm text-ink-dim">
            {cargando
              ? '\u00a0'
              : grupos.vacia
                ? 'Tu estantería está vacía'
                : `${shelf.length} ${shelf.length === 1 ? 'libro' : 'libros'} en tu estantería`}
          </p>
          {cargando ? <CifrasCargando /> : !grupos.vacia && <Cifras shelf={shelf} onIr={irASeccion} ocultas={secciones.ocultas} />}
        </header>

        <Herramientas
          panel={estilo === 'biblioteca' ? 'corona-barra' : panel.barra}
          vista={vistaPedida} onVista={cambiarVista}
          query={query} onQuery={setQuery}
          onAbrirHoja={hojaFiltros.abrir}
          onAnadir={hojaAnadir.abrir}
          extra={<BotonDecorar Boton={BotonHerramienta} />}
          ordenActivo={!!sort.field}
          filtrosActivos={grupos.filtrosActivos}
        />

        {error && <p className="mt-4 text-sm text-danger">{error}</p>}

        {!cargando && grupos.vacia && !error && (
          <Aviso
            titulo="Todavía no hay nada aquí"
            texto="Toca el + de arriba para buscar un libro y añadirlo. También aparecen aquí los que añadas desde la Puchi actual."
          />
        )}

        {!cargando && grupos.ningunoVisible && (
          <Aviso
            titulo="Ningún libro coincide"
            texto="Prueba a quitar algún filtro o a cambiar la búsqueda."
          />
        )}

        <ZonaDeVista vista={vista} cambiando={cambiando}>
        {cargando ? (
          <div className={`mt-5 ${huecoEntreSecciones(separacion)} ${enMueble ? 'mueble-entero' : ''}`}>
            {secciones.visibles.length > 0 && (
              <SeccionCargando
                variante={separacion} desde={desdeTitulos} vista={vista}
                estado={secciones.visibles[0]}
                label={SECCIONES_ESTANTERIA.find(x => x.id === secciones.visibles[0]).nombre}
              />
            )}
            {enMueble && <div className="zocalo" aria-hidden />}
          </div>
        ) : (
        <div
          className={`mt-5 ${huecoEntreSecciones(separacion)} ${enMueble ? 'mueble-entero' : ''} ${huboEspera.current ? 'entra' : ''}`}
          style={{ '--entra-desde': 'none', '--entra-dura': '220ms' }}
        >
          {/* En el orden elegido en Ajustes, y sin las que se hayan ocultado. */}
          {secciones.visibles.map(id => <Fragment key={id}>{{
          reading: grupos.reading.length > 0 && (
            <CajaSeccion variante={separacion} estado="reading">
              <TituloSeccion variante={separacion} desde={desdeTitulos} label="Leyendo" cuenta={grupos.reading.length} estado="reading" />
              <LibrosLeyendo entries={grupos.reading} vista={vista} onAbrir={abrirLibro} fueraId={fueraId} generosDeAutor={generosDeAutor} />
            </CajaSeccion>
          ),

          read: grupos.readYearGroups.length > 0 && (
            <CajaSeccion variante={separacion} estado="read">
              <TituloSeccion
                variante={separacion}
                desde={desdeTitulos}
                label="Leídos"
                estado="read"
                cuenta={grupos.readYearGroups.reduce((n, g) => n + g.items.length, 0)}
                plegada={plegadas.read}
                onAlternar={alternarRead}
                // Solo tiene sentido con la sección abierta y con más de un año:
                // con uno, su propio chevron ya hace lo mismo.
                accion={!plegadas.read && grupos.years.length > 1 && (
                  <BotonPlegarAnos
                    todosPlegados={grupos.years.every(y => anosPlegados.has(y))}
                    onAlternar={() => alternarTodosLosAnos(grupos.years)}
                  />
                )}
              />
              <Plegable abierta={!plegadas.read}>
                <div className="space-y-5 pt-3" data-hueco-anos>
                  {grupos.readYearGroups.map(({ year, items }) => (
                    <div key={year}>
                      <TituloSeccion
                        variante={separacion}
                        anidado
                        estado="read"
                        label={year === 'sin-fecha' ? 'Sin fecha' : year}
                        cuenta={items.length}
                        plegada={anosPlegados.has(year)}
                        onAlternar={() => alternarAno(year)}
                      />
                      <Plegable abierta={!anosPlegados.has(year)}>
                        <div className="pt-2" data-hueco-libros>
                          <Coleccion seccion={`read:${year}`} entries={items} vista={vista} onAbrir={abrirLibro} fueraId={fueraId} generosDeAutor={generosDeAutor} />
                        </div>
                      </Plegable>
                    </div>
                  ))}
                </div>
              </Plegable>
            </CajaSeccion>
          ),

          want: (
          <SeccionPlegable
            variante={separacion}
            desde={desdeTitulos}
            label="Por leer" entries={grupos.want} vista={vista} estado="want"
            plegada={plegadas.want}
            onAlternar={alternarWant}
            onAbrir={abrirLibro}
            fueraId={fueraId}
            generosDeAutor={generosDeAutor}
          />
          ),

          dropped: (
          <SeccionPlegable
            variante={separacion}
            desde={desdeTitulos}
            label="Dropeados" entries={grupos.dropped} vista={vista} estado="dropped"
            plegada={plegadas.dropped}
            onAlternar={alternarDropped}
            onAbrir={abrirLibro}
            fueraId={fueraId}
            generosDeAutor={generosDeAutor}
          />
          ),
          }[id]}</Fragment>)}
          {/* PRUEBA: el zócalo del mueble es una pieza y no el fondo del
              mueble, para que suba y baje con el telón al plegar (si no,
              se quedaba quieto y saltaba al final). */}
          {enMueble && <div className="zocalo" aria-hidden />}
        </div>
        )}
        </ZonaDeVista>

        {/* La estantería va con él: los modos que traen muchos libros de golpe
            (escáner e importación) la necesitan para avisar de lo que ya tienes
            antes de duplicarlo, y para ofrecer tus géneros y carpetas al
            corregir. Lo que entra así no llega de uno en uno, así que se recarga
            entera en vez de ir añadiendo entradas. */}
        <AnimatePresence>
          {hojaAnadir.abierta && (
            <AnadirLibro
              onCerrar={hojaAnadir.cerrar}
              onAnadido={libroAnadido}
              onImportado={cargar}
              estanteria={shelf ?? []}
            />
          )}
        </AnimatePresence>

        <HojaFiltros
          abierta={hojaFiltros.abierta}
          onCerrar={hojaFiltros.cerrar}
          sort={sort} onSort={setSort}
          filters={filters} onFilters={setFilters}
          opciones={opciones}
          visibles={grupos.visible.length}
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

        {enVuelo}
      </div>
    </ProveedorDecoracion>
    </EstiloContext.Provider>
  )
}

// Lo que ocupa el sitio de las cifras mientras carga: pastillas con la misma
// caja que las de verdad (h-8, mismo borde y sombra), vacías. Así la cabecera
// mide lo mismo antes y después.
function CifrasCargando() {
  return (
    <div className="mt-3 flex flex-wrap gap-1.5" aria-hidden>
      {[92, 96, 104].map(ancho => (
        <span key={ancho} className="inline-flex h-8 rounded-full border border-line bg-surface sombra-pastilla" style={{ width: ancho }} />
      ))}
    </div>
  )
}

// La primera sección mientras carga: su caja y su título de verdad, con el
// alto de lo que va dentro según la vista. Casi siempre es «Leyendo».
export function SeccionCargando({ variante, desde, vista, label = 'Leyendo', estado = 'reading' }) {
  const [comoLaVista] = usarLeyendoComoLaVista()
  const forma = estado !== 'reading' || comoLaVista ? vista : 'tarjetas'
  return (
    <CajaSeccion variante={variante} estado={estado}>
      <TituloSeccion variante={variante} desde={desde} label={label} cuenta={'\u00a0'} estado={estado} />
      <div className="mt-3" aria-hidden data-hueco-libros>
        {forma === 'lomos' ? (
          // Una balda vacía: el mismo alto que una fila de lomos.
          <div style={{ height: ALTO_BALDA }} />
        ) : forma === 'list' ? (
          <div className="divide-y divide-[color:var(--color-line)]">
            {[0, 1, 2].map(i => (
              <div key={i} className="flex items-center gap-3 py-2.5">
                <div className="aspect-[2/3] w-10 shrink-0 rounded-md bg-surface-2" />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] leading-tight">&nbsp;</p>
                  <p className="mt-0.5 text-xs">&nbsp;</p>
                </div>
              </div>
            ))}
          </div>
        ) : forma === 'tarjetas' ? (
          <div className="space-y-2">
            {[0, 1].map(i => <div key={i} className="h-[104px] rounded-xl2 bg-surface-2/60" />)}
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(var(--portada-min),1fr))] gap-3">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="aspect-[2/3] rounded-md bg-surface-2" />)}
          </div>
        )}
      </div>
    </CajaSeccion>
  )
}

function Aviso({ titulo, texto }) {
  return (
    <div className="mt-5 rounded-xl2 border border-line bg-surface px-4 py-5">
      <p className="font-display text-lg font-semibold">{titulo}</p>
      <p className="mt-1 text-sm leading-relaxed text-ink-dim">{texto}</p>
    </div>
  )
}

// ─── Barra de herramientas ─────────────────────────────────────────────────
//
// La usan TODAS las estanterías: la tuya, la de cualquiera desde su perfil y
// la del club. Son las mismas herramientas y tienen que verse y comportarse
// igual. Lo único que cambia es qué hace el botón de añadir: en la de otra
// persona no hay nada que añadir (sin `onAnadir` no se pinta) y en la del club
// lo que se añade es una propuesta, así que su etiqueta también cambia.
// Cambiar de vista (cuadrícula, lista, estantería) sin que la pantalla se
// quede quieta. Pintar la vista nueva con cien libros lleva su rato (medido:
// ~400ms con la CPU a 1/4, uno o dos segundos en el iPhone), y como la
// pastilla del selector iba en la misma transición, durante ese rato no
// cambiaba NADA y parecía que el toque no había entrado. Ahora hay dos
// vistas: la pedida, que mueve la pastilla al instante, y la pintada, que
// llega en una transición de React (no urgente, así el gesto no se bloquea).
// `cambiando` dice que la segunda aún no ha llegado (ver ZonaDeVista).
export function usarCambioDeVista() {
  const [vista, setVista] = usarPreferencia('vista', 'grid')
  const [pedida, setPedida] = useState(null)
  const [cambiando, empezar] = useTransition()
  useEffect(() => { if (!cambiando) setPedida(null) }, [cambiando])
  const cambiarVista = useCallback(modo => {
    setPedida(modo)
    // Con llaves, sin devolver nada: setVista devuelve la promesa de guardarla
    // en la cuenta, y si la transición la recibiera, React 19 la trataría
    // como una acción asíncrona y daría la vista por "cambiando" hasta que
    // contestara el servidor (sin cobertura, atenuada para siempre).
    empezar(() => { setVista(modo) })
  }, [setVista])
  return { vista, vistaPedida: pedida ?? vista, cambiando, cambiarVista }
}

// Donde van los libros. Mientras se prepara la vista nueva, lo que había se
// atenúa y, si tarda, aparece un indicador girando: es una animación CSS de
// transform, la mueve la GPU, y sigue girando aunque el hilo esté ocupado
// pintando. Va fijo en la pantalla, no arriba de la lista: con la estantería
// desplazada, arriba no se vería. Al llegar la vista nueva, vuelve a la
// opacidad entera con un fundido. El indicador espera 300ms antes de asomar:
// solo sale si de verdad tarda, y en un cambio rápido no parpadea.
export function ZonaDeVista({ vista, cambiando, children }) {
  // La vista nueva entra siempre con un fundido corto (WAAPI, solo opacidad),
  // también cuando llega tan rápido que no ha dado tiempo a atenuar nada: si
  // no, se cambiaba de golpe.
  const zona = useRef(null)
  const primera = useRef(true)
  useLayoutEffect(() => {
    if (primera.current) { primera.current = false; return }
    zona.current?.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' })
  }, [vista])
  return (
    <div className="relative">
      {/* El atenuado espera 100ms: un cambio rápido no llega a verse apagarse. */}
      <div ref={zona} data-zona-vista={cambiando ? 'cambiando' : 'lista'} className={`transition-opacity ${cambiando ? 'opacity-40 delay-100 duration-150' : 'opacity-100 duration-200'}`}>
        {children}
      </div>
      {/* En <body>, no aquí dentro: la raíz de la Luniteca con el estilo
          Biblioteca lleva contain:paint (ver Luniteca), y eso convierte a
          cualquier position:fixed de dentro en relativo a ella, y recortado.
          Siendo fijo, desde <body> se ve en el mismo sitio. */}
      {createPortal(
        <div
          aria-hidden={!cambiando}
          role={cambiando ? 'status' : undefined}
          className={`pointer-events-none fixed inset-x-0 top-[42%] z-30 flex justify-center transition-opacity ${cambiando ? 'opacity-100 delay-300 duration-200' : 'opacity-0 duration-100'}`}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface sombra-pastilla text-accent">
            <Girando className="h-5 w-5" />
            <span className="sr-only">Cambiando de vista</span>
          </span>
        </div>,
        document.body,
      )}
    </div>
  )
}

function Girando({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} animate-spin`} fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2.4" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

export function Herramientas({
  vista, onVista, query, onQuery,
  onAbrirHoja, onAnadir, etiquetaAnadir = 'Añadir libro', ordenActivo, filtrosActivos,
  // El fondo de la barra cuando cierra un panel de cabecera (Luniteca); sin
  // él, la de siempre, del color de la página y con su raya.
  panel = null,
  // Otro botón más, detrás del de añadir (decorar, en el estilo Biblioteca).
  extra = null,
}) {
  // Que la búsqueda esté abierta es cosa SOLO de esta barra: si vive arriba,
  // abrirla vuelve a renderizar la estantería entera y el toque se comía 49ms
  // con doscientos libros, justo mientras el campo aparece. Lo que sí sube es
  // el texto, que ese sí filtra.
  const [buscando, setBuscando] = useState(false)
  const onBuscando = setBuscando

  // El campo vive montado, así que el foco hay que darlo a mano al abrirse.
  // Va dentro del mismo gesto que lo abre: en el móvil, un focus() que llega
  // más tarde puede no levantar el teclado.
  const campo = useRef(null)
  useEffect(() => {
    if (buscando) campo.current?.focus()
  }, [buscando])

  // Lo que se VE abrirse empieza al APOYAR el dedo en la lupa, no al
  // soltarlo. Al dar el foco (tiene que ir dentro del gesto para que salga el
  // teclado), Safari se queda ~150-200 ms montando el teclado sin dibujar
  // nada; una transición que arrancaba en ese mismo toque ya había terminado
  // cuando volvía a dibujar, y el campo saltaba de cerrado a abierto de un
  // fotograma al siguiente (visto en vídeo del simulador). Arrancando en
  // pointerdown, la animación llega al compositor antes que el foco: es
  // transform/opacity, la sigue moviendo el sistema aunque Safari esté
  // ocupado, y el teclado sale igual de pronto.
  // Abrir y dar el foco va en pointerup y no en click: si al apoyar el dedo
  // cambia algo en pantalla, iOS toma el toque por un «hover» y no manda el
  // click. El click queda para el teclado físico y los lectores de pantalla.
  // (Issue #129: antes se probó a esperar al teclado para crecer, y llegaba
  // tarde; y lo que hacía caro ese momento era viewport.js y el padding del
  // scroller, ya arreglados.)
  const [apoyado, setApoyado] = useState(false)
  const visto = buscando || apoyado
  // Cuándo se soltó el dedo: el click que llegue justo detrás es el mismo
  // toque y ya está hecho (si iOS no lo manda, no se queda nada pendiente).
  const porPuntero = useRef(0)
  const lupa = {
    onPointerDown: e => {
      if (buscando || e.button > 0) return
      setApoyado(true)
    },
    onPointerUp: e => {
      porPuntero.current = performance.now()
      const r = e.currentTarget.getBoundingClientRect()
      const dentro = e.clientX >= r.left - 12 && e.clientX <= r.right + 12 && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 12
      if (buscando) { onBuscando(false); setApoyado(false); onQuery('') }
      else if (dentro) onBuscando(true)
      else setApoyado(false)
    },
    onPointerCancel: () => { if (!buscando) setApoyado(false) },
    onClick: () => {
      if (performance.now() - porPuntero.current < 1000) return
      if (buscando) { setApoyado(false); onQuery('') }
      onBuscando(!buscando)
    },
  }

  // Se queda pegada arriba al bajar por una estantería larga: con 300 libros,
  // volver arriba solo para filtrar es la diferencia entre usarlo y no usarlo.
  return (
    <div className={`deja-la-barra sticky top-0 z-20 -mx-5 px-5 py-2 ${panel ? `${panel} pb-3` : 'border-b border-line bg-bg/85 backdrop-blur-xl'}`}>
      {/* Al buscar, el campo ocupa la fila entera y el resto de botones se
          van: antes la barra se desplegaba DEBAJO y empujaba la estantería,
          que es el mismo salto que ya se quitó de los filtros. La lupa se
          queda fija en su sitio y el campo crece a partir de ella.
          mode="popLayout": lo que sale deja de ocupar sitio en cuanto empieza
          a irse, así que lo que entra ocupa su hueco con un solo movimiento en
          vez de esperar a que termine la salida. */}
      <div className="relative flex items-center gap-1">
        {/* Lupa y filtros comparten píldora, como el selector de vista de la
            derecha: son las dos formas de cambiar QUÉ se ve. La píldora es un
            fondo aparte y no una caja alrededor, para no tocar la búsqueda,
            que crece desde la lupa (ver abajo). Al buscar, ELLA MISMA encoge
            hasta ser el botón redondo de la lupa, y por donde se retira va
            apareciendo el campo (FundaDeLupa). */}
        {/* Los fundidos de las fundas y los botones, con transiciones CSS y
            su capa preparada de antes (will-change): Safari los anima por su
            cuenta, sin pasar por JavaScript, y no tiene que crear ni pintar
            la capa (con el cuero del estilo Biblioteca) justo al arrancar. */}
        <FundaDeLupa encogida={visto} />
        <BotonHerramienta
          agrupado
          className="z-[2] ml-1"
          activo={buscando}
          {...lupa}
          etiqueta={buscando ? 'Cerrar búsqueda' : 'Buscar'}
        >
          <IconSearch className="h-[18px] w-[18px]" />
        </BotonHerramienta>

        {/* El campo y los botones viven los DOS montados, uno encima del otro,
            y solo se encienden y se apagan. Antes se montaba el campo al pulsar
            la lupa y se desmontaban los botones, y eso es construir cosas en
            mitad del gesto: con el teclado subiendo a la vez, se veía a
            trompicones. Así no hay nada que construir, solo dos opacidades. */}
        <div className="relative flex min-w-0 flex-1 items-center gap-1">
          <div
            // Por encima de la funda (z-[1]), que va por encima del campo. Se
            // va un poco hacia la lupa, con la funda que se recoge.
            className="relative z-[2] flex items-center gap-1"
            style={{
              pointerEvents: buscando ? 'none' : 'auto',
              opacity: visto ? 0 : 1,
              transform: visto ? 'translateX(-16px)' : 'none',
              transition: `${FUNDIDO}, transform 0.24s ${CURVA_BUSCAR}`,
              willChange: 'opacity, transform',
            }}
            inert={buscando}
          >
              {/* Un solo botón para filtrar y ordenar: los dos viven en la
                  misma hoja, así que dos botones que abren lo mismo solo
                  confunden. */}
              <BotonHerramienta
                agrupado
                activo={filtrosActivos || ordenActivo}
                onClick={onAbrirHoja}
                etiqueta="Filtrar y ordenar"
              >
                <IconFilter className="h-[18px] w-[18px]" />
                {(filtrosActivos || ordenActivo) && (
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" />
                )}
              </BotonHerramienta>

              {/* Añadir libro: la acción que hace que esta versión se pueda
                  usar sin volver a la Puchi actual. En la estantería de otra
                  persona no hay nada que añadir aquí. */}
              {onAnadir && (
                <BotonHerramienta principal onClick={onAnadir} etiqueta={etiquetaAnadir} className="ml-2.5">
                  <IconPlus className="h-[18px] w-[18px]" />
                </BotonHerramienta>
              )}
              {extra}
          </div>

          {/* Crece desde la lupa, que es de donde sale, en vez de encenderse
              sin más. Escalar la caja entera (el primer intento) estiraba el
              texto del campo, y animar el ANCHO (el segundo) va en el hilo
              principal, a 60 en Safari. Ahora la caja son tres piezas: los dos
              extremos redondos no cambian de forma, el del final se desliza
              (translate) y el tramo de en medio se estira (scaleX, una raya
              horizontal estirada no se deforma). Lo de dentro llega con un
              fundido. Todo transform y opacity, en la GPU, a la frecuencia de
              la pantalla. El ancho lo da la propia barra (100cqw).
              Puede animarse a gusto porque aquí ya no se construye nada: el
              campo vive montado y solo se enciende y se apaga. */}
          <div
            className="absolute inset-y-0 left-0 right-0 [container-type:inline-size]"
            style={{
              pointerEvents: buscando ? 'auto' : 'none',
              // La opacidad va por delante al abrir y por detrás al cerrar,
              // para que no se vea la caja vacía ni al empezar ni al acabar.
              opacity: visto ? 1 : 0,
              transition: `opacity 0.14s ease ${visto ? '0s' : '0.08s'}`,
              willChange: 'opacity',
            }}
            inert={!buscando}
          >
            <span aria-hidden className="absolute inset-y-0 left-0 w-5 rounded-l-xl2 border border-r-0 border-line bg-surface" />
            <span
              aria-hidden
              className="absolute inset-y-0 left-5 right-5 origin-left border-y border-line bg-surface"
              style={{ transform: visto ? 'none' : 'scaleX(0)', transition: `transform 0.24s ${CURVA_BUSCAR}`, willChange: 'transform' }}
            />
            <span
              aria-hidden
              className="absolute inset-y-0 right-0 w-5 rounded-r-xl2 border border-l-0 border-line bg-surface"
              style={{ transform: visto ? 'none' : 'translateX(calc(40px - 100cqw))', transition: `transform 0.24s ${CURVA_BUSCAR}`, willChange: 'transform' }}
            />
            <div
              className="relative flex h-full min-w-0 items-center gap-2 px-3"
              style={{
                // Al cerrar, el texto se apaga antes de que el campo se recoja:
                // no encoge con él y se quedaba fuera, flotando en la barra.
                opacity: visto ? 1 : 0,
                transform: visto ? 'none' : 'translateX(-10px)',
                transition: `transform 0.24s ${CURVA_BUSCAR}, opacity ${visto ? '0.12s ease 0.05s' : '0.05s ease'}`,
                willChange: 'transform, opacity',
              }}
            >
              <input
                ref={campo}
                value={query}
                onChange={e => onQuery(e.target.value)}
                placeholder="Título o autor"
                // Con nombre propio: ahora este campo vive siempre montado y
                // convive con el de "añadir libro", que lleva el mismo texto de
                // ayuda. Uno busca en TU estantería y el otro en el catálogo.
                aria-label="Buscar en tu estantería"
                className="h-10 w-full min-w-0 bg-transparent text-[15px] outline-none placeholder:text-ink-mute"
              />
              <AnimatePresence>
                {query && (
                  <motion.button
                    onClick={() => onQuery('')}
                    aria-label="Limpiar"
                    className="shrink-0 p-1 text-ink-mute"
                    initial={{ opacity: 0, transform: 'scale(0.6)' }}
                    animate={{ opacity: 1, transform: 'scale(1)' }}
                    exit={{ opacity: 0, transform: 'scale(0.6)' }}
                    transition={{ duration: 0.15 }}
                  >
                    <IconX className="h-4 w-4" />
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </div>

          <div className="flex-1" />

          {/* Píldora dentro de píldora: las dos redondeadas del todo, que con
              radios distintos la selección se salía por las esquinas. Se apaga
              al buscar, que entonces manda el campo.
              Con la superficie clara de las tarjetas y su sombrita: sin fondo
              propio se quedaba del color de la página y no destacaba al lado
              de los botones de la izquierda, que sí llevan el suyo. */}
          <div
            data-pieza="funda"
            className="relative flex shrink-0 items-center rounded-full border border-line bg-surface p-1 sombra-pastilla"
          style={{ pointerEvents: buscando ? 'none' : 'auto', opacity: visto ? 0 : 1, transition: FUNDIDO, willChange: 'opacity' }}
          inert={buscando}
        >
          {/* La pastilla de la vista elegida es una sola y se desliza con una
              transición CSS, en la GPU. Con layoutId Motion la movía desde
              JavaScript, a 60 fotogramas en Safari. Los tres botones miden lo
              mismo, así que basta con correrla un ancho por posición.
              Más naranja que el accent-soft de siempre: sobre la superficie
              clara se quedaba en un beige que apenas se distinguía. */}
          <span
            aria-hidden
            data-pieza="seleccion"
            className="absolute left-1 top-1 h-8 w-9 rounded-full bg-accent/25"
            style={{
              transform: `translateX(${Math.max(0, VISTAS.findIndex(([m]) => m === vista)) * 100}%)`,
              transition: `transform ${enCss(LLEGADA)}`,
            }}
          />
          {VISTAS.map(([modo, Icono, etiqueta]) => (
            <button
              key={modo}
              onClick={() => onVista(modo)}
              aria-label={etiqueta}
              aria-pressed={vista === modo}
              className="relative flex h-8 w-9 items-center justify-center"
            >
              <Icono className={`relative h-[15px] w-[15px] ${vista === modo ? 'text-accent' : 'text-ink-dim'}`} />
            </button>
          ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// La funda que comparten la lupa y los filtros (84px), y que al buscar encoge
// hasta un círculo de 40 alrededor de la lupa. Animar el ancho va en el hilo
// principal y escalar deformaría los extremos redondos (y la costura del
// cuero), así que son dos copias enteras de la funda, cada una recortada a su
// lado: la izquierda casi no se mueve, y la derecha se desliza hacia ella y se
// esconde detrás. El recorte (clip-path) está quieto; solo se mueve transform,
// así que lo lleva la GPU aunque Safari esté montando el teclado.
// Los 2px de la izquierda centran el círculo en la lupa.
function FundaDeLupa({ encogida }) {
  const mitad = 'absolute inset-0 rounded-full border border-line bg-surface sombra-pastilla'
  const mover = x => ({
    transform: encogida ? `translateX(${x}px)` : 'none',
    transition: `transform 0.24s ${CURVA_BUSCAR}`,
    willChange: 'transform',
  })
  return (
    <span aria-hidden className="pointer-events-none absolute left-0 top-1/2 z-[1] h-10 w-[84px] -translate-y-1/2">
      <span className="absolute inset-0" style={{ clipPath: 'inset(-8px -8px -8px 20px)' }}>
        <span data-pieza="funda" className={mitad} style={mover(-42)} />
      </span>
      <span className="absolute inset-0" style={{ clipPath: 'inset(-8px 63px -8px -8px)' }}>
        <span data-pieza="funda" className={mitad} style={mover(2)} />
      </span>
    </span>
  )
}

// Debajo del título, lo que hay en la estantería de un vistazo: lo que estás
// leyendo, lo leído este año y lo pendiente. Cada una lleva a su sección. Se
// cuenta sobre la estantería entera, no sobre lo filtrado: es el resumen de
// tu estantería, no de la búsqueda.
// `ocultas`: las secciones que se han quitado de la estantería en Ajustes; su
// cifra no sale, porque tocarla no llevaría a ningún sitio.
export function Cifras({ shelf, onIr, ocultas = [] }) {
  const ano = String(new Date().getFullYear())
  const cifras = [
    { estado: 'reading', n: shelf.filter(e => e.status === 'reading' || e.status === 'rereading').length, texto: 'leyendo' },
    { estado: 'read', n: shelf.filter(e => e.status === 'read' && e.finished_at?.startsWith(ano)).length, texto: `en ${ano}`, etiqueta: `leídos en ${ano}` },
    { estado: 'want', n: shelf.filter(e => e.status === 'want_to_read').length, texto: 'por leer' },
  ].filter(c => c.n > 0 && !ocultas.includes(c.estado))
  if (!cifras.length) return null
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {cifras.map(c => (
        <motion.button
          key={c.estado}
          data-pulsa="0.95"
          onClick={() => onIr(c.estado)}
          aria-label={`${c.n} ${c.etiqueta || c.texto}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface pl-2.5 pr-3 text-[13px] text-ink-dim sombra-pastilla"
        >
          <span className="h-2 w-2 rounded-full" style={{ background: COLOR_DE_ESTADO[c.estado] }} />
          <span className="font-semibold tabular-nums text-ink">{c.n}</span>
          {c.texto}
        </motion.button>
      ))}
    </div>
  )
}

// Los tres botones de la barra llevan su propia superficie, teñida del color
// de la app. Sueltos sobre el fondo se veían planos, y encima descuadraban con
// el selector de vista de al lado, que sí tiene su píldora: un lado de la
// barra pesaba y el otro no.
//
// `principal` es para añadir un libro: va en color lleno porque es la única de
// las tres que HACE algo con la estantería. Buscar y filtrar solo cambian cómo
// se mira lo que ya hay.
//
// Y `activo` sube el tono en vez de estrenar color: antes marcaba el activo
// con este mismo fondo, así que ahora que lo llevan todos hay que subir un
// escalón para que se siga notando cuál está puesto.
//
// `agrupado`: dentro de la píldora de lupa y filtros, del tamaño de los del
// selector de vista. Sin fondo propio (lo pone la píldora) y en gris, como los
// iconos de la vista que no está elegida; encendido, en el color de la app.
function BotonHerramienta({ activo, principal, agrupado, onClick, etiqueta, className = '', children, ...resto }) {
  return (
    <button
      onClick={onClick}
      {...resto}
      aria-label={etiqueta}
      aria-pressed={activo}
      // Solo para el estilo «Biblioteca» (PRUEBA): el principal es un botón de
      // latón y el activo un disco de latón sobre el cuero. Ver .corona-barra.
      data-pieza={principal ? 'laton' : agrupado && activo ? 'seleccion' : undefined}
      className={`relative flex items-center justify-center rounded-full transition-colors ${className} ${
        agrupado
          ? `h-8 w-9 ${activo ? 'bg-accent/25 text-accent' : 'text-ink-dim active:bg-accent/10'}`
          : principal
            ? 'h-10 w-10 bg-accent text-on-accent sombra-pastilla active:bg-accent/90'
            : activo
              ? 'h-10 w-10 bg-accent/20 text-accent'
              : 'h-10 w-10 bg-accent/[0.08] text-accent active:bg-accent/20'
      }`}
    >
      {children}
    </button>
  )
}

// Una sección que se pliega y despliega con el telón de Desplegable.
//
// Ya no lleva `overflow-hidden`: era de cuando se animaba la altura (había que
// recortar lo que no cabía a media animación). Con el telón la altura cambia de
// golpe y no hay nada que recortar, y el recorte, que caía unos 17px por dentro
// del borde de la tarjeta, cortaba en seco lo que tiene que poder asomar un
// poco: la luz de las velas de Halloween sobre la estantería (src/eventos).
//
// Lleva consigo el marco de la tarjeta en la que va (MarcoDeSeccion), para que
// la tarjeta encoja y crezca con el telón. La de la sección entera suma lo que
// encoge además la franja del título al quedar plegada (`extra`); la de un año,
// dentro de otra, no.
const DentroDePlegable = createContext(false)

export function Plegable({ abierta, children }) {
  const caja = useContext(MarcoDeSeccion)
  // PRUEBA: en el mueble, lo de debajo tapa el contenido en vez de fundirlo
  // (ver ui/Desplegable y .mueble-entero > section en index.css).
  const tapado = usarEstante() === 'mueble' && !caja
  const anidada = useContext(DentroDePlegable)
  const extra = caja && !anidada ? caja.extra : 0
  const onTelon = useMemo(() => (caja
    ? t => caja.marco.current?.telon({ ...t, delta: t.delta + extra }) || []
    : null), [caja, extra])
  // Lo de debajo sube lo que mide el contenido más la franja (si la hay): se
  // le dice al telón para que no tenga que medirlo (ver ui/telon.js).
  return (
    <Desplegable abierto={!!abierta} onTelon={onTelon} extraAlPlegar={extra} tapado={tapado}>
      <DentroDePlegable.Provider value={true}>{children}</DentroDePlegable.Provider>
    </Desplegable>
  )
}

// ─── Secciones ─────────────────────────────────────────────────────────────
export function BotonPlegarAnos({ todosPlegados, onAlternar }) {
  return (
    <motion.button
      onClick={onAlternar}
      data-pulsa="0.9"
      aria-label={todosPlegados ? 'Desplegar todos los años' : 'Plegar todos los años'}
      title={todosPlegados ? 'Desplegar todos los años' : 'Plegar todos los años'}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-mute transition-colors active:bg-surface-2"
    >
      <IconPlegarTodo expandir={todosPlegados} className="h-[18px] w-[18px]" />
    </motion.button>
  )
}

const SeccionPlegable = memo(function SeccionPlegable({ variante, desde = 'top-14', label, entries, vista, plegada, onAlternar, onAbrir, fueraId = null, generosDeAutor = null, estado = null }) {
  if (entries.length === 0) return null
  return (
    <CajaSeccion variante={variante} estado={estado}>
      <TituloSeccion variante={variante} desde={desde} label={label} cuenta={entries.length} plegada={plegada} onAlternar={onAlternar} estado={estado} />
      <Plegable abierta={!plegada}>
        <div className="pt-3" data-hueco-libros>
          <Coleccion seccion={estado} entries={entries} vista={vista} onAbrir={onAbrir} fueraId={fueraId} generosDeAutor={generosDeAutor} />
        </div>
      </Plegable>
    </CajaSeccion>
  )
})

// «Leyendo»: con las tarjetas grandes de siempre o, si así se ha elegido en
// Ajustes, con la misma vista que el resto de la estantería y su progreso
// encima de cada libro. Lo usan tu estantería y la de otra persona.
export function usarLeyendoComoLaVista() {
  return usarPreferencia('leyendoComoLaVista', false)
}

export function LibrosLeyendo({ entries, vista, onAbrir, fueraId = null, generosDeAutor = null }) {
  const [comoLaVista] = usarLeyendoComoLaVista()
  if (comoLaVista) {
    return (
      <div className="mt-3" data-hueco-libros>
        <Coleccion seccion="reading" entries={entries} vista={vista} onAbrir={onAbrir} fueraId={fueraId} generosDeAutor={generosDeAutor} conProgreso />
      </div>
    )
  }
  return (
    <div className="mt-3 space-y-2">
      {entries.map(e => (
        <TarjetaLeyendo key={e.id} entry={e} onAbrir={onAbrir} fuera={e.id === fueraId} />
      ))}
    </div>
  )
}

export const Coleccion = memo(function Coleccion({ entries, vista, onAbrir, fueraId = null, generosDeAutor = null, conProgreso = false, seccion = null }) {
  // Páginas o porcentaje: la misma preferencia que las tarjetas de «Leyendo».
  // Solo llega a los libros cuando se pinta su progreso; al resto se les pasa
  // null, que no cambia, para que no se repinten por esto.
  const [porcentaje, setPorcentaje] = usarPreferencia('progresoEnPorcentaje', false)
  const progreso = useMemo(
    () => (conProgreso ? { porcentaje, alternar: () => setPorcentaje(!porcentaje) } : null),
    [conProgreso, porcentaje, setPorcentaje],
  )

  // Vista de estantería: los libros de canto. Es una vista aparte y aislada —
  // si no acaba de convencer se quita ella sola, sin tocar las otras dos.
  const estante = usarEstante()
  if (vista === 'lomos') return <Lomos entries={entries} onAbrir={onAbrir} fueraId={fueraId} generosDeAutor={generosDeAutor} progreso={progreso} seccion={seccion} />

  // PRUEBA, estilo «Biblioteca»: la cuadrícula es un expositor con las
  // portadas de frente y la lista, un fichero de biblioteca (expositor.jsx).
  if (estante === 'mueble') {
    return vista === 'list'
      ? <Fichero entries={entries} onAbrir={onAbrir} fueraId={fueraId} progreso={progreso} />
      : <Expositor entries={entries} onAbrir={onAbrir} fueraId={fueraId} progreso={progreso} />
  }

  if (vista === 'list') {
    return (
      <div className="divide-y divide-[color:var(--color-line)]">
        {entries.map(e => <FilaLibro key={e.id} entry={e} onAbrir={onAbrir} fuera={e.id === fueraId} progreso={progreso} />)}
      </div>
    )
  }
  // Columnas por ancho disponible en vez de por breakpoints fijos: el número
  // sale solo y las portadas se reparten lo que hay, sin recortarse — la
  // proporción 2/3 la sigue fijando Cover, aquí solo cambia cuánto miden.
  //
  // El mínimo es 68px y no un número redondo cualquiera: sale de medir los
  // anchos reales. Con 76px un iPhone SE (375) solo admitía TRES columnas y
  // las portadas se estiraban a 104px — enormes justo en la pantalla más
  // pequeña — mientras que un Pro Max sacaba cuatro de 89px. Con 68 salen
  // cuatro en el SE (75px), cuatro en un 14 (79px) y cinco en los Plus y Pro
  // Max (68px): todas las pantallas quedan entre 68 y 79px, que es lo que hace
  // que la app se vea igual en cualquier móvil en vez de depender de si el
  // ancho llega justo al siguiente salto de columna.
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(var(--portada-min),1fr))] gap-3">
      {entries.map(e => <PortadaLibro key={e.id} entry={e} onAbrir={onAbrir} fuera={e.id === fueraId} progreso={progreso} />)}
    </div>
  )
})

// El botón es HTML normal y el "hundido" al tocar es una transición CSS, no
// whileTap: con 300 libros en pantalla, 300 componentes de motion cuestan
// medido 100 ms de bloqueo por cada tecla escrita en el buscador y ~280 ms del
// cambio de vista.
// `fuera`: este libro está ahora mismo abierto (o volando hacia la ficha), así
// que su sitio se queda vacío. Se deja el hueco, no se quita de la lista: lo
// que se ha sacado de la balda es ESTE libro, y al cerrarlo vuelve al mismo
// sitio. Si desapareciera del todo, los demás se moverían para taparlo.
const PortadaLibro = memo(function PortadaLibro({ entry, onAbrir, fuera = false, progreso = null }) {
  return (
    /* Sin título debajo: la portada ya dice qué libro es, y quien quiera
       comprobarlo entra en la ficha. De paso, todas las celdas miden
       exactamente lo mismo — la portada — así que ninguna fila puede
       descuadrarse. El título va en aria-label, que si no el botón se queda
       sin nombre para un lector de pantalla. */
    <button
      onClick={() => onAbrir(entry)}
      aria-label={entry.book.title}
      className={`transition-transform duration-150 active:scale-[0.96] ${fuera ? 'invisible' : ''}`}
    >
      <div className="relative">
        {/* `priority`: sin ella cada portada es un <img loading="lazy">, que el
            navegador no empieza a pedir hasta que está cerca del viewport —
            aunque ya esté cacheada en local, sigue habiendo que disparar el
            fetch-desde-caché y decodificarla, y en un scroll rápido eso se ve
            llegar. Con una biblioteca personal (cientos de libros, no miles) y
            la portada ya en /uploads local, pedirlas todas de una vez al abrir
            la vista es barato, y así el scroll nunca las pilla a medias. */}
        <Cover url={entry.book.cover_url} title={entry.book.title} priority />
        {progreso ? (
          // Leyendo: por dónde va, sobre la propia portada. La pastilla ocupa
          // la esquina de la nota (un libro a medias aún no la tiene).
          <>
            <BarraSobrePortada entry={entry} />
            <PastillaProgreso entry={entry} porcentaje={progreso.porcentaje} onAlternar={progreso.alternar} className="absolute right-1 top-1" />
          </>
        ) : <NotaBadge rating={entry.rating} />}
      </div>
    </button>
  )
})

const FilaLibro = memo(function FilaLibro({ entry, onAbrir, fuera = false, progreso = null }) {
  // Las fechas de lectura, cuando las hay: en la lista hay sitio para ellas y
  // es lo que se viene a mirar cuando se pasa a esta vista. Van en su propia
  // línea y no pegadas al autor, para que un autor largo no se las coma al
  // truncar. Mismo texto que en la ficha y en las tarjetas de "Leyendo"
  // ("inicio – fin", o solo la que haya), así que no hay dos formas
  // distintas de escribir lo mismo por la app.
  const fechas = readingDatesLabel(entry)
  return (
    <button
      onClick={() => onAbrir(entry)}
      className={`flex w-full items-center gap-3 py-2.5 text-left transition-transform duration-150 active:scale-[0.99] ${fuera ? 'invisible' : ''}`}
    >
      <div className="w-10 shrink-0">
        <Cover url={entry.book.cover_url} priority />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] leading-tight">{entry.book.title}</p>
        <p className="mt-0.5 truncate text-xs text-ink-mute">{entry.book.author || 'Sin autor'}</p>
        {progreso
          // Leyendo: la barra en lugar de las fechas.
          ? <ProgressBar entry={entry} className="mt-1.5 max-w-[220px]" />
          : fechas && <p className="mt-0.5 truncate text-[10px] leading-tight text-ink-mute/80">{fechas}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <IconosFormato formato={entry.reading_format} />
        {progreso && <PastillaProgreso entry={entry} porcentaje={progreso.porcentaje} onAlternar={progreso.alternar} />}
        {/* La puntuación en estrellas, con las medias de verdad (el relleno se
            recorta al porcentaje, no se redondea al entero). Aquí sí caben y se
            leen; en la cuadrícula sigue siendo un número porque sobre una
            portada de 68px cinco estrellas no se distinguen.
            Sin punto de estado: cada sección de la lista es de un solo estado y
            su título ya lo dice. */}
        {entry.rating > 0 && <StarRating rating={entry.rating} size={11} />}
      </div>
    </button>
  )
})

// Dónde se lee este libro, solo si se ha dicho algo: el icono de más no dice
// nada nuevo, así que un libro sin formato elegido no lleva ninguno.
function IconosFormato({ formato }) {
  if (!formato) return null
  return (
    <span className="flex items-center gap-1 text-ink-mute" title={FORMATO_LABEL[formato]}>
      {(formato === 'fisico' || formato === 'ambos') && <IconLibroFisico className="h-3 w-3" />}
      {(formato === 'ereader' || formato === 'ambos') && <IconEreader className="h-3 w-3" />}
    </span>
  )
}

// Lo que se está leyendo va aparte y más grande: es lo que se viene a mirar.
// Se exporta porque la estantería de otra persona la usa igual: lo que alguien
// está leyendo se enseña siempre así, con su progreso y sus fechas, mande la
// vista que mande. Es la única sección que no contesta "qué libros tiene" sino
// "por dónde va", y ese dato no cabe en un lomo ni bajo una miniatura.
export const TarjetaLeyendo = memo(function TarjetaLeyendo({ entry, onAbrir, fuera = false }) {
  const fechas = readingDatesLabel(entry)
  // La tarjeta se tiñe del color de su propia portada. Es el mismo color que
  // usan los lomos, leído de la imagen, así que no hay nada nuevo que
  // calcular: un libro que estás leyendo se siente como ESE libro y no como
  // una ficha más. Y es lo único de la estantería que trae color propio, que
  // es justo lo que la hacía monótona.
  //
  // Llega después (hay que descargar la portada y mirarla), así que la tarjeta
  // nace neutra y se tiñe con una transición en vez de dar un salto de color.
  // Si la portada es de fuera y el navegador no deja leerla, se queda neutra:
  // esto es un adorno, no puede romper nada.
  // Páginas o porcentaje, a gusto de quien mira: un toque en la propia
  // etiqueta cambia de una a otra. Va con la cuenta, como la vista, porque es
  // la misma clase de gusto ("cómo prefiero mirar esto") y no tiene sentido
  // que el móvil y el ordenador respondan distinto. Al ser una sola
  // preferencia, cambian todas las tarjetas a la vez: si tocas una y solo se
  // enterase esa, la lista quedaría mezclada sin que se entienda por qué.
  const [porcentaje, setPorcentaje] = usarPreferencia('progresoEnPorcentaje', false)
  return (
    <button
      onClick={() => onAbrir(entry)}
      className={`relative isolate flex w-full items-stretch gap-3 rounded-xl2 border border-line bg-surface p-3 text-left transition-transform duration-300 active:scale-[0.985] ${fuera ? 'invisible' : ''}`}
    >
      <TinteDePortada url={entry.book.cover_url} />
      <div className="w-14 shrink-0">
        <Cover url={entry.book.cover_url} priority />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="min-w-0">
          <p className="truncate font-display text-base font-semibold leading-tight">{entry.book.title}</p>
          <p className="mt-0.5 truncate text-xs text-ink-mute">{entry.book.author || 'Sin autor'}</p>
        </div>
        <div className="mt-2">
          <ProgressBar entry={entry} />
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-ink-mute">
            <span className="flex min-w-0 items-center gap-1">
              <IconosFormato formato={entry.reading_format} />
              <span className="truncate">{fechas}</span>
            </span>
            {/* Un <span> y no un <button>: esto vive DENTRO del botón que abre
                el libro, y un botón dentro de otro no es HTML válido. El
                stopPropagation es lo que evita que el toque llegue a la
                tarjeta y abra la ficha. El margen negativo con relleno agranda
                la zona que responde al dedo sin mover nada de sitio. */}
            {/* Las dos formas están SIEMPRE puestas, una encima de otra en la
                misma celda, y lo único que cambia es cuál se ve. Así el hueco
                mide siempre lo que mide la más ancha ("120 / 300 pág.") y no
                se mueve nada al cambiar: ni la etiqueta, ni las fechas de al
                lado. Con AnimatePresence la que se iba salía del flujo y la
                que llegaba se colocaba en otro sitio, y el cambio se veía como
                un texto escapándose por la derecha. */}
            <span
              className="-m-2 grid shrink-0 cursor-pointer justify-items-end p-2 tabular-nums"
              onClick={e => { e.stopPropagation(); setPorcentaje(!porcentaje) }}
              title={porcentaje ? 'Ver las páginas' : 'Ver el porcentaje'}
            >
              {[false, true].map(esPorcentaje => (
                <motion.span
                  key={String(esPorcentaje)}
                  className="[grid-area:1/1] text-right"
                  initial={false}
                  animate={{
                    opacity: porcentaje === esPorcentaje ? 1 : 0,
                    transform: tf({ y: porcentaje === esPorcentaje ? 0 : (esPorcentaje ? 4 : -4) }),
                  }}
                  transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
                  aria-hidden={porcentaje !== esPorcentaje}
                >
                  <PagesLabel entry={entry} modo={esPorcentaje ? 'porcentaje' : 'paginas'} />
                </motion.span>
              ))}
            </span>
          </div>
        </div>
      </div>
    </button>
  )
})
