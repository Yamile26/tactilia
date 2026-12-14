import { rm } from "node:fs/promises";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

/** El original del logo (4 MB, public/branding/) es solo para generar los
 *  íconos (scripts/generar-iconos.mjs): Vite copia public/ entero, así que
 *  se quita de la salida del build. */
function sinFuentesDeMarca(): Plugin {
  let salida = "dist";
  return {
    name: "tactilia:sin-fuentes-de-marca",
    apply: "build",
    configResolved(c) {
      salida = c.build.outDir;
    },
    async closeBundle() {
      await rm(`${salida}/branding`, { recursive: true, force: true });
    },
  };
}

/** og:image y og:url necesitan una dirección absoluta. Se toma de
 *  VITE_SITIO_URL o, en Vercel, del dominio de producción; si no hay, queda
 *  relativa (sirve en el navegador, no en todas las redes). */
function urlDelSitio(): Plugin {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = (process.env.VITE_SITIO_URL ?? (vercel ? `https://${vercel}` : "")).replace(/\/$/, "");
  return {
    name: "tactilia:url-del-sitio",
    transformIndexHtml: (html) => html.replaceAll("%URL_SITIO%", url),
  };
}

// `npm run dev:https`: https con certificado propio, para probar la cámara
// desde el teléfono en la red local (getUserMedia exige contexto seguro)
export default defineConfig(({ mode }) => ({
  plugins: [
    ...(mode === "https" ? [basicSsl()] : []),
    react(),
    sinFuentesDeMarca(),
    urlDelSitio(),
    VitePWA({
      registerType: "autoUpdate", // sin aviso: la nueva versión entra en la siguiente visita
      includeAssets: ["favicon.ico", "favicon-32.png", "apple-touch-icon.png"],
      manifest: {
        name: "TáctilIA",
        short_name: "TáctilIA",
        description: "Experimentos de inteligencia artificial que se tocan.",
        lang: "es",
        dir: "ltr",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#0d1033",
        background_color: "#0d1033",
        categories: ["education"],
        icons: [
          // Generados desde el logo oficial con scripts/generar-iconos.mjs
          { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Íconos: ya entran por includeAssets y el manifiesto (sin duplicados).
        // El símbolo de la portada sí, para que se vea sin conexión.
        globPatterns: ["**/*.{js,css,html,woff2}", "assets/simbolo-*.png"],
        // Las guías de diseño (y sus fuentes) no forman parte de la app instalada
        globIgnores: [
          "branding/**", // el original del logo nunca entra al precaché
          "modelos/**", // pesos de MobileNet: caché en tiempo de ejecución
          "**/assets/tf-*", // TensorFlow.js: caché en tiempo de ejecución
          "**/assets/mediapipe-*", // MediaPipe (manos): caché en tiempo de ejecución
          "og-image.png", // solo la leen las redes al compartir
          "**/guia-visual*.html",
          "**/assets/guia*",
          "**/assets/comun-*",
          "**/assets/base-*",
          "**/assets/standard-*",
          "**/assets/{unbounded,bricolage-grotesque,geologica,martian-mono}-*",
        ],
        // TensorFlow.js (chunks «tf-*», con su wasm) y los pesos de MobileNet
        // no van al precaché: solo los descarga quien entra a «¿Qué ve la
        // cámara?», y el service worker los guarda esa primera vez.
        runtimeCaching: [
          {
            // Detector de manos: el modelo y el wasm de MediaPipe (unos 22 MB sin
            // comprimir). Solo los descarga quien usa la mano en «Recta con la
            // mano». Carpetas con versión (src/manos/recursos.ts): nunca quedan
            // viejos. Va antes que la regla general de /modelos/.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/modelos\/(hand-landmarker-|mediapipe-vision-)/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "tactilia-manos",
              expiration: { maxEntries: 6 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Llevan hash en el nombre: lo cacheado nunca queda viejo
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/((tf|mediapipe)-[^/]*\.js|[^/]*\.wasm)$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "tactilia-tf",
              expiration: { maxEntries: 12 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Sin hash: la carpeta lleva la versión (scripts/preparar-modelo.py)
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/modelos/"),
            handler: "CacheFirst",
            options: {
              cacheName: "tactilia-modelos",
              expiration: { maxEntries: 6 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
        navigateFallback: "index.html",
        navigateFallbackDenylist: [/^\/guia-visual/],
      },
    }),
  ],
  // El worker del detector de manos (src/manos/trabajador.ts) como módulo ES:
  // así carga el wasm «module» de MediaPipe con import(). Con nombre «mediapipe-*»:
  // fuera del precaché, igual que la biblioteca.
  worker: {
    format: "es",
    rollupOptions: {
      output: {
        entryFileNames: "assets/mediapipe-trabajador-[hash].js",
        chunkFileNames: "assets/mediapipe-[hash].js",
      },
    },
  },
  // En desarrollo nada se cachea: el teléfono siempre recibe la versión actual
  server: {
    headers: { "Cache-Control": "no-store" },
  },
  build: {
    rollupOptions: {
      input: {
        app: "index.html",
        // Guía del sistema de diseño (dirección C) y propuestas archivadas
        guia: "guia-visual.html",
        "guia-a": "guia-visual-a.html",
        "guia-b": "guia-visual-b.html",
        "guia-c": "guia-visual-c.html",
      },
      output: {
        // TensorFlow.js aparte, con nombre fijo «tf-*»: el service worker lo
        // reconoce para dejarlo fuera del precaché (ver runtimeCaching)
        codeSplitting: {
          groups: [
            // Primero el núcleo (sin el backend wasm), para que tfjs-core no
            // acabe en el chunk de wasm, que solo baja si no hay WebGL
            { name: "tf", test: /node_modules[\\/]@tensorflow(-models)?[\\/](?!tfjs-backend-wasm)/, priority: 2 },
            { name: "tf-wasm", test: /node_modules[\\/]@tensorflow[\\/]tfjs-backend-wasm[\\/]/, priority: 1 },
            // MediaPipe (detector de manos), aparte y fuera del precaché
            { name: "mediapipe", test: /node_modules[\\/]@mediapipe[\\/]/, priority: 2 },
          ],
        },
      },
    },
  },
}));
