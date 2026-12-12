// El color de alguien, para escribir su nombre. Con el estilo «Biblioteca» de
// día se mezcla con tinta (--tinta-nombre en index.css): los tonos claros no
// se leían sobre el papel. Con el de siempre sale tal cual.
export const tintaDe = (color, sin = 'var(--color-ink)') =>
  color ? `color-mix(in srgb, ${color} var(--tinta-nombre, 100%), #2a1d13)` : sin
