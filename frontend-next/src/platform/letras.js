// Las letras de «Cantos» no se descargan hasta que hacen falta.
export const cargarLetras = diseno => Promise.all((diseno === 'cantos'
  ? ['800 20px "Sofia Extra"', '400 16px Sofia', '600 16px Sofia', '700 16px Sofia']
  : ['700 20px Gabarito', '400 16px Figtree', '700 16px Figtree']).map(f => document.fonts.load(f))).catch(() => {})
