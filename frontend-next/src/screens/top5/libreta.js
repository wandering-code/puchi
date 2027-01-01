import { crearCurva, enLaHoja, hueco, mallaDe } from './curva'
import { imprimir } from './impresa'
import { levantarPanel, paginaDe, primero } from '../lector/panel'

// El libro abierto de la vitrina, con las páginas de verdad: se abre por donde vas
// y las hojas se pasan con el dedo. Lo mueve motor.js; aquí está qué páginas hay
// puestas y dónde cae cada cosa.
//
// Hay seis páginas: las dos que se ven, las dos de detrás y las dos de delante. Una
// hoja que pasa son dos de ellas, una por cada cara (curva.js). El texto lo reparte lo mismo
// que en el lector (panel.js), a su tamaño y sin girar, en un taller que no se ve:
// en 3D no se puede medir.
const ANCHO = 360, PAPEL = '#fbf7ee'
const ABIERTO = 176
// Al abrirlo, detrás de la tapa van cayendo unas hojas sueltas. La última es la de
// la página por la que se abre.
const SUELTAS = 3, TAPA = .74
const suave = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
const grados = a => a * 180 / Math.PI, radianes = a => a * Math.PI / 180
const igual = (a, b) => a === b || (a && b && a.doc === b.doc && a.pag === b.pag)

// `forma`: lo ancho entre lo alto de una hoja. `numero({ doc, car })`: su página.
export async function crearLibreta({ raiz, forma, docs, cargar, urlDe, numero, parte, empieza }) {
  const alto = Math.round(ANCHO / forma)
  const m = {
    ancho: ANCHO, alto, lado: 32, arriba: 30, abajo: 42, letra: 14.5, interlineado: 1.42, tinta: '#2b2119', fondo: 'transparent',
    acento: '#97451f', mezcla: 'multiply', fuente: 'ui-serif, "New York", "Iowan Old Style", Charter, Georgia, serif',
  }
  let vivo = true
  const taller = document.createElement('div')
  taller.className = 'vit-taller'; taller.inert = true
  raiz.append(taller)

  // ── Los capítulos, repartidos ──
  const repartidos = new Map()
  const traer = n => {
    if (!repartidos.has(n)) {
      repartidos.set(n, (async () => {
        const host = document.createElement('div')
        const p = await levantarPanel({ n, host, datos: await cargar(n), urlDe, m: () => m, montar: () => taller.append(host) })
        return { p, inicios: Array.from({ length: p.paginas }, (_, i) => primero(p, i)) }
      })().catch(e => { repartidos.delete(n); throw e }))
    }
    return repartidos.get(n)
  }
  const despues = async s => s && (s.pag + 1 < (await traer(s.doc)).p.paginas ? { doc: s.doc, pag: s.pag + 1 } : s.doc + 1 < docs ? { doc: s.doc + 1, pag: 0 } : null)
  const antes = async s => s && (s.pag ? { doc: s.doc, pag: s.pag - 1 } : s.doc ? { doc: s.doc - 1, pag: (await traer(s.doc - 1)).p.paginas - 1 } : null)

  // ── Las seis páginas ──
  // Cada una impresa en su lienzo, que es también lo que se curva al pasarla.
  const curva = crearCurva(), escala = Math.min(3, Math.max(2, devicePixelRatio || 1))
  const hacer = (_, i) => {
    const el = document.createElement('div'), lienzo = document.createElement('canvas'), velo = document.createElement('i')
    el.className = 'vit-pagina'
    el.dataset.lado = i % 2 ? 'der' : 'izq'
    Object.assign(el.style, { width: `${ANCHO}px`, height: `${alto}px`, left: `${-ANCHO / 2}px`, top: `${-alto / 2}px`, background: PAPEL, opacity: 0 })
    el.append(lienzo, velo)
    return { el, lienzo, velo, sitio: undefined, texto: null, textura: null, f: el, vista: false, os: null, z: null }
  }
  async function llenar(h, sitio) {
    if (h.sitio !== undefined && igual(h.sitio, sitio)) return
    const { p, inicios } = sitio ? await traer(sitio.doc) : {}
    // Entre una y otra, un respiro: que no se note en lo que se esté moviendo.
    await new Promise(k => setTimeout(k))
    if (!vivo) return
    const texto = sitio && { doc: sitio.doc, car: inicios[sitio.pag] }, n = sitio && numero(texto)
    // Una página del libro puede ser más de una de estas: el número, en la primera.
    const pie = sitio && !(sitio.pag && numero({ doc: sitio.doc, car: inicios[sitio.pag - 1] }) === n) ? n : ''
    imprimir(h.lienzo, p, sitio?.pag, { ancho: ANCHO, alto, escala, papel: PAPEL, izquierda: h.el.dataset.lado === 'izq', pie })
    h.textura = curva?.textura(h.lienzo, h.textura) || null
    h.sitio = sitio
    h.texto = texto
    h.el.dataset.sitio = sitio ? `${sitio.doc}.${sitio.pag}` : ''
    h.el.dataset.pie = pie
  }
  // En orden: [izq. de antes, der. de antes, izquierda, derecha, izq. de luego, der. de luego].
  let seis = Array.from({ length: 6 }, hacer)
  let lista = { 1: false, '-1': false }, vez = 0
  async function lados(t) {
    const poner = async (lado, a, b, i, j) => {
      if (!vivo || t !== vez || lista[lado]) return
      const [x, y] = [seis[i], seis[j]]
      if (a || b) { await llenar(x, a); await llenar(y, b) }
      if (vivo && t === vez) lista[lado] = !!(a || b)
    }
    const izq = seis[2].sitio, der = seis[3].sitio
    try {
      const s = await despues(der)
      await poner(1, s, await despues(s), 4, 5)
      const a = await antes(izq)
      await poner(-1, await antes(a), a, 0, 1)
      // Solo se guardan los capítulos de alrededor.
      if (t !== vez) return
      const cerca = seis.flatMap(h => (h.sitio ? [h.sitio.doc - 1, h.sitio.doc, h.sitio.doc + 1] : []))
      for (const [n, q] of repartidos) if (!cerca.includes(n)) { repartidos.delete(n); q.then(({ p }) => p.host.remove()).catch(() => {}) }
    } catch { /* sin red: no hay más hojas que pasar hasta la próxima */ }
  }
  let trabajo = Promise.resolve()
  // `hecho`: el lado del que se viene, que sigue puesto y se puede volver ya.
  const preparar = hecho => { const t = ++vez; lista = { 1: hecho === 1, '-1': hecho === -1 }; trabajo = trabajo.then(() => t === vez && vivo && lados(t)) }

  // A cuántas hojas de la del marcapáginas se está (hacia delante, más).
  let lejos = 0, enElAire = []
  async function abrirPor({ doc, car }) {
    const { p } = await traer(doc)
    const aqui = { doc, pag: paginaDe(p, car) }
    // La primera del libro cae a la derecha, como en el papel.
    const [izq, der] = await antes(aqui) ? [aqui, await despues(aqui)] : [null, aqui]
    if (seis[2].sitio !== undefined && igual(izq, seis[2].sitio) && igual(der, seis[3].sitio)) { lejos = 0; return }
    vez++
    await trabajo
    lejos = 0
    await llenar(seis[2], izq); await llenar(seis[3], der)
    preparar()
  }
  await abrirPor(empieza)

  // ── Dónde va cada cosa ──
  // `ab`: cuánto está abierto. `pasa`: { lado, f }, la hoja que se está pasando (f,
  // de 0 a 1). La tapa gira por el canto de las hojas que quedan a la derecha, y
  // las que ya se han leído van con ella.
  let sueltas = false
  let leido = parte(seis[2].texto || seis[3].texto)
  const cantos = ['', 'cabeza', 'pies'].map(c => {
    const f = document.createElement('div')
    f.className = 'vit-hojas'; f.dataset.canto = c
    if (c) f.dataset.tumbada = ''
    f.style.opacity = 0
    return { f, c, vista: false, os: null, z: null }
  })
  function geometria(l, va) {
    const ab = suave(va / TAPA), { W, H, D, s, q, h } = l, a = ABIERTO * ab, t = h * Math.max(.02, Math.min(.98, leido)) * Math.min(1, ab * 4)
    const z = D / 2 - q - t, lomo = -W / 2
    const giro = x => new DOMMatrix().translateSelf(lomo, 0, z).rotateAxisAngleSelf(0, 1, 0, -x)
    // La tapa dura asoma alrededor de las hojas; de frente, por la perspectiva, no se veía.
    const asoma = q ? new DOMMatrix().translateSelf(lomo, 0, 0).scaleSelf(1 + .035 * ab, 1 + .035 * ab, 1).translateSelf(-lomo, 0, 0) : new DOMMatrix()
    const hojasIzq = giro(a).translateSelf(-lomo, 0, -z), tapa = hojasIzq.multiply(asoma)
    // El lomo va de una tapa a la otra, por detrás.
    const d = t + q, cx = d * Math.sin(radianes(a)), cz = z + D / 2 + d * Math.cos(radianes(a))
    const delLomo = new DOMMatrix().translateSelf(lomo, 0, -D / 2).rotateAxisAngleSelf(0, 1, 0, -grados(Math.atan2(cx, cz))).scaleSelf(1, 1, Math.max(.01, Math.hypot(cx, cz) / D)).translateSelf(-lomo, 0, D / 2)
    const hojas = new DOMMatrix().translateSelf(0, 0, -h / 2).scaleSelf(1, 1, Math.max(.01, (h - t) / h)).translateSelf(0, 0, h / 2)
    return { va, a, t, z, giro, hojasIzq, tapa, fija: asoma, lomo: delLomo, hojas, w: W - s, alto: H - 2 * s }
  }
  return {
    montar(e) { e.append(...cantos.map(c => c.f), ...seis.map(h => h.el), ...(curva ? [curva.lienzo] : [])) },
    medir(l) {
      const { W, H, D, s, h } = l, q = (D - h) / 2
      for (const c of cantos) {
        const [w, a] = c.c ? [W - s, h] : [h, H - 2 * s]
        Object.assign(c.f.style, { width: `${w}px`, height: `${a}px`, left: `${-w / 2}px`, top: `${-a / 2}px` })
        // Como los de la derecha, con el canto de delante apoyado donde la tapa.
        const pos = new DOMMatrix().translateSelf(0, 0, D / 2 - q)
        c.m = t => { const b = pos.scale(1, 1, Math.max(.001, t / h)).translateSelf(0, 0, -h / 2); return c.c ? b.translateSelf(-s / 2, 0, 0).rotateAxisAngleSelf(1, 0, 0, c.c === 'cabeza' ? 90 : -90).translateSelf(0, 0, H / 2 - s) : b.rotateAxisAngleSelf(0, 1, 0, 90).translateSelf(0, 0, W / 2 - s) }
      }
    },
    geometria,
    // `cara(x, matriz, sombra, orden)` la pinta motor.js, con la perspectiva puesta.
    // `donde`: { M, v, centro, lejos }, lo mismo para las que van curvadas.
    pintar(G, pasa, cara, fuera, donde) {
      const { a, va, giro, w, alto: al } = G, [izqA, derA, izq, der, izqL, derL] = seis
      const delante = x => giro(x).translateSelf(w / 2, 0, .15).scaleSelf(w / ANCHO, al / alto, 1)
      const detras = x => giro(x).translateSelf(w / 2, 0, -.15).rotateAxisAngleSelf(0, 1, 0, 180).scaleSelf(w / ANCHO, al / alto, 1)
      const curvas = curva?.vale()
      // Se decide con la tapa aún encima: a medio abrir, aparecerían de golpe.
      if (va <= .14 || va >= 1) sueltas = curvas && !!derA.sitio && lista[-1]
      const abriendo = va < 1 && sueltas
      const hojas = []
      if (abriendo) for (let j = 0; j < SUELTAS; j++) hojas.push({ f: Math.max(0, Math.min(1, (va - .14 - .11 * j) / .64)), haz: derA.textura, enves: (j === SUELTAS - 1 ? izq : izqA).textura })
      else if (pasa && curvas) hojas.push({ f: pasa.lado > 0 ? pasa.f : 1 - pasa.f, ...(pasa.lado > 0 ? { haz: der.textura, enves: izqL.textura } : { haz: derA.textura, enves: izq.textura }) })
      const quietaI = pasa?.lado < 0 || abriendo ? izqA : izq, quietaD = pasa?.lado > 0 ? derL : der
      const puestas = [quietaI, quietaD], tumbada = .16 * Math.cos(radianes(a / 2)) ** 2
      cara(quietaI, detras(a), tumbada, 6)
      cara(quietaD, delante(0), tumbada, 3)
      if (hojas.length) {
        // Mientras se ve la portada, lo de dentro va por detrás de ella.
        curva.dibujar({ ...donde, M: donde.M.multiply(giro(0)), hojas, abre: radianes(ABIERTO), tope: radianes(a), w, h: al, orden: a < 90 ? 4 : 8 })
      } else {
        curva?.limpiar()
        // Sin WebGL, la hoja gira recta.
        if (pasa) {
          const f = pasa.lado > 0 ? pasa.f : 1 - pasa.f, [haz, enves] = pasa.lado > 0 ? [der, izqL] : [derA, izq]
          cara(haz, delante(a * f), Math.sin(f * Math.PI) * .15, 8); cara(enves, detras(a * f), Math.sin(f * Math.PI) * .15, 8)
          puestas.push(haz, enves)
        }
      }
      enElAire = hojas
      for (const h of seis) if (!puestas.includes(h)) fuera(h)
      for (const c of cantos) cara(c, G.hojasIzq.multiply(c.m(G.t)), 0, 5)
    },
    esconder(fuera) { curva?.limpiar(); for (const x of [...seis, ...cantos]) fuera(x) },
    // El marcapáginas, con el libro abierto: dónde está (desde el centro del libro) y
    // qué lo tapa. El cordón va por el margen, pegado al pliegue. Se queda entre las
    // dos páginas donde se dejó: si se pasa la hoja se va con ella, y al volver, vuelve.
    // `cerrado`: dónde está con el libro cerrado, que de ahí sale.
    marca(G, l, pasa, cerrado) {
      const { a, z, t, w, alto: al } = G, { W, H, D, s, q, h, b, mm } = l, lomo = -W / 2
      const k = a / ABIERTO, sale = Math.min(1, k * 4), r = cerrado.x - lomo + (w * .04 - (cerrado.x - lomo)) * k
      const curvada = f => ({ f, abre: radianes(ABIERTO), tope: radianes(a), w }), hojas = enElAire.map(x => curvada(x.f))
      const f = pasa ? (pasa.lado > 0 ? pasa.f : 1 - pasa.f) : null
      const posada = 1.35 * mm, metida = -2.8 * mm
      let x = r, y = metida, tumba = 0
      const conLaHoja = pasa && (pasa.lado > 0 ? lejos === 0 : lejos === 1)
      if (conLaHoja || lejos > 0) {
        // Con la hoja que pasa, o ya al otro lado: por la cara de la derecha.
        const p = conLaHoja ? enLaHoja(curvada(f), r) : { x: r * Math.cos(radianes(a)), z: r * Math.sin(radianes(a)), a: radianes(a) }
        // Boca abajo, algo más hundido: si no, el cordón se clarea entre las hojas.
        const sobre = posada + 1.3 * mm * Math.max(0, -Math.cos(p.a))
        x = p.x - Math.sin(p.a) * sobre; y = p.z + Math.cos(p.a) * sobre; tumba = p.a
      } else if (lejos === 0 || (pasa?.lado > 0 && lejos === -1)) {
        y = Math.min(posada, ...hojas.map(c => hueco(c, r) + metida), ...(a < 90 ? [r * Math.tan(radianes(a)) + metida] : []))
      }
      const caja = (m, cx, cy, cz, sx, sy, sz) => ({ m, caja: [cx, cy, cz, sx, sy, sz] })
      const fondo = (z - h / 2) / 2, alta = z + h / 2
      return {
        sitio: { x: lomo + x, z: cerrado.z + (z + y - cerrado.z) * sale },
        // Cuánto se ve tendido sobre la página, para su sombra.
        tendido: k * Math.max(0, Math.cos(tumba)) * Math.max(0, Math.min(1, y / posada)), z, cantos: { z: fondo, h: alta },
        cajas: [
          caja(null, -s / 2, 0, fondo, W - s, H - 2 * s, alta),
          caja(G.hojasIzq, -s / 2, 0, z + t / 2, W - s, H - 2 * s, t),
          ...(q ? [caja(G.fija, 0, 0, q / 2 - D / 2, W, H, q), caja(G.tapa, 0, 0, D / 2 - q / 2, W, H, q)] : []),
          ...(b ? [caja(G.lomo, -W / 2 - b / 2, 0, 0, b, H, D * .7)] : []),
        ],
        mallas: hojas.map(c => ({ m: G.giro(0), puntos: mallaDe(c, al) })),
      }
    },
    puede: lado => lista[lado],
    // La hoja ya ha caído del otro lado.
    asentar(lado) {
      lejos += lado
      seis = lado > 0 ? [...seis.slice(2), seis[0], seis[1]] : [seis[4], seis[5], ...seis.slice(0, 4)]
      preparar(-lado)
    },
    // El grueso de cada lado cambia al pasar hojas, sin saltos.
    avanzar(k) { const va = parte(seis[2].texto || seis[3].texto); leido += (va - leido) * k },
    abrirPor: async s => { await abrirPor(s); leido = parte(s) },
    donde: () => seis[2].texto || seis[3].texto,
    quitar() { vivo = false; vez++; taller.remove(); curva?.quitar(); for (const x of [...seis, ...cantos]) (x.el || x.f).remove() },
  }
}
