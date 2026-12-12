import { memo, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../platform/auth'
import { IconArrow } from '../../ui/icons'
import { usarEstilo } from '../../screens/luniteca/estantes'
import { Hueco, LuzQueSeApaga, SoloSiCabe, fogonazo, tocable, usarEncendida } from '../comun/encendibles'
import { Acebo, Arbol, Bastones, BolaNieve, Bolas, Bombilla, Casita, COLORES_LUZ, COPOS_BOLA, Gorro, Muneco, Regalo } from './piezas'
import './navidad.css'

// Navidad: del 1 de diciembre a Reyes, cada año. Misma forma que Halloween
// (ver eventos/index.js), con sus propias piezas: nieve, una guirnalda de
// luces bajo la barra, el gorro en el logo, y en la estantería árboles que se
// encienden y apagan con un toque y regalos entre los libros.

// ── Nieve ───────────────────────────────────────────────────────────────
// Sitio `fondo`: pegada a la pantalla, cae por encima de todo sin poder
// tocarse. Pocos copos y pequeños, para que no estorben al leer. Siempre los
// mismos (salen de su número, no del azar).
// Una sola animación por copo (cae y se mece a la vez, navidad.css): cada
// capa animada cuesta memoria de la GPU, y en iOS, si se acaba, Safari deja de
// pintar capas a ratos (pasó con la guirnalda al volver de un libro).
const COPOS = Array.from({ length: 20 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100}%`,
  tam: 2.5 + (i % 4) * 1.1,
  dura: `${10 + (i % 5) * 2.2}s`,
  espera: `${-((i * 3.7) % 20)}s`,
  mece: `${8 + (i % 4) * 4}px`,
  opacidad: 0.55 + (i % 3) * 0.2,
}))

function Fondo() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {COPOS.map((c, i) => (
        <span
          key={i}
          className="nv-cae absolute top-0 block rounded-full"
          style={{
            left: c.left, width: c.tam, height: c.tam, background: 'var(--nv-nieve)', opacity: c.opacidad,
            '--nv-dura': c.dura, '--nv-espera': c.espera, '--nv-mece': c.mece,
          }}
        />
      ))}
    </div>
  )
}

// ── Guirnalda ───────────────────────────────────────────────────────────
// Sitio `cabecera`: un cable de lado a lado colgando bajo la barra de arriba,
// en varios tramos vencidos, con bombillas de colores que titilan. Los tramos
// salen del ancho de la pantalla (uno cada ~130px), para que en el ordenador
// no queden cuatro bombillas sueltas.
const COMBA = 14                         // lo que cuelga cada tramo, en px
const POR_TRAMO = [0.18, 0.39, 0.61, 0.82]

function usarAncho() {
  const [ancho, setAncho] = useState(() => (typeof window === 'undefined' ? 390 : window.innerWidth))
  useEffect(() => {
    const cambiar = () => setAncho(window.innerWidth)
    window.addEventListener('resize', cambiar)
    return () => window.removeEventListener('resize', cambiar)
  }, [])
  return ancho
}

// Las bombillas no se mueven: van quietas (apagadas) y la luz encima, en
// tres capas que titilan solo con opacidad, cada una con un tercio de las
// bombillas. Antes cada bombilla se balanceaba y titilaba por su cuenta: unas
// cuarenta capas animadas encima de toda la pantalla, y en iOS, al abrir un
// libro, Safari se quedaba sin memoria y las bombillas parpadeaban y
// desaparecían.
const CAPAS_LUZ = 3

function Cabecera() {
  const ancho = usarAncho()
  const tramos = Math.max(3, Math.min(12, Math.round(ancho / 130)))
  const w = 100 / tramos
  let cable = ''
  const bombillas = []
  for (let t = 0; t < tramos; t++) {
    const x0 = t * w
    cable += `M${x0} 0Q${x0 + w / 2} ${COMBA * 2} ${x0 + w} 0`
    POR_TRAMO.forEach((p, j) => {
      const n = t * POR_TRAMO.length + j
      // La curva es una parábola: alto 4·comba·p·(1-p); la bombilla se ladea
      // un poco con la pendiente del cable, como si colgara de él.
      const pendiente = (4 * COMBA * (1 - 2 * p)) / ((ancho * w) / 100)
      bombillas.push({
        n,
        left: `${x0 + p * w}%`,
        top: 4 * COMBA * p * (1 - p),
        giro: `rotate(${(Math.atan(pendiente) * 180 / Math.PI) * 0.6}deg)`,
        color: COLORES_LUZ[n % COLORES_LUZ.length],
      })
    })
  }
  const colocar = b => ({ left: b.left, top: b.top, marginLeft: -4, width: 8, height: 13, transform: b.giro, transformOrigin: '50% 0' })
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0"
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 3.5rem - 1px)', height: COMBA + 16 }}
    >
      <svg viewBox={`0 0 100 ${COMBA + 2}`} preserveAspectRatio="none" className="absolute inset-x-0 top-0 w-full" style={{ height: COMBA + 2 }}>
        <path d={cable} fill="none" stroke="var(--nv-cable)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      </svg>
      {bombillas.map(b => (
        <Bombilla key={b.n} className="absolute block" style={colocar(b)} />
      ))}
      {Array.from({ length: CAPAS_LUZ }, (_, g) => (
        <div key={g} className="nv-titila absolute inset-0" style={{ animationDelay: `${-g * 0.8}s` }}>
          {bombillas.filter(b => b.n % CAPAS_LUZ === g).map(b => (
            <Bombilla key={b.n} luz color={b.color} className="absolute block" style={colocar(b)} />
          ))}
        </div>
      ))}
    </div>
  )
}

// Encima del logo, un poco ladeado. El logo le deja el hueco (ui/Logo.jsx).
function Logo() {
  return (
    <Gorro
      className="pointer-events-none absolute"
      style={{ width: '80%', left: '16%', top: '-40%', transform: 'rotate(12deg)' }}
    />
  )
}

function Menu() {
  return (
    <p className="mt-1 text-[10px] font-semibold uppercase leading-none tracking-[0.16em] text-accent">
      Edición Navidad
    </p>
  )
}

function MenuFondo() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <Acebo className="absolute right-4 h-8 w-12 rotate-[-8deg]" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 14px)' }} />
      {/* z-[2]: por encima de la lista de secciones, que va después y si no
          se quedaría con el toque. */}
      <div className="absolute bottom-[84px] right-4 z-[2] flex items-end" style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        <RegaloQueSalta papel="c" ancho={22} />
        <ArbolEncendible clave="menu" alto={64} />
      </div>
    </div>
  )
}

// ── Cuenta atrás ────────────────────────────────────────────────────────
// La temporada tiene varias noches: Nochebuena, Nochevieja y Reyes. La
// tarjeta de Inicio cuenta hasta la siguiente.
const DIA = 86400000
function siguienteFiesta(fecha = new Date()) {
  const hoy = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate())
  const y = hoy.getMonth() === 0 ? hoy.getFullYear() - 1 : hoy.getFullYear()   // el año en que empezó la temporada
  const fiestas = [
    { dia: new Date(y, 11, 24), antes: 'Nochebuena', hoy: 'Esta noche es Nochebuena' },
    { dia: new Date(y, 11, 25), antes: 'Navidad', hoy: '¡Feliz Navidad!' },
    { dia: new Date(y, 11, 31), antes: 'Nochevieja', hoy: 'Esta noche es Nochevieja' },
    { dia: new Date(y + 1, 0, 1), antes: 'Año Nuevo', hoy: '¡Feliz año nuevo!' },
    { dia: new Date(y + 1, 0, 5), antes: 'la noche de Reyes', hoy: 'Esta noche vienen los Reyes' },
    { dia: new Date(y + 1, 0, 6), antes: 'Reyes', hoy: '¡Feliz día de Reyes!' },
  ]
  for (const f of fiestas) {
    const faltan = Math.round((f.dia - hoy) / DIA)
    if (faltan === 0) return f.hoy
    if (faltan === 1) return f.antes === 'Navidad' ? 'Mañana es Navidad' : `Mañana es ${f.antes}`
    if (faltan > 1) return `Faltan ${faltan} días para ${f.antes}`
  }
  // Fuera de temporada (el admin la ha puesto en otra fecha).
  return 'Puchi se ha vestido de Navidad'
}

function Inicio() {
  const { player } = useAuth()
  const aMano = usarEstilo() === 'biblioteca'
  return (
    <section
      data-pieza="postal"
      className="entra relative mb-6 overflow-hidden rounded-xl3 border border-accent-line bg-accent-soft p-4 pr-24"
      style={{ '--entra-desde': 'translateY(10px)', '--entra-dura': '300ms' }}
    >
      <Acebo className="pointer-events-none absolute right-2 top-2 h-7 w-10 rotate-[10deg]" />
      <div className="absolute bottom-3 right-4 flex items-end">
        <RegaloQueSalta papel="a" ancho={26} />
        <ArbolEncendible clave="inicio" alto={76} />
      </div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Temporada</p>
      <h3 className="mt-1 font-display text-[19px] font-bold leading-tight tracking-[-0.01em]">{siguienteFiesta()}</h3>
      <p className="mt-1.5 text-[13px] leading-relaxed text-ink-dim">
        {aMano ? `Puchi se ha puesto el gorro, ${player?.name}: está nevando y hay adornos de Navidad para tu estantería. Ponlos donde quieras con el botón de la planta.` : `Puchi se ha puesto el gorro, ${player?.name}: está nevando y tu estantería se ha llenado de adornos. Los árboles y las casitas se encienden y se apagan tocándolos.`}
      </p>
      <Link to="/ajustes" className="mt-2.5 inline-flex items-center gap-1.5 text-[12px] font-semibold text-accent">
        Se puede quitar en Ajustes
        <IconArrow className="h-3.5 w-3.5" />
      </Link>
    </section>
  )
}

// ── Lo que se toca ──────────────────────────────────────────────────────
// Árbol — se enciende y se apaga con un toque y se queda como lo dejaste (va
// con la cuenta: comun/encendibles.jsx). Al apagarse, un estremecimiento y las
// luces se funden; al encenderse, se estira un poco y la luz da un fogonazo.
const MOVIMIENTO_ARBOL = {
  apagar: [
    { transform: 'rotate(0deg)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(2.5deg)' },
    { transform: 'rotate(-1.5deg)' }, { transform: 'rotate(0deg)' },
  ],
  encender: [
    { transform: 'scale(1, 1)' }, { transform: 'scale(1.06, 0.92)', offset: 0.2 },
    { transform: 'scale(0.96, 1.07)', offset: 0.5 }, { transform: 'scale(1.02, 0.98)', offset: 0.75 },
    { transform: 'scale(1, 1)' },
  ],
  dura: 600,
}

function ArbolEncendible({ clave, alto = 80, retraso = 0 }) {
  const { encendida, alternar, pieza, luz } = usarEncendida(clave, MOVIMIENTO_ARBOL, (sigue, refs) => {
    if (sigue) fogonazo(refs.luz)
  })
  const ancho = Math.round(alto * 40 / 56)
  return (
    <span className="relative block shrink-0" style={{ width: ancho, height: alto }}>
      <LuzQueSeApaga capa={luz} encendida={encendida} y="52%" tam={alto * 1.9} retraso={retraso} />
      <button ref={pieza} type="button" onClick={alternar} aria-label={encendida ? 'Apagar el árbol' : 'Encender el árbol'} className={tocable}>
        <Arbol encendida={encendida} className="h-full w-full" />
      </button>
    </span>
  )
}

// Regalo — no se enciende, pero al tocarlo da un saltito, como si dentro hubiera
// algo vivo. No se guarda nada.
const SALTITO = [
  { transform: 'translateY(0) scale(1, 1)' }, { transform: 'translateY(0) scale(1.1, 0.86)', offset: 0.15 },
  { transform: 'translateY(-12px) scale(0.94, 1.08) rotate(-4deg)', offset: 0.45 },
  { transform: 'translateY(0) scale(1.08, 0.92)', offset: 0.75 }, { transform: 'translateY(0) scale(1, 1)' },
]

// Lo que no se enciende: al tocarlo hace su movimiento y ya. `style` es para
// la caja de fuera (márgenes); tamaño en px.
function Tocable({ ancho, alto = ancho, etiqueta, movimiento, dura = 560, alTocar, style, children }) {
  const caja = useRef(null)
  const tocar = () => {
    caja.current?.animate(movimiento, { duration: dura, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
    alTocar?.()
  }
  return (
    <span className="relative block shrink-0" style={{ width: ancho, height: alto, ...style }}>
      <button ref={caja} type="button" onClick={tocar} aria-label={etiqueta} className={tocable}>
        {children}
      </button>
    </span>
  )
}

function RegaloQueSalta({ papel = 'a', ancho = 30, lazo = true, style }) {
  return (
    <Tocable ancho={ancho} etiqueta="Agitar el regalo" movimiento={SALTITO} style={style}>
      <Regalo papel={`var(--nv-regalo-${papel})`} cinta={`var(--nv-cinta-${papel})`} lazo={lazo} className="h-full w-full" />
    </Tocable>
  )
}

// Dos regalos apilados: el de abajo sin lazo y el pequeño apoyado en su tapa
// (la tapa empieza a 9/30 del alto del dibujo; lo de encima es aire).
function Pila({ abajo, arriba, grande = 34, pequeno = 22 }) {
  return (
    <span className="flex flex-col items-center">
      <RegaloQueSalta papel={arriba} ancho={pequeno} style={{ marginBottom: -Math.round(grande * 9 / 30) }} />
      <RegaloQueSalta papel={abajo} ancho={grande} lazo={false} />
    </span>
  )
}

// Muñeco de nieve — se bambolea sobre su base.
const BAMBOLEO = [
  { transform: 'rotate(0deg)' }, { transform: 'rotate(-7deg)' }, { transform: 'rotate(5deg)' },
  { transform: 'rotate(-2.5deg)' }, { transform: 'rotate(0deg)' },
]
function MunecoQueSeMece({ alto = 60 }) {
  return (
    <Tocable ancho={Math.round(alto * 30 / 44)} alto={alto} etiqueta="Mover el muñeco de nieve" movimiento={BAMBOLEO} dura={700}>
      <Muneco className="h-full w-full" />
    </Tocable>
  )
}

// Bola de nieve — se agita y los copos de dentro suben y vuelven a caer.
const AGITAR = [
  { transform: 'translateX(0) rotate(0deg)' }, { transform: 'translateX(-3px) rotate(-6deg)', offset: 0.2 },
  { transform: 'translateX(3px) rotate(6deg)', offset: 0.45 }, { transform: 'translateX(-1.5px) rotate(-2deg)', offset: 0.7 },
  { transform: 'translateX(0) rotate(0deg)' },
]
function BolaQueNieva({ alto = 48 }) {
  const copos = useRef(null)
  const nevar = () => {
    const hijos = copos.current?.children ?? []
    Array.from(hijos).forEach((c, i) => {
      const dx = ((i * 5) % 7) - 3
      c.animate(
        [{ transform: 'translate(0, 0)' }, { transform: `translate(${dx}px, -6px)`, offset: 0.3 }, { transform: 'translate(0, 0)' }],
        { duration: 1600 + (i % 3) * 300, delay: 120 + i * 40, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      )
    })
  }
  return (
    <Tocable ancho={Math.round(alto * 30 / 36)} alto={alto} etiqueta="Agitar la bola de nieve" movimiento={AGITAR} dura={520} alTocar={nevar}>
      <BolaNieve copos={copos} className="h-full w-full" />
    </Tocable>
  )
}

// Casita de jengibre — como el árbol: las ventanas se encienden y se apagan.
function CasitaEncendible({ clave, alto = 44, retraso = 0 }) {
  const { encendida, alternar, pieza, luz } = usarEncendida(clave, MOVIMIENTO_ARBOL, (sigue, refs) => {
    if (sigue) fogonazo(refs.luz)
  })
  const ancho = Math.round(alto * 36 / 34)
  return (
    <span className="relative block shrink-0" style={{ width: ancho, height: alto }}>
      <LuzQueSeApaga capa={luz} encendida={encendida} y="70%" tam={alto * 1.8} retraso={retraso} />
      <button ref={pieza} type="button" onClick={alternar} aria-label={encendida ? 'Apagar la casita' : 'Encender la casita'} className={tocable}>
        <Casita encendida={encendida} className="h-full w-full" />
      </button>
    </span>
  )
}

function TarroDeBastones({ alto = 50 }) {
  return (
    <Tocable ancho={Math.round(alto * 28 / 40)} alto={alto} etiqueta="Mover el tarro" movimiento={BAMBOLEO}>
      <Bastones className="h-full w-full" />
    </Tocable>
  )
}

function CuencoDeBolas({ ancho = 34 }) {
  return (
    <Tocable ancho={ancho} alto={Math.round(ancho * 31 / 30)} etiqueta="Mover las bolas" movimiento={SALTITO}>
      <Bolas className="h-full w-full" />
    </Tocable>
  )
}

// ── En la estantería ────────────────────────────────────────────────────
const PAPELES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

// Al final de cada estantería, el árbol grande con los regalos a sus pies, si
// cabe detrás del último libro (SoloSiCabe).
function Balda({ alto, clave }) {
  return (
    <SoloSiCabe>
      <Hueco alto={alto}>
        <ArbolEncendible clave={`${clave}-arbol`} alto={104} />
        <RegaloQueSalta papel="e" ancho={30} style={{ marginLeft: -8 }} />
        <RegaloQueSalta papel="f" ancho={22} />
      </Hueco>
    </SoloSiCabe>
  )
}

// Entre los libros, de vez en cuando, algo apoyado: uno cada SEPARACION
// libros, y cada vez una cosa distinta, en este orden, para que no salgan dos
// árboles seguidos. Siempre en los mismos sitios (sale de la posición del
// libro, no del azar). Memo: hay uno por libro y casi todos no pintan nada.
const SEPARACION = 7
const COSAS = [
  ({ papel, otro }) => <><RegaloQueSalta papel={papel} ancho={32} /><RegaloQueSalta papel={otro} ancho={22} /></>,
  () => <MunecoQueSeMece alto={62} />,
  ({ clave, retraso }) => <ArbolEncendible clave={`libro-${clave}`} alto={72} retraso={retraso} />,
  () => <BolaQueNieva alto={46} />,
  ({ papel, otro }) => <Pila abajo={papel} arriba={otro} />,
  ({ clave, retraso }) => <CasitaEncendible clave={`casita-${clave}`} alto={46} retraso={retraso} />,
  () => <TarroDeBastones alto={52} />,
  () => <CuencoDeBolas ancho={34} />,
]

const EntreLibros = memo(function EntreLibros({ indice, alto, clave }) {
  if (indice % SEPARACION !== 3) return null
  const n = Math.floor(indice / SEPARACION)
  const Cosa = COSAS[n % COSAS.length]
  // Los regalos caen siempre en la misma casilla de COSAS: el color se
  // desplaza en cada vuelta para que no salgan siempre los mismos papeles.
  const k = n + Math.floor(n / COSAS.length) * 3
  return (
    <Hueco alto={alto}>
      <Cosa
        clave={clave}
        papel={PAPELES[k % PAPELES.length]}
        otro={PAPELES[(k + 3) % PAPELES.length]}
        retraso={-((indice * 0.37) % 2.8)}
      />
    </Hueco>
  )
})

export default {
  id: 'navidad',
  nombre: 'Navidad',
  desde: '12-01',
  hasta: '01-06',
  // Lo que se cuenta en Ajustes junto al interruptor.
  descripcion: 'Nieve, luces y regalos por toda la app, en rojo y verde. Se adapta al tema claro y al oscuro.',
  // La barra de estado de iOS, a juego con --color-bg de cada tema.
  barra: { claro: '#f3efe7', oscuro: '#0d1517' },
  // En el estilo Biblioteca, lo de la estantería (balda y entreLibros) no sale
  // solo: cada uno lo pone donde quiere (screens/luniteca/decoracion/temporada.jsx).
  enCatalogo: true,
  adornos: { fondo: Fondo, cabecera: Cabecera, logo: Logo, menu: Menu, menuFondo: MenuFondo, inicio: Inicio, balda: Balda, entreLibros: EntreLibros },
}
