/* Filtros en vivo · bucle de procesado.
 *
 * Cada cuadro: dibuja el video en un lienzo pequeño (160×120, recortado a 4:3
 * y en espejo si es la cámara frontal), lo pasa a grises y aplica el kernel.
 * Pinta el original (grises) y el resultado en sus lienzos. Todo con arreglos
 * tipados reutilizados: no crea memoria nueva por cuadro.
 *
 * Tope de 30 fps (las cámaras rara vez dan más). Usa requestVideoFrameCallback
 * si existe (solo trabaja cuando hay un cuadro nuevo); si no, rAF.
 * Congelado o con imagen de ejemplo, no hay bucle: solo repinta al cambiar el
 * kernel.
 */
import { aGrises, convolucionar, type Kernel } from "./kernel";

export const ANCHO = 160;
export const ALTO = 120;
const FPS_MAX = 30;

export interface EstadisticasFiltros {
  fps: number;
  msProceso: number;
  cuadros: number;
}

type VideoConCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
  cancelVideoFrameCallback?: (id: number) => void;
};

export interface Procesador {
  /** Arranca el bucle en vivo sobre el video */
  enVivo(espejo: boolean): void;
  /** Detiene el bucle y conserva el último cuadro (congelar) */
  congelar(): void;
  /** Usa una imagen fija como fuente (sin cámara) */
  usarImagen(fuente: CanvasImageSource, ancho: number, alto: number): void;
  /** Vuelve a aplicar el kernel sobre el cuadro actual (tras editarlo congelado) */
  repintar(): void;
  /** Grises del cuadro actual (para «tocar un píxel») */
  readonly grises: Uint8ClampedArray;
  readonly stats: EstadisticasFiltros;
  destruir(): void;
}

export function crearProcesador(
  video: HTMLVideoElement,
  lienzoOriginal: HTMLCanvasElement,
  lienzoResultado: HTMLCanvasElement,
  kernel: () => Kernel,
): Procesador {
  const captura = document.createElement("canvas");
  captura.width = ANCHO;
  captura.height = ALTO;
  const ctxCaptura = captura.getContext("2d", { willReadFrequently: true })!;
  for (const l of [lienzoOriginal, lienzoResultado]) {
    l.width = ANCHO;
    l.height = ALTO;
  }
  const ctxOriginal = lienzoOriginal.getContext("2d")!;
  const ctxResultado = lienzoResultado.getContext("2d")!;
  const imgOriginal = ctxOriginal.createImageData(ANCHO, ALTO);
  const imgResultado = ctxResultado.createImageData(ANCHO, ALTO);
  // Alfa a 255 una sola vez
  for (let i = 3; i < imgOriginal.data.length; i += 4) imgOriginal.data[i] = imgResultado.data[i] = 255;

  const grises = new Uint8ClampedArray(ANCHO * ALTO);
  const salida = new Uint8ClampedArray(ANCHO * ALTO);
  const stats: EstadisticasFiltros = { fps: 0, msProceso: 0, cuadros: 0 };

  let espejo = false;
  let activo = false;
  let idRaf = 0;
  let idVfc = 0;
  let ultimo = 0;

  /** Dibuja una fuente recortada a 4:3 (como object-fit: cover) */
  function dibujarFuente(fuente: CanvasImageSource, fw: number, fh: number, enEspejo: boolean) {
    const escala = Math.max(ANCHO / fw, ALTO / fh);
    const sw = ANCHO / escala;
    const sh = ALTO / escala;
    ctxCaptura.save();
    if (enEspejo) {
      ctxCaptura.translate(ANCHO, 0);
      ctxCaptura.scale(-1, 1);
    }
    ctxCaptura.drawImage(fuente, (fw - sw) / 2, (fh - sh) / 2, sw, sh, 0, 0, ANCHO, ALTO);
    ctxCaptura.restore();
    aGrises(ctxCaptura.getImageData(0, 0, ANCHO, ALTO).data, grises);
  }

  function pintar(conOriginal: boolean) {
    convolucionar(grises, salida, ANCHO, ALTO, kernel());
    const o = imgOriginal.data;
    const r = imgResultado.data;
    for (let j = 0, i = 0; j < grises.length; j++, i += 4) {
      if (conOriginal) o[i] = o[i + 1] = o[i + 2] = grises[j];
      r[i] = r[i + 1] = r[i + 2] = salida[j];
    }
    if (conOriginal) ctxOriginal.putImageData(imgOriginal, 0, 0);
    ctxResultado.putImageData(imgResultado, 0, 0);
  }

  function cuadro() {
    if (!activo) return;
    programar();
    const ahora = performance.now();
    if (ahora - ultimo < 1000 / FPS_MAX - 4) return; // tope de 30 fps
    if (video.readyState < 2 || !video.videoWidth) return;
    const intervalo = ahora - ultimo;
    ultimo = ahora;
    const t0 = performance.now();
    dibujarFuente(video, video.videoWidth, video.videoHeight, espejo);
    pintar(true);
    const t = performance.now() - t0;
    stats.cuadros++;
    if (intervalo < 500) stats.fps += (1000 / intervalo - stats.fps) * 0.1;
    stats.msProceso += (t - stats.msProceso) * 0.1;
  }

  function programar() {
    const v = video as VideoConCallback;
    if (v.requestVideoFrameCallback) idVfc = v.requestVideoFrameCallback(cuadro);
    else idRaf = requestAnimationFrame(cuadro);
  }

  function parar() {
    activo = false;
    cancelAnimationFrame(idRaf);
    (video as VideoConCallback).cancelVideoFrameCallback?.(idVfc);
  }

  return {
    grises,
    stats,
    enVivo(enEspejo) {
      parar();
      espejo = enEspejo;
      activo = true;
      ultimo = 0;
      programar();
    },
    congelar: parar,
    usarImagen(fuente, w, h) {
      parar();
      dibujarFuente(fuente, w, h, false);
      pintar(true);
    },
    repintar() {
      pintar(false);
    },
    destruir: parar,
  };
}
