import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useAuth } from '../../platform/auth'
import { useVersion } from '../../platform/version'
import { isIOS, isStandalone, safeInsets } from '../../platform/pwa'
import { usarAspecto, usarPreferencia, usarTema } from '../../platform/preferencias'
import { cargarLetras } from '../../platform/letras'
import { ACENTOS, COLORES_SECCION, aplicarAspecto, cambiarDeTema, conCirculo } from '../../platform/tema'
import { CON_AUDIOLIBROS } from '../../platform/variante'
import { usarDecoracion, usarEventoDeTemporada } from '../../eventos/usarEvento'
import { AvisosEnAjustes } from '../kokito/avisos/Avisos'
import { SECCIONES_ESTANTERIA, usarOrdenDeSecciones } from '../luniteca/secciones'
import { usarLomosTorcidos } from '../luniteca/Lomos'
import { seccionesDe } from '../secciones'
import Interruptor from '../../ui/Interruptor'
import HojaInferior, { useHoja } from '../luniteca/HojaInferior'
import { IconCheck, IconChevron, IconExit, IconLuna, IconOjo, IconOjoTachado, IconSol } from '../../ui/icons'
import Desplegable from '../../ui/Desplegable'
import Lista from '../../ui/Lista'
import { VISTAS, VISTAS_CANTOS, usarVista } from '../luniteca/estanteria'
import { usarCantos } from '../../platform/diseno'
import Vistazo from './Vistazo'
import Techo from '../Techo'
import FilaMarcapaginas from '../marcapaginas/Elegir'
import TuPerfil, { FilaTuPerfil } from './TuPerfil'

// Ajustes: cómo se ve la app, cómo se ve la estantería y lo demás.
//
// Las dos primeras llevan arriba una vista previa fija (Vistazo) que cambia al
// tocar cada opción, para elegir sin ir a mirarlo a la Luniteca. Lo que es una
// lista larga (con qué se abre, los avisos, el diagnóstico) va en su hoja, y en
// la fila se ve lo que hay puesto.
export default function Ajustes() {
  const { player, logout } = useAuth()
  const perfil = useHoja()
  return (
    <div className="ajustes pb-8">
      <Techo titulo="Ajustes" />
      <FilaTuPerfil onAbrir={perfil.abrir} className="pb-4 pt-1" />
      <TuPerfil abierta={!!perfil.abierta} onCerrar={perfil.cerrar} />

      {/* La vista previa se queda fija SOLO mientras se recorre lo que cambia
          en ella: es su contenedor el que la acota (sticky dentro de esta
          sección). */}
      <section>
        <Vistazo />
        <div>
        <h3 className="titulo-inicio">Aspecto</h3>
        <div className="ajustes-hoja">
          <Diseno />
          <Tema />
          <Acento />
          <DecoracionDeTemporada />
        </div>

        <h3 className="titulo-inicio">Estantería</h3>
        <div className="ajustes-hoja">
          <Vista />
          <OrdenDeSecciones />
          <FilaMarcapaginas Fila={Fila} />
        </div>
        </div>
      </section>

      <div className="ajustes-general">
        <h3 className="titulo-inicio">General</h3>
        <div className="ajustes-hoja">
          <PantallaDeInicio />
          {CON_AUDIOLIBROS && <Avisos />}
          <Diagnostico />
        </div>
        <button data-pulsa="0.97" onClick={logout} className="fila-suelta text-danger">
          <IconExit className="h-5 w-5" />
          Cerrar la sesión de {player?.name}
        </button>
      </div>
    </div>
  )
}

// ── Piezas de la pantalla ────────────────────────────────────────────────

// Un nombre y, debajo, sus opciones. La pastilla de la elegida se desliza de una
// a otra (solo transform, en la GPU).
function Segmentado({ etiqueta, opciones, elegida, onElegir }) {
  const i = opciones.findIndex(o => o.id === elegida)
  return (
    <div>
      <p className="font-semibold">{etiqueta}</p>
      <div role="radiogroup" aria-label={etiqueta} className="relative mt-2.5 grid rounded-[20px] bg-surface p-1" style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}>
        <span
          aria-hidden
          className="absolute inset-y-1 left-1 rounded-2xl bg-accent transition-transform duration-[420ms] ease-out-soft"
          style={{ width: `calc((100% - 8px) / ${opciones.length})`, transform: `translateX(${Math.max(0, i) * 100}%)` }}
        />
        {opciones.map(({ id, nombre, Icono }) => (
          <button
            key={id}
            role="radio"
            aria-checked={elegida === id}
            onClick={e => onElegir(id, e)}
            className={`relative flex h-11 items-center justify-center gap-2 text-[15px] font-semibold transition-colors ${elegida === id ? 'text-on-accent' : 'text-ink'}`}
          >
            {Icono && <Icono className="h-[18px] w-[18px] shrink-0" />}
            <span className="truncate">{nombre}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// Una fila que abre algo: su nombre y, a la derecha, lo que hay puesto.
function Fila({ nombre, valor, ...boton }) {
  return (
    <button data-pulsa="0.98" className="flex min-h-11 w-full items-center gap-3 text-left" {...boton}>
      <span className="flex-1 font-semibold">{nombre}</span>
      {valor && <span className="truncate text-[15px] text-ink-dim">{valor}</span>}
      <IconChevron className={`h-4 w-4 shrink-0 text-ink-mute transition-transform duration-300 ${boton['aria-expanded'] == null ? '-rotate-90' : boton['aria-expanded'] ? 'rotate-180' : ''}`} />
    </button>
  )
}

// ── Aspecto ──────────────────────────────────────────────────────────────

// Portadas o Cantos. Repinta la app entera, así que va con el mismo círculo que
// el tema, y no empieza hasta tener las letras del otro.
function Diseno() {
  const [diseno, poner] = usarAspecto('diseno')
  const elegir = async (siguiente, e) => {
    if (siguiente === diseno) return
    const caja = e.currentTarget.getBoundingClientRect()
    await cargarLetras(siguiente)
    conCirculo({ x: caja.left + caja.width / 2, y: caja.top + caja.height / 2 }, 'encendiendo', () => {
      flushSync(() => poner(siguiente))
      aplicarAspecto('diseno', siguiente)
    })
  }
  return <Segmentado etiqueta="Diseño" opciones={[{ id: 'portadas', nombre: 'Portadas' }, { id: 'cantos', nombre: 'Cantos' }]} elegida={diseno} onElegir={elegir} />
}

// Claro u oscuro. El mismo círculo que el botón del menú, abierto desde el
// botón que se toca (ver cambiarDeTema en platform/tema.js).
function Tema() {
  const [tema, ponerTema] = usarTema()
  const elegir = (siguiente, e) => {
    if (siguiente === tema) return
    const caja = e.currentTarget.getBoundingClientRect()
    cambiarDeTema(
      siguiente,
      { x: caja.left + caja.width / 2, y: caja.top + caja.height / 2 },
      () => flushSync(() => ponerTema(siguiente)),
    )
  }
  return (
    <Segmentado
      etiqueta="Tema"
      opciones={[{ id: 'claro', nombre: 'Claro', Icono: IconSol }, { id: 'oscuro', nombre: 'Oscuro', Icono: IconLuna }]}
      elegida={tema}
      onElegir={elegir}
    />
  )
}

// El color de la app: botones, la sección de Leyendo, el panel de la
// cabecera… Cada muestra se pinta con el tono que tendrá en el tema puesto.
function Acento() {
  const [acento, poner] = usarAspecto('acento')
  const [tema] = usarTema()
  const elegido = ACENTOS.find(a => a.id === acento) || ACENTOS[0]
  return (
    <div>
      <p className="flex justify-between gap-3 font-semibold">Color<span className="text-[15px] font-normal text-ink-dim">{elegido.nombre}</span></p>
      <div role="radiogroup" aria-label="Color" className="mt-3 flex justify-between">
        {ACENTOS.map(a => {
          const activo = a.id === acento
          const color = tema === 'oscuro' ? a.oscuro : a.claro
          return (
            <button
              key={a.id}
              role="radio"
              aria-checked={activo}
              aria-label={a.nombre}
              data-pulsa="0.9"
              onClick={() => poner(a.id)}
              className="relative flex h-11 w-11 items-center justify-center rounded-full"
            >
              {/* El aro de la elegida, por fuera de la muestra. */}
              <span
                className={`absolute inset-0 rounded-full border-2 transition-opacity duration-200 ${activo ? 'opacity-100' : 'opacity-0'}`}
                style={{ borderColor: color }}
              />
              <span className="h-8 w-8 rounded-full" style={{ background: color }} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── Estantería ───────────────────────────────────────────────────────────

// La misma preferencia que el selector de la barra de la Luniteca. Debajo, lo que
// solo se nota en esa vista.
function Vista() {
  const [vista, poner] = usarVista()
  const vistas = usarCantos() ? VISTAS_CANTOS : VISTAS
  const [portadas, ponerPortadas] = usarAspecto('portadas')
  const [torcidos, ponerTorcidos] = usarLomosTorcidos()
  return (
    <div>
      <Segmentado
        etiqueta="Cómo ves los libros"
        opciones={vistas.map(([id, , nombre]) => ({ id, nombre }))}
        elegida={vista}
        onElegir={id => poner(id)}
      />
      <Desplegable abierto={vista === 'grid'}>
        <div className="pt-5">
          <Segmentado
            etiqueta="Tamaño de las portadas"
            opciones={[{ id: 'pequenas', nombre: 'Pequeñas' }, { id: 'normales', nombre: 'Normales' }, { id: 'grandes', nombre: 'Grandes' }]}
            elegida={portadas}
            onElegir={id => ponerPortadas(id)}
          />
        </div>
      </Desplegable>
      <Desplegable abierto={vista === 'lomos'}>
        <div className="pt-5">
          <Interruptor puesto={torcidos} onCambiar={ponerTorcidos} etiqueta="Algunos lomos torcidos" nota="Uno de cada siete se apoya un poco, como en una balda." />
        </div>
      </Desplegable>
    </div>
  )
}

const CLAVE_COLOR = { reading: 'colorReading', paused: 'colorPaused', read: 'colorRead', want: 'colorWant', dropped: 'colorDropped' }

// El orden de las secciones, cuáles se ven y el color de cada una. Las filas
// van en una Lista: al subir o bajar una, se desliza a su sitio (FLIP, solo
// transform) en vez de saltar.
function OrdenDeSecciones() {
  const [{ orden, ocultas }, cambiar] = usarOrdenDeSecciones()
  const [conColores, setConColores] = useState(null)
  const [abierto, setAbierto] = useState(false)
  const mover = (id, d) => {
    const i = orden.indexOf(id)
    const j = i + d
    if (j < 0 || j >= orden.length) return
    const nuevo = [...orden]
    ;[nuevo[i], nuevo[j]] = [nuevo[j], nuevo[i]]
    cambiar({ orden: nuevo })
  }
  const alternar = id => cambiar({ ocultas: ocultas.includes(id) ? ocultas.filter(x => x !== id) : [...ocultas, id] })
  return (
    <div>
      <Fila nombre="Secciones" valor={ocultas.length > 0 ? `${ocultas.length} ${ocultas.length === 1 ? 'oculta' : 'ocultas'}` : 'Orden y color'} aria-expanded={abierto} onClick={() => setAbierto(!abierto)} />
      <Desplegable abierto={abierto}>
    <Lista className="flex flex-col pt-2">
      {orden.map((id, i) => (
        <FilaSeccion
          key={id}
          id={id}
          nombre={SECCIONES_ESTANTERIA.find(x => x.id === id).nombre}
          primera={i === 0}
          ultima={i === orden.length - 1}
          oculta={ocultas.includes(id)}
          onSubir={() => mover(id, -1)}
          onBajar={() => mover(id, 1)}
          onAlternar={() => alternar(id)}
          coloresAbiertos={conColores === id}
          onColores={() => setConColores(conColores === id ? null : id)}
        />
      ))}
    </Lista>
      <p className="pt-2 text-sm leading-snug text-ink-dim">Las ocultas no se borran: sus libros siguen en tu cuenta.</p>
      </Desplegable>
    </div>
  )
}

function FilaSeccion({ id, nombre, primera, ultima, oculta, onSubir, onBajar, onAlternar, coloresAbiertos, onColores }) {
  const [color, poner] = usarAspecto(CLAVE_COLOR[id])
  const elegido = COLORES_SECCION.find(c => c.id === color)
  const Ojo = oculta ? IconOjoTachado : IconOjo
  return (
    <div>
      <div className="flex items-center gap-2 py-1.5">
        {/* La muestra es el color de verdad de la sección (su variable CSS). */}
        <button
          onClick={onColores}
          aria-label={`Color de ${nombre}: ${elegido?.nombre || ''}`}
          aria-expanded={coloresAbiertos}
          data-pulsa="0.9"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface"
        >
          <span className="h-5 w-5 rounded-full" style={{ background: `var(--color-seccion-${id})` }} />
        </button>
        <span className={`min-w-0 flex-1 truncate pl-1 font-semibold transition-opacity ${oculta ? 'text-ink-mute opacity-60' : 'text-ink'}`}>
          {nombre}
          {oculta && <span className="ml-1.5 text-xs font-normal">· oculta</span>}
        </span>
        <BotonFila onClick={onSubir} desactivado={primera} etiqueta={`Subir ${nombre}`}>
          <IconChevron className="h-4 w-4 rotate-180" />
        </BotonFila>
        <BotonFila onClick={onBajar} desactivado={ultima} etiqueta={`Bajar ${nombre}`}>
          <IconChevron className="h-4 w-4" />
        </BotonFila>
        <BotonFila onClick={onAlternar} etiqueta={oculta ? `Mostrar ${nombre}` : `Ocultar ${nombre}`} activo={!oculta}>
          <Ojo className="h-[17px] w-[17px]" />
        </BotonFila>
      </div>
      <Desplegable abierto={coloresAbiertos}>
        <div role="radiogroup" aria-label={`Color de ${nombre}`} className="flex flex-wrap gap-2.5 pb-3.5 pt-0.5">
          {COLORES_SECCION.map(c => {
            const activo = c.id === color
            return (
              <button
                key={c.id}
                role="radio"
                aria-checked={activo}
                aria-label={c.nombre}
                data-pulsa="0.9"
                onClick={() => poner(c.id)}
                className="relative flex h-9 w-9 items-center justify-center rounded-full"
              >
                <span
                  className={`absolute inset-0 rounded-full border-2 transition-opacity duration-200 ${activo ? 'opacity-100' : 'opacity-0'}`}
                  style={{ borderColor: `var(--paleta-${c.id})` }}
                />
                <span className="h-6 w-6 rounded-full" style={{ background: `var(--paleta-${c.id})` }} />
              </button>
            )
          })}
        </div>
      </Desplegable>
    </div>
  )
}

function BotonFila({ onClick, desactivado = false, activo = false, etiqueta, children }) {
  return (
    <button
      onClick={onClick}
      disabled={desactivado}
      aria-label={etiqueta}
      data-pulsa="0.88"
      className={`flex h-11 w-10 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-30 ${activo ? 'text-accent' : 'text-ink-dim'}`}
    >
      {children}
    </button>
  )
}

// ── General ──────────────────────────────────────────────────────────────

// La decoración del evento de ahora (Halloween, Navidad…: ver src/eventos).
// Solo sale mientras hay uno en temporada; encendida por defecto y con la
// cuenta, como el resto. Al cambiarla, la app se repinta con el mismo círculo
// que el tema, abierto desde el interruptor.
function DecoracionDeTemporada() {
  const { evento, motivo } = usarEventoDeTemporada()
  const [puesta, poner] = usarDecoracion(evento)
  const dedo = useRef(null)
  if (!evento) return null
  const [d, m] = evento.hasta.split('-').map(Number).reverse()
  const hasta = new Date(2000, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })
  // Si el admin lo ha puesto fuera de su fecha, no se quita solo en ninguna.
  const pie = motivo === 'calendario' ? `Se quita sola después del ${hasta}.`
    : motivo === 'propio' ? 'Puesta solo para ti desde Administración.'
    : 'Puesta desde Administración, fuera de su fecha.'
  const cambiar = v => conCirculo(dedo.current, 'encendiendo', () => flushSync(() => poner(v)))
  return (
    <div onPointerDown={e => { dedo.current = { x: e.clientX, y: e.clientY } }}>
      <Interruptor puesto={puesta} onCambiar={cambiar} etiqueta={`Decoración de ${evento.nombre}`} nota={pie} />
    </div>
  )
}

// Con qué pantalla arranca Puchi. Lo elige cada uno y va con su cuenta.
//
// Las opciones salen de `seccionesDe`, el mismo sitio del que salen las
// entradas del menú, así que quien no es del club no puede elegir el club aquí
// — ni siquiera verlo en la lista. Si se listaran a mano, este selector y el
// menú acabarían diciendo cosas distintas.
function PantallaDeInicio() {
  const { player } = useAuth()
  const [elegida, elegir] = usarPreferencia('inicio', '/')
  const hoja = useHoja()
  const opciones = useMemo(() => seccionesDe(player).filter(s => s.to !== '/guia'), [player])
  // La guardada puede haber dejado de valer (se perdió el acceso al club): se
  // enseña Inicio como puesta, que es lo que va a pasar de verdad al arrancar.
  const actual = opciones.some(o => o.to === elegida) ? elegida : '/'

  return (
    <>
      <Fila nombre="Al abrir Puchi" valor={opciones.find(o => o.to === actual).label} onClick={hoja.abrir} />
      <HojaInferior abierta={hoja.abierta} titulo="Al abrir Puchi" onCerrar={hoja.cerrar}>
        <div role="radiogroup" aria-label="Al abrir Puchi" className="pb-2">
          {opciones.map(({ to, label, Icon }) => (
            <button key={to} role="radio" aria-checked={actual === to} onClick={() => { elegir(to); hoja.cerrar() }} data-pulsa="0.98" className="flex h-[56px] w-full items-center gap-3.5 text-left">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${actual === to ? 'bg-accent-soft text-accent' : 'bg-surface text-ink-dim'}`}><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
              {actual === to && <IconCheck className="h-5 w-5 shrink-0 text-accent" />}
            </button>
          ))}
        </div>
      </HojaInferior>
    </>
  )
}

function Avisos() {
  const hoja = useHoja()
  return (
    <>
      <Fila nombre="Avisos" onClick={hoja.abrir} />
      <HojaInferior abierta={hoja.abierta} titulo="Avisos" onCerrar={hoja.cerrar}><AvisosEnAjustes /></HojaInferior>
    </>
  )
}

// ── Diagnóstico ──────────────────────────────────────────────────────────

// Lo que hace falta saber cuando algo va mal en un móvil concreto.
function Diagnostico() {
  const sello = useVersion()
  const hoja = useHoja()
  const [info, setInfo] = useState(snapshot)
  useEffect(() => {
    if (!hoja.abierta) return
    const id = setInterval(() => setInfo(snapshot()), 500)
    return () => clearInterval(id)
  }, [hoja.abierta])
  return (
    <>
      <Fila nombre="Versión" valor={sello.version} onClick={hoja.abrir} />
      <HojaInferior abierta={hoja.abierta} titulo="Diagnóstico" onCerrar={hoja.cerrar}>
        <dl className="pb-3 text-[15px]">
          {Object.entries({ versión: sello.version, compilado: sello.compilado, ...info }).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2">
              <dt className="text-ink-dim">{k}</dt>
              <dd className="text-right font-semibold tabular-nums">{String(v)}</dd>
            </div>
          ))}
        </dl>
      </HojaInferior>
    </>
  )
}

function snapshot() {
  const cs = getComputedStyle(document.documentElement)
  const vv = window.visualViewport
  const safe = safeInsets()
  return {
    // Lo primero, y a propósito: con el service worker por medio, un
    // dispositivo puede quedarse en una versión vieja sin que se note, y
    // entonces lo que se prueba en local y lo que se ve en el móvil no son el
    // mismo código. Aquí se ve el commit exacto que está corriendo.
    instalada:  isStandalone() ? 'sí' : 'no (pestaña)',
    plataforma: isIOS() ? 'iOS' : navigator.platform || '—',
    'safe top':    safe.top,
    'safe bottom': safe.bottom,
    viewport:   vv ? `${Math.round(vv.width)}×${Math.round(vv.height)}` : '—',
    // Con el viewport, para ver cuánto ocupa la barra de estado (el splash
    // de index.html la descuenta para colocar el logo).
    pantalla:   `${screen.width}×${screen.height}`,
    dpr:        window.devicePixelRatio,
    '--kb':     cs.getPropertyValue('--kb').trim() || '0px',
    '--vvh':    cs.getPropertyValue('--vvh').trim() || '—',
  }
}
