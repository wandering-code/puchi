import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { api } from '../../platform/api'
import { recordado, recordar } from '../../platform/memoria'
import { enfocar } from '../../platform/viewport'
import { Cover } from './piezas'
import PantallaInferior from './PantallaInferior'
import { useHoja } from './HojaInferior'
import AltaManual from './AltaManual'
import AltaPorPasos from './AltaPorPasos'
import EscanerISBN from './EscanerISBN'
import ImportarLibros from './ImportarLibros'
import BookDetail from './BookDetail'
import { textoPlano } from './Relacionados'
import { useDeshacerAlta } from './deshacerAlta'
import { IconArrowLeft, IconCheck, IconCodigo, IconImportar, IconPencil, IconPlus, IconSearch, IconX } from '../../ui/icons'

// Añadir un libro. Se empieza siempre buscando (en lo que ya tiene la gente y
// en Open Library), y desde ahí se va a lo demás: el escáner, apuntarlo a mano
// o traer una lista entera.
//
// `destino` dice dónde va. 'personal' es tu estantería. 'club' es la del club,
// donde un libro no se añade sino que se PROPONE, y de uno en uno: por eso ahí
// no hay ni escáner ni importación.
const TITULOS = { escanear: 'Escanear', importar: 'Traer una lista', completo: 'Todos los datos' }

export default function AnadirLibro({ onCerrar, onAnadido, onImportado, estanteria, destino = 'personal' }) {
  const alClub = destino === 'club'
  const [modo, setModo] = useState('buscar')
  const [consulta, setConsulta] = useState('')
  // Lo que ya se haya escrito en los pasos, al pasar al formulario entero.
  const [borrador, setBorrador] = useState(null)
  const campo = useRef(null)
  const ir = a => setModo(a)
  const salir = () => onCerrar({ desdeHistorial: true })

  // El primer paso pide el teclado, y en el iPhone solo sale si el foco se da
  // dentro del mismo toque: por eso se pinta ya, sin esperar.
  function apuntar() {
    flushSync(() => setModo('pasos'))
    const c = document.getElementById('alta-paso')
    if (c) enfocar(c)
  }

  const cerrar = <button onClick={onCerrar} aria-label="Cerrar" data-pulsa="0.9" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface"><IconX className="h-5 w-5" /></button>

  if (modo === 'pasos') {
    return (
      <PantallaInferior onCerrar={onCerrar} abierta>
        <AltaPorPasos
          titulo={consulta.trim()}
          alClub={alClub}
          onAnadido={onAnadido}
          onHecho={onCerrar}
          onAtras={() => ir('buscar')}
          onCompleto={datos => { setBorrador(datos); ir('completo') }}
          cerrar={cerrar}
        />
      </PantallaInferior>
    )
  }

  return (
    <PantallaInferior
      onCerrar={onCerrar}
      cabecera={
        <div className="mx-auto w-full max-w-xl px-5 pb-3">
          <div className="flex items-center gap-3 py-2">
            {modo !== 'buscar' && (
              <button onClick={() => ir('buscar')} aria-label="Volver a buscar" data-pulsa="0.9" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface"><IconArrowLeft className="h-5 w-5" /></button>
            )}
            <h2 className="min-w-0 flex-1 truncate font-display text-[1.875rem] font-bold leading-tight tracking-[-0.02em]">
              {TITULOS[modo] || (alClub ? 'Proponer un libro' : 'Añadir libro')}
            </h2>
            {cerrar}
          </div>
          {modo === 'buscar' && (
            <div className="mt-2 flex gap-2.5">
              <label className="mandos-campo">
                <IconSearch className="h-[22px] w-[22px] shrink-0" />
                <input
                  ref={campo}
                  value={consulta}
                  onChange={e => setConsulta(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Título, autor o ISBN"
                  aria-label="Buscar un libro para añadirlo"
                  className="h-full w-full min-w-0 bg-transparent text-[17px] text-ink outline-none placeholder:text-ink-mute"
                />
                {consulta && <button type="button" onClick={() => setConsulta('')} aria-label="Borrar" className="mandos-boton"><IconX className="h-5 w-5" /></button>}
              </label>
              {!alClub && (
                <button onClick={() => ir('escanear')} data-pulsa="0.92" aria-label="Escanear el código de barras" className="flex h-[54px] w-[58px] shrink-0 items-center justify-center rounded-xl2 bg-accent text-on-accent">
                  <IconCodigo className="h-6 w-6" />
                </button>
              )}
            </div>
          )}
        </div>
      }
    >
      <div key={modo} className={`mx-auto w-full max-w-xl px-5 pb-kb ${modo === 'buscar' ? '' : 'entra'}`} style={{ '--entra-desde': 'translateX(28px)', '--entra-dura': '280ms' }}>
        {modo === 'buscar' && <Buscador consulta={consulta.trim()} onAnadido={onAnadido} alClub={alClub} estanteria={estanteria} onMano={apuntar} onImportar={() => ir('importar')} onSalir={salir} />}
        {modo === 'escanear' && <EscanerISBN estanteria={estanteria} onImportado={onImportado} />}
        {modo === 'importar' && <ImportarLibros estanteria={estanteria} onImportado={onImportado} />}
        {modo === 'completo' && <AltaManual inicial={borrador} onAnadido={onAnadido} onHecho={onCerrar} alClub={alClub} estanteria={estanteria} />}
      </div>
    </PantallaInferior>
  )
}

// ─── Buscar ────────────────────────────────────────────────────────────────
// Busca solo, mientras se escribe. Lo que hubiera en pantalla se queda hasta
// que llega lo nuevo: sin huecos entre letra y letra.
function usarBusqueda(q) {
  const [estado, setEstado] = useState({ q: '', libros: null, error: null })
  const isbn = /^[\d\s-]{9,17}[\dxX]$/.test(q) ? q.replace(/[\s-]/g, '') : null
  const vale = isbn ? [10, 13].includes(isbn.length) : q.length >= 3
  useEffect(() => {
    if (!vale) return
    let vigente = true
    const reloj = setTimeout(async () => {
      try {
        const libros = isbn
          ? [await api(`/books/isbn/${isbn}`)].filter(Boolean)
          : await api(`/books/search?q=${encodeURIComponent(q)}`)
        if (vigente) setEstado({ q, libros, error: null })
      } catch (err) {
        if (vigente) setEstado({ q, libros: [], error: err?.status === 404 ? null : (err?.message || 'No se ha podido buscar') })
      }
    }, isbn ? 0 : 380)
    return () => { vigente = false; clearTimeout(reloj) }
  }, [q, isbn, vale])
  return { ...estado, vale, buscando: vale && estado.q !== q }
}

function Buscador({ consulta, onAnadido, alClub, estanteria, onMano, onImportar, onSalir }) {
  const { libros, error, vale, buscando } = usarBusqueda(consulta)
  const ficha = usarFicha({ alClub, onAnadido, onSalir })
  if (!consulta || !vale) return <Inicio alClub={alClub} estanteria={estanteria} onAnadido={onAnadido} onMano={onMano} onImportar={onImportar} onSalir={onSalir} />
  return (
    <div aria-busy={buscando}>
      {libros === null
        ? Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 py-[11px]" aria-hidden>
            <div className="aspect-[.65] w-[62px] shrink-0 animate-pulse rounded-tapa bg-surface-2" />
            <div className="flex-1 space-y-2.5"><div className="h-4 w-3/4 animate-pulse rounded bg-surface-2" /><div className="h-3.5 w-1/2 animate-pulse rounded bg-surface-2" /></div>
          </div>
        ))
        : libros.map((libro, i) => (
          <div key={libro.book_id ?? libro.open_lib_key ?? `${libro.title}-${i}`} className="entra" style={{ '--entra-desde': 'translateY(16px)', '--entra-dura': '360ms', '--entra-espera': `${Math.min(i, 7) * 26}ms` }}>
            <Resultado libro={libro} alClub={alClub} {...ficha.para(libro)} />
          </div>
        ))}
      {error && <p className="py-3 text-[15px] text-danger">{error}</p>}
      {/* Mientras se busca no se dice que no está. */}
      <Fila
        Icono={IconPencil}
        titulo={`Apuntar «${consulta}» a mano`}
        nota={buscando ? 'Buscando…' : libros?.length ? 'Si no es ninguno de estos' : 'No lo hemos encontrado'}
        onClick={onMano}
      />
      {ficha.hoja}
    </div>
  )
}

// Añadirlo a tu estantería, o proponerlo al club.
const alta = (libro, alClub) => (alClub
  ? api('/shelf/club', { method: 'POST', body: { ...libro } })
  : api('/shelf/personal', { method: 'POST', body: { ...libro, status: 'want_to_read', origin: 'search' } }))

// La ficha entera de un libro que aún no es tuyo, la misma que en la estantería
// de otra persona. Se puede añadir desde ella o desde el botón de la lista, así
// que lo ya puesto se apunta aquí, en un solo sitio para los dos.
const claveDe = l => l.book_id ?? l.open_lib_key ?? `${l.title}|${l.author}|${l.isbn}`
const comoEntrada = l => ({
  id: `suelto-${claveDe(l)}`,
  status: null,
  book: { ...l, id: l.book_id ?? null, synopsis: l.synopsis ? textoPlano(l.synopsis) : null },
})
// Lo que tarda la ficha en bajar.
const BAJADA_MS = 420
function usarFicha({ alClub, onAnadido, onSalir }) {
  const ficha = useHoja(null)
  // Se queda montada con el último libro, para que no se vacíe mientras baja.
  const ultimo = useRef(null)
  if (ficha.abierta) ultimo.current = ficha.abierta
  const visto = ultimo.current
  const entrada = useMemo(() => visto && comoEntrada(visto), [visto])
  const [puestos, setPuestos] = useState({})   // clave → 'hecho' | 'ya'
  const apuntar = (libro, estado) => setPuestos(p => ({ ...p, [claveDe(libro)]: estado }))
  const alAnadir = (libro, nueva) => {
    apuntar(libro, nueva ? 'hecho' : 'ya')
    if (nueva) onAnadido(nueva)
  }
  const alDeshacer = libro => apuntar(libro, null)
  const puestoDe = libro => puestos[claveDe(libro)] ?? (!alClub && libro.added_by_me ? 'ya' : null)

  async function anadirDesdeLaFicha(libro) {
    try {
      const nueva = await alta({ ...libro, synopsis: entrada.book.synopsis }, alClub)
      if (!alClub) alAnadir(libro, nueva)
      else {
        // Al proponer se cierra también la pantalla de debajo. Primero baja la
        // ficha: cada una deshace su propia entrada del historial.
        apuntar(libro, 'hecho')
        ficha.cerrar()
        setTimeout(() => onAnadido(nueva), BAJADA_MS)
      }
      return nueva
    } catch (err) {
      if (err?.status === 409) alAnadir(libro, null)
      throw err
    }
  }

  return {
    para: libro => ({
      puesto: puestoDe(libro),
      onAnadido: alAnadir,
      onDeshecho: alDeshacer,
      onAbrir: () => ficha.abrir(libro),
    }),
    hoja: entrada && (
      <BookDetail
        entry={entrada}
        abierta={!!ficha.abierta}
        carpetas={[]}
        generos={[]}
        soloLectura
        onCerrar={ficha.cerrar}
        onGuardarEnMiEstanteria={() => anadirDesdeLaFicha(visto)}
        suelto={{ alClub, puesto: puestoDe(visto), onDeshecho: () => alDeshacer(visto) }}
        onLibroAnadido={alClub ? undefined : onAnadido}
        // Se va a otra pantalla: se cierra todo sin volver atrás en el
        // historial, que desharía la visita.
        alSalir={() => { ficha.cerrar({ desdeHistorial: true }); onSalir() }}
      />
    ),
  }
}

// Sin nada escrito: lo que la gente ha ido añadiendo, para coger de ahí.
const MURO = 'alta:muro'
function Inicio({ alClub, estanteria, onAnadido, onMano, onImportar, onSalir }) {
  const [todos, setTodos] = useState(() => recordado(MURO) ?? null)
  const ficha = usarFicha({ alClub, onAnadido, onSalir })
  useEffect(() => {
    let vigente = true
    api('/activity/feed?limit=120').then(r => {
      const vistos = new Set(), libros = []
      for (const a of r.items || []) {
        if (!a.book?.cover_url || vistos.has(a.book.id)) continue
        vistos.add(a.book.id)
        libros.push({ ...a.book, book_id: a.book.id })
      }
      if (!vigente) return
      recordar(MURO, libros)
      setTodos(libros)
    }).catch(() => {})
    return () => { vigente = false }
  }, [])
  // Lo que ya tenías al llegar aquí no sale; lo que añadas ahora se queda en su
  // sitio, que si no se recolocaría el muro entero en cada toque.
  const [mios, setMios] = useState(() => new Set(estanteria.map(e => e.book?.id)))
  const conTuyos = useRef(estanteria.length > 0)
  if (!conTuyos.current && estanteria.length) { conTuyos.current = true; setMios(new Set(estanteria.map(e => e.book?.id))) }
  // De tres en tres: sin una última fila a medias.
  const libros = useMemo(() => {
    const suyos = (todos || []).filter(b => !mios.has(b.id)).slice(0, 18)
    return suyos.length > 3 ? suyos.slice(0, suyos.length - suyos.length % 3) : suyos
  }, [todos, mios])
  return (
    <>
      {libros.length > 0 && (
        <>
          <h3 className="mb-3 mt-3 font-display text-xl font-bold tracking-[-0.02em]">Lo último que ha pasado por aquí</h3>
          <div className="grid grid-cols-3 gap-x-3.5 gap-y-[18px]">
            {libros.map((b, i) => (
              <button
                key={b.id}
                onClick={ficha.para(b).onAbrir}
                aria-label={`${b.title}, ver y añadir`}
                className="entra libro-pulsa block w-full"
                style={{ '--entra-desde': 'translateY(22px) scale(.94)', '--entra-dura': '500ms', '--entra-espera': `${80 + i * 22}ms` }}
              >
                <Cover url={b.cover_url} title={b.title} priority enHueco />
              </button>
            ))}
          </div>
        </>
      )}
      <Fila Icono={IconPencil} titulo="Apuntarlo a mano" nota="Para lo que no salga en la búsqueda" onClick={onMano} />
      {!alClub && <Fila Icono={IconImportar} titulo="Traer una lista entera" nota="De Goodreads o de una hoja de cálculo" onClick={onImportar} />}
      {ficha.hoja}
    </>
  )
}

function Fila({ Icono, titulo, nota, onClick }) {
  return (
    <button onClick={onClick} data-pulsa="0.98" className="mt-3.5 flex w-full items-center gap-4 rounded-xl2 bg-surface px-[18px] py-4 text-left">
      <Icono className="h-6 w-6 shrink-0 text-accent" />
      <span className="min-w-0">
        <b className="block font-semibold leading-tight [overflow-wrap:anywhere]">{titulo}</b>
        <span className="mt-0.5 block text-sm text-ink-dim">{nota}</span>
      </span>
    </button>
  )
}

function Resultado({ libro, puesto, onAbrir, onAnadido, onDeshecho, alClub }) {
  // "Ya lo tienes" es de TU estantería: en el club no dice nada, porque lo que
  // importa ahí es si el libro ya está propuesto, y eso no lo trae la búsqueda
  // — lo contesta el servidor con un 409 al intentarlo.
  const [proceso, setEstado] = useState('quieto')   // quieto | anadiendo | error
  const estado = puesto || proceso
  const avisarAlta = useDeshacerAlta()

  async function anadir() {
    setEstado('anadiendo')
    try {
      const entrada = await alta(libro, alClub)
      onAnadido(libro, entrada)
      setEstado('quieto')
      if (!alClub) avisarAlta(entrada, { onDeshecho: () => onDeshecho(libro) })
    } catch (err) {
      // 409 no es un fallo, es la respuesta: el libro ya estaba.
      if (err?.status === 409) { onAnadido(libro, null); setEstado('quieto'); return }
      setEstado('error')
      setTimeout(() => setEstado('quieto'), 2000)
    }
  }

  // Que otro lo tenga no impide añadirlo; solo tenerlo ya tú.
  const quienes = !libro.added_by_me && libro.added_by?.length
    ? `Lo tiene ${libro.added_by.slice(0, 2).join(', ')}${libro.added_by.length > 2 ? ` y ${libro.added_by.length - 2} más` : ''}`
    : null
  const datos = [libro.year, libro.num_pages && `${libro.num_pages} páginas`].filter(Boolean).join(' · ')
  return (
    <div className="flex items-center gap-4 py-[11px]">
      <button onClick={onAbrir} data-pulsa="0.98" aria-label={`${libro.title}, ver su ficha`} className="flex min-w-0 flex-1 items-center gap-4 text-left">
        <span className="w-[62px] shrink-0"><Cover url={libro.cover_url} title={libro.title} enHueco /></span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-3 text-base font-semibold leading-tight">{libro.title}</span>
          <span className="mt-0.5 block truncate text-sm text-ink-dim">{libro.author || 'Sin autor'}</span>
          {(quienes || datos) && <span className="mt-0.5 block truncate text-sm text-ink-mute">{quienes || datos}</span>}
        </span>
      </button>
      {estado === 'ya'
        ? <span className="shrink-0 text-[13px] font-semibold text-ink-dim">{alClub ? 'Ya está' : 'Ya lo tienes'}</span>
        : <BotonAnadir estado={estado} onAnadir={anadir} etiqueta={alClub ? 'Proponer al club' : 'Añadir a mi estantería'} />}
    </div>
  )
}

function BotonAnadir({ estado, onAnadir, etiqueta }) {
  const nodo = useRef(null)
  const hecho = estado === 'hecho'
  useEffect(() => {
    if (hecho) nodo.current?.animate([{ transform: 'scale(.7)' }, { transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1,.3,1)' })
  }, [hecho])
  return (
    <button
      ref={nodo}
      onClick={onAnadir}
      disabled={estado === 'anadiendo' || hecho}
      data-pulsa="0.92"
      aria-label={hecho ? 'Añadido' : etiqueta}
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${hecho ? 'bg-read/20 text-read' : estado === 'error' ? 'bg-danger text-bg' : 'bg-accent text-on-accent'}`}
    >
      {hecho ? <IconCheck className="h-6 w-6" /> : <IconPlus className={`h-6 w-6 ${estado === 'anadiendo' ? 'animate-spin' : ''}`} />}
    </button>
  )
}
