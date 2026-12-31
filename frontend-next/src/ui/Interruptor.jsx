import { LLEGADA, enCss } from './curvas'

// Un interruptor de verdad y no un <input type="checkbox">: se toca con el
// pulgar, se ve encendido o apagado de un vistazo y se mueve al cambiar, que
// es lo que confirma que el cambio ha ido. La caja nativa mide 13px en el
// móvil y no se puede teñir con la paleta de la app.
export default function Interruptor({ puesto, onCambiar, etiqueta, nota = null, deshabilitado = false }) {
  return (
    <button
      role="switch"
      aria-checked={puesto}
      disabled={deshabilitado}
      onClick={() => onCambiar(!puesto)}
      className="flex w-full flex-row-reverse items-center gap-4 text-left disabled:opacity-50"
    >
      {/* Todo transform y opacity, a la frecuencia de la pantalla: la bola se
          desliza (antes `layout` de Motion, en JavaScript, a 60 en Safari) y
          el color encendido es una capa encima que aparece con un fundido. */}
      <span className="relative flex h-[30px] w-[50px] shrink-0 items-center rounded-full bg-[color-mix(in_srgb,var(--color-ink)_16%,var(--color-bg))] p-[3px]">
        <span
          aria-hidden
          className="absolute inset-0 rounded-full bg-accent"
          style={{ opacity: puesto ? 1 : 0, transition: `opacity ${enCss(LLEGADA)}` }}
        />
        <span
          className="relative h-6 w-6 rounded-full bg-white shadow-sm"
          style={{ transform: puesto ? 'translateX(20px)' : 'none', transition: `transform ${enCss(LLEGADA)}` }}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold leading-snug text-ink`}>{etiqueta}</span>
        {nota && <span className="mt-0.5 block text-sm leading-snug text-ink-dim">{nota}</span>}
      </span>
    </button>
  )
}
