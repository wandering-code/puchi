import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { trasArranque } from '../../platform/arranque'
import { useSearchParams } from 'react-router-dom'
import { EMPTY_FILTERS, agruparEstanteria, generosDeAutores, opcionesDeFiltro } from './shelf'
import HojaFiltros from './HojaFiltros'
import { precargarColores } from './colorPortada'
import { precargarProporciones } from './proporcionLomo'
import { FichaMia, usarMiEstanteria } from './miEstanteria'
import { usarOrdenDeSecciones } from './secciones'
import { Aviso, CabeceraLeyendo, Listados, ListadosCargando, Mandos, SeccionesDeEstanteria, usarCambioDeVista } from './estanteria'
import Top5 from '../top5/Top5'
import { usarMiTop } from '../top5/datos'
import { useAuth } from '../../platform/auth'
import Techo from '../Techo'
import { usarCantos } from '../../platform/diseno'
import { CabeceraCantos } from '../cantos/Tira'
import { useHoja } from './HojaInferior'
import { usarLibrosConAudio } from '../kokito/escuchar/librosConAudio'

export default function Luniteca() {
  const mia = usarMiEstanteria()
  const { player } = useAuth()
  const [top, ponerTop] = usarMiTop()
  const { shelf, error, huboEspera, abrirLibro, abrirSinVuelo } = mia

  // La vista es de la cuenta, no del navegador: si eliges lomos, los ves aquí
  // y en la estantería de cualquiera, entres desde donde entres.
  const { vista, vistaPedida, cambiarVista } = usarCambioDeVista()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState({ field: '', dir: 'asc' })
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const hojaFiltros = useHoja()
  const [secciones, cambiarSecciones] = usarOrdenDeSecciones()
  // ?libro=ID abre esa ficha al entrar: es como la actividad te trae a "tu
  // registro" de un libro.
  const [params, setParams] = useSearchParams()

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
  const cantos = usarCantos()
  const conCabecera = !secciones.ocultas.includes('reading')
  // Sobre la estantería entera: la cabecera no cambia al buscar ni al filtrar.
  const leyendo = useMemo(() => (shelf || []).filter(e => e.status === 'reading' || e.status === 'rereading'), [shelf])
  const orden = useMemo(() => secciones.visibles.filter(id => id !== 'reading'), [secciones])
  // Subir o bajar una sección, desde la hoja de filtros: se cambia por la que
  // tiene al lado a la vista.
  const moverSeccion = (id, d) => {
    const otra = orden[orden.indexOf(id) + d]
    if (!otra) return
    const cambio = { [id]: otra, [otra]: id }
    cambiarSecciones({ orden: secciones.orden.map(x => cambio[x] || x) })
  }

  // El tuyo no ocupa sitio en tu propia estantería: un botón, arriba.
  const boton = <Top5 comoBoton idQuien={player.id} top={top} shelf={shelf} tuyo onCambiar={ponerTop} onVerLibro={mia.abrirEncima} tapado={!!mia.abierto} />
  return (
    <div className="pb-6">
      {cantos ? (
        <CabeceraCantos entries={conCabecera ? leyendo : []} onAbrir={abrirLibro} vacia={conCabecera && !cargando && 'No tienes ningún libro empezado.'}>
          <Techo extra={boton} titulo="Luniteca" cifra={shelf?.length ?? '\u00a0'} dice={shelf?.length === 1 ? 'libro' : 'libros'} />
        </CabeceraCantos>
      ) : conCabecera && !cargando
        ? <CabeceraLeyendo entries={leyendo} onAbrir={abrirLibro}><Techo extra={boton} sobreColor titulo="Luniteca" /></CabeceraLeyendo>
        : <Techo extra={boton} titulo="Luniteca" />}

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
            buscando={!!buscado} conFiltros={grupos.filtrosActivos} guarda=""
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
        secciones={orden} onMoverSeccion={moverSeccion}
        conAudio={conAudio && shelf ? shelf.filter(e => conAudio.has(e.book?.id)).length : null}
      />

      <FichaMia mia={mia} opciones={opciones} />
    </div>
  )
}
