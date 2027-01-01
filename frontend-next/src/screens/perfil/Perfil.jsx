import { loMismo, recordado, recordar } from '../../platform/memoria'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../../platform/api'
import { useAuth } from '../../platform/auth'
import { EMPTY_FILTERS, agruparEstanteria, copiarAMiEstanteria, generosDeAutores, opcionesDeFiltro } from '../luniteca/shelf'
import { Aviso, CabeceraLeyendo, Listados, ListadosCargando, Mandos, SeccionesDeEstanteria, usarCambioDeVista } from '../luniteca/estanteria'
import { usarCantos } from '../../platform/diseno'
import { CabeceraCantos } from '../cantos/Tira'
import BookDetail from '../luniteca/BookDetail'
import HojaFiltros from '../luniteca/HojaFiltros'
import { useHoja } from '../luniteca/HojaInferior'
import { useCapa } from '../../platform/capas'
import { usarVuelo } from '../luniteca/usarVuelo'
import { anoDe, esp, leidosDe, resumen } from '../numeros/calculos'
import { IconArrowLeft, IconChevron } from '../../ui/icons'
import Top5 from '../top5/Top5'
import { usarMiTop } from '../top5/datos'
import Avatar from '../../ui/Avatar'

// La estantería de otra persona, con sus números. Se llega desde Actividad, y
// es una pantalla propia (no un modal ni una hoja) para que el gesto de volver
// funcione y el enlace se pueda compartir.
//
// De consulta: aquí no se edita nada de nadie. Las notas privadas ni siquiera
// llegan, el backend las quita de las entradas que no son tuyas
// (`_shelf_entry_out`, hide_notes), así que esto no depende de esconderlas en
// la pantalla.
//
// Con ?libro=ID abre directamente el registro de ese libro: es lo que usa la
// actividad para llevarte a "lo que Lucía tiene de este libro".

// De otra persona interesa antes lo que ha leído que lo que tiene pendiente.
const ORDEN = ['read', 'want', 'dropped']

export default function Perfil() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { player } = useAuth()
  const [params, setParams] = useSearchParams()
  // Lo que ya se sepa de esta persona (de Comunidad o de otra visita), para que
  // la pantalla llegue completa; por detrás se pide lo de ahora.
  const antes = recordado(`quien:${id}`)
  const [quien, setQuien] = useState(antes?.quien ?? null)
  const [shelf, setShelf] = useState(antes?.shelf ?? null)
  const [numeros, setNumeros] = useState(antes?.numeros ?? null)
  const [error, setError] = useState(null)
  // La misma vista que tengas puesta en la tuya: es tu forma de mirar una
  // estantería, no algo de cada estantería. Y cambiarla aquí te la cambia
  // también en la tuya, por lo mismo.
  const { vista, vistaPedida, cambiarVista } = usarCambioDeVista()
  // Filtrar y ordenar aquí es cosa del momento: vive en la pantalla y se
  // deshace al salir, que lo que se busca en la estantería de otra persona no
  // tiene por qué seguir puesto cuando vuelvas a la tuya.
  const [sort, setSort] = useState({ field: '', dir: 'asc' })
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [query, setQuery] = useState('')
  const hojaFiltros = useHoja()
  // Igual que en la propia: el género que manda es el del autor, mirando toda
  // su estantería, para que sus libros compartan letra.
  const generosDeAutor = useMemo(() => generosDeAutores(shelf || []), [shelf])
  const ficha = useCapa(null)
  const abierto = ficha.abierta
  // Igual que en la Luniteca: la ficha se queda montada con el último libro.
  const ultimaFicha = useRef(null)
  if (abierto) ultimaFicha.current = abierto
  const enFicha = abierto || ultimaFicha.current
  // El libro sale de la balda también aquí: con la vista de lomos puesta, que
  // en la estantería de otro se abrieran de golpe cantaba.
  const { vuelo, abrirLibro, abrirSinVuelo, abrirEncima, cerrarFicha, paso } = usarVuelo(ficha, shelf)

  const idQuien = Number(id)
  const soyYo = player?.id === idQuien
  const [miTop, ponerTop] = usarMiTop()

  useEffect(() => {
    let vigente = true
    Promise.all([
      api('/players'),
      api(`/shelf/personal?player_id=${idQuien}`),
      api('/shelf/rankings').catch(() => []),
    ])
      .then(([jugadores, entradas, rankings]) => {
        if (!vigente) return
        const ahora = {
          quien: jugadores.find(j => j.id === idQuien) || null,
          shelf: entradas,
          numeros: rankings.find(r => r.player?.id === idQuien) || null,
        }
        recordar(`quien:${idQuien}`, ahora)
        setQuien(ahora.quien)
        setShelf(previa => (loMismo(previa, entradas) ? previa : entradas))
        setNumeros(ahora.numeros)
      })
      .catch(e => { if (vigente) setError(e.message) })
    return () => { vigente = false }
  }, [idQuien])

  // ?libro=ID abre su registro de ese libro. Y lo abre CUANTO ANTES, sin
  // esperar a que llegue su estantería entera: se pide solo esa lectura
  // (/books/{id}/lecturas, una respuesta pequeña) y la ficha aparece con ella
  // mientras la estantería se carga por detrás. Viniendo de la actividad, lo
  // que se ha tocado es un libro concreto: esperar en blanco a que cargue una
  // estantería de trescientos para luego saltar a la ficha se siente como un
  // atropello.
  //
  // Se abre una sola vez, y por eso el ref: abrir la ficha mete una entrada en
  // el historial, así que al cerrarla se vuelve a la URL que traía el parámetro
  // y se reabría sola. Quitar el parámetro no basta: eso reemplaza la entrada
  // de ahora, no aquella a la que se vuelve.
  const libroPedido = params.get('libro')
  const yaAbierto = useRef(false)
  useEffect(() => {
    if (!libroPedido || yaAbierto.current) return
    yaAbierto.current = true
    // La respuesta no se descarta al desmontar, a diferencia de las demás
    // cargas: en desarrollo React monta el efecto dos veces y el ref hace que
    // solo pida una, así que cancelar esa única petición dejaba la ficha sin
    // abrir. Abrirla después de un desmontaje de mentira es lo correcto aquí.
    api(`/books/${libroPedido}/lecturas`)
      .then(lecturas => {
        const suya = lecturas.find(l => l.player_id === idQuien)
        if (suya) abrirSinVuelo(suya)
      })
      .catch(() => {})
    setParams(p => { const q = new URLSearchParams(p); q.delete('libro'); return q }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libroPedido, idQuien])

  const cantos = usarCantos()
  const buscado = useDeferredValue(query.trim())
  const grupos = useMemo(
    () => (shelf ? agruparEstanteria(shelf, { filters, query: buscado, sort }) : null),
    [shelf, filters, buscado, sort],
  )
  // Los géneros, carpetas y autores que se ofrecen son los de SU estantería:
  // filtrar por algo que no tiene no lleva a ninguna parte.
  const opciones = useMemo(() => opcionesDeFiltro(shelf), [shelf])
  const filtrosActivos = Object.keys(EMPTY_FILTERS).some(k => filters[k] !== EMPTY_FILTERS[k])



  if (error) {
    return <div className="pt-[calc(env(safe-area-inset-top,0px)+24px)]"><p className="rounded-xl2 bg-surface px-4 py-3 text-sm text-danger">{error}</p></div>
  }

  const leyendo = (shelf || []).filter(e => e.status === 'reading' || e.status === 'rereading')
  const conColor = leyendo.length > 0 && !cantos
  const arriba = (
    <>
      {/* Volver a donde se venía: instalada como app no hay barra del navegador,
          así que la pantalla trae su propia salida. */}
      <header className={`flex items-center gap-3 pb-3 pt-[calc(env(safe-area-inset-top,0px)+var(--aire-techo,0px)+12px)] nav:pt-6 ${conColor ? 'text-white' : ''}`}>
        <button onClick={() => navegar(-1)} aria-label="Volver" data-pulsa="0.9" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${conColor ? 'bg-black/30' : 'bg-surface'}`}>
          <IconArrowLeft className="h-5 w-5" />
        </button>
        <Avatar jugador={quien} size={44} className={conColor ? '!border-transparent' : ''} />
        <div className="min-w-0">
          <h2 className="techo-titulo truncate font-display text-[1.625rem] font-bold leading-tight tracking-[-0.02em]">{soyYo ? 'Tu estantería' : quien?.name || '\u00a0'}</h2>
          <p className={`truncate text-sm ${conColor ? 'text-white/80' : 'text-ink-dim'}`}>
            {numeros
              ? <>{numeros.books_read} {numeros.books_read === 1 ? 'libro leído' : 'libros leídos'} · {numeros.pages_read.toLocaleString('es-ES')} páginas</>
              : 'Su estantería'}
          </p>
        </div>
      </header>
    </>
  )

  return (
    <div className="pb-6">
      {cantos ? <CabeceraCantos entries={leyendo} onAbrir={abrirLibro}>{arriba}</CabeceraCantos>
        : conColor ? <CabeceraLeyendo entries={leyendo} onAbrir={abrirLibro}>{arriba}</CabeceraLeyendo> : arriba}

      <Top5
        idQuien={idQuien} top={soyYo ? miTop : quien?.customization?.next?.top5} shelf={shelf}
        tuyo={soyYo} onCambiar={ponerTop} onVerLibro={abrirEncima} tapado={!!abierto}
      />

      <SusNumeros shelf={shelf} idQuien={idQuien} soyYo={soyYo} />

      {/* Las MISMAS herramientas que en tu estantería. */}
      <Mandos
        vista={vistaPedida} onVista={cambiarVista}
        query={query} onQuery={setQuery}
        onAbrirHoja={hojaFiltros.abrir}
        filtrado={filtrosActivos || !!sort.field}
        etiqueta="Buscar en su estantería"
      />

      <Listados clave={JSON.stringify([vista, buscado, sort, filters])} dura={buscado ? 300 : 480}>
        {shelf === null && <ListadosCargando />}
        {shelf?.length === 0 && <Aviso titulo="Todavía no tiene libros" texto={`${quien?.name || 'Esta persona'} no ha añadido ninguno.`} />}
        {grupos?.ningunoVisible && <Aviso titulo="Ningún libro suyo coincide" texto={buscado ? 'Prueba con otra palabra.' : 'Prueba a quitar algún filtro.'} />}
        {grupos && (
          <SeccionesDeEstanteria
            grupos={grupos} orden={ORDEN} vista={vista}
            buscando={!!buscado} conFiltros={filtrosActivos}
            onAbrir={abrirLibro} generosDeAutor={generosDeAutor}
          />
        )}
      </Listados>

      <HojaFiltros
        abierta={hojaFiltros.abierta}
        onCerrar={hojaFiltros.cerrar}
        sort={sort}
        onSort={setSort}
        filters={filters}
        onFilters={setFilters}
        opciones={opciones}
        visibles={grupos?.visible?.length || 0}
      />

      {enFicha && (
        <BookDetail
            entry={enFicha}
            abierta={!!abierto}
            carpetas={[]}
            generos={[]}
            onCerrar={cerrarFicha}
            vuelo={vuelo}
            paso={paso}
            soloLectura
            deQuien={quien}
            // Sin sacarte de su estantería: el botón dice ahí mismo si se ha
            // añadido o si ya lo tenías (ver BotonGuardarlo en BookDetail).
            onGuardarEnMiEstanteria={() => copiarAMiEstanteria(enFicha.book)}
        />
      )}

    </div>
  )
}

// Su último año en una línea; al tocarla, todos sus números.
function SusNumeros({ shelf, idQuien, soyYo }) {
  const leidos = useMemo(() => leidosDe(shelf || []), [shelf])
  if (!leidos.length) return null
  const ano = Math.max(0, ...leidos.map(e => anoDe(e.finished_at) || 0))
  const { libros, paginas, media } = resumen(ano ? leidos.filter(e => anoDe(e.finished_at) === ano) : leidos)
  return (
    <Link to={soyYo ? '/numeros' : `/quien/${idQuien}/numeros`} data-pulsa="0.98" className="sus-numeros">
      <span>
        <b>{soyYo ? 'Tus números' : 'Sus números'}</b>
        {libros} {libros === 1 ? 'libro' : 'libros'}{ano ? ` en ${ano}` : ''}{paginas > 0 && ` · ${esp(paginas)} páginas`}{media && ` · ${media} de media`}
      </span>
      <IconChevron className="h-4 w-4 shrink-0 -rotate-90 text-ink-mute" />
    </Link>
  )
}
