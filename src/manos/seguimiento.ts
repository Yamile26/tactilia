/* Seguimiento de hasta dos manos entre cuadros. Clase sin dependencias del
 * navegador, con pruebas (tests/unit/manos.test.ts).
 *
 * El detector no dice qué mano de este cuadro es cuál del anterior. Se
 * empareja por cercanía del cursor: cada mano conserva su id, su suavizado y
 * su estado de pellizco (con histéresis). Si una mano se pierde un instante
 * (un cuadro malo), se mantiene MS_GRACIA ms antes de soltarla: así un
 * pellizco no se corta por un parpadeo del detector.
 */
import { OneEuro } from "./filtro.ts";
import { gesto, pellizco, type Gesto, type Mano, type Punto3 } from "./gestos.ts";
import type { Puntero } from "./puntero";

export const MS_GRACIA = 200;
/** Más lejos que esto (en escenas) no es la misma mano */
export const SALTO_MAXIMO = 0.35;

export interface Deteccion {
  /** Los 21 puntos normalizados al cuadro de video (para los gestos) */
  mano: Mano;
  /** Aspecto del cuadro (ancho / alto) */
  aspecto: number;
  /** Punta del índice, ya en coordenadas de la escena (sin suavizar) */
  cursor: { x: number; y: number };
  /** Los 21 puntos en coordenadas de la escena, para dibujar */
  puntos: Punto3[];
}

interface Pista {
  id: number;
  fx: OneEuro;
  fy: OneEuro;
  x: number;
  y: number;
  activo: boolean;
  gesto: Gesto;
  puntos: Punto3[];
  visto: number;
}

export class Seguimiento {
  private pistas: Pista[] = [];
  private siguienteId = 1;

  /** Actualiza con las manos de un cuadro (t en ms) y devuelve los punteros */
  actualizar(detecciones: readonly Deteccion[], t: number): Puntero[] {
    const libres = new Set(this.pistas);
    const asignadas = new Map<Deteccion, Pista>();

    // Emparejado voraz por distancia (como mucho 2 × 2: no hace falta más)
    const pares: { d: Deteccion; p: Pista; dist: number }[] = [];
    for (const d of detecciones)
      for (const p of this.pistas) pares.push({ d, p, dist: Math.hypot(d.cursor.x - p.x, d.cursor.y - p.y) });
    pares.sort((a, b) => a.dist - b.dist);
    for (const { d, p, dist } of pares) {
      if (dist > SALTO_MAXIMO || asignadas.has(d) || !libres.has(p)) continue;
      asignadas.set(d, p);
      libres.delete(p);
    }

    const s = t / 1000;
    for (const d of detecciones) {
      let p = asignadas.get(d);
      if (!p) {
        p = { id: this.siguienteId++, fx: new OneEuro(), fy: new OneEuro(), x: 0, y: 0, activo: false, gesto: "ninguno", puntos: [], visto: t };
        this.pistas.push(p);
      }
      p.x = p.fx.filtrar(d.cursor.x, s);
      p.y = p.fy.filtrar(d.cursor.y, s);
      const pellizcando = pellizco(d.mano, p.activo, d.aspecto);
      p.gesto = gesto(d.mano, pellizcando, d.aspecto);
      // En el puño el pulgar suele tocar el índice: no cuenta como pellizco
      p.activo = p.gesto === "pellizco";
      p.puntos = d.puntos;
      p.visto = t;
    }
    // Las que no aparecieron: se mantienen un momento y luego se sueltan
    this.pistas = this.pistas.filter((p) => !libres.has(p) || t - p.visto <= MS_GRACIA);
    return this.punteros();
  }

  punteros(): Puntero[] {
    return this.pistas
      .slice()
      .sort((a, b) => a.id - b.id) // la mano que llegó primero va primero
      .map((p) => ({ id: `mano-${p.id}`, x: p.x, y: p.y, activo: p.activo, fuente: "mano", gesto: p.gesto, puntos: p.puntos }));
  }

  vaciar() {
    this.pistas = [];
  }
}
