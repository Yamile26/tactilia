/* De los punteros (mano o dedo) a lo que pasa con la bolita. Clase sin
 * dependencias del navegador, con pruebas (tests/unit/descenso.test.ts).
 *
 * Dedo (o ratón): apoyado sobre el mapa, la bolita va donde está el dedo y lo
 * sigue. Soltar, pausar y la tasa van con botones y el control deslizante.
 *
 * Una mano:
 *   - pellizco: la bolita sigue al cursor (explorar);
 *   - palma abierta sostenida MS_PALMA: suelta la bolita (baja sola);
 *   - puño sostenido MS_PUNO: pausa.
 *   Cada gesto actúa una vez: para repetirlo hay que cambiar de gesto.
 * Dos manos: la distancia entre ellas da la tasa (separadas = alta). Con dos
 *   manos no se agarra la bolita ni cuentan los gestos.
 */
import type { Puntero } from "../../manos/puntero";
import { tasaDesdeManos } from "./descenso.ts";
import type { Mapa } from "./mapa.ts";
import { limitarAlMapa, type Punto } from "./paisajes.ts";

export const MS_PALMA = 400;
export const MS_PUNO = 500;
/** Un dedo que se apoya hasta tantos px fuera del mapa también agarra (los bordes se alcanzan) */
export const TOLERANCIA_PX = 24;

export type FuenteControl = "mano" | "tactil";

export type Accion =
  | { tipo: "mover"; p: Punto; fuente: FuenteControl }
  /** Terminó un arrastre (se levantó el dedo o se abrió el pellizco) */
  | { tipo: "fin_arrastre"; fuente: FuenteControl }
  | { tipo: "soltar" }
  | { tipo: "pausar" }
  | { tipo: "tasa"; tasa: number };

export class Control {
  /** Ids de los punteros que están arrastrando la bolita */
  private arrastres = new Set<string>();
  /** Gesto sostenido de la mano: cuál, desde cuándo y si ya actuó */
  private gesto: { id: string; cual: "palma" | "puno"; desde: number; hecho: boolean } | null = null;
  /** ¿Hay dos manos a la vista ahora? */
  dosManos = false;

  procesar(punteros: readonly Puntero[], mapa: Mapa, ahora: number): Accion[] {
    const acciones: Accion[] = [];
    const manos = punteros.filter((p) => p.fuente === "mano");
    const dedos = punteros.filter((p) => p.fuente === "tactil" && p.activo);
    const vivos = new Set<string>();

    // ---- Dos manos: la tasa ----
    this.dosManos = manos.length >= 2;
    if (this.dosManos) {
      acciones.push({ tipo: "tasa", tasa: tasaDesdeManos(manos[0], manos[1], mapa.ancho / mapa.alto) });
      this.gesto = null;
    }

    // ---- Quién arrastra: el primer dedo apoyado, o la mano que pellizca (si hay una sola) ----
    let quien: Puntero | undefined = dedos.find((d) => this.arrastres.has(d.id)) ?? dedos.find((d) => mapa.dentro(d.x, d.y, TOLERANCIA_PX));
    if (!quien && manos.length === 1 && manos[0].activo) quien = manos[0];
    if (quien) {
      vivos.add(quien.id);
      this.arrastres.add(quien.id);
      acciones.push({ tipo: "mover", p: limitarAlMapa(mapa.aParametros(quien.x, quien.y)), fuente: quien.fuente });
    }
    for (const id of [...this.arrastres]) {
      if (vivos.has(id)) continue;
      this.arrastres.delete(id);
      acciones.push({ tipo: "fin_arrastre", fuente: id.startsWith("mano") ? "mano" : "tactil" });
    }

    // ---- Gestos de una sola mano ----
    if (manos.length === 1) {
      const m = manos[0];
      const cual = m.gesto === "palma" || m.gesto === "puno" ? m.gesto : null;
      if (!cual) this.gesto = null;
      else if (!this.gesto || this.gesto.id !== m.id || this.gesto.cual !== cual) this.gesto = { id: m.id, cual, desde: ahora, hecho: false };
      else if (!this.gesto.hecho && ahora - this.gesto.desde >= (cual === "palma" ? MS_PALMA : MS_PUNO)) {
        this.gesto.hecho = true;
        acciones.push({ tipo: cual === "palma" ? "soltar" : "pausar" });
      }
    } else if (!this.dosManos) this.gesto = null;

    return acciones;
  }

  /** ¿La bolita está agarrada ahora? */
  agarrada(): boolean {
    return this.arrastres.size > 0;
  }

  /** Progreso 0–1 del gesto sostenido (para dibujar un aro que se llena) */
  progresoGesto(ahora: number): { cual: "palma" | "puno"; t: number } | null {
    const g = this.gesto;
    if (!g || g.hecho) return null;
    return { cual: g.cual, t: Math.min(1, (ahora - g.desde) / (g.cual === "palma" ? MS_PALMA : MS_PUNO)) };
  }
}
