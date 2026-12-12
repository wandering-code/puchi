import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { api } from '../../platform/api'
import { Cover } from './piezas'
import { TARJETA_TENIDA } from './colorPortada'
import PantallaInferior from './PantallaInferior'
import AltaManual from './AltaManual'
import EscanerISBN from './EscanerISBN'
import ImportarLibros from './ImportarLibros'
import { useDeshacerAlta } from './deshacerAlta'
import { IconCheck, IconPlus, IconSearch, IconX } from '../../ui/icons'
import { LLEGADA, enCss } from '../../ui/curvas'
import { LunaDelPanel, TINTE, usarCabeceraConPanel } from './panel'
import { usarBiblioteca } from './estantes'
import TinteDePortada from './TinteDePortada'

// Añadir un libro: buscándolo (en lo que ya tiene el club y en Open Library) o
// escribiéndolo a mano cuando la búsqueda no lo encuentra.
//
// `destino` dice dónde va. 'personal' es tu estantería, lo de siempre. 'club'
// es la estantería del club, donde un libro no se añade sino que se PROPONE:
// entra como propuesta y es el admin quien decide cuál se lee. Es la misma
// búsqueda, la misma alta a mano y la misma pantalla — solo cambia a qué
// endpoint se manda y cómo se llama la acción—, así que no hay dos altas de
// libro que mantener en paralelo.
//
// Además de una a una, los libros pueden entrar en bloque: pasando códigos de
// barras por la cámara (Escanear) o desde un archivo, sea el export de
// Goodreads o una hoja de cálculo propia (Importar). Esas dos formas son solo
// para tu estantería: al club los libros se proponen de uno en uno, que es lo
// que significa proponer.
const MODOS_PERSONAL = [
  ['buscar', 'Buscar'], ['escanear', 'Escanear'], ['importar', 'Importar'], ['manual', 'A mano'],
]
const MODOS_CLUB = [['buscar', 'Buscar'], ['manual', 'A mano']]

export default function AnadirLibro({ onCerrar, onAnadido, onImportado, estanteria, destino = 'personal' }) {
  const alClub = destino === 'club'
  const [modo, setModo] = useState('buscar')
  const modos = alClub ? MODOS_CLUB : MODOS_PERSONAL
  // El contenido entra por el lado del que viene: la pestaña de la derecha
  // llega desde la derecha. Con cuatro pestañas hay que mirar el orden, no
  // basta con comparar contra "buscar" como cuando eran dos.
  const indice = modos.findIndex(([id]) => id === modo)
  const previo = useRef(indice)
  const sentido = indice >= previo.current ? 1 : -1
  // La primera pestaña no entra de lado: llega con la pantalla.
  const cambiada = useRef(false)
  if (indice !== previo.current) cambiada.current = true
  previo.current = indice
  // La cabecera como la de la Luniteca con el panel de la prueba #79: teñida
  // del color de la app, con la luna, acabando en esquinas redondeadas (#85).
  // Va con el mismo ajuste, para que las dos se vean igual.
  // PRUEBA: en el estilo «Biblioteca», la cabecera es de madera y las pestañas,
  // las de un fichero (index.css).
  const biblio = usarBiblioteca()
  const [elegido] = usarCabeceraConPanel()
  const conPanel = elegido && !biblio

  return (
    <PantallaInferior
      onCerrar={onCerrar}
      cabeceraTenida={conPanel}
      cabecera={
        <div className={conPanel
          ? `relative mb-5 overflow-hidden rounded-b-[26px] shadow-[0_10px_24px_-14px_rgb(var(--color-sombra)/.45)] ${TINTE}`
          : biblio ? 'cabecera-madera mb-5' : ''}
        >
        <LunaDelPanel conPanel={conPanel} />
        <div className="relative mx-auto w-full max-w-md px-6">
          <div className="flex items-center gap-3 py-3">
            <h2 className="flex-1 font-display text-xl font-bold tracking-[-0.01em]">
              {alClub ? 'Proponer al club' : 'Añadir libro'}
            </h2>
            <button
              onClick={onCerrar}
              aria-label="Cerrar"
              data-pieza="pomo"
              className="flex h-9 w-9 items-center justify-center rounded-full text-ink-mute transition-colors active:bg-surface-2"
            >
              <IconX className="h-4 w-4" />
            </button>
          </div>

          {/* Con el panel, las pestañas van sobre su propia superficie, como
              los botones de la barra de la Luniteca. El relleno va fuera: la
              pastilla mide su ancho y su sitio contra la caja de dentro. */}
          <div className={conPanel ? 'mb-4 rounded-[18px] bg-surface/70 p-1' : biblio ? 'pestanas' : 'mb-4'}>
          <div className="relative flex gap-1">
            {/* Una sola pastilla que se desliza con una transición CSS, en la
                GPU (con layoutId Motion la movía desde JavaScript, a 60
                fotogramas en Safari). Las pestañas miden lo mismo (flex-1), así
                que se corre un ancho más el hueco de 4px por posición. */}
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 rounded-xl2 bg-accent-soft"
              style={{
                width: `calc((100% - ${(modos.length - 1) * 4}px) / ${modos.length})`,
                transform: `translateX(calc(${indice} * (100% + 4px)))`,
                transition: `transform ${enCss(LLEGADA)}`,
              }}
            />
            {modos.map(([id, texto]) => (
              <button
                key={id}
                onClick={() => setModo(id)}
                aria-pressed={modo === id}
                className={`relative flex-1 rounded-xl2 py-2.5 text-[13px] font-semibold transition-colors ${
                  modo === id ? 'text-accent' : 'text-ink-dim'
                }`}
              >
                <span className="relative">{texto}</span>
              </button>
            ))}
          </div>
          </div>
        </div>
        </div>
      }
    >
      {/* A pantalla completa, el alto ya no cambia al pasar de una pestaña a
          otra: solo se cruzan los contenidos. Antes era una hoja que crecía y
          encogía según lo que hubiera dentro, y ese salto se notaba. */}
      <div className="mx-auto w-full max-w-md px-6 pb-kb">
        <AnimatePresence mode="wait" initial={false}>
          {/* Entra por CSS (.entra, en index.css) y sale por Motion con
              `transform` entero: las dos en la GPU. Con x Motion la movía
              desde JavaScript, a 60 fotogramas en Safari. */}
          <motion.div
            key={modo}
            className={cambiada.current ? 'entra' : undefined}
            style={{ '--entra-desde': `translateX(${16 * sentido}px)`, '--entra-dura': '200ms' }}
            exit={{ opacity: 0, transform: `translateX(${-16 * sentido}px)` }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            {modo === 'buscar' && <Buscador onAnadido={onAnadido} alClub={alClub} />}
            {modo === 'escanear' && <EscanerISBN estanteria={estanteria} onImportado={onImportado} />}
            {modo === 'importar' && <ImportarLibros estanteria={estanteria} onImportado={onImportado} />}
            {modo === 'manual' && <AltaManual onAnadido={onAnadido} onHecho={onCerrar} alClub={alClub} estanteria={estanteria} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </PantallaInferior>
  )
}

// ─── Buscar ────────────────────────────────────────────────────────────────
function Buscador({ onAnadido, alClub }) {
  const [consulta, setConsulta] = useState('')
  const [resultados, setResultados] = useState(null)   // null = sin buscar todavía
  const [buscando, setBuscando] = useState(false)
  const [error, setError] = useState(null)

  async function buscar(ev) {
    ev?.preventDefault()
    const q = consulta.trim()
    // El servidor pide tres caracteres como mínimo; se avisa aquí en vez de
    // mandar una petición que ya se sabe que va a fallar.
    if (q.length < 3) { setError('Escribe al menos 3 letras'); return }
    setBuscando(true); setError(null)
    try {
      const datos = await api(`/books/search?q=${encodeURIComponent(q)}`)
      setResultados(datos)
      if (datos.length === 0) setError(`Sin resultados para "${q}"`)
    } catch (err) {
      setResultados(null)
      setError(err.message || 'No se ha podido buscar')
    } finally {
      setBuscando(false)
    }
  }

  return (
    <div>
      <form onSubmit={buscar} className="flex gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl2 border border-line bg-surface px-3">
          <IconSearch className="h-4 w-4 shrink-0 text-ink-mute" />
          <input
            value={consulta}
            onChange={e => { setConsulta(e.target.value); setError(null) }}
            placeholder="Título o autor"
            // search: en el móvil el teclado enseña "buscar" en vez de "intro"
            enterKeyHint="search"
            className="h-12 w-full min-w-0 bg-transparent text-[15px] outline-none placeholder:text-ink-mute"
          />
          {consulta && (
            <button type="button" onClick={() => { setConsulta(''); setResultados(null); setError(null) }} aria-label="Limpiar" className="p-1 text-ink-mute">
              <IconX className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={buscando}
          className="h-12 shrink-0 rounded-xl2 bg-accent px-4 text-sm font-semibold text-on-accent disabled:opacity-60"
        >
          {buscando ? '…' : 'Buscar'}
        </button>
      </form>

      {error && <p className="mt-3 text-sm text-danger">{error}</p>}

      {buscando && (
        <div className="mt-4 space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className={`${TARJETA_TENIDA} flex gap-3 p-3`}>
              <div className="h-[72px] w-12 animate-pulse rounded-md bg-surface-2" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-4 w-3/4 animate-pulse rounded bg-surface-2" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-surface-2" />
              </div>
            </div>
          ))}
        </div>
      )}

      {resultados && !buscando && (
        <div className="mt-4 space-y-2">
          {resultados.map((libro, i) => (
            <Resultado key={libro.book_id ?? libro.open_lib_key ?? i} libro={libro} onAnadido={onAnadido} alClub={alClub} />
          ))}
        </div>
      )}

      {resultados === null && !buscando && !error && (
        <p className="mt-4 text-sm leading-relaxed text-ink-mute">
          Busca por título o por autor. Salen primero los libros que ya tiene alguien del
          club, que vienen con su portada y sus datos puestos.
          {alClub && ' Lo que elijas entra como propuesta: el admin decide cuál se lee.'}
        </p>
      )}
    </div>
  )
}

function Resultado({ libro, onAnadido, alClub }) {
  // "Ya lo tienes" es de TU estantería: en el club no dice nada, porque lo que
  // importa ahí es si el libro ya está propuesto, y eso no lo trae la búsqueda
  // — lo contesta el servidor con un 409 al intentarlo.
  const [estado, setEstado] = useState(!alClub && libro.added_by_me ? 'hecho' : 'quieto')
  const avisarAlta = useDeshacerAlta()

  async function anadir() {
    setEstado('anadiendo')
    try {
      const entrada = alClub
        ? await api('/shelf/club', { method: 'POST', body: { ...libro } })
        : await api('/shelf/personal', { method: 'POST', body: { ...libro, status: 'want_to_read', origin: 'search' } })
      onAnadido(entrada)
      setEstado('hecho')
      if (!alClub) avisarAlta(entrada, { onDeshecho: () => setEstado('quieto') })
    } catch (err) {
      // 409 no es un fallo, es la respuesta: el libro ya estaba. Se queda
      // dicho en el sitio en vez de parpadear en rojo y volver a ofrecerse.
      if (err?.status === 409) { setEstado('ya'); return }
      setEstado('error')
      setTimeout(() => setEstado('quieto'), 2000)
    }
  }

  // Que otro lo tenga no impide añadirlo; solo tenerlo ya tú.
  const nota = libro.added_by_me
    ? 'ya lo tienes'
    : libro.added_by?.length
      ? `lo tiene ${libro.added_by.slice(0, 2).join(', ')}${libro.added_by.length > 2 ? ` y ${libro.added_by.length - 2} más` : ''}`
      : null

  // Cada resultado con el color de su portada, como las tarjetas de
  // «Leyendo» de la estantería (#85).

  return (
    <div className={`${TARJETA_TENIDA} flex items-center gap-3 p-3`}>
      <TinteDePortada url={libro.cover_url} />
      <div className="w-12 shrink-0">
        <Cover url={libro.cover_url} title={libro.title} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-display text-[15px] font-semibold leading-tight">{libro.title}</p>
        <p className="mt-0.5 truncate text-xs text-ink-mute">{libro.author || 'Sin autor'}</p>
        {nota && <p className="mt-0.5 truncate text-[11px] text-ink-mute/80">{nota}</p>}
      </div>
      <BotonAnadir
        estado={estado}
        onAnadir={anadir}
        etiqueta={alClub ? 'Proponer al club' : 'Añadir a mi estantería'}
      />
    </div>
  )
}

function BotonAnadir({ estado, onAnadir, etiqueta }) {
  // Puesto ahora ('hecho') y puesto de antes ('ya') se ven distinto: el
  // primero es algo que acabas de hacer y se celebra en verde; el segundo solo
  // informa, y en verde parecería que ha pasado algo cuando no ha pasado nada.
  if (estado === 'hecho' || estado === 'ya') {
    return (
      <motion.span
        initial={{ transform: 'scale(0.6)', opacity: 0 }}
        animate={{ transform: 'scale(1)', opacity: 1 }}
        transition={{ type: 'spring', stiffness: 480, damping: 26 }}
        title={estado === 'ya' ? 'Ya estaba' : 'Hecho'}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
          estado === 'ya' ? 'bg-surface-2 text-ink-mute' : 'bg-read/15 text-read'
        }`}
      >
        <IconCheck className="h-5 w-5" />
      </motion.span>
    )
  }
  return (
    <motion.button
      onClick={onAnadir}
      disabled={estado === 'anadiendo'}
      data-pulsa="0.92"
      aria-label={etiqueta}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
        estado === 'error' ? 'border-danger bg-surface text-danger' : 'border-accent-line bg-surface text-accent'
      }`}
    >
      {estado === 'anadiendo'
        ? <motion.span initial={{ transform: 'rotate(0deg)' }} animate={{ transform: 'rotate(360deg)' }} transition={{ repeat: Infinity, duration: 0.8, ease: 'linear' }} className="flex"><IconPlus className="h-5 w-5" /></motion.span>
        : <IconPlus className="h-5 w-5" />}
    </motion.button>
  )
}
