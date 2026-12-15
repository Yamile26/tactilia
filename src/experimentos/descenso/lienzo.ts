/* Dibujo de «Bajar la montaña» en dos lienzos apilados:
 *
 * 1. El MAPA (abajo): el paisaje de colores con sus contornos, los ejes y sus
 *    números. Se pinta UNA vez por nivel y tamaño en un lienzo fuera de
 *    pantalla (OffscreenCanvas, o un <canvas> suelto) y se copia al visible
 *    solo cuando cambia el nivel o el tamaño. Nunca en cada fotograma.
 * 2. La CAPA (arriba, transparente): el rastro, la bolita, la flecha de
 *    bajada, las manos y sus cursores. Se redibuja solo cuando algo cambia.
 */
import { dibujarMano } from "../../manos/dibujo";
import type { Puntero } from "../../manos/puntero";
import { formatear } from "./descenso";
import { crearMapa, pintarPaisaje, type Mapa } from "./mapa";
import { dentroDelMapa, DOMINIO, normaGradiente, type Paisaje, type Punto } from "./paisajes";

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

type LienzoSuelto = OffscreenCanvas | HTMLCanvasElement;

function lienzoSuelto(ancho: number, alto: number): LienzoSuelto {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(ancho, alto);
  const c = document.createElement("canvas");
  c.width = ancho;
  c.height = alto;
  return c;
}

export interface MapaPintado {
  clave: string;
  lienzo: LienzoSuelto;
  ms: number;
}

/** Estadísticas para las pruebas y el panel: cuántas veces se pintó el paisaje y cuánto tardó */
export const estadisticasMapa = { pintados: 0, ultimoMs: 0, copias: 0 };

const cache = new Map<string, MapaPintado>();
/** Tope de píxeles calculados del paisaje (≈ 916 × 676 a densidad 1,1) */
export const MAX_PIXELES_PAISAJE = 700_000;

/** El mapa de un nivel a un tamaño (px CSS) y densidad: de la caché, o se pinta ahora (una vez) */
export function mapaPintado(paisaje: Paisaje, ancho: number, alto: number, dpr: number, c: Colores): MapaPintado {
  const clave = `${paisaje.nivel}:${ancho}x${alto}@${dpr}`;
  const hecho = cache.get(clave);
  if (hecho) return hecho;
  const t0 = performance.now();
  const W = Math.max(1, Math.round(ancho * dpr));
  const H = Math.max(1, Math.round(alto * dpr));
  const lienzo = lienzoSuelto(W, H);
  const ctx = lienzo.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  const m = crearMapa(ancho, alto);

  ctx.fillStyle = c.fondo;
  ctx.fillRect(0, 0, W, H);
  // El paisaje, píxel a píxel, en el área. Como mucho MAX_PIXELES_PAISAJE:
  // en pantallas grandes con DPR 2 (2,7 M de píxeles) el nivel 2 tardaba
  // 618 ms; se calcula a menos densidad y se amplía suavizado (los colores
  // son continuos: casi no se nota).
  const densidad = Math.min(dpr, Math.sqrt(MAX_PIXELES_PAISAJE / (m.area.ancho * m.area.alto)));
  const aw = Math.max(1, Math.round(m.area.ancho * densidad));
  const ah = Math.max(1, Math.round(m.area.alto * densidad));
  const datos = pintarPaisaje(paisaje, aw, ah, c.fondo);
  const imagen = new ImageData(datos as Uint8ClampedArray<ArrayBuffer>, aw, ah);
  if (densidad === dpr) ctx.putImageData(imagen, Math.round(m.area.x * dpr), Math.round(m.area.y * dpr));
  else {
    const chico = lienzoSuelto(aw, ah);
    (chico.getContext("2d") as CanvasRenderingContext2D).putImageData(imagen, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(chico, m.area.x * dpr, m.area.y * dpr, m.area.ancho * dpr, m.area.alto * dpr);
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  dibujarEjes(ctx, m, c);
  // Uno solo por nivel: al cambiar de tamaño, el viejo ya no sirve
  for (const k of cache.keys()) if (k.startsWith(`${paisaje.nivel}:`)) cache.delete(k);
  const r = { clave, lienzo, ms: performance.now() - t0 };
  cache.set(clave, r);
  estadisticasMapa.pintados++;
  estadisticasMapa.ultimoMs = Math.round(r.ms * 10) / 10;
  return r;
}

/** Suelta la caché (al salir del módulo) */
export function vaciarMapas() {
  cache.clear();
}

function dibujarEjes(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, m: Mapa, c: Colores) {
  const { area } = m;
  ctx.strokeStyle = c.bordeFuerte;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(area.x, area.y, area.ancho, area.alto);
  ctx.fillStyle = c.textoSuave;
  ctx.font = '16px "JetBrains Mono", ui-monospace, monospace';
  // a, abajo
  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  for (const a of [DOMINIO.aMin, -2, 0, 2]) {
    const x = m.aPx({ a, b: 0 }).x;
    const t = String(a).replace("-", "−");
    ctx.fillText(t, Math.min(Math.max(x, area.x + 8), m.ancho - 14), area.y + area.alto + 5);
  }
  // b, a la izquierda
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const b of [-2, 0, 2]) ctx.fillText(String(b).replace("-", "−"), area.x - 5, m.aPx({ a: 0, b }).y);
  // Nombres de los ejes, dentro del margen
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("b", 6, area.y);
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText("a", area.x + area.ancho, area.y + area.alto + 5);
}

/** Copia el mapa pintado al lienzo visible (solo cuando cambia) */
export function copiarMapa(destino: HTMLCanvasElement, pintado: MapaPintado) {
  const ctx = destino.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, destino.width, destino.height);
  ctx.drawImage(pintado.lienzo, 0, 0, destino.width, destino.height);
  estadisticasMapa.copias++;
}

export interface Capa {
  m: Mapa;
  colores: Colores;
  paisaje: Paisaje;
  bolita: Punto;
  /** Rastro del recorrido actual (en parámetros) */
  rastro: readonly Punto[];
  /** ¿La bolita se salió? Se dibuja en el borde con una flecha hacia afuera */
  fuera: boolean;
  agarrada: boolean;
  /** Flecha de bajada (contra el gradiente) */
  flecha: boolean;
  punteros: readonly Puntero[];
  mostrarMano: boolean;
  /** Dos manos: la tasa que dan, para rotularla entre ellas */
  tasaManos: number | null;
  /** Aro que se llena mientras se sostiene un gesto */
  gesto: { cual: "palma" | "puno"; t: number } | null;
  /** El mínimo global, tras terminar en un mínimo local (nivel 2) */
  marcarGlobal: Punto | null;
}

const RADIO = 9;

export function dibujarCapa(ctx: CanvasRenderingContext2D, e: Capa) {
  const { m, colores: c } = e;
  const { area } = m;
  ctx.clearRect(0, 0, m.ancho, m.alto);

  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x - RADIO - 3, area.y - RADIO - 3, area.ancho + 2 * RADIO + 6, area.alto + 2 * RADIO + 6);
  ctx.clip();

  // El mínimo global (solo tras quedarse en uno local): una estrella hueca
  if (e.marcarGlobal) {
    const g = m.aPx(e.marcarGlobal);
    ctx.lineJoin = "round";
    for (const [w, color] of [
      [5, c.fondo],
      [2, c.texto],
    ] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 5 : 12;
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx[i ? "lineTo" : "moveTo"](g.x + r * Math.cos(ang), g.y + r * Math.sin(ang));
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  // El rastro: una línea con «funda» del color de fondo y un punto por paso
  if (e.rastro.length > 1) {
    const pts = e.rastro.map((p) => m.aPx(p));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [w, color] of [
      [5, c.fondo],
      [2, c.luz],
    ] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.beginPath();
      pts.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](p.x, p.y));
      ctx.stroke();
    }
    ctx.fillStyle = c.luz;
    ctx.strokeStyle = c.fondo;
    ctx.lineWidth = 1.5;
    const salto = Math.max(1, Math.ceil(pts.length / 120)); // no más de ~120 puntos
    for (let i = 0; i < pts.length - 1; i += salto) {
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // La bolita (en el borde si se salió)
  const b = m.aPx({
    a: Math.min(DOMINIO.aMax, Math.max(DOMINIO.aMin, e.bolita.a)),
    b: Math.min(DOMINIO.bMax, Math.max(DOMINIO.bMin, e.bolita.b)),
  });

  // Flecha de bajada: hacia donde el error baja más rápido (−gradiente), largo según la pendiente
  if (e.flecha && !e.fuera) {
    const g = e.paisaje.gradiente(e.bolita);
    const n = normaGradiente(g);
    if (n > 1e-3) {
      const largo = Math.min(56, 14 + 18 * Math.sqrt(n));
      // En px: la b crece hacia arriba
      const ux = -g.da / n;
      const uy = g.db / n;
      const ex = area.ancho / (DOMINIO.aMax - DOMINIO.aMin);
      const ey = area.alto / (DOMINIO.bMax - DOMINIO.bMin);
      const dl = Math.hypot(ux * ex, uy * ey);
      const dx = ((ux * ex) / dl) * largo;
      const dy = ((uy * ey) / dl) * largo;
      const x0 = b.x + (dx / largo) * (RADIO + 3);
      const y0 = b.y + (dy / largo) * (RADIO + 3);
      const x1 = b.x + dx + (dx / largo) * RADIO;
      const y1 = b.y + dy + (dy / largo) * RADIO;
      const ang = Math.atan2(y1 - y0, x1 - x0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const [w, color] of [
        [6, c.fondo],
        [2.5, c.texto],
      ] as const) {
        ctx.lineWidth = w;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.moveTo(x1 - 8 * Math.cos(ang - 0.5), y1 - 8 * Math.sin(ang - 0.5));
        ctx.lineTo(x1, y1);
        ctx.lineTo(x1 - 8 * Math.cos(ang + 0.5), y1 - 8 * Math.sin(ang + 0.5));
        ctx.stroke();
      }
    }
  }

  // Fuera del mapa visible (sigue bajando, o rebotando): en el borde, con una flecha hacia donde está
  if (!e.fuera && !dentroDelMapa(e.bolita)) {
    const real = m.aPx(e.bolita);
    const ang = Math.atan2(real.y - b.y, real.x - b.x);
    const x1 = b.x + Math.cos(ang) * (RADIO + 10);
    const y1 = b.y + Math.sin(ang) * (RADIO + 10);
    for (const [w, color] of [
      [6, c.fondo],
      [2.5, c.texto],
    ] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1 - 8 * Math.cos(ang - 0.6), y1 - 8 * Math.sin(ang - 0.6));
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1 - 8 * Math.cos(ang + 0.6), y1 - 8 * Math.sin(ang + 0.6));
      ctx.stroke();
    }
  }

  const r = e.agarrada ? RADIO + 3 : RADIO;
  ctx.beginPath();
  ctx.arc(b.x, b.y, r + 2.5, 0, Math.PI * 2);
  ctx.fillStyle = c.fondo;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
  ctx.fillStyle = e.fuera ? c.texto : c.luz;
  ctx.fill();
  if (e.fuera) {
    // Una «×» dentro: se salió del mapa
    ctx.strokeStyle = c.fondo;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(b.x - 4, b.y - 4);
    ctx.lineTo(b.x + 4, b.y + 4);
    ctx.moveTo(b.x + 4, b.y - 4);
    ctx.lineTo(b.x - 4, b.y + 4);
    ctx.stroke();
  }
  ctx.restore();

  // Las manos y sus cursores (fuera del recorte: pueden estar en los márgenes)
  const manos = e.punteros.filter((p) => p.fuente === "mano");
  if (manos.length >= 2 && e.tasaManos !== null) {
    const [p, q] = manos;
    const x0 = p.x * m.ancho;
    const y0 = p.y * m.alto;
    const x1 = q.x * m.ancho;
    const y1 = q.y * m.alto;
    ctx.setLineDash([6, 5]);
    for (const [w, color] of [
      [5, c.fondo],
      [2, c.texto],
    ] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const texto = `tasa ${formatear(e.tasaManos)}`;
    ctx.font = 'bold 16px "JetBrains Mono", ui-monospace, monospace';
    const w = ctx.measureText(texto).width + 16;
    const cx = Math.min(m.ancho - w / 2 - 4, Math.max(w / 2 + 4, (x0 + x1) / 2));
    const cy = Math.min(m.alto - 18, Math.max(18, (y0 + y1) / 2 - 22));
    ctx.fillStyle = c.fondo;
    ctx.strokeStyle = c.bordeFuerte;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - 14, w, 28, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c.texto;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(texto, cx, cy + 1);
  }
  for (const p of manos) {
    if (e.mostrarMano && p.puntos) dibujarMano(ctx, p.puntos, m.ancho, m.alto, { hueso: c.textoSuave, punto: c.texto, halo: c.fondo });
    const x = p.x * m.ancho;
    const y = p.y * m.alto;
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
  }
  // El gesto sostenido: un aro que se llena alrededor del cursor
  if (e.gesto && manos.length === 1) {
    const x = manos[0].x * m.ancho;
    const y = manos[0].y * m.alto;
    ctx.lineCap = "round";
    for (const [w, color] of [
      [7, c.fondo],
      [3.5, c.acento],
    ] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 21, -Math.PI / 2, -Math.PI / 2 + e.gesto.t * Math.PI * 2);
      ctx.stroke();
    }
  }
}

