/* Filtros en vivo · lógica pura de la convolución (sin DOM ni React).
 *
 * La imagen es una cuadrícula de grises (0 = negro, 255 = blanco) en un
 * Uint8ClampedArray de ancho × alto. El kernel son 9 números (fila a fila).
 * Cada píxel nuevo = suma de (vecino × número del kernel) de su vecindario
 * 3×3. En los bordes se repite el píxel del borde. El resultado se recorta a
 * 0–255 para verlo: lo negativo se ve negro y lo que pasa de 255, blanco.
 */

export type Kernel = readonly number[]; // 9 valores, fila a fila

export const KERNEL_MIN = -2;
export const KERNEL_MAX = 2;
export const KERNEL_PASO = 0.25;

export interface Preset {
  id: "identidad" | "desenfoque" | "nitidez" | "bordes" | "relieve";
  nombre: string;
  explicacion: string;
  kernel: Kernel;
}

// Todos los valores caben en la cuadrícula editable (−2 a 2, de 0,25 en 0,25)
export const PRESETS: readonly Preset[] = [
  {
    id: "identidad",
    nombre: "Identidad",
    explicacion: "El centro vale 1 y el resto 0: cada píxel se queda como estaba.",
    kernel: [0, 0, 0, 0, 1, 0, 0, 0, 0],
  },
  {
    id: "desenfoque",
    nombre: "Desenfoque",
    explicacion: "Cada píxel toma el promedio de sus cuatro vecinos: la imagen se suaviza.",
    kernel: [0, 0.25, 0, 0.25, 0, 0.25, 0, 0.25, 0],
  },
  {
    id: "nitidez",
    nombre: "Nitidez",
    explicacion: "El centro pesa el doble y se le restan los vecinos: los detalles resaltan.",
    kernel: [0, -0.25, 0, -0.25, 2, -0.25, 0, -0.25, 0],
  },
  {
    id: "bordes",
    nombre: "Bordes",
    explicacion: "Los números suman 0: las zonas lisas se apagan y solo brillan los cambios.",
    kernel: [-0.25, -0.25, -0.25, -0.25, 2, -0.25, -0.25, -0.25, -0.25],
  },
  {
    id: "relieve",
    nombre: "Relieve",
    explicacion: "Una esquina resta y la opuesta suma: parece tallado en piedra.",
    kernel: [-2, -1, 0, -1, 1, 1, 0, 1, 2],
  },
];

export const IDENTIDAD: Kernel = PRESETS[0].kernel;

export function presetDe(kernel: Kernel): Preset | null {
  return PRESETS.find((p) => p.kernel.every((v, i) => v === kernel[i])) ?? null;
}

/** Ajusta al rango y al paso de la cuadrícula */
export function ajustarValor(v: number): number {
  const paso = Math.round(v / KERNEL_PASO) * KERNEL_PASO;
  return Math.min(KERNEL_MAX, Math.max(KERNEL_MIN, paso)) + 0; // + 0 quita el -0
}

const formato = new Intl.NumberFormat("es", { maximumFractionDigits: 2 });
/** «0,25», «−1», «2» (con signo menos tipográfico) */
export function formatear(v: number): string {
  return formato.format(v + 0).replace("-", "−");
}

export function sumaKernel(kernel: Kernel): number {
  return kernel.reduce((a, b) => a + b, 0);
}

/** Convierte RGBA a grises (luma BT.601, entero) */
export function aGrises(rgba: Uint8ClampedArray, grises: Uint8ClampedArray): void {
  for (let i = 0, j = 0; j < grises.length; i += 4, j++) {
    grises[j] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
  }
}

/** Convolución 3×3 de `origen` (grises) en `destino` (grises recortados a 0–255) */
export function convolucionar(
  origen: Uint8ClampedArray,
  destino: Uint8ClampedArray,
  ancho: number,
  alto: number,
  kernel: Kernel,
): void {
  const [k0, k1, k2, k3, k4, k5, k6, k7, k8] = kernel;
  for (let y = 0; y < alto; y++) {
    const fa = (y > 0 ? y - 1 : 0) * ancho; // fila de arriba (repite el borde)
    const fc = y * ancho;
    const fb = (y < alto - 1 ? y + 1 : y) * ancho; // fila de abajo
    for (let x = 0; x < ancho; x++) {
      const xi = x > 0 ? x - 1 : 0;
      const xd = x < ancho - 1 ? x + 1 : x;
      // Uint8ClampedArray recorta a 0–255 y redondea al asignar
      destino[fc + x] =
        k0 * origen[fa + xi] + k1 * origen[fa + x] + k2 * origen[fa + xd] +
        k3 * origen[fc + xi] + k4 * origen[fc + x] + k5 * origen[fc + xd] +
        k6 * origen[fb + xi] + k7 * origen[fb + x] + k8 * origen[fb + xd];
    }
  }
}

export interface DetallePixel {
  x: number;
  y: number;
  vecinos: number[]; // 9 grises, fila a fila
  productos: number[]; // vecino × kernel
  suma: number; // sin recortar
  visible: number; // recortado a 0–255 (lo que se ve)
}

const recorte = new Uint8ClampedArray(1);

/** El cálculo de un solo píxel, paso a paso (para «tocar un píxel») */
export function detallePixel(
  origen: Uint8ClampedArray,
  ancho: number,
  alto: number,
  kernel: Kernel,
  x: number,
  y: number,
): DetallePixel {
  const vecinos: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const yy = Math.min(alto - 1, Math.max(0, y + dy));
      const xx = Math.min(ancho - 1, Math.max(0, x + dx));
      vecinos.push(origen[yy * ancho + xx]);
    }
  }
  const productos = vecinos.map((v, i) => v * kernel[i]);
  const suma = productos.reduce((a, b) => a + b, 0);
  // Mismo recorte y redondeo que la imagen (Uint8ClampedArray redondea ,5 al par)
  recorte[0] = suma;
  return { x, y, vecinos, productos, suma, visible: recorte[0] };
}
