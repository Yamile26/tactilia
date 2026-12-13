import basicSsl from "@vitejs/plugin-basic-ssl";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// `npm run dev:https`: https con certificado propio, para probar la cámara
// desde el teléfono en la red local (getUserMedia exige contexto seguro)
export default defineConfig(({ mode }) => ({
  plugins: [
    ...(mode === "https" ? [basicSsl()] : []),
    react(),
    VitePWA({
      registerType: "autoUpdate", // sin aviso: la nueva versión entra en la siguiente visita
      includeAssets: ["icono.svg", "apple-touch-icon.png"],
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
          { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512.png", sizes: "512x512", type: "image/png" },
          { src: "pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Íconos: ya entran por includeAssets y el manifiesto (sin duplicados)
        globPatterns: ["**/*.{js,css,html,woff2}"],
        // Las guías de diseño (y sus fuentes) no forman parte de la app instalada
        globIgnores: [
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
