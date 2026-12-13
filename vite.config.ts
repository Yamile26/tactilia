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
          "og-image.png", // solo la leen las redes al compartir
          "**/guia-visual*.html",
          "**/assets/guia*",
          "**/assets/comun-*",
          "**/assets/base-*",
          "**/assets/standard-*",
          "**/assets/{unbounded,bricolage-grotesque,geologica,martian-mono}-*",
        ],
        navigateFallback: "index.html",
        navigateFallbackDenylist: [/^\/guia-visual/],
      },
    }),
  ],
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
    },
  },
}));
