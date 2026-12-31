// Inicio, Club y Actividad del boceto. Lo de la gente (avances, quedadas, notas, propuestas) es inventado.
export function pantallas({ LIBROS, GENTE, de, leidos, deEsteAño, pct, esc, portada, boton, cara, ico, titulo, techo, lote, mandos, club }) {
  const conTapa = LIBROS.filter((b) => b.p)
  const delClub = () => de('reading').find((b) => b.t === 'Carmilla') ?? de('reading')[0] ?? conTapa[0]
  const meta = (b) => Math.round(b.n * 0.55)
  const num = (n) => n.toLocaleString('es-ES', { useGrouping: 'always' })
  const YO = { n: 'Tú', f: 'cat-surprised' }

  const SUCESOS = [[0, 'ha terminado', 4, 'hace 2 h', 4.5], [3, 'ha empezado', 9, 'hace 5 h'], [2, 'quiere leer', 14, 'ayer'], [1, 'ha terminado', 20, 'ayer', 3], [4, 'ha dejado a medias', 27, 'el lunes'], [0, 'quiere leer', 31, 'el lunes'], [2, 'ha terminado', 35, 'el domingo', 5], [3, 'quiere leer', 40, 'el domingo']]
  const suceso = ([g, que, i, cuando, nota]) => { const p = GENTE[g], b = conTapa[i % conTapa.length]; return boton(b, `${cara({ ...p, on: false })}<span class="que"><span><b>${p.n}</b> ${que} <b>${esc(b.t)}</b></span><small>${cuando}${nota ? ` · ★ ${String(nota).replace('.', ',')}` : ''}</small></span>${portada(b)}`, 'suceso') }

  // Todo el mundo en la misma línea, cada cara en su página, y la marca de hasta dónde hay que llegar.
  const carrera = (b) => {
    const G = [{ ...YO, x: b.cp / b.n }, ...GENTE.map((p, i) => ({ ...p, x: [0.55, 0.61, 0.33, 0.12, 0.24][i] }))].sort((a, z) => a.x - z.x)
    let altura = 0, previo = -1
    return `<div class="carrera" style="--meta:${meta(b) / b.n}"><i class="via"></i><i class="hecho"></i><b class="bandera">pág. ${meta(b)}</b>${G.map((p) => {
      altura = p.x - previo < 0.12 ? altura + 1 : 0; previo = p.x
      return `<span style="--x:${p.x};--y:${altura % 2}" class="${p.n === 'Tú' ? 'tu' : ''}"><img src="/avatars/${p.f}.svg" alt="${p.n}, página ${Math.round(p.x * b.n)}"></span>` }).join('')}</div>`
  }
  const faltan = (b) => { const k = meta(b) - b.cp; return k > 0 ? `Te faltan ${k} páginas` : 'Ya has llegado' }

  const seguir = () => {
    const [b, ...mas] = de('reading')
    if (!b) return `<button class="empezar" data-alta>${ico('mas')}<b>Empieza un libro</b><small>Busca uno o escanea el que tengas a mano</small></button>`
    return `<article class="seguir" style="--c:${b.c}">${boton(b, portada(b), 'tapa-seguir')}<div><h2>${esc(b.t)}</h2><p>${esc(b.a)}</p><span class="avance"><i style="transform:scaleX(${b.cp / b.n})"></i></span><p class="cifra">Página ${b.cp} de ${b.n}</p></div><button class="apuntar" data-apuntar="${b.id}">Apuntar página</button></article>
      ${mas.length ? `<div class="otros">${mas.slice(0, 3).map((x) => `<button data-apuntar="${x.id}">${portada(x)}<span><b>${esc(x.t)}</b><small>${pct(x)} % · pág. ${x.cp}</small></span></button>`).join('')}</div>` : ''}`
  }

  const resumen = () => {
    const L = deEsteAño(), notas = L.filter((b) => b.r), meses = 'EFMAMJJASOND'
    const m = [...meses].map((_, i) => L.filter((b) => +b.f.slice(5, 7) === i + 1)), alto = Math.max(1, ...m.map((x) => x.length))
    return `${titulo('Tu 2026', '')}<section class="año-tuyo"><div class="cifras"><p><b>${L.length}</b>libros</p><p><b>${num(L.reduce((s, b) => s + b.n, 0))}</b>páginas</p><p><b>${notas.length ? (notas.reduce((s, b) => s + b.r, 0) / notas.length).toFixed(1).replace('.', ',') : '–'}</b>nota media</p></div>
      <div class="torres" style="--alto:${alto}">${m.map((x, i) => `<span>${x.map((b) => boton(b, '', 'ladrillo').replace('<button', `<button style="--c:${b.c}"`)).join('')}<small>${meses[i]}</small></span>`).join('')}</div></section>`
  }

  return {
    inicio() {
      const b = delClub()
      return `${techo('Puchi')}<div class="cuerpo inicio">${seguir()}
        ${club() ? `${titulo('El club', '')}<button class="quedada" data-ir="club" style="--c:${b.c}"><span class="dia"><b>7</b>ene</span><span><b>Quedada el jueves</b><small>${esc(b.t)}, hasta la página ${meta(b)}</small><em>${faltan(b)}</em></span></button>` : ''}
        ${titulo('Lo último', '')}<div class="sucesos">${SUCESOS.slice(0, 4).map(suceso).join('')}</div>${club() ? '<button class="ver-mas" data-luego>Ver toda la actividad</button>' : '<button class="ver-mas" data-ir="actividad">Ver toda la actividad</button>'}
        ${resumen()}<p class="aviso-boceto">Lo de los demás es de ejemplo.</p></div>`
    },
    actividad: () => `${techo('Actividad')}<div class="cuerpo"><div class="conectados gente">${GENTE.map((p) => `<button data-luego>${cara({ ...p, on: false }, 'g')}<span>${p.n}</span></button>`).join('')}</div><div class="sucesos">${SUCESOS.map(suceso).join('')}</div><p class="aviso-boceto">Personas de ejemplo.</p></div>`,
    club() {
      const b = delClub(), P = conTapa.slice(12, 16), L = leidos().slice(3, 12)
      return `<section class="lectura-club" style="--c:${b.c}">${techo('Club de lectura')}<div class="actual">${boton(b, portada(b))}<div><h1>${esc(b.t)}</h1><p>${esc(b.a)}</p></div></div>
          <div class="para"><p><b>Para el jueves 7</b><br>hasta la página ${meta(b)}</p><strong>${faltan(b)}</strong></div>${carrera(b)}</section>
        <div class="cuerpo">${titulo('Sesiones', 2)}<div class="sesiones"><button data-luego><span class="dia"><b>17</b>dic</span><span><b>Primera parte</b><small>A Bruno le cae mal todo el mundo. Lola defiende a Laura hasta el final.</small></span></button><button data-luego><span class="dia"><b>3</b>dic</span><span><b>Elegimos libro</b><small>Ganó por un voto.</small></span></button></div>
          ${titulo('Propuestas', P.length)}<div class="fila propuestas">${P.map((x, i) => boton(x, `${portada(x)}<span class="de-quien"><img src="/avatars/${GENTE[i].f}.svg" alt="">${GENTE[i].n}</span>`)).join('')}<button class="proponer" data-alta>${ico('mas')}<b>Proponer</b></button></div>
          <div class="con-mandos">${titulo('Leídos juntos', L.length)}${mandos()}</div><div id="lote-club">${lote(L)}</div><p class="aviso-boceto">Avances, sesiones y propuestas de ejemplo.</p></div>`
    },
    leidosClub: () => leidos().slice(3, 12),
  }
}
