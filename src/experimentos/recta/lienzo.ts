/* Dibujo de la escena de «Recta con la mano» en un lienzo 2D, encima del
 * video de la cámara (un <video> aparte, que el navegador compone sin
 * redibujar el lienzo a cada cuadro): el velo, el gráfico con sus ejes, los
 * residuos, la recta, los puntos, las manijas, la mano y los cursores.
 *
 * Contraste: el área de datos lleva un velo del color de fondo (VELO_VIDEO)
 * sobre el video; los números de los ejes van fuera, sobre fondo opaco.
 * scripts/contraste.py comprueba la recta, los puntos, los residuos y los
 * cursores contra el peor píxel del video (blanco) bajo ese velo.
 */
import { dibujarMano } from "../../manos/dibujo";
import type { Puntero } from "../../manos/puntero";
import type { Grafico } from "./grafico";
import { manijaPendiente, type Agarre, type Modo } from "./interaccion";
import { DOMINIO, evaluar, type Punto, type Recta } from "./regresion";

/** Opacidad del velo de fondo sobre el video, en el área de datos (contraste.py lo lee de aquí) */
export const VELO_VIDEO = 0.72;
/** Opacidad del velo en los márgenes de los ejes en pantalla ancha (los números van encima: 4,5:1) */
export const VELO_MARGEN = 0.8;

export interface Colores {
  fondo: string;
  borde: string;
  bordeFuerte: string;
  texto: string;
  textoSuave: string;
  acento: string;
  luz: string;
}

export function leerColores(): Colores {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string) => css.getPropertyValue(n).trim();
  return {
    fondo: v("--c-fondo"),
    borde: v("--c-borde"),
    bordeFuerte: v("--c-borde-fuerte"),
    texto: v("--c-texto"),
    textoSuave: v("--c-texto-suave"),
    acento: v("--c-acento"),
    luz: v("--c-luz"),
  };
}

export interface Escena {
  g: Grafico;
  colores: Colores;
  /** ¿Se ve el video de la cámara debajo? (un <video> bajo el lienzo, colocado con
   *  CSS igual que rectVideo; el lienzo queda transparente y pone el velo) */
  conVideo: boolean;
  /** Pantalla ancha: los márgenes de los ejes dejan ver el video (con un velo) en vez de taparlo */
  margenesTranslucidos?: boolean;
  puntos: readonly Punto[];
  recta: Recta;
  modo: Modo;
  punteros: readonly Puntero[];
  agarreDe(id: string): Agarre | undefined;
  mostrarMano: boolean;
  /** Cursor del teclado (en datos), si la escena tiene el foco en modo puntos */
  cursorTeclado: Punto | null;
}

export function dibujarEscena(ctx: CanvasRenderingContext2D, e: Escena) {
  const { g, colores: c } = e;
  const { area } = g;
  ctx.clearRect(0, 0, g.ancho, g.alto);

  if (!e.conVideo) {
    ctx.fillStyle = c.fondo;
    ctx.fillRect(0, 0, g.ancho, g.alto);
  } else {
    // Márgenes (ahí van los números): opacos, o con un velo más denso en pantalla
    // ancha, para no recortar los bordes del cuadro. Velo sobre el área de datos.
    ctx.fillStyle = c.fondo;
    ctx.globalAlpha = e.margenesTranslucidos ? VELO_MARGEN : 1;
    ctx.fillRect(0, 0, area.x, g.alto);
    ctx.fillRect(area.x + area.ancho, 0, g.ancho - area.x - area.ancho, g.alto);
    ctx.fillRect(area.x, 0, area.ancho, area.y);
    ctx.fillRect(area.x, area.y + area.alto, area.ancho, g.alto - area.y - area.alto);
    ctx.globalAlpha = VELO_VIDEO;
    ctx.fillRect(area.x, area.y, area.ancho, area.alto);
    ctx.globalAlpha = 1;
  }

  // Cuadrícula y ejes
  ctx.lineWidth = 1;
  ctx.strokeStyle = c.borde;
  ctx.beginPath();
  for (let i = 1; i < DOMINIO; i++) {
    const x = Math.round(g.aPx({ x: i, y: 0 }).x) + 0.5;
    const y = Math.round(g.aPx({ x: 0, y: i }).y) + 0.5;
    ctx.moveTo(x, area.y);
    ctx.lineTo(x, area.y + area.alto);
    ctx.moveTo(area.x, y);
    ctx.lineTo(area.x + area.ancho, y);
  }
  ctx.stroke();
  ctx.strokeStyle = c.bordeFuerte;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(area.x, area.y);
  ctx.lineTo(area.x, area.y + area.alto);
  ctx.lineTo(area.x + area.ancho, area.y + area.alto);
  ctx.stroke();

  // Números de los ejes: 16 px, fuera del área de datos
  ctx.fillStyle = c.textoSuave;
  ctx.font = '16px "JetBrains Mono", ui-monospace, monospace';
  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  for (const v of [0, 5, 10]) {
    const x = g.aPx({ x: v, y: 0 }).x;
    ctx.fillText(String(v), Math.min(Math.max(x, area.x + 6), g.ancho - 12), area.y + area.alto + 5);
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const v of [5, 10]) ctx.fillText(String(v), area.x - 6, Math.max(g.aPx({ x: 0, y: v }).y, area.y + 8));

  // Todo lo de los datos, recortado al área
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.ancho, area.alto);
  ctx.clip();

  // Residuos: segmentos verticales del punto a la recta
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = c.textoSuave;
  ctx.beginPath();
  for (const p of e.puntos) {
    const a = g.aPx(p);
    const b = g.aPx({ x: p.x, y: evaluar(e.recta, p.x) });
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // La recta, con un halo del fondo para que se lea sobre la cuadrícula y el video
  const r0 = g.aPx({ x: 0, y: evaluar(e.recta, 0) });
  const r1 = g.aPx({ x: DOMINIO, y: evaluar(e.recta, DOMINIO) });
  ctx.lineCap = "round";
  for (const [ancho, color] of [
    [7, c.fondo],
    [3, c.acento],
  ] as const) {
    ctx.lineWidth = ancho;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(r0.x, r0.y);
    ctx.lineTo(r1.x, r1.y);
    ctx.stroke();
  }

  // Puntos de datos
  for (const p of e.puntos) {
    const a = g.aPx(p);
    ctx.beginPath();
    ctx.arc(a.x, a.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = c.luz;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = c.fondo;
    ctx.stroke();
  }

  // Manijas (modo recta): el pivote (círculo) y la pendiente (rombo)
  if (e.modo === "recta") {
    const agarradas = new Set(e.punteros.map((p) => e.agarreDe(p.id)).filter(Boolean));
    const piv = g.aPx({ x: e.recta.px, y: e.recta.py });
    const pen = g.aPx(manijaPendiente(e.recta, g));
    ctx.lineWidth = 2;
    ctx.strokeStyle = c.texto;
    ctx.fillStyle = c.acento;
    ctx.beginPath();
    ctx.arc(piv.x, piv.y, agarradas.has("pivote") ? 13 : 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const t = agarradas.has("pendiente") ? 13 : 10;
    ctx.beginPath();
    ctx.moveTo(pen.x, pen.y - t);
    ctx.lineTo(pen.x + t, pen.y);
    ctx.lineTo(pen.x, pen.y + t);
    ctx.lineTo(pen.x - t, pen.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Cursor del teclado (modo puntos)
  if (e.cursorTeclado) {
    const q = g.aPx(e.cursorTeclado);
    ctx.strokeStyle = c.texto;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(q.x - 12, q.y);
    ctx.lineTo(q.x + 12, q.y);
    ctx.moveTo(q.x, q.y - 12);
    ctx.lineTo(q.x, q.y + 12);
    ctx.stroke();
  }
  ctx.restore();

  // La mano y su cursor (fuera del recorte: la mano puede estar en los márgenes)
  const manos = e.punteros.filter((p) => p.fuente === "mano");
  manos.forEach((p, i) => {
    if (e.mostrarMano && p.puntos) dibujarMano(ctx, p.puntos, g.ancho, g.alto, { hueso: c.textoSuave, punto: c.texto, halo: c.fondo });
    const x = p.x * g.ancho;
    const y = p.y * g.alto;
    ctx.lineWidth = 3;
    ctx.strokeStyle = c.fondo;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = c.luz;
    ctx.stroke();
    if (p.activo) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = c.luz;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (manos.length > 1) {
      ctx.fillStyle = c.texto;
      ctx.font = 'bold 16px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3;
      ctx.strokeStyle = c.fondo;
      ctx.strokeText(String(i + 1), x + 20, y - 18);
      ctx.fillText(String(i + 1), x + 20, y - 18);
    }
  });
}
