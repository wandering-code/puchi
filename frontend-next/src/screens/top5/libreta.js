import { levantarPanel, paginaDe, primero } from '../lector/panel'

// El libro abierto de la vitrina, con las páginas de verdad: se abre por donde vas
// y las hojas se pasan con el dedo. Lo mueve motor.js; aquí está qué páginas hay
// puestas y dónde cae cada cosa.
//
// Hay seis páginas: las dos que se ven, las dos de detrás y las dos de delante. Una
// hoja que pasa son dos de ellas, una por cada cara. El texto lo reparte lo mismo
// que en el lector (panel.js), a su tamaño y sin girar, en un taller que no se ve:
// en 3D no se puede medir.
const ANCHO = 360, PAPEL = '#f4ecdb'
const ABIERTO = 176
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
  const hacer = (_, i) => {
    const el = document.createElement('div'), host = document.createElement('div'), pie = document.createElement('small')
    el.className = 'vit-pagina'
    el.dataset.lado = i % 2 ? 'der' : 'izq'
    Object.assign(el.style, { width: `${ANCHO}px`, height: `${alto}px`, left: `${-ANCHO / 2}px`, top: `${-alto / 2}px`, background: PAPEL, opacity: 0 })
    el.append(host, pie)
    return { el, host, pie, doc: -1, sitio: null, texto: null, f: el, vista: false, os: null, z: null }
  }
  async function llenar(h, sitio) {
    const { p, inicios } = sitio ? await traer(sitio.doc) : {}
    if (sitio && h.doc !== sitio.doc) {
      const copia = [...p.raiz.childNodes].map(n => n.cloneNode(true))
      // Con las fotos ya dispuestas, que no aparezcan a media vuelta.
      await Promise.race([Promise.all(copia.at(-1).querySelectorAll ? [...copia.at(-1).querySelectorAll('img')].map(i => i.decode().catch(() => {})) : []), new Promise(k => setTimeout(k, 1500))])
      const sombra = h.host.shadowRoot || h.host.attachShadow({ mode: 'open' })
      sombra.replaceChildren(...copia)
      h.doc = sitio.doc
    }
    h.host.style.visibility = sitio ? '' : 'hidden'
    h.sitio = sitio
    h.texto = sitio && { doc: sitio.doc, car: inicios[sitio.pag] }
    // El papel va en lo mismo que las fotos, que se funden con él.
    if (sitio) Object.assign(h.host.style, { transform: `translateX(${-sitio.pag * ANCHO}px)`, width: `${p.paginas * ANCHO}px`, height: `${alto}px`, background: PAPEL })
    // Una página del libro puede ser más de una de estas: el número, en la primera.
    const n = sitio && numero(h.texto)
    h.pie.textContent = sitio && !(sitio.pag && numero({ doc: sitio.doc, car: inicios[sitio.pag - 1] }) === n) ? n : ''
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

  async function abrirPor({ doc, car }) {
    const { p } = await traer(doc)
    const aqui = { doc, pag: paginaDe(p, car) }
    // La primera del libro cae a la derecha, como en el papel.
    const [izq, der] = await antes(aqui) ? [aqui, await despues(aqui)] : [null, aqui]
    if (seis[2].doc >= 0 && igual(izq, seis[2].sitio) && igual(der, seis[3].sitio)) return
    vez++
    await trabajo
    await llenar(seis[2], izq); await llenar(seis[3], der)
    preparar()
  }
  await abrirPor(empieza)

  // ── Dónde va cada cosa ──
  // `ab`: cuánto está abierto. `pasa`: { lado, f }, la hoja que se está pasando (f,
  // de 0 a 1). La tapa gira por el canto de las hojas que quedan a la derecha, y
  // las que ya se han leído van con ella.
  let leido = parte(seis[2].texto || seis[3].texto)
  const cantos = ['', 'cabeza', 'pies'].map(c => {
    const f = document.createElement('div')
    f.className = 'vit-hojas'; f.dataset.canto = c
    if (c) f.dataset.tumbada = ''
    f.style.opacity = 0
    return { f, c, vista: false, os: null, z: null }
  })
  function geometria(l, ab) {
    const { W, H, D, s, q, h } = l, a = ABIERTO * ab, t = h * Math.max(.02, Math.min(.98, leido)) * Math.min(1, ab * 4)
    const z = D / 2 - q - t, lomo = -W / 2
    const giro = x => new DOMMatrix().translateSelf(lomo, 0, z).rotateAxisAngleSelf(0, 1, 0, -x)
    // La tapa dura asoma alrededor de las hojas; de frente, por la perspectiva, no se veía.
    const asoma = q ? new DOMMatrix().translateSelf(lomo, 0, 0).scaleSelf(1 + .035 * ab, 1 + .035 * ab, 1).translateSelf(-lomo, 0, 0) : new DOMMatrix()
    const hojasIzq = giro(a).translateSelf(-lomo, 0, -z), tapa = hojasIzq.multiply(asoma)
    // El lomo va de una tapa a la otra, por detrás.
    const d = t + q, cx = d * Math.sin(radianes(a)), cz = z + D / 2 + d * Math.cos(radianes(a))
    const delLomo = new DOMMatrix().translateSelf(lomo, 0, -D / 2).rotateAxisAngleSelf(0, 1, 0, -grados(Math.atan2(cx, cz))).scaleSelf(1, 1, Math.max(.01, Math.hypot(cx, cz) / D)).translateSelf(-lomo, 0, D / 2)
    const hojas = new DOMMatrix().translateSelf(0, 0, -h / 2).scaleSelf(1, 1, Math.max(.01, (h - t) / h)).translateSelf(0, 0, h / 2)
    return { a, t, z, giro, hojasIzq, tapa, fija: asoma, lomo: delLomo, hojas, w: W - s, alto: H - 2 * s }
  }
  return {
    montar(e) { e.append(...cantos.map(c => c.f), ...seis.map(h => h.el)) },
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
    pintar(G, pasa, cara, fuera) {
      const { a, giro, w, alto: al } = G, [, derA, izq, der, izqL, derL] = seis, izqA = seis[0]
      const delante = x => giro(x).translateSelf(w / 2, 0, .15).scaleSelf(w / ANCHO, al / alto, 1)
      const detras = x => giro(x).translateSelf(w / 2, 0, -.15).rotateAxisAngleSelf(0, 1, 0, 180).scaleSelf(w / ANCHO, al / alto, 1)
      const f = pasa ? (pasa.lado > 0 ? pasa.f : 1 - pasa.f) : 0, alza = Math.sin(f * Math.PI)
      const tumbada = .34 * Math.cos(radianes(a / 2)) ** 2
      const quietaI = pasa?.lado < 0 ? izqA : izq, quietaD = pasa?.lado > 0 ? derL : der
      cara(quietaI, detras(a), tumbada + (f > .5 ? alza * .22 : 0), 6)
      cara(quietaD, delante(0), tumbada + (f && f < .5 ? alza * .22 : 0), 3)
      const puestas = [quietaI, quietaD]
      if (pasa) {
        const [haz, enves] = pasa.lado > 0 ? [der, izqL] : [derA, izq]
        cara(haz, delante(a * f), alza * .3, 8); cara(enves, detras(a * f), alza * .3, 8)
        puestas.push(haz, enves)
      }
      for (const h of seis) if (!puestas.includes(h)) fuera(h)
      for (const c of cantos) cara(c, G.hojasIzq.multiply(c.m(G.t)), 0, 5)
    },
    esconder(fuera) { for (const x of [...seis, ...cantos]) fuera(x) },
    puede: lado => lista[lado],
    // La hoja ya ha caído del otro lado.
    asentar(lado) {
      seis = lado > 0 ? [...seis.slice(2), seis[0], seis[1]] : [seis[4], seis[5], ...seis.slice(0, 4)]
      preparar(-lado)
    },
    // El grueso de cada lado cambia al pasar hojas, sin saltos.
    avanzar(k) { const va = parte(seis[2].texto || seis[3].texto); leido += (va - leido) * k },
    abrirPor: async s => { await abrirPor(s); leido = parte(s) },
    donde: () => seis[2].texto || seis[3].texto,
    quitar() { vivo = false; vez++; taller.remove(); for (const x of [...seis, ...cantos]) (x.el || x.f).remove() },
  }
}
