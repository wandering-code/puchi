import { Vela } from '../../../eventos/comun/piezas'
import { Calabaza, Murcielago, Sombrero } from '../../../eventos/halloween/piezas'
import { Arbol, Bastones, BolaNieve, Bolas, Casita, Muneco, Regalo } from '../../../eventos/navidad/piezas'

// Los adornos de Navidad y de Halloween, para ponerlos uno donde quiera. Son
// los dibujos de cada evento (src/eventos), con sus colores (--nv-* y --hw-*,
// que solo existen mientras está puesto): por eso solo salen en el catálogo y en la balda en su
// temporada (`evento`). Fuera de ella se quedan guardados, y al año siguiente
// vuelven a su sitio.

// Como G en piezas.jsx, pero para una caja en vez de un trozo de dibujo.
function Caja({ a, r, o = '50% 100%', className = '', style, children }) {
  return (
    <span className={`deco-g block h-full w-full ${className}`} style={{ '--g': a, '--r': r && `${r}deg`, transformOrigin: o, ...style }}>
      {children}
    </span>
  )
}
const lleno = 'block h-full w-full'
const PAPELES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
function Paquete({ n, lazo = true, espera = 0, style }) {
  const p = PAPELES[n % PAPELES.length]
  return (
    <span className="absolute block" style={style}>
      <Caja a={`deco-salto 620ms ${espera}ms cubic-bezier(.3, .7, .4, 1)`}>
        <Regalo papel={`var(--nv-regalo-${p})`} cinta={`var(--nv-cinta-${p})`} lazo={lazo} className={lleno} />
      </Caja>
    </span>
  )
}

const comun = { grupo: 'navidad', evento: 'navidad' }
export const PIEZAS_NAVIDAD = {
  arbol: {
    ...comun, nombre: 'Árbol de Navidad', w: 84, h: 118, colores: 1, dura: 1300, luz: { x: '50%', y: '52%', tam: 1.7 },
    Dibujo: ({ encendida }) => <Caja a="deco-mece 1200ms ease-in-out" r={4}><Arbol encendida={encendida} className={lleno} /></Caja>,
  },
  regalo: {
    ...comun, nombre: 'Regalo', w: 38, h: 38, colores: 8, dura: 700, dice: 'Agitar el regalo',
    Dibujo: ({ v }) => <Paquete n={v} style={{ inset: 0 }} />,
  },
  regalos: {
    ...comun, nombre: 'Montón de regalos', w: 88, h: 64, colores: 8, dura: 950, dice: 'Agitar los regalos',
    Dibujo: ({ v }) => (
      <span className="relative block h-full w-full">
        <Paquete n={v + 2} espera={140} style={{ left: '9%', bottom: '45%', width: '32%', height: '44%' }} />
        <Paquete n={v} lazo={false} style={{ left: 0, bottom: 0, width: '50%', height: '68.75%' }} />
        <Paquete n={v + 4} espera={260} style={{ right: 0, bottom: 0, width: '45%', height: '62%' }} />
      </span>
    ),
  },
  muneco: {
    ...comun, nombre: 'Muñeco de nieve', w: 52, h: 76, colores: 1, dura: 1200, dice: 'Mover el muñeco de nieve',
    Dibujo: () => <Caja a="deco-mece 1100ms ease-in-out" r={-8}><Muneco className={lleno} /></Caja>,
  },
  bolanieve: {
    ...comun, nombre: 'Bola de nieve', w: 50, h: 60, colores: 1, dura: 2500, dice: 'Agitar la bola de nieve',
    Dibujo: () => <Caja a="deco-agita 560ms ease-in-out"><BolaNieve className={`${lleno} deco-nieva`} /></Caja>,
  },
  casita: {
    ...comun, nombre: 'Casita de jengibre', w: 68, h: 64, colores: 1, dura: 700, luz: { x: '50%', y: '70%', tam: 1.8 },
    Dibujo: ({ encendida }) => <Caja a="deco-salto 620ms ease-in-out"><Casita encendida={encendida} className={lleno} /></Caja>,
  },
  bastones: {
    ...comun, nombre: 'Tarro de bastones', w: 42, h: 60, colores: 1, dura: 1100, dice: 'Mover el tarro',
    Dibujo: () => <Caja a="deco-mece 1000ms ease-in-out" r={6}><Bastones className={lleno} /></Caja>,
  },
  bolas: {
    ...comun, nombre: 'Cuenco de bolas', w: 46, h: 48, colores: 1, dura: 700, dice: 'Mover las bolas',
    Dibujo: () => <Caja a="deco-salto 620ms ease-in-out"><Bolas className={lleno} /></Caja>,
  },
}

const deHalloween = { grupo: 'halloween', evento: 'halloween', colores: 1 }
const suelta = (izquierda, w, h, y = 0) => ({ left: `${izquierda}%`, bottom: `${y}%`, width: `${w}%`, height: `${h}%` })
export const PIEZAS_HALLOWEEN = {
  calabaza: {
    ...deHalloween, nombre: 'Calabaza', w: 78, h: 65, dura: 700, luz: { x: '50%', y: '58%', tam: 2.9 },
    Dibujo: ({ encendida }) => <Caja a="deco-salto 620ms ease-in-out"><Calabaza encendida={encendida} className={lleno} /></Caja>,
  },
  // Una tallada entre dos enteras.
  calabazas: {
    ...deHalloween, nombre: 'Calabazas', w: 124, h: 72, dura: 1000, luz: { x: '50%', y: '62%', tam: 2.4 },
    Dibujo: ({ encendida }) => (
      <span className="relative block h-full w-full">
        <span className="absolute block" style={suelta(0, 36, 51.7)}><Caja a="deco-salto 620ms 120ms ease-in-out"><Calabaza cara={false} className={lleno} /></Caja></span>
        <span className="absolute block" style={suelta(68, 32, 45.9)}><Caja a="deco-salto 620ms 240ms ease-in-out"><Calabaza cara={false} className={lleno} /></Caja></span>
        <span className="absolute block" style={suelta(19, 62, 89)}><Caja a="deco-salto 620ms ease-in-out"><Calabaza encendida={encendida} className={lleno} /></Caja></span>
      </span>
    ),
  },
  velashw: {
    ...deHalloween, nombre: 'Velas de cera', w: 50, h: 70, dura: 300, luz: { x: '45%', y: '24%', tam: 2.2 }, humo: [['28%', '30%'], ['78%', '56%']],
    Dibujo: ({ encendida }) => (
      <span className="relative block h-full w-full">
        <span className="absolute block" style={suelta(0, 56, 100)}><Vela alto={26} encendida={encendida} className={lleno} /></span>
        <span className="absolute block" style={suelta(56, 44, 78.6)}><Vela alto={20} encendida={encendida} className={lleno} /></span>
      </span>
    ),
  },
  // Al tocarlo sale volando un murciélago.
  sombrero: {
    ...deHalloween, nombre: 'Sombrero de bruja', w: 84, h: 63, dura: 2100, dice: 'Mirar dentro del sombrero',
    Dibujo: () => (
      <span className="relative block h-full w-full">
        <span className="absolute block" style={{ left: '24%', top: '20%', width: '52%', height: '28%' }}>
          <Caja a="deco-vuela 2000ms ease-in-out" o="50% 50%" className="deco-oculto"><Murcielago className={lleno} /></Caja>
        </span>
        <span className="absolute inset-0 block"><Caja a="deco-salto 620ms ease-in-out"><Sombrero className={lleno} /></Caja></span>
      </span>
    ),
  },
}
