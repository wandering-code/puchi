import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { CON_AUDIOLIBROS } from '../../platform/variante'
import Interruptor from '../../ui/Interruptor'
import { FORMATO_LABEL, etiquetaFormato, STATUS_COLOR, STATUS_LABEL, STATUS_ORDER, formatoPrecio, readingDatesLabel, statusPatch } from './shelf'
import { IconChevron } from '../../ui/icons'
import BaldaFormatos from './BaldaFormatos'
import Marco from '../../ui/Marco'
import { usarBiblioteca } from './estantes'
import HojaInferior, { useHoja } from './HojaInferior'
import { LLEGADA, SALIDA } from '../../ui/curvas'
import { deslizar, fotografiar, movimientoReducido } from '../../ui/telon'

// Los datos de la ficha se editan tocando el dato en sí, no rellenando un
// formulario aparte: cada uno es una pastilla que enseña su valor y abre un
// modal pequeño con lo justo para cambiarlo. Es la idea de la Luniteca nueva
// de la Puchi actual, hecha aquí con las herramientas de esta app.

// Mismo fondo para las seis, tengan valor puesto o no: antes solo lo
// llevaban Carpeta, Formato y Precio cuando ya tenían algo elegido (para
// distinguirse de "sin carpeta"/"sin formato"), y Estado, Fechas y Lecturas
// ninguna vez — así que la mitad de la fila parecía tocable y la otra mitad
// no, sin que esa diferencia dijera nada de verdad. Todas son el mismo tipo
// de botón (abren su hoja para cambiar el dato), así que llevan el mismo
// fondo siempre.
export function Pastilla({ children, onClick, color }) {
  return (
    <motion.button
      onClick={onClick}
      data-pulsa="0.96"
      data-pieza={color ? 'sello' : 'etiqueta'}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      className="inline-flex items-center gap-1.5 rounded-full border bg-accent-soft px-3 py-1.5 text-xs transition-colors"
      style={{
        borderColor: color || 'var(--color-line)',
        color: color || 'var(--color-ink-dim)',
      }}
    >
      {children}
    </motion.button>
  )
}

// ─── Estado ────────────────────────────────────────────────────────────────
export function EditorEstado({ entry, onActualizar }) {
  const hoja = useHoja()
  return (
    <>
      <Pastilla onClick={hoja.abrir} color={STATUS_COLOR[entry.status]}>
        <span className="font-semibold uppercase tracking-[0.06em]">{STATUS_LABEL[entry.status]}</span>
      </Pastilla>
      <HojaInferior abierta={hoja.abierta} titulo="Estado" onCerrar={hoja.cerrar}>
            <div className="flex flex-col gap-2 pb-2">
              {STATUS_ORDER.map(id => {
                const activo = id === entry.status
                const color = STATUS_COLOR[id]
                return (
                  <button
                    key={id}
                    onClick={() => { hoja.cerrar(); if (id !== entry.status) onActualizar(statusPatch(id, entry)) }}
                    data-pieza="estado"
                    aria-pressed={activo}
                    className="rounded-xl2 border px-4 py-3 text-left text-sm font-semibold transition-colors"
                    style={{
                      borderColor: color,
                      background: activo ? color : 'transparent',
                      color: activo ? 'var(--color-on-accent)' : 'var(--color-ink)',
                    }}
                  >
                    {STATUS_LABEL[id]}
                  </button>
                )
              })}
            </div>
      </HojaInferior>
    </>
  )
}

// ─── Fechas ────────────────────────────────────────────────────────────────
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const ANOS = (() => {
  const actual = new Date().getFullYear()
  return Array.from({ length: 60 }, (_, i) => actual + 1 - i)
})()

// Tres <select>, nunca <input type="date">: el nativo de Safari en iOS lleva
// años con fallos que no se han arreglado, y en la Puchi actual se acabó
// resolviendo exactamente así (CustomDateInput). No se reabre esa discusión.
//
// Las tres partes se guardan aquí dentro mientras se eligen. La primera
// versión las derivaba del valor ya guardado, y como una fecha no se guarda
// hasta tener día, mes y año, elegir el día no se recordaba al elegir el mes:
// desde una fecha vacía era IMPOSIBLE poner una. Lo destapó una prueba
// automática de alta de un libro leído, no el ojo.
export function CamposFecha({ value, onChange }) {
  const [partes, setPartes] = useState(() => partesDe(value))
  const valorPrevio = useRef(value)
  // Si el valor cambia desde fuera (otro dispositivo, o al abrir otra fecha),
  // se adopta; lo que se está eligiendo aquí no se pisa.
  if (valorPrevio.current !== value) {
    valorPrevio.current = value
    const llegadas = partesDe(value)
    if (llegadas.a !== partes.a || llegadas.m !== partes.m || llegadas.d !== partes.d) setPartes(llegadas)
  }

  const { a, m, d } = partes
  const diasDelMes = m && a ? new Date(a, m, 0).getDate() : 31

  function cambiar(parte, valor) {
    const siguiente = { ...partes, [parte]: valor ? Number(valor) : null }
    // 31 de un mes que no lo tiene: se recorta al último día en vez de
    // guardar una fecha que no existe.
    if (siguiente.a && siguiente.m && siguiente.d) {
      siguiente.d = Math.min(siguiente.d, new Date(siguiente.a, siguiente.m, 0).getDate())
    }
    setPartes(siguiente)
    // Hasta que no están las tres partes no hay fecha que guardar. Si se vacía
    // una habiendo fecha guardada, se borra; pero eligiendo desde cero no se
    // manda nada hasta completarla, para no gastar dos peticiones en poner a
    // vacío lo que ya está vacío.
    if (!siguiente.a || !siguiente.m || !siguiente.d) {
      if (value) onChange('')
      return
    }
    onChange(`${siguiente.a}-${String(siguiente.m).padStart(2, '0')}-${String(siguiente.d).padStart(2, '0')}`)
  }

  // min-w-0 en los tres: un <select> no baja de lo que mide su opción más
  // larga ("septiembre") salvo que se le diga, y como hijo de una rejilla eso
  // ensancha la columna y saca la fila entera de la pantalla en un móvil
  // estrecho. La rejilla reparte porcentajes; los selects tienen que dejarse.
  const estilo = 'h-11 w-full min-w-0 appearance-none rounded-xl2 border border-line bg-bg px-2.5 text-sm text-ink outline-none'
  // Las opciones, un frame después de que aparezca la hoja: entre los tres
  // desplegables y las dos fechas son más de doscientas, y crearlas a la vez
  // que la hoja le come los primeros fotogramas a la animación.
  const [listas, setListas] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setListas(true))
    return () => cancelAnimationFrame(id)
  }, [])

  return (
    <div data-pieza="fechador" className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
      <select value={d ?? ''} onChange={e => cambiar('d', e.target.value)} className={estilo} aria-label="Día">
        <option value="">—</option>
        {listas
          ? Array.from({ length: diasDelMes }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)
          : d && <option value={d}>{d}</option>}
      </select>
      <select value={m ?? ''} onChange={e => cambiar('m', e.target.value)} className={estilo} aria-label="Mes">
        <option value="">—</option>
        {listas
          ? MESES.map((nombre, i) => <option key={nombre} value={i + 1}>{nombre}</option>)
          : m && <option value={m}>{MESES[m - 1]}</option>}
      </select>
      <select value={a ?? ''} onChange={e => cambiar('a', e.target.value)} className={estilo} aria-label="Año">
        <option value="">—</option>
        {listas
          ? ANOS.map(n => <option key={n} value={n}>{n}</option>)
          : a && <option value={a}>{a}</option>}
      </select>
    </div>
  )
}

function partesDe(valor) {
  if (!valor) return { a: null, m: null, d: null }
  const [a, m, d] = valor.split('-').map(Number)
  return { a, m, d }
}

export function EditorFechas({ entry, onActualizar }) {
  const hoja = useHoja()
  const llevaInicio = ['reading', 'rereading', 'read', 'dropped'].includes(entry.status)
  const llevaFin = ['read', 'dropped'].includes(entry.status)
  if (!llevaInicio) return null
  const etiqueta = readingDatesLabel(entry)

  return (
    <>
      <Pastilla onClick={hoja.abrir}>{etiqueta || 'Añadir fecha'}</Pastilla>
      <HojaInferior abierta={hoja.abierta} titulo="Fechas de lectura" onCerrar={hoja.cerrar}>
            <div className="flex flex-col gap-4 pb-2">
              <div>
                <p className="mb-1.5 text-[13px] text-ink-dim">Empezado</p>
                <CamposFecha
                  value={entry.started_at ? entry.started_at.slice(0, 10) : ''}
                  onChange={v => onActualizar({ started_at: v })}
                />
              </div>
              {llevaFin && (
                <div>
                  <p className="mb-1.5 text-[13px] text-ink-dim">Terminado</p>
                  <CamposFecha
                    value={entry.finished_at ? entry.finished_at.slice(0, 10) : ''}
                    onChange={v => onActualizar({ finished_at: v })}
                  />
                </div>
              )}
            </div>
      </HojaInferior>
    </>
  )
}

// ─── Carpeta ───────────────────────────────────────────────────────────────
export function EditorCarpeta({ entry, carpetas, onActualizar }) {
  const hoja = useHoja()
  const [nueva, setNueva] = useState('')

  function elegir(nombre) {
    hoja.cerrar()
    if ((nombre || '') !== (entry.folder || '')) onActualizar({ folder: nombre })
  }

  return (
    <>
      <Pastilla onClick={() => { setNueva(''); hoja.abrir() }}>
        {entry.folder || 'Sin carpeta'}
      </Pastilla>
      <HojaInferior abierta={hoja.abierta} titulo="Carpeta" onCerrar={hoja.cerrar}>
            <div className="mb-3 flex flex-col gap-1.5">
              <BotonCarpeta activa={!entry.folder} onClick={() => elegir('')}>Sin carpeta</BotonCarpeta>
              {carpetas.map(c => (
                <BotonCarpeta key={c} activa={entry.folder === c} onClick={() => elegir(c)}>{c}</BotonCarpeta>
              ))}
            </div>
            <form
              onSubmit={ev => { ev.preventDefault(); if (nueva.trim()) elegir(nueva.trim()) }}
              className="flex gap-2"
            >
              <input
                value={nueva}
                onChange={ev => setNueva(ev.target.value)}
                placeholder="Carpeta nueva"
                className="h-11 min-w-0 flex-1 rounded-xl2 border border-line bg-bg px-3 text-[15px] outline-none placeholder:text-ink-mute focus:border-accent-line"
              />
              <button
                type="submit"
                disabled={!nueva.trim()}
                className="h-11 shrink-0 rounded-xl2 bg-accent px-4 text-sm font-semibold text-on-accent transition-colors disabled:bg-surface-2 disabled:text-ink-mute"
              >
                Crear
              </button>
            </form>
      </HojaInferior>
    </>
  )
}

function BotonCarpeta({ activa, onClick, children }) {
  return (
    <button
      onClick={onClick}
      data-pieza="carpeta"
      aria-pressed={activa}
      className={`shrink-0 truncate rounded-xl2 border px-3.5 py-2.5 text-left text-sm transition-colors ${
        activa ? 'border-accent-line bg-accent-soft text-accent' : 'border-line text-ink-dim'
      }`}
    >
      {children}
    </button>
  )
}

// ─── Dónde se lee ──────────────────────────────────────────────────────────
//
// A diferencia de Estado o Carpeta, elegir aquí no cierra la hoja: marcar
// "eReader" (o "Físico y eReader") deja sitio para escribir la paginación de
// esa edición, y cerrarse de golpe se llevaría por delante esa segunda mitad
// del gesto antes de que diera tiempo a tocar el campo.
const FORMATO_OPCIONES = [
  ['fisico', 'Físico'],
  ['ereader', 'eReader'],
  ['ambos', 'Físico y eReader'],
]

function aTexto(n) { return n != null ? String(n) : '' }

export function EditorFormato({ entry, onActualizar }) {
  const biblio = usarBiblioteca()
  const hoja = useHoja()
  const libro = entry.book
  const formato = entry.reading_format

  // Campos de texto locales, guardados al salir del campo — como las notas:
  // escribir "500" son varias pulsaciones y no hace falta un PATCH por cada
  // dígito. Se resincronizan si se abre la ficha de OTRO libro (esta ficha
  // no se desmonta al cambiar de libro).
  const [fisico, setFisico] = useState(() => aTexto(entry.custom_total_pages))
  const [ereader, setEreader] = useState(() => aTexto(entry.ereader_total_pages))
  const idPrevio = useRef(entry.id)
  if (idPrevio.current !== entry.id) {
    idPrevio.current = entry.id
    setFisico(aTexto(entry.custom_total_pages))
    setEreader(aTexto(entry.ereader_total_pages))
  }

  const muestraFisico = formato === 'fisico' || formato === 'ambos'
  const muestraEreader = formato === 'ereader' || formato === 'ambos'

  function elegir(id) {
    onActualizar({ reading_format: formato === id ? '' : id })
  }
  function guardarFisico() {
    const n = fisico === '' ? null : Number(fisico)
    if (n !== (entry.custom_total_pages ?? null)) onActualizar({ custom_total_pages: n })
  }
  function guardarEreader() {
    const n = ereader === '' ? null : Number(ereader)
    if (n !== (entry.ereader_total_pages ?? null)) onActualizar({ ereader_total_pages: n })
  }

  return (
    <>
      <Pastilla onClick={hoja.abrir}>
        {etiquetaFormato(entry, CON_AUDIOLIBROS) || 'Dónde lees'}
      </Pastilla>
      <HojaInferior abierta={hoja.abierta} titulo="Dónde lees este libro" onCerrar={hoja.cerrar}>
        {biblio ? <BaldaFormatos formato={formato} onElegir={elegir} /> : (
        <div className="flex flex-col gap-2 pb-2">
          {FORMATO_OPCIONES.map(([id, etiqueta]) => (
            <button
              key={id}
              onClick={() => elegir(id)}
              className={`rounded-xl2 border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                formato === id ? 'border-accent-line bg-accent-soft text-accent' : 'border-line text-ink-dim'
              }`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
        )}

        {/* El audio se suma a cualquiera de los tres: se puede leer en papel
            y escuchar a la vez. Solo en /kokito mientras los audiolibros
            sean de prueba. */}
        {CON_AUDIOLIBROS && (
          <div data-pieza="palanca" className="mt-3 rounded-xl2 border border-line px-4 py-3">
            <Interruptor
              puesto={!!entry.listening}
              onCambiar={v => onActualizar({ listening: v })}
              etiqueta="También en audiolibro"
              nota="Lo que escuches avanza tu página, nunca hacia atrás."
            />
          </div>
        )}

        {(muestraFisico || muestraEreader) && (
          <div data-pieza="formulario" className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
            {muestraFisico && (
              <CampoPaginas
                etiqueta="Páginas (edición física)"
                value={fisico}
                onChange={setFisico}
                onBlur={guardarFisico}
                placeholder={libro.num_pages ? String(libro.num_pages) : '—'}
              />
            )}
            {muestraEreader && (
              <CampoPaginas
                etiqueta="Páginas (eReader)"
                value={ereader}
                onChange={setEreader}
                onBlur={guardarEreader}
                placeholder="—"
              />
            )}
          </div>
        )}
      </HojaInferior>
    </>
  )
}

function CampoPaginas({ etiqueta, value, onChange, onBlur, placeholder }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] text-ink-dim">{etiqueta}</span>
      <input
        value={value}
        onChange={ev => onChange(ev.target.value.replace(/\D/g, '').slice(0, 5))}
        onBlur={onBlur}
        inputMode="numeric"
        placeholder={placeholder}
        className="h-11 w-full rounded-xl2 border border-line bg-bg px-3 text-[15px] outline-none transition-colors focus:border-accent-line"
      />
    </label>
  )
}

// ─── Precio ────────────────────────────────────────────────────────────────
//
// Lo que costó esta copia. Dato personal, no de la ficha compartida del
// libro: cada uno pagó lo que pagó (o nada, si se lo prestaron o le llegó
// de otra forma). De momento solo se guarda — es la base para las
// estadísticas y gráficas de gasto que vendrán después, no hay nada más que
// hacer con él todavía.
function aTextoPrecio(n) {
  return n != null ? String(n).replace('.', ',') : ''
}

export function EditorPrecio({ entry, onActualizar }) {
  const hoja = useHoja()
  const [texto, setTexto] = useState(() => aTextoPrecio(entry.price))
  const idPrevio = useRef(entry.id)
  if (idPrevio.current !== entry.id) {
    idPrevio.current = entry.id
    setTexto(aTextoPrecio(entry.price))
  }

  function guardar() {
    hoja.cerrar()
    if (texto.trim() === '') return
    const n = Number(texto.replace(',', '.'))
    if (Number.isFinite(n) && n !== entry.price) onActualizar({ price: n })
  }

  return (
    <>
      <Pastilla onClick={hoja.abrir}>
        {entry.price != null ? formatoPrecio(entry.price) : 'Precio'}
      </Pastilla>
      <HojaInferior abierta={hoja.abierta} titulo="Precio" onCerrar={hoja.cerrar}>
        <label data-pieza="precio" className="block">
          <span className="mb-1.5 block text-[13px] text-ink-dim">Lo que costó esta copia</span>
          <div className="relative">
            <input
              value={texto}
              onChange={ev => setTexto(ev.target.value.replace(/[^\d,]/g, ''))}
              onKeyDown={ev => { if (ev.key === 'Enter') guardar() }}
              inputMode="decimal"
              placeholder="0,00"
              autoFocus
              className="h-12 w-full rounded-xl2 border border-line bg-bg pl-3.5 pr-9 text-[15px] outline-none transition-colors focus:border-accent-line"
            />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-mute">€</span>
          </div>
        </label>
        <button
          onClick={guardar}
          className="mt-4 h-12 w-full rounded-xl2 bg-accent text-[15px] font-semibold text-on-accent"
        >
          Guardar
        </button>
      </HojaInferior>
    </>
  )
}

// ─── Veces leído ───────────────────────────────────────────────────────────
export function EditorLecturas({ entry, onActualizar }) {
  const hoja = useHoja()
  const veces = entry.times_read || 1
  // Nunca por debajo de 1: si está marcado como leído, se ha leído al menos
  // una vez, y un 0 ahí solo puede ser un error de conteo.
  const paso = (delta) => onActualizar({ times_read: Math.max(1, veces + delta) })

  return (
    <>
      <Pastilla onClick={hoja.abrir}>
        {veces === 1 ? '1 lectura' : `×${veces} lecturas`}
      </Pastilla>
      <HojaInferior abierta={hoja.abierta} titulo="Veces leído" onCerrar={hoja.cerrar}>
            <div className="flex items-center justify-center gap-6 py-2">
              <BotonPaso onClick={() => paso(-1)} deshabilitado={veces <= 1} etiqueta="Una menos">−</BotonPaso>
              <motion.span
                key={veces}
                data-pieza="contador"
                className="font-display text-4xl font-bold tabular-nums"
                initial={{ opacity: 0, transform: 'translateY(6px)' }}
                animate={{ opacity: 1, transform: 'translateY(0px)' }}
                transition={{ duration: 0.18 }}
              >
                {veces}
              </motion.span>
              <BotonPaso onClick={() => paso(1)} etiqueta="Una más">+</BotonPaso>
            </div>
      </HojaInferior>
    </>
  )
}

function BotonPaso({ onClick, deshabilitado, etiqueta, children }) {
  return (
    <button
      onClick={onClick}
      disabled={deshabilitado}
      aria-label={etiqueta}
      data-pieza="pomo"
      className="flex h-12 w-12 items-center justify-center rounded-full border border-line text-xl text-ink transition-colors active:bg-surface-2 disabled:opacity-40"
    >
      {children}
    </button>
  )
}

// ─── Sinopsis ──────────────────────────────────────────────────────────────
const LINEAS_PLEGADA = 6

// Plegada enseña unas líneas con un degradado hacia el fondo, para que se vea
// que hay más texto. Al desplegarla no se anima la altura (va en el hilo
// principal, y Safari la deja a 60): cambia de golpe, y un telón del color del
// fondo que tapa el texto nuevo se desliza hacia abajo, destapándolo, junto
// con lo que hay debajo (ver ui/telon.js). Se ve igual que si creciera, pero
// es todo `transform`, a la frecuencia de la pantalla. Al plegar, al revés.
export function Sinopsis({ texto }) {
  const [abierta, setAbierta] = useState(false)
  const [altura, setAltura] = useState(null)
  const [nodo, setNodo] = useState(null)
  const caja = useRef(null)
  const cortina = useRef(null)
  // PRUEBA: con el estilo «Biblioteca», la página de un libro (.hoja en
  // index.css). Su fondo va en un Marco, que crece con el telón.
  const biblio = usarBiblioteca()
  const marco = useRef(null)
  const alturaPlegada = biblio ? 26 * LINEAS_PLEGADA : Math.round(15 * 1.7 * LINEAS_PLEGADA)

  useEffect(() => {
    setAbierta(false)
    if (nodo) setAltura(nodo.scrollHeight)
  }, [texto, nodo])

  // Como Desplegable: foto antes del cambio, telón después.
  const previo = useRef(abierta)
  const foto = useRef(null)
  if (previo.current !== abierta) {
    previo.current = abierta
    if (caja.current) foto.current = fotografiar(caja.current)
  }
  // Desde el toque hasta que acaba el telón (abriendo o plegando).
  const [animando, setAnimando] = useState(false)
  const animaciones = useRef([])
  const parar = () => { animaciones.current.forEach(a => a.cancel()); animaciones.current = [] }

  useLayoutEffect(() => {
    const f = foto.current
    foto.current = null
    const el = caja.current
    if (!f || !el || altura == null) return
    parar()
    if (movimientoReducido()) { setAnimando(false); return }
    const t = abierta ? LLEGADA : SALIDA
    const { animaciones: hechas, opciones } = deslizar(f, {
      abriendo: abierta,
      t,
      plegar: si => { el.style.height = si ? `${alturaPlegada}px` : '' },
    })
    // El telón tapa lo que hay entre la altura plegada y la entera, y se va
    // hacia abajo (abriendo) o vuelve a subir (plegando). La caja recorta lo
    // que se sale, así que nunca tapa lo de debajo.
    const delta = altura - alturaPlegada
    const tapa = cortina.current.animate(
      abierta
        ? [{ transform: 'translateY(0px)' }, { transform: `translateY(${delta}px)` }]
        : [{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0px)' }],
      opciones,
    )
    animaciones.current = [...hechas, tapa, ...(marco.current?.telon({ abriendo: abierta, delta, opciones }) ?? [])]
    tapa.onfinish = () => setAnimando(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta])
  useLayoutEffect(() => { if (!animando) parar() }, [animando])

  if (!texto) {
    const nada = 'Este libro todavía no tiene sinopsis.'
    return biblio
      ? <Hoja marco={marco}><p className="text-center font-display text-sm italic text-ink-mute">{nada}</p></Hoja>
      : <p className="text-sm text-ink-mute">{nada}</p>
  }

  const desborda = altura != null && altura > alturaPlegada + 4
  // Plegándose sigue con la altura entera hasta que el telón ha bajado del
  // todo; entonces se pliega de verdad (y se quitan las animaciones en el
  // mismo fotograma).
  const entera = abierta || animando

  const cuerpo = (
    <>
      <div
        ref={caja}
        className="relative overflow-hidden"
        style={{ height: entera || !desborda ? undefined : alturaPlegada }}
      >
        <p ref={setNodo} lang={biblio && EN_INGLES.test(texto) ? 'en' : undefined} className={`whitespace-pre-line ${biblio ? 'hoja-texto' : 'text-[15px] leading-[1.7] text-ink-dim'}`}>
          {biblio ? texto.replace(/\*\*/g, '').trim() : texto}
        </p>
        {desborda && (
          <>
            {/* El degradado de "hay más": en la línea de corte, no abajo del
                todo, para que no salte al cambiar la altura de golpe. */}
            <div
              className="pointer-events-none absolute inset-x-0 h-10 transition-opacity duration-200"
              style={{
                top: alturaPlegada - 40,
                background: 'linear-gradient(to bottom, transparent, var(--color-bg))',
                opacity: abierta ? 0 : 1,
              }}
            />
            <div
              ref={cortina}
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bg-bg"
              style={{ top: alturaPlegada, height: Math.max(0, altura - alturaPlegada), visibility: animando ? 'visible' : 'hidden' }}
            />
          </>
        )}
      </div>
      {desborda && (
        <button
          onClick={() => { setAnimando(true); setAbierta(v => !v) }}
          data-pieza="pasar"
          className="mt-2 flex items-center gap-1 text-sm font-semibold text-accent"
        >
          {abierta ? 'Leer menos' : 'Leer más'}
          <IconChevron className={`h-3.5 w-3.5 transition-transform ${abierta ? 'rotate-180' : ''}`} />
        </button>
      )}
    </>
  )
  return biblio ? <Hoja marco={marco}>{cuerpo}</Hoja> : <div>{cuerpo}</div>
}

// Para partir las palabras a final de renglón según su idioma.
const EN_INGLES = /\b(the|and|of|with)\b/i

// La página: papel, una viñeta arriba y, debajo, el canto de las que siguen.
function Hoja({ marco, children }) {
  return (
    <div className="hoja relative isolate">
      <Marco ref={marco} radio={4} fondo="bg-bg" borde="var(--hoja-filo)" />
      <div className="hoja-cuerpo">
        <svg viewBox="0 0 120 12" aria-hidden className="hoja-vineta">
          <path d="M0 6h44M76 6h44" stroke="currentColor" strokeWidth=".8" />
          <path d="M60 1l4 5-4 5-4-5zM50 6l3-2 3 2-3 2zM64 6l3-2 3 2-3 2z" fill="currentColor" />
        </svg>
        {children}
      </div>
      <div className="hoja-canto" aria-hidden />
    </div>
  )
}
