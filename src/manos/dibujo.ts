/* Dibuja una mano (21 puntos y su esqueleto) en un lienzo 2D. Los puntos
 * vienen normalizados a la escena; ancho y alto son los del lienzo en px CSS. */
import type { Punto3 } from "./gestos";

/** Huesos de la mano: pares de puntos (el mismo esqueleto que usa MediaPipe) */
export const HUESOS: readonly [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

export interface ColoresMano {
  hueso: string;
  punto: string;
  /** Contorno oscuro: separa la mano del video que tiene detrás */
  halo: string;
}

export function dibujarMano(ctx: CanvasRenderingContext2D, puntos: readonly Punto3[], ancho: number, alto: number, c: ColoresMano) {
  if (puntos.length < 21) return;
  ctx.save();
  ctx.lineCap = "round";
  for (const [ancho_, color] of [
    [4, c.halo],
    [1.5, c.hueso],
  ] as const) {
    ctx.lineWidth = ancho_;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const [a, b] of HUESOS) {
      ctx.moveTo(puntos[a].x * ancho, puntos[a].y * alto);
      ctx.lineTo(puntos[b].x * ancho, puntos[b].y * alto);
    }
    ctx.stroke();
  }
  ctx.fillStyle = c.punto;
  ctx.strokeStyle = c.halo;
  ctx.lineWidth = 1.5;
  for (const p of puntos) {
    ctx.beginPath();
    ctx.arc(p.x * ancho, p.y * alto, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
