import { Arbol, Bastones, BolaNieve, Bolas, Casita, Muneco, Regalo } from '../../../eventos/navidad/piezas'

// Los adornos de Navidad, para ponerlos uno donde quiera. Son los dibujos del
// evento (src/eventos/navidad), con sus colores (--nv-*, que solo existen
// mientras está puesto): por eso solo salen en el catálogo y en la balda en su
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
