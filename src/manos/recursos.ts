/* Archivos del detector de manos (MediaPipe Hand Landmarker), servidos desde
 * nuestro dominio: nada se pide a un CDN ni a terceros.
 *
 *  - Modelo: public/modelos/<CARPETA_MODELO>/hand_landmarker.task, descargado
 *    una vez con scripts/preparar-manos.mjs (float16, licencia Apache 2.0) y
 *    guardado en el repositorio, como los pesos de MobileNet.
 *  - wasm: public/modelos/<CARPETA_WASM>/, copiado de node_modules por el
 *    mismo script (corre solo antes de dev y build). No va al repositorio.
 *
 * Ninguno entra al precaché de la PWA: el service worker los guarda la primera
 * vez que se usan (vite.config.ts, caché «tactilia-manos»). Si cambia el
 * contenido, cambia el nombre de la carpeta: la caché es para siempre.
 *
 * Este archivo lo leen la app y el script (Node con tipos borrados): solo
 * constantes, sin imports.
 */

/** Versión de @mediapipe/tasks-vision instalada (el script comprueba que coincide) */
export const VERSION_MEDIAPIPE = "1.4.0";

export const CARPETA_WASM = `mediapipe-vision-${VERSION_MEDIAPIPE}`;
export const CARPETA_MODELO = "hand-landmarker-f16-v1";

export const MODELO = {
  origen: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  archivo: "hand_landmarker.task",
  bytes: 7_819_105,
  sha256: "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1",
} as const;

/** Cargador (JS) y binario del wasm de visión, en dos variantes (cada
 *  teléfono descarga solo una):
 *   - «modulo»: para el Web Worker (el cargador es un módulo ES que se carga
 *     con import()). Es la normal: la inferencia no ocupa el hilo de la interfaz.
 *   - «clasico»: para el hilo principal, si no hay OffscreenCanvas (Safari
 *     anterior a la 16.4). El cargador entra con una etiqueta <script>.
 *  Desde la 1.x solo hay versión con SIMD. */
export const WASM = {
  modulo: { cargador: "vision_wasm_module_internal.js", binario: "vision_wasm_module_internal.wasm", bytesBinario: 14_754_828 },
  clasico: { cargador: "vision_wasm_internal.js", binario: "vision_wasm_internal.wasm", bytesBinario: 14_754_812 },
} as const;

export type VarianteWasm = keyof typeof WASM;

export const URL_MODELO = `/modelos/${CARPETA_MODELO}/${MODELO.archivo}`;
export const urlWasm = (v: VarianteWasm, parte: "cargador" | "binario") => `/modelos/${CARPETA_WASM}/${WASM[v][parte]}`;
