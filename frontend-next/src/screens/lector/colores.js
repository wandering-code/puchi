// Los colores de subrayar: cómo se llaman, el de la app y el del papel del lector,
// que con fondo oscuro tiene que dejar leer la letra clara. El primero, el de siempre.
export const COLORES = {
  amarillo: { nombre: 'Amarillo', punto: '#f2c230', claro: '#ffe48f', sepia: '#f2d184', oscuro: '#5c4a1c' },
  verde:    { nombre: 'Verde',    punto: '#63b56b', claro: '#c5ecc0', sepia: '#cbdca0', oscuro: '#27502f' },
  azul:     { nombre: 'Azul',     punto: '#5a9fe0', claro: '#c0e0fb', sepia: '#bfd6d8', oscuro: '#23486b' },
  rosa:     { nombre: 'Rosa',     punto: '#e87ba0', claro: '#fbcbdb', sepia: '#f0c0b8', oscuro: '#693049' },
}
export const PRIMERO = 'amarillo'
export const colorDe = x => COLORES[x?.color] || COLORES[PRIMERO]
