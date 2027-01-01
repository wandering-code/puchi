import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { loMismo, recordado, recordar } from '../../platform/memoria'
import { esperarA } from '../../platform/arranque'
import { AnimatePresence } from 'motion/react'
import { api } from '../../platform/api'
import { esAdmin as esElAdmin, useAuth } from '../../platform/auth'
import { useLiveUpdates } from '../../platform/live'
import { useCapa } from '../../platform/capas'
import { EMPTY_FILTERS, generosDeAutores, opcionesDeFiltro } from '../luniteca/shelf'
import { Aviso, Leidos, Listados, ListadosCargando, Mandos, Plegado, Seccion, usarCambioDeVista } from '../luniteca/estanteria'
import { precargarColores } from '../luniteca/colorPortada'
import { usarVuelo } from '../luniteca/usarVuelo'
import HojaFiltros from '../luniteca/HojaFiltros'
import AnadirLibro from '../luniteca/AnadirLibro'
import { useHoja } from '../luniteca/HojaInferior'
import { IconPlus } from '../../ui/icons'
import { agruparClub, comoEntrada } from './clubShelf'
import LecturaActual from './LecturaActual'
import ClubBookDetail from './ClubBookDetail'
import Techo from '../Techo'

// La estantería del club de lectura.
//
// La idea, y lo que hace que esto sean 250 líneas y no otra app entera: **el
// club es una estantería más**. Se ve y se maneja exactamente igual que la
// tuya o la de cualquiera —las mismas tres vistas, la misma barra de
// herramientas, el mismo vuelo del libro al abrirlo, la misma ficha— solo que
// los libros no son de nadie y su estado lo lleva el club: propuesto, lectura
// actual, leído. La traducción entre un estado del club y uno de estantería
// vive en clubShelf.js.
//
// Solo entran los miembros del club. El backend ya lo impone
// (`require_club_member` devuelve 403), esto es para que quien no lo sea vea
// una explicación en vez de un error.

export default function Club() {
  const { player } = useAuth()
  const admin = esElAdmin(player)

  // Como en la Luniteca: con lo de la última vez en esta sesión, si la hubo
  // (platform/memoria), y refrescado por detrás. null = cargando.
  const [entradas, setEntradas] = useState(() => recordado('club') ?? null)
  const huboEspera = useRef(entradas === null)
  const [error, setError] = useState(null)
  // Quién está leyendo lo que toca y por dónde va. Se pide con lo demás para que
  // la cabecera salga de una vez, con todas las caras.
  const [lecturas, setLecturas] = useState(() => recordado('club:lecturas') ?? null)
  useEffect(() => { if (entradas && !error) recordar('club', entradas, { enDisco: true }) }, [entradas, error])

  // La misma forma de mirar que tengas puesta en tu estantería: es tuya, no de
  // cada estantería (ver platform/preferencias).
  const { vista, vistaPedida, cambiarVista } = usarCambioDeVista()
  // Filtrar, ordenar y buscar aquí es cosa del momento: vive en la pantalla y
  // se deshace al salir, igual que en la estantería de otra persona.
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState({ field: '', dir: 'asc' })
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const hojaFiltros = useHoja()
  const hojaProponer = useHoja()
  const ficha = useCapa(null)
  const abierto = ficha.abierta
  // Igual que en la Luniteca: la ficha se queda montada con el último libro,
  // para no volver a levantarla en la siguiente apertura.
  const ultimaFicha = useRef(null)
  if (abierto) ultimaFicha.current = abierto
  const enFicha = abierto || ultimaFicha.current
  const { vuelo, abrirLibro, cerrarFicha } = usarVuelo(ficha)

  const cargar = useCallback(async () => {
    try {
      const datos = await api('/shelf/club')
      const lista = (Array.isArray(datos) ? datos : []).map(comoEntrada)
      const toca = lista.find(x => x.status === 'reading')
      const suyas = toca
        ? (await api(`/books/${toca.book.id}/lecturas`).catch(() => null))
          ?.filter(l => l.player?.club_member && ['reading', 'rereading', 'read'].includes(l.status))
        : []
      if (suyas) {
        recordar('club:lecturas', suyas, { enDisco: true })
        setLecturas(previas => (loMismo(previas, suyas) ? previas : suyas))
      }
      setEntradas(previas => (loMismo(previas, lista) ? previas : lista))
      // Si la ficha abierta ha cambiado (o la ha borrado el admin desde otro
      // sitio), se resincroniza o se cierra sola.
      ficha.reemplazar(prev => prev ? (lista.find(x => x.id === prev.id) || null) : prev)
      setError(null)
    } catch (err) {
      setEntradas(previas => previas || [])
      setError(err.message || 'No se ha podido cargar la estantería del club')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Hasta qué página se lee: se ve al momento y, si no llega a guardarse, vuelve
  // a lo que hubiera.
  const ponerObjetivo = useCallback(async (id, pagina) => {
    const con = e => (e?.club.id === id ? { ...e, club: { ...e.club, next_page: pagina } } : e)
    setEntradas(previas => previas && previas.map(con))
    ficha.reemplazar(con)
    try {
      await api(`/shelf/club/${id}`, { method: 'PATCH', body: { next_page: pagina } })
    } catch (err) {
      cargar()
      throw err
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cargar])

  useEffect(() => { esperarA(cargar(), recordado('club') ? 700 : undefined) }, [cargar])

  // Todo lo que cambia lo que se ve en esta lista: un libro propuesto o
  // activado ('club'), sus datos ('books'), una puntuación nueva —que mueve la
  // media que sale sobre la portada— y una sesión, que mueve su cuenta.
  useLiveUpdates(['club', 'books', 'votes', 'sessions', 'shelf'], cargar)

  const buscado = useDeferredValue(query.trim())
  const grupos = useMemo(
    () => agruparClub(entradas, { filters, query: buscado, sort }),
    [entradas, filters, buscado, sort],
  )
  const opciones = useMemo(() => opcionesDeFiltro(entradas), [entradas])
  const generosDeAutor = useMemo(() => generosDeAutores(entradas || []), [entradas])
  const filtrosActivos = Object.keys(EMPTY_FILTERS).some(k => filters[k] !== EMPTY_FILTERS[k])

  // Los colores de los lomos se van leyendo en cuanto se sabe qué libros hay,
  // aunque la vista sea otra, igual que en la Luniteca.
  useEffect(() => {
    if (!entradas?.length) return
    return precargarColores(entradas.map(e => e.book?.cover_url))
  }, [entradas])

  const propuesto = useCallback(() => { hojaProponer.cerrar(); cargar() }, [cargar, hojaProponer])

  if (!player?.club_member) return <SinAcceso />

  // Mientras carga, la misma pantalla con su cabecera, su barra y la caja de
  // «Lectura actual»: nada se recoloca al llegar los datos (como en la
  // Luniteca).
  const cargando = entradas === null
  const plano = !!buscado || filtrosActivos
  // Sobre todo el club: la cabecera no cambia al buscar ni al filtrar.
  const actual = entradas?.find(e => e.status === 'reading')

  return (
    <div className="pb-6">
      {actual
        ? <LecturaActual entrada={actual} lecturas={lecturas || []} yo={player} esAdmin={admin} onAbrir={abrirLibro} onObjetivo={ponerObjetivo} techo={<Techo sobreColor titulo="Club de lectura" />} />
        : <Techo titulo="Club de lectura" />}

      <Mandos
        vista={vistaPedida} onVista={cambiarVista}
        query={query} onQuery={setQuery}
        onAbrirHoja={hojaFiltros.abrir}
        filtrado={filtrosActivos || !!sort.field}
        etiqueta="Buscar en el club"
      />

      <Listados
        clave={JSON.stringify([vista, buscado, sort, filters])}
        dura={buscado ? 300 : 480}
        className={!cargando && huboEspera.current ? 'entra' : ''}
        style={{ '--entra-desde': 'none', '--entra-dura': '220ms' }}
      >
        {error && <p className="mt-4 text-sm text-danger">{error}</p>}
        {cargando && <ListadosCargando />}
        {!cargando && grupos.vacia && !error && (
          <Aviso titulo="El club está por estrenar" texto="Cualquiera del club puede proponer el primer libro; el admin decide cuál se lee." />
        )}
        {!cargando && grupos.ningunoVisible && (
          <Aviso titulo="Ningún libro coincide" texto="Prueba a quitar algún filtro o a cambiar la búsqueda." />
        )}

        {plano && grupos.actual.length > 0 && <Seccion titulo="Leyendo" estado="reading" entries={grupos.actual} vista={vista} onAbrir={abrirLibro} generosDeAutor={generosDeAutor} />}

        {/* Proponer lo puede hacer cualquiera del club, no solo el admin. */}
        {!cargando && !plano && (
          <button onClick={() => hojaProponer.abrir()} data-pulsa="0.98" className="fila-suelta relative !mt-4 !h-14 text-accent">
            <IconPlus className="h-5 w-5" />
            Proponer un libro
          </button>
        )}

        {grupos.propuestos.length > 0 && (plano
          ? <Seccion titulo="Propuestos" estado="want" entries={grupos.propuestos} vista={vista} onAbrir={abrirLibro} generosDeAutor={generosDeAutor} />
          : <Plegado clave="club-want" titulo="Propuestos" estado="want" cuenta={grupos.propuestos.length} abiertoDeEntrada entries={grupos.propuestos} vista={vista} onAbrir={abrirLibro} generosDeAutor={generosDeAutor} />)}
        {grupos.leidosPorAno.length > 0 && (plano
          ? <Seccion titulo="Leídos" estado="read" entries={grupos.leidosPorAno.flatMap(g => g.items)} vista={vista} conNota onAbrir={abrirLibro} generosDeAutor={generosDeAutor} />
          : <Leidos guarda="club-" anos={grupos.leidosPorAno} vista={vista} onAbrir={abrirLibro} generosDeAutor={generosDeAutor} />)}
      </Listados>

      <AnimatePresence>
        {hojaProponer.abierta && (
          <AnadirLibro destino="club" onCerrar={hojaProponer.cerrar} onAnadido={propuesto} estanteria={entradas ?? []} />
        )}
      </AnimatePresence>

      <HojaFiltros
        abierta={hojaFiltros.abierta}
        onCerrar={hojaFiltros.cerrar}
        sort={sort} onSort={setSort}
        filters={filters} onFilters={setFilters}
        opciones={opciones}
        visibles={grupos.visible.length}
      />

      {enFicha && (
        <ClubBookDetail
          entrada={enFicha}
          abierta={!!abierto}
          esAdmin={admin}
          vuelo={vuelo}
          onCerrar={cerrarFicha}
          onCambiado={cargar}
          onObjetivo={ponerObjetivo}
          onEliminada={() => { cerrarFicha(); cargar() }}
        />
      )}

    </div>
  )
}

// ─── Estados de la pantalla ────────────────────────────────────────────────
// Quien no es del club no debería ni ver la entrada en el menú, pero la URL se
// puede escribir a mano: aquí se explica en vez de enseñar el 403 pelado del
// servidor.
function SinAcceso() {
  return (
    <div>
      <Techo titulo="Club de lectura" />
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-ink-dim">
        Esta parte es solo para quien esté en el club de lectura. Si crees que deberías estar,
        pídeselo al admin: es él quien da el acceso.
      </p>
    </div>
  )
}
