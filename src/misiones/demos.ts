/* Mini demostraciones de cada gesto, dibujadas en canvas (sin videos).
 *
 * dibujarDemo(ctx, tipo, t, colores, estatico) pinta un cuadro en un espacio
 * de 100 × 100: t va de 0 a 1 a lo largo de una vuelta (DURACION_MS).
 * Con `estatico` (movimiento reducido) pinta una sola imagen con flechas. */
import type { Demo } from "./motor";

export const DURACION_MS = 4000;

export interface Colores {
  luz: string;
  acento: string;
  texto: string;
  suave: string;
  pozo: string;
  borde: string;
}

type Ctx = CanvasRenderingContext2D;

const entre = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const suave = (x: number) => x * x * (3 - 2 * x);
const mezclar = (a: number, b: number, x: number) => a + (b - a) * x;

/** Botón redondeado (lo que se toca) */
function boton(c: Ctx, col: Colores, x: number, y: number, w: number, h: number, encendido = false) {
  c.beginPath();
  c.roundRect(x, y, w, h, 8);
  c.fillStyle = encendido ? col.acento : col.pozo;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = encendido ? col.luz : col.borde;
  c.stroke();
}

/** Un dedo que señala hacia arriba a la izquierda; (x, y) es la yema */
function dedo(c: Ctx, col: Colores, x: number, y: number, apretado = false) {
  c.save();
  c.translate(x, y);
  c.rotate(-0.45);
  const ancho = apretado ? 13 : 12;
  c.beginPath();
  c.roundRect(-ancho / 2, -2, ancho, 34, ancho / 2);
  c.fillStyle = col.texto;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = col.pozo;
  c.stroke();
  // La uña: indica hacia dónde mira el dedo
  c.beginPath();
  c.roundRect(-3.5, 1.5, 7, 7, 3);
  c.strokeStyle = col.suave;
  c.lineWidth = 1.5;
  c.stroke();
  c.restore();
}

/** Ondas del toque */
function onda(c: Ctx, col: Colores, x: number, y: number, x01: number) {
  if (x01 <= 0 || x01 >= 1) return;
  c.beginPath();
  c.arc(x, y, 6 + x01 * 16, 0, Math.PI * 2);
  c.strokeStyle = col.luz;
  c.globalAlpha = 1 - x01;
  c.lineWidth = 2.5;
  c.stroke();
  c.globalAlpha = 1;
}

/** Flecha de (x1, y1) a (x2, y2), para la versión estática */
function flecha(c: Ctx, col: Colores, x1: number, y1: number, x2: number, y2: number) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.moveTo(x2, y2);
  c.lineTo(x2 - 7 * Math.cos(a - 0.5), y2 - 7 * Math.sin(a - 0.5));
  c.moveTo(x2, y2);
  c.lineTo(x2 - 7 * Math.cos(a + 0.5), y2 - 7 * Math.sin(a + 0.5));
  c.strokeStyle = col.luz;
  c.lineWidth = 3;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke();
}

/** Tocar: el dedo baja, toca el botón y sube */
function tocar(c: Ctx, col: Colores, t: number, estatico: boolean) {
  boton(c, col, 22, 56, 56, 22, !estatico && t > 0.35 && t < 0.55);
  if (estatico) {
    dedo(c, col, 56, 34);
    flecha(c, col, 50, 14, 50, 46);
    return;
  }
  const baja = suave(entre(t, 0.05, 0.35));
  const sube = suave(entre(t, 0.55, 0.85));
  const y = mezclar(mezclar(24, 66, baja), 24, sube);
  onda(c, col, 50, 67, entre(t, 0.35, 0.75));
  dedo(c, col, 52, y, baja === 1 && sube === 0);
}

/** Mantener pulsado: el dedo se queda y un anillo se llena; caen fotos */
function mantener(c: Ctx, col: Colores, t: number, estatico: boolean) {
  const lleno = estatico ? 1 : entre(t, 0.2, 0.8);
  const apretado = estatico || (t > 0.2 && t < 0.85);
  boton(c, col, 22, 60, 56, 22, apretado);
  // Fotos que se van guardando (arriba): una cada cuarto del anillo
  const fotos = estatico ? 3 : Math.floor(lleno * 4);
  for (let i = 0; i < Math.min(fotos, 3); i++) {
    c.beginPath();
    c.roundRect(14 + i * 15, 12, 12, 12, 3);
    c.fillStyle = col.luz;
    c.fill();
  }
  // El anillo de tiempo alrededor de la yema
  const cx = 50,
    cy = 71;
  c.beginPath();
  c.arc(cx, cy, 16, 0, Math.PI * 2);
  c.strokeStyle = col.borde;
  c.lineWidth = 3;
  c.stroke();
  if (lleno > 0) {
    c.beginPath();
    c.arc(cx, cy, 16, -Math.PI / 2, -Math.PI / 2 + lleno * Math.PI * 2);
    c.strokeStyle = col.luz;
    c.lineWidth = 3.5;
    c.lineCap = "round";
    c.stroke();
  }
  const baja = estatico ? 1 : suave(entre(t, 0, 0.2));
  const sube = estatico ? 0 : suave(entre(t, 0.85, 1));
  dedo(c, col, 52, mezclar(mezclar(36, 70, baja), 36, sube), apretado);
  if (estatico) flecha(c, col, 76, 38, 64, 28); // de las fotos al botón: «se van guardando»
}

/** Deslizar: el dedo mueve el círculo del control a un lado y al otro */
function deslizar(c: Ctx, col: Colores, t: number, estatico: boolean) {
  const y = 50;
  c.beginPath();
  c.roundRect(14, y - 4, 72, 8, 4);
  c.fillStyle = col.pozo;
  c.fill();
  c.strokeStyle = col.borde;
  c.lineWidth = 2;
  c.stroke();
  const x = estatico ? 50 : mezclar(28, 72, suave(t < 0.5 ? entre(t, 0.05, 0.45) : 1 - entre(t, 0.55, 0.95)));
  c.beginPath();
  c.roundRect(14, y - 4, x - 14, 8, 4);
  c.fillStyle = col.acento;
  c.fill();
  c.beginPath();
  c.arc(x, y, 9, 0, Math.PI * 2);
  c.fillStyle = col.luz;
  c.fill();
  if (estatico) {
    flecha(c, col, 40, 26, 18, 26);
    flecha(c, col, 60, 26, 82, 26);
  }
  dedo(c, col, x + 2, y + 4, true);
}

/** Arrastrar: el dedo lleva un punto por un camino */
function arrastrar(c: Ctx, col: Colores, t: number, estatico: boolean) {
  const x0 = 24,
    y0 = 70,
    x1 = 72,
    y1 = 30;
  c.setLineDash([4, 5]);
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(30, 30, x1, y1);
  c.strokeStyle = col.suave;
  c.lineWidth = 2;
  c.stroke();
  c.setLineDash([]);
  const s = estatico ? 1 : suave(entre(t, 0.15, 0.75));
  // Punto de la curva cuadrática
  const px = (1 - s) ** 2 * x0 + 2 * (1 - s) * s * 30 + s * s * x1;
  const py = (1 - s) ** 2 * y0 + 2 * (1 - s) * s * 30 + s * s * y1;
  c.beginPath();
  c.arc(px, py, 8, 0, Math.PI * 2);
  c.fillStyle = col.luz;
  c.fill();
  if (estatico) flecha(c, col, 46, 56, 66, 42);
  if (!estatico && t > 0.85) return; // soltó: solo queda el punto
  dedo(c, col, px + 2, py + 4, true);
}

/** Pellizco: pulgar e índice se juntan y dejan un punto */
function pellizco(c: Ctx, col: Colores, t: number, estatico: boolean) {
  const cierre = estatico ? 0.35 : suave(t < 0.5 ? entre(t, 0.1, 0.4) : 1 - entre(t, 0.6, 0.9));
  const sep = mezclar(26, 5, cierre);
  const cx = 50,
    cy = 46;
  // El punto que deja el pellizco
  if (estatico || (t > 0.4 && t < 0.95)) {
    c.beginPath();
    c.arc(cx, cy, 5, 0, Math.PI * 2);
    c.fillStyle = col.luz;
    c.fill();
  }
  for (const lado of [-1, 1]) {
    c.save();
    c.translate(cx + (lado * sep) / Math.SQRT2, cy + (lado * sep) / Math.SQRT2);
    c.rotate(lado < 0 ? Math.PI * 0.75 : -Math.PI * 0.25);
    c.beginPath();
    c.roundRect(-6, 4, 12, 30, 6);
    c.fillStyle = col.texto;
    c.fill();
    c.strokeStyle = col.pozo;
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }
  if (estatico) {
    // Al lado de cada dedo (no encima), apuntando al punto
    flecha(c, col, 27, 7, 45, 25);
    flecha(c, col, 73, 87, 55, 69);
  }
}

/** Palma: la mano cerrada se abre y la bolita cae */
function palma(c: Ctx, col: Colores, t: number, estatico: boolean) {
  const abre = estatico ? 1 : suave(entre(t, 0.2, 0.45));
  const cae = estatico ? 0.6 : suave(entre(t, 0.45, 0.9));
  // Bolita
  c.beginPath();
  c.arc(50, mezclar(56, 88, cae), 6, 0, Math.PI * 2);
  c.fillStyle = col.luz;
  c.fill();
  // Palma
  c.beginPath();
  c.roundRect(36, 30, 28, 24, 10);
  c.fillStyle = col.texto;
  c.fill();
  // Dedos: del puño (cortos) a la mano abierta (largos y separados)
  const angulos = [-0.9, -0.35, 0, 0.35, 0.75];
  angulos.forEach((a, i) => {
    c.save();
    c.translate(i === 0 ? 38 : 40 + (i - 1) * 6.5, i === 0 ? 44 : 32);
    c.rotate(a * abre + (i === 0 ? -0.6 : 0));
    c.beginPath();
    c.roundRect(-3, -mezclar(6, i === 0 ? 14 : 18, abre), 6, mezclar(6, i === 0 ? 14 : 18, abre), 3);
    c.fillStyle = col.texto;
    c.fill();
    c.restore();
  });
  if (estatico) {
    flecha(c, col, 50, 66, 50, 90);
    flecha(c, col, 22, 34, 12, 24);
    flecha(c, col, 78, 34, 88, 24);
  }
}

/** Tocar el lienzo: el dedo toca un punto de la imagen (o del gráfico) y ahí queda una marca */
function lienzo(c: Ctx, col: Colores, t: number, estatico: boolean) {
  // El lienzo: un marco con una cuadrícula suave (como píxeles o un gráfico)
  c.beginPath();
  c.roundRect(12, 12, 76, 62, 6);
  c.fillStyle = col.pozo;
  c.fill();
  c.strokeStyle = col.borde;
  c.lineWidth = 2;
  c.stroke();
  c.beginPath();
  for (let x = 24; x < 88; x += 12) {
    c.moveTo(x, 14);
    c.lineTo(x, 72);
  }
  for (let y = 24; y < 74; y += 12) {
    c.moveTo(14, y);
    c.lineTo(86, y);
  }
  c.strokeStyle = col.borde;
  c.lineWidth = 0.75;
  c.stroke();
  const px = 54,
    py = 42;
  const marca = estatico || t > 0.4;
  if (marca) {
    c.beginPath();
    c.arc(px, py, 5, 0, Math.PI * 2);
    c.fillStyle = col.luz;
    c.fill();
  }
  if (estatico) {
    dedo(c, col, px + 4, py + 16);
    flecha(c, col, 30, 88, 46, 64);
    return;
  }
  const baja = suave(entre(t, 0.05, 0.38));
  const sube = suave(entre(t, 0.6, 0.9));
  onda(c, col, px, py, entre(t, 0.38, 0.78));
  dedo(c, col, px + 1, mezclar(mezclar(py + 36, py + 1, baja), py + 36, sube), baja === 1 && sube === 0);
}

const DIBUJOS: Record<Demo, (c: Ctx, col: Colores, t: number, estatico: boolean) => void> = {
  tocar,
  mantener,
  deslizar,
  arrastrar,
  pellizco,
  palma,
  lienzo,
};

/** Pinta un cuadro de la demostración en un canvas cuadrado de `lado` px (ya escalado por densidad) */
export function dibujarDemo(c: Ctx, tipo: Demo, t: number, lado: number, colores: Colores, estatico: boolean) {
  c.save();
  c.clearRect(0, 0, lado, lado);
  c.scale(lado / 100, lado / 100);
  DIBUJOS[tipo](c, colores, t, estatico);
  c.restore();
}

/** Nombre del gesto, para el lector de pantalla */
export const NOMBRE_DEMO: Record<Demo, string> = {
  tocar: "tocar el botón",
  mantener: "mantener pulsado el botón",
  deslizar: "deslizar el control",
  arrastrar: "arrastrar con el dedo",
  pellizco: "juntar pulgar e índice (pellizco)",
  palma: "abrir la mano para soltar",
  lienzo: "tocar un punto de la imagen",
};
