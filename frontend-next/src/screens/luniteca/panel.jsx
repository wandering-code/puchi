import { useEffect, useRef } from 'react'
import { usarPreferencia } from '../../platform/preferencias'
import { IconLuna } from '../../ui/icons'
import { usarBiblioteca } from './estantes'

// PRUEBA (2026-10-18, #79): la cabecera de las estanterías (Luniteca y el
// club) como un panel teñido del color de la app, con una luna de fondo, que
// acaba en la barra de herramientas con las esquinas redondeadas. Se enciende
// en Ajustes y va con la cuenta; apagado, la de antes.

export const TINTE = 'bg-[color-mix(in_srgb,var(--color-accent)_11%,var(--color-bg))]'
// El mismo color, para un `style`.
export const COLOR_TINTE = 'color-mix(in srgb, var(--color-accent) 11%, var(--color-bg))'
// El fondo de la zona que se desplaza bajo una cabecera teñida: ver usarPanel.
export const FONDO_REBOTE = `linear-gradient(to bottom, ${COLOR_TINTE} 50%, var(--color-bg) 50%)`
const PANEL = `${TINTE} rounded-b-[26px] shadow-[0_10px_24px_-14px_rgb(var(--color-sombra)/.45)]`

export function usarCabeceraConPanel() {
  return usarPreferencia('luniteca_cabecera_panel', false)
}

// Todo lo que cambia con el panel puesto. `listo`: si la pantalla ya ha
// pintado su contenido (antes, `raiz` no apunta a nada).
export function usarPanel(listo = true) {
  const [elegido] = usarCabeceraConPanel()
  const mueble = usarBiblioteca()
  const conPanel = elegido && !mueble
  const raiz = useRef(null)

  // El rebote del iPhone al tirar hacia abajo estando arriba deja ver el
  // fondo de la zona que se desplaza, no lo que hay por encima de la cabecera
  // (eso iOS no lo pinta: probado). Así que, con el panel, ese fondo es del
  // tinte en su mitad de arriba y la pantalla lleva el suyo propio encima.
  useEffect(() => {
    const zona = conPanel && listo && raiz.current?.closest('[data-scroll="pantalla"]')
    if (!zona) return
    zona.style.background = FONDO_REBOTE
    return () => { zona.style.background = '' }
  }, [conPanel, listo])

  // PRUEBA: con el estilo «Biblioteca», lo que asoma por arriba y por abajo al
  // estirar (el rebote de iOS) es la madera de la corona con su veta, y en un
  // monitor ancho la pared. Con clase, por eso (index.css, rebote-biblioteca).
  useEffect(() => {
    const zona = mueble && listo && raiz.current?.closest('[data-scroll="pantalla"]')
    if (!zona) return
    zona.classList.add('rebote-biblioteca')
    return () => zona.classList.remove('rebote-biblioteca')
  }, [mueble, listo])

  // La estantería como mueble. [contain:paint] aísla su pintado: sin él,
  // cualquier cambio de alto del contenido desplazable (el hueco del teclado al
  // tocar la lupa, ver hueco-kb en Shell.jsx) obligaba a Safari a repintar
  // entera la parte visible, 100-150 ms con la madera y las sombras (medido en
  // el simulador: de 24 teselas repintadas a 2). Recorta como overflow-clip,
  // que se queda para la prolongación del zócalo. Ojo: hace de contenedor de
  // cualquier position:fixed de dentro (el indicador de ZonaDeVista va por eso
  // en un portal).
  if (mueble) {
    return {
      conPanel,
      raiz,
      mueble,
      estilo: 'biblioteca',
      claseRaiz: '-mx-5 min-h-full px-5 py-6 [contain:paint] fondo-corona overflow-clip',
      claseCabecera: 'corona relative -mx-5 -mt-6 px-5 pb-3 pt-6',
      barra: 'corona-barra',
      desdeTitulos: 'top-14',
    }
  }

  return {
    conPanel,
    raiz,
    claseRaiz: conPanel ? '-mx-5 min-h-full bg-bg px-5 py-6' : 'py-6',
    claseCabecera: conPanel ? `relative -mx-5 -mt-6 px-5 pb-3 pt-6 ${TINTE}` : 'mb-4',
    // El fondo de la barra de herramientas (ver Herramientas en Luniteca.jsx).
    barra: conPanel ? PANEL : null,
    // Con el panel la barra mide 60px y no 56: los títulos pegados, debajo.
    desdeTitulos: conPanel ? 'top-[60px]' : 'top-14',
  }
}

export function LunaDelPanel({ conPanel }) {
  if (!conPanel) return null
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <IconLuna className="absolute -right-6 -top-4 h-40 w-40 text-accent opacity-[0.09]" />
    </div>
  )
}
