import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import fs from 'fs'
import { execSync } from 'child_process'
import { resolve } from 'path'

// Las imágenes de arranque de iOS (public/splash/, las genera
// scripts/splash.py): un <link> por iPhone, cada uno con su media exacta. Sin
// la que encaja con la pantalla, iOS abre la app instalada en blanco.
const SPLASH = JSON.parse(fs.readFileSync(new URL('./scripts/splash-devices.json', import.meta.url), 'utf8'))
// La barra de estado de cada iPhone, para el script de index.html.
const barrasDeEstado = {
  name: 'barras-de-estado',
  transformIndexHtml: { order: 'pre', handler: html => html.replace('__BARRAS__', JSON.stringify(Object.fromEntries(SPLASH.dispositivos.map(([w, h, r, , barra]) => [`${w}x${h}@${r}`, barra])))) },
}
const imagenesDeArranque = {
  name: 'imagenes-de-arranque',
  transformIndexHtml: () => SPLASH.dispositivos.map(([w, h, r]) => ({
    tag: 'link',
    attrs: {
      rel: 'apple-touch-startup-image',
      href: `/splash/launch-${w * r}x${h * r}.png?v=2`,
      media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
    },
    injectTo: 'head',
  })),
}

// Sello de versión, visible en Ajustes. Sirve para saber de un vistazo QUÉ
// código está viendo un dispositivo: con el service worker de la PWA por medio,
// un móvil puede quedarse en una versión vieja sin que se note, y entonces las
// pruebas de local y lo que se ve en el móvil no hablan de lo mismo.
function selloDeVersion() {
  try {
    const hash = execSync('git rev-parse --short HEAD').toString().trim()
    const sucio = execSync('git status --porcelain').toString().trim() ? '+' : ''
    return `${hash}${sucio}`
  } catch {
    return 'sin-git'
  }
}

// Los certificados mkcert viven en el frontend actual (frontend/certs/, en
// .gitignore) y se reutilizan aquí: sin HTTPS, el móvil no puede instalar la
// PWA ni usar cámara/portapapeles al probar en LAN. Si no están, dev arranca
// en HTTP igual y `vite build` nunca depende de ellos.
const CERTS = '../frontend/certs'
const hasCerts = fs.existsSync(`${CERTS}/key.pem`) && fs.existsSync(`${CERTS}/fullchain.pem`)

// El backend es el de siempre (docker compose up en la raíz del repo), el
// mismo que usa la Puchi actual en local.
// PUCHI_BACKEND: otro, para probar una rama sin tocar el de siempre.
const BACKEND = process.env.PUCHI_BACKEND || 'http://localhost:8001'
const PROXY = {
  '/api':     { target: BACKEND, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
  '/ws':      { target: BACKEND, ws: true, changeOrigin: true },
  '/uploads': { target: BACKEND, changeOrigin: true },
}

// En `dev`, el sello de arriba se calcula UNA vez, al arrancar Vite, y se queda
// congelado: se sigue commiteando y Ajustes sigue enseñando el commit de
// entonces, que es peor que no enseñar nada — parece que el navegador tiene
// código viejo cuando el viejo es el sello. Este endpoint lo devuelve al
// momento, y el diagnóstico lo pide cuando corre en dev.
const selloEnCaliente = {
  name: 'sello-en-caliente',
  configureServer(server) {
    server.middlewares.use('/__version', (_req, res) => {
      res.setHeader('content-type', 'application/json')
      res.setHeader('cache-control', 'no-store')
      res.end(JSON.stringify({ version: selloDeVersion(), compilado: 'en vivo' }))
    })
  },
}

// Un service worker registrado en el origen de dev (de un `vite preview`, de
// una prueba con el build, de lo que sea) se queda mandando para siempre: la
// PWA cachea el arranque y sirve una copia congelada, y como intercepta TODA
// navegación bajo el scope del SW, recargar no arregla nada — ni con ?v=, ni
// con recarga forzada. Pasó de verdad: un iPhone se quedó 31 commits atrás
// enseñando el build de la víspera mientras el servidor servía lo de hoy.
//
// Esta página vive en /limpiar, fuera del scope normal de navegación de la
// SPA, así que un service worker que solo intercepte rutas de la app no la
// pilla. Desde aquí se desregistra todo y se borran las cachés.
const limpiezaDeCachés = {
  name: 'limpieza-de-caches',
  configureServer(server) {
    server.middlewares.use('/limpiar', (_req, res) => {
      res.setHeader('content-type', 'text/html; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(`<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Limpiar la caché de Puchi</title>
<style>
  body { font: 17px/1.5 -apple-system, system-ui, sans-serif; margin: 0; padding: 2rem 1.5rem;
         background: #f5f1ea; color: #2b2118; }
  h1 { font-size: 1.4rem; margin: 0 0 .5rem }
  pre { background: #fff; border: 1px solid #e3dbd0; border-radius: 12px; padding: 1rem;
        white-space: pre-wrap; font-size: 14px }
  button { font: inherit; font-weight: 600; border: 0; border-radius: 999px; padding: .8rem 1.4rem;
           background: #b5603c; color: #fff; margin-top: 1rem }
  a { color: #b5603c }
</style>
<h1>Limpiar la caché de Puchi</h1>
<p>El servidor está en <b>${selloDeVersion()}</b>.</p>
<pre id="estado">Mirando…</pre>
<button id="limpiar">Borrar y volver a Puchi</button>
<p><a href="/">Ir a Puchi sin borrar nada</a></p>
<script>
  // Sin saltos de línea escapados dentro de esta plantilla, ni siquiera en un
  // comentario: los resolvería el literal de JS de fuera, partiendo la línea en
  // dos y dejando este script roto (pasó dos veces, y la página se quedaba
  // muda). De ahí el rodeo de fromCharCode.
  var NL = String.fromCharCode(10)
  var estado = document.getElementById('estado')
  async function mirar() {
    var regs = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations() : []
    var cachés = window.caches ? await caches.keys() : []
    var lineas = ['service workers registrados: ' + regs.length]
    regs.forEach(function (r) { lineas.push('   ' + r.scope) })
    lineas.push('cachés: ' + cachés.length)
    cachés.forEach(function (c) { lineas.push('   ' + c) })
    lineas.push(regs.length + cachés.length === 0
      ? 'Limpio: aquí no hay nada que estorbe.'
      : 'Esto es lo que te está sirviendo una copia vieja.')
    estado.textContent = lineas.join(NL)
    return regs.length + cachés.length
  }
  mirar()
  document.getElementById('limpiar').onclick = async function () {
    estado.textContent = 'Borrando…'
    var regs = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations() : []
    await Promise.all(regs.map(function (r) { return r.unregister() }))
    if (window.caches) {
      var ks = await caches.keys()
      await Promise.all(ks.map(function (k) { return caches.delete(k) }))
    }
    await mirar()
    location.href = '/?limpio=' + Date.now()
  }
</script>`)
    })
  },
}

// Dos compilaciones del mismo código (issue de decisión de /kokito):
// - la de siempre, en la raíz: `npm run build` → dist/
// - la de prueba de audiolibros, en /kokito/: `npm run build:kokito` → dist-kokito/
// Misma rama y mismo backend; solo cambian la ruta, la app instalable y que en
// /kokito se ven las pantallas de audiolibros (ver platform/variante.js).
export default defineConfig(({ mode }) => {
  const kokito = mode === 'kokito'
  const BASE = kokito ? '/kokito/' : '/'
  return {
  define: {
    __VERSION__: JSON.stringify(selloDeVersion()),
    __FECHA_BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
  },
  // Unificada: esta es ya la única Puchi en puchi.wanderingcode.dev, así que
  // vive en la raíz. Mientras convivió con la actual (bajo /next/) hacía
  // falta este base para que los dos builds no chocaran pidiendo /assets/…
  // del mismo host; la actual se ha movido a /v1/ y lleva su propio base.
  base: BASE,
  build: { outDir: kokito ? 'dist-kokito' : 'dist' },
  resolve: {
    alias: { '@': resolve(__dirname, './src') },
  },
  plugins: [
    // iOS pone bajo el icono lo que diga apple-mobile-web-app-title, no el
    // manifest: sin esto las dos apps instaladas se llamarían "Puchi".
    kokito && {
      name: 'titulo-kokito',
      transformIndexHtml: (html) => html
        .replace('content="Puchi" />', 'content="Kokito" />')
        .replace('<title>Puchi</title>', '<title>Puchi · Kokito</title>'),
    },
    imagenesDeArranque,
    barrasDeEstado,
    selloEnCaliente,
    limpiezaDeCachés,
    react(),
    tailwindcss(),
    VitePWA({
      // autoUpdate: el build nuevo se instala y toma el control solo, sin
      // aviso; cuándo se recarga la página lo decide platform/actualizar.js
      // (en un momento que no se note y nunca con algo a medias). Lo registra
      // ese mismo módulo: nada de script inyectado.
      registerType: 'autoUpdate',
      injectRegister: false,
      // El SW cachea el shell, así que sustituye al parche de version.json
      // del frontend actual: es el propio SW quien detecta el build nuevo. Sin esto, iOS sigue
      // sirviendo de su caché el arranque de la app guardada en inicio,
      // aunque el servidor mande Cache-Control: no-cache.
      // Los iconos entran por globPatterns, para que pasen por manifestTransforms.
      includeManifestIcons: false,
      manifest: {
        // /kokito es otra app instalable para el sistema operativo: su propio
        // icono en la pantalla de inicio, que no pisa el de la Puchi normal.
        id: BASE,
        name: kokito ? 'Puchi · Kokito' : 'Puchi',
        short_name: kokito ? 'Kokito' : 'Puchi',
        description: 'Puchi',
        // Sin scope correcto, Android abre la PWA y se sale de ella al primer
        // enlace, y iOS la trata como marcador normal. Quien tenga la PWA
        // instalada desde cuando vivía en /next/ tendrá que volver a añadirla
        // a la pantalla de inicio: el id/scope antiguo no se puede migrar in
        // situ, es un icono distinto para el sistema operativo.
        scope: BASE,
        start_url: BASE,
        display: 'standalone',
        orientation: 'portrait',
        // El --color-bg del tema claro (index.css), como el splash.
        background_color: '#ffffff',
        theme_color: '#ffffff',
        lang: 'es',
        icons: [
          { src: 'icons/icon-192.png?v=2', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png?v=2', sizes: '512x512', type: 'image/png' },
          // maskable = el icono que Android recorta a la forma del launcher
          // (círculo, squircle…). Sin una versión con margen propio, recorta
          // el icono normal y se come los bordes del dibujo.
          { src: 'icons/maskable-512.png?v=2', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Lo que hace "autoUpdate": el SW nuevo no espera a que se cierren
        // las pestañas viejas y toma el control de las abiertas. El plugin
        // solo lo pone solo con injectRegister 'auto'; aquí va explícito.
        // Los iconos se guardan con su `?v=` (scripts/logo/README.md), la misma
        // dirección con que se piden. Sin él, al cambiar el logo el móvil bajaba
        // la copia vieja de Cloudflare (4 h) y se la quedaba como si fuera nueva.
        manifestTransforms: [entradas => ({
          manifest: entradas.map(e => e.url.startsWith('icons/') ? { ...e, url: `${e.url}?v=2` } : e),
          warnings: [],
        })],
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}', 'icons/*.webp'],
        // Las imágenes de arranque las pide iOS al instalar la app, no la
        // app: precachearlas serían ~160 KB descargados sin usarse.
        globIgnores: ['splash/**'],
        // Las notificaciones push de los avisos de audiolibros (#69): el
        // service worker que genera Workbox carga además public/push-sw.js.
        // En las dos desde que los audiolibros pasaron a producción.
        importScripts: ['kokito-sw.js'],
        // Nada de /api ni /uploads en la caché del shell: son datos vivos del
        // backend compartido con la Puchi anterior, y servirlos de una caché
        // vieja daría estanterías desactualizadas sin que se note.
        //
        // /v1 tiene que estar aquí también: el scope del service worker es
        // el origen entero ('/'), así que sin este denylist interceptaba
        // también la navegación a la Puchi anterior y le servía DE VUELTA el
        // index.html de esta — se detectó recién desplegado, con /v1/
        // devolviendo el login de la app nueva en vez del de la anterior.
        //
        // /kokito, por lo mismo que /v1: es otra app con su propio dist, y el
        // service worker de la raíz no debe servirle su index.html. Solo en
        // la raíz: en la de /kokito bloquearía sus propias pantallas.
        navigateFallbackDenylist: [/^\/api/, /^\/uploads/, /^\/ws/, /^\/v1/, ...(kokito ? [] : [/^\/kokito/])],
        // Lo que SÍ se guarda de /uploads: las imágenes de lomos y portadas.
        // No son datos vivos como la estantería: cada nombre es siempre el
        // mismo archivo (uuid al subir, hash de la URL al cachear una
        // portada externa; ver _SubidasEstaticas en main.py), así que una
        // copia guardada nunca queda vieja. Con ellas en caché, abrir la
        // estantería no espera a la red para pintar los lomos.
        runtimeCaching: [{
          urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/uploads\/(spines|covers)\//.test(url.pathname),
          handler: 'CacheFirst',
          options: {
            cacheName: 'puchi-imagenes',
            expiration: { maxEntries: 2000, maxAgeSeconds: 60 * 60 * 24 * 365 },
            cacheableResponse: { statuses: [200] },
          },
        }],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    host: '0.0.0.0',
    // 5175 lo usa el frontend actual — los dos pueden correr a la vez.
    port: 5176,
    ...(hasCerts && {
      https: {
        key: fs.readFileSync(`${CERTS}/key.pem`),
        cert: fs.readFileSync(`${CERTS}/fullchain.pem`),
      },
    }),
    proxy: PROXY,
  },
  // `npm run build && npm run preview` sirve el dist/ real: es la única forma
  // de probar la PWA en local, porque en dev el service worker y el manifest
  // están desactivados (devOptions arriba). Es lo que hay que abrir en el
  // móvil para "Añadir a pantalla de inicio" sin desplegar nada en el mini PC.
  preview: {
    host: '0.0.0.0',
    port: 5177,
    ...(hasCerts && {
      https: {
        key: fs.readFileSync(`${CERTS}/key.pem`),
        cert: fs.readFileSync(`${CERTS}/fullchain.pem`),
      },
    }),
    proxy: PROXY,
  },
}
})
