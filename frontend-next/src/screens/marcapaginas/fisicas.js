// Lo que se mueve un marcapáginas de cordón cuando se gira el libro con el dedo
// (`fisicas` en catalogo.js; uno de cartón va tieso y no pasa por aquí).
//
// Lo de abajo cuelga: un péndulo de dos tramos, el cordón y lo que lleva atado, que
// tira siempre hacia el suelo aunque el libro se incline. Lo de arriba se tiene
// sobre un trozo corto de cordón, y se bambolea como con un muelle. Y los dos
// tardan en girar con el libro, que el cordón se retuerce.
//
// En milímetros y segundos, con los ejes de la pantalla (y hacia abajo), y sin
// contar del todo el vuelo del libro, que los lanzaría.
const PESO = 5200, ROCE = 1.9, PASO = 1 / 240, VUELO = .25
const MUELLE = 330, FRENO = 6.5, TORSION = 60, FRENO_TORSION = 3.4, TORSION_ARRIBA = 260, FRENO_ARRIBA = 7
const TOPE = 65, TOPE_ARRIBA = 32
const suma = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const largo = a => Math.hypot(a[0], a[1], a[2]) || 1e-9
const unidad = a => { const l = largo(a); return [a[0] / l, a[1] / l, a[2] / l] }
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const mezcla = (a, b, k) => unidad([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k])
const girar = (G, [x, y, z]) => [G.m11 * x + G.m21 * y + G.m31 * z, G.m12 * x + G.m22 * y + G.m32 * z, G.m13 * x + G.m23 * y + G.m33 * z]
// La dirección `d`, sin separarse de `eje` más de esos grados.
function topar(d, eje, grados) {
  const c = punto(d, eje), tope = Math.cos(grados * Math.PI / 180)
  if (c >= tope) return d
  const lado = unidad(suma(d, eje, -c))
  return suma([eje[0] * tope, eje[1] * tope, eje[2] * tope], lado, Math.sin(grados * Math.PI / 180))
}
// El giro que lleva el eje Y a la dirección `d`, con `vuelta` grados sobre sí mismo.
const orientar = (d, vuelta) => {
  const e = Math.hypot(d[0], d[2]), m = new DOMMatrix()
  if (e > 1e-6) m.rotateAxisAngleSelf(d[2], 0, -d[0], Math.atan2(e, d[1]) * 180 / Math.PI)
  return m.rotateAxisAngleSelf(0, 1, 0, vuelta)
}
const ABAJO = [0, 1, 0]

// `arriba` y `abajo`: dónde sale el cordón del libro, en milímetros desde su centro.
// `cuelga`, lo que sale por abajo; `cuerpo`, de ahí al peso; `alza`, lo de arriba.
export function crearFisicas({ cuelga, cuerpo, alza }) {
  let antes = 0, e = null, sobra = 0, previo = null
  const poner = o => { e = { codo: suma(o.B, ABAJO, cuelga), peso: suma(o.B, ABAJO, cuelga + cuerpo), taza: suma(o.A, o.sube, alza), v: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], giro: o.vuelta, vGiro: 0, giroA: o.vuelta, vGiroA: 0 } }
  const dar = (o, dt) => {
    // Lo que gira: al soltar el libro, `vuelta` puede dar un salto de 360.
    for (const k of ['giro', 'giroA']) while (Math.abs(o.vuelta - e[k]) > 200) e[k] += o.vuelta > e[k] ? 360 : -360
    e.vGiro += ((o.vuelta - e.giro) * TORSION - e.vGiro * FRENO_TORSION) * dt; e.giro += e.vGiro * dt
    e.vGiroA += ((o.vuelta - e.giroA) * TORSION_ARRIBA - e.vGiroA * FRENO_ARRIBA) * dt; e.giroA += e.vGiroA * dt
    const roce = Math.exp(-ROCE * dt), [vc, vp, vt] = e.v
    const codo = suma(e.codo, vc, dt * roce), peso = suma(e.peso, vp, dt * roce)
    codo[1] += PESO * dt * dt; peso[1] += PESO * dt * dt
    // El cordón no estira: unas cuantas vueltas bastan para que cuadren los dos.
    let c = codo, p = peso
    for (let n = 0; n < 6; n++) {
      c = suma(o.B, topar(unidad(suma(c, o.B, -1)), ABAJO, TOPE), cuelga)
      const d = suma(p, c, -1), l = largo(d), falta = (l - cuerpo) / l
      // Lo atado pesa mucho más que el cordón, que es quien se aparta.
      c = suma(c, d, falta * .85); p = suma(p, d, -falta * .15)
    }
    c = suma(o.B, unidad(suma(c, o.B, -1)), cuelga)
    p = suma(c, topar(unidad(suma(p, c, -1)), ABAJO, TOPE), cuerpo)
    e.v[0] = suma([0, 0, 0], suma(c, e.codo, -1), 1 / dt); e.v[1] = suma([0, 0, 0], suma(p, e.peso, -1), 1 / dt)
    e.codo = c; e.peso = p
    const quiere = suma(o.A, o.sube, alza), fuerza = suma(quiere, e.taza, -1)
    const v = suma(suma(vt, fuerza, MUELLE * dt), vt, -FRENO * dt)
    const t = suma(o.A, topar(unidad(suma(suma(e.taza, v, dt), o.A, -1)), o.sube, TOPE_ARRIBA), alza)
    e.v[2] = suma([0, 0, 0], suma(t, e.taza, -1), 1 / dt); e.taza = t
  }
  return {
    // `G`: el giro del libro; `vuelta`, sus grados sobre el eje vertical; `tras`, dónde
    // va por la pantalla; `calma`, de 1 (suelto) a 0 (quieto, como en la ficha).
    // Devuelve cómo va cada pieza, visto desde el propio libro.
    mover({ G, vuelta, tras, arriba, abajo, calma = 1, ahora = performance.now() }) {
      const va = [tras[0] * VUELO, tras[1] * VUELO, tras[2] * VUELO]
      const o = { A: suma(girar(G, arriba), va), B: suma(girar(G, abajo), va), sube: girar(G, [0, -1, 0]), vuelta }
      const dt = (ahora - antes) / 1000
      antes = ahora
      if (!e || dt > .3) { poner(o); sobra = 0 } else {
        // El dedo mueve el libro a saltos, uno por cuadro: se reparte entre los pasos.
        sobra += Math.min(dt, .06)
        const n = Math.floor(sobra / PASO), en = (a, b, k) => suma(a, suma(b, a, -1), k)
        sobra -= n * PASO
        for (let i = 1; i <= n; i++) { const k = i / n; dar({ A: en(previo.A, o.A, k), B: en(previo.B, o.B, k), sube: mezcla(previo.sube, o.sube, k), vuelta: Math.abs(o.vuelta - previo.vuelta) > 200 ? o.vuelta : previo.vuelta + (o.vuelta - previo.vuelta) * k }, PASO) }
        if (!n) return this.ultima
      }
      previo = o
      const baja = girar(G, ABAJO), alReves = G.inverse()
      const cordon = mezcla(baja, unidad(suma(e.codo, o.B, -1)), calma), cuelgue = mezcla(baja, unidad(suma(e.peso, e.codo, -1)), calma)
      const tieso = unidad(suma(e.taza, o.A, -1)), alza_ = mezcla(baja, [-tieso[0], -tieso[1], -tieso[2]], calma)
      const g = vuelta + (e.giro - vuelta) * calma, ga = vuelta + (e.giroA - vuelta) * calma
      const desde = d => girar(alReves, d)
      return (this.ultima = {
        arriba: alReves.multiply(orientar(alza_, ga)), cordon: alReves.multiply(orientar(cordon, g)), abajo: alReves.multiply(orientar(cuelgue, g)),
        codo: desde(cordon),
      })
    },
    ultima: null,
  }
}
