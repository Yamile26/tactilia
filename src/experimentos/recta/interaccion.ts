/* Lo que hacen los punteros (mano o dedo) sobre el gráfico. Sin DOM ni
 * React, con pruebas (tests/unit/recta.test.ts).
 *
 * Modo «puntos»: pellizcar (o tocar) en el gráfico pone un punto; sobre uno
 *   que ya existe, lo quita.
 * Modo «recta»: el primer puntero activo agarra el pivote (la recta pasa por
 *   él) y el segundo, la pendiente (la recta pasa por los dos). Agarrar cerca
 *   de la manija de la pendiente la gira con un solo puntero.
 * Con la mano: un puño sostenido 1 s cambia de modo.
 */
import type { FuentePuntero, Puntero } from "../../manos/puntero";
import type { Grafico } from "./grafico";
import { enDominio, limitarM, MAX_PUNTOS, pendienteHacia, type Punto, type Recta } from "./regresion.ts";

export type Modo = "puntos" | "recta";
export type Agarre = "pivote" | "pendiente";

export type EventoInteraccion =
  | { tipo: "punto"; total: number; quitado: boolean }
  | { tipo: "lleno" }
  | { tipo: "recta_soltada"; fuente: FuentePuntero }
  | { tipo: "modo"; modo: Modo };

/** Radio para agarrar una manija o un punto, en px CSS (≥ 22: objetivo de 44 px) */
export const RADIO_AGARRE = 26;
export const MS_PUNO = 1000;

export const RECTA_INICIAL: Recta = { px: 5, py: 5, m: 0 };

/** Dónde va la manija de la pendiente: sobre la recta, a un 30 % del lado corto del área */
export function manijaPendiente(r: Recta, g: Grafico): Punto {
  const { ancho, alto } = g.area;
  // Dirección de la recta en px: +1 en x de datos son ancho/10 px; +m en y son −m·alto/10 px
  const ux = ancho / 10;
  const uy = (-r.m * alto) / 10;
  const n = Math.hypot(ux, uy);
  const largo = 0.3 * Math.min(ancho, alto);
  const p = g.aPx({ x: r.px, y: r.py });
  const dentro = (q: { x: number; y: number }) => q.x >= g.area.x && q.x <= g.area.x + ancho && q.y >= g.area.y && q.y <= g.area.y + alto;
  let q = { x: p.x + (ux / n) * largo, y: p.y + (uy / n) * largo };
  if (!dentro(q)) q = { x: p.x - (ux / n) * largo, y: p.y - (uy / n) * largo };
  return g.aDatos(q.x / g.ancho, q.y / g.alto);
}

export class Interaccion {
  modo: Modo = "puntos";
  puntos: Punto[] = [];
  recta: Recta = { ...RECTA_INICIAL };
  /** ¿La persona movió la recta alguna vez? (para completar el módulo) */
  movida = false;
  private activos = new Map<string, boolean>();
  private agarres = new Map<string, { tipo: Agarre; fuente: FuentePuntero; movio: boolean }>();
  private punoDesde = new Map<string, number>();
  private punoUsado = new Set<string>();

  /** ¿Algún puntero tiene agarrada la recta? */
  agarrando(): boolean {
    return this.agarres.size > 0;
  }

  /** Quién agarra qué (para dibujar) */
  agarreDe(id: string): Agarre | undefined {
    return this.agarres.get(id)?.tipo;
  }

  procesar(punteros: readonly Puntero[], g: Grafico, ahora: number): EventoInteraccion[] {
    const eventos: EventoInteraccion[] = [];
    const vistos = new Set(punteros.map((p) => p.id));

    // Punteros que desaparecieron: sueltan lo que tenían
    for (const id of [...this.activos.keys()]) {
      if (vistos.has(id)) continue;
      this.soltar(id, eventos);
      this.activos.delete(id);
      this.punoDesde.delete(id);
      this.punoUsado.delete(id);
    }

    // Primero los que agarran el pivote: la pendiente se mide desde el pivote ya movido
    const orden = [...punteros].sort((a, b) => rango(this.agarres.get(a.id)?.tipo) - rango(this.agarres.get(b.id)?.tipo));
    for (const p of orden) {
      const antes = this.activos.get(p.id) ?? false;
      this.activos.set(p.id, p.activo);
      if (p.fuente === "mano") this.revisarPuno(p, ahora, eventos);

      if (p.activo && !antes) this.empezar(p, g, eventos);
      else if (!p.activo && antes) this.soltar(p.id, eventos);
      if (p.activo) this.arrastrar(p, g);
    }
    return eventos;
  }

  private revisarPuno(p: Puntero, ahora: number, eventos: EventoInteraccion[]) {
    if (p.gesto !== "puno") {
      this.punoDesde.delete(p.id);
      this.punoUsado.delete(p.id);
      return;
    }
    const desde = this.punoDesde.get(p.id) ?? ahora;
    this.punoDesde.set(p.id, desde);
    if (ahora - desde >= MS_PUNO && !this.punoUsado.has(p.id)) {
      this.punoUsado.add(p.id); // una vez por puño: hay que abrir la mano para volver a cambiar
      this.cambiarModo(this.modo === "puntos" ? "recta" : "puntos");
      eventos.push({ tipo: "modo", modo: this.modo });
    }
  }

  cambiarModo(modo: Modo) {
    this.modo = modo;
    this.agarres.clear();
  }

  private empezar(p: Puntero, g: Grafico, eventos: EventoInteraccion[]) {
    const px = { x: p.x * g.ancho, y: p.y * g.alto };
    const cerca = (d: Punto) => {
      const q = g.aPx(d);
      return Math.hypot(q.x - px.x, q.y - px.y) <= RADIO_AGARRE;
    };

    if (this.modo === "puntos") {
      if (!g.dentro(p.x, p.y, 8)) return;
      const i = this.puntos.findIndex(cerca);
      if (i >= 0) {
        this.puntos.splice(i, 1);
        eventos.push({ tipo: "punto", total: this.puntos.length, quitado: true });
      } else if (this.puntos.length >= MAX_PUNTOS) {
        eventos.push({ tipo: "lleno" });
      } else {
        const d = g.aDatos(p.x, p.y);
        this.puntos.push({ x: redondear(enDominio(d.x)), y: redondear(enDominio(d.y)) });
        eventos.push({ tipo: "punto", total: this.puntos.length, quitado: false });
      }
      return;
    }

    const ocupado = (t: Agarre) => [...this.agarres.values()].some((a) => a.tipo === t);
    let tipo: Agarre | null = null;
    if (!ocupado("pendiente") && cerca(manijaPendiente(this.recta, g))) tipo = "pendiente";
    else if (!ocupado("pivote") && cerca({ x: this.recta.px, y: this.recta.py })) tipo = "pivote";
    else if (ocupado("pivote") && !ocupado("pendiente")) tipo = "pendiente";
    else if (!ocupado("pivote") && g.dentro(p.x, p.y, RADIO_AGARRE)) tipo = "pivote";
    if (tipo) this.agarres.set(p.id, { tipo, fuente: p.fuente, movio: false });
  }

  private arrastrar(p: Puntero, g: Grafico) {
    const a = this.agarres.get(p.id);
    if (!a) return;
    const d = g.aDatos(p.x, p.y);
    const antes = this.recta;
    if (a.tipo === "pivote") this.recta = { ...antes, px: enDominio(d.x), py: enDominio(d.y) };
    else this.recta = { ...antes, m: pendienteHacia({ x: antes.px, y: antes.py }, d, antes.m) };
    if (this.recta.px !== antes.px || this.recta.py !== antes.py || this.recta.m !== antes.m) {
      this.movida = true;
      a.movio = true;
    }
  }

  private soltar(id: string, eventos: EventoInteraccion[]) {
    const a = this.agarres.get(id);
    if (!a) return;
    this.agarres.delete(id);
    if (a.movio) eventos.push({ tipo: "recta_soltada", fuente: a.fuente });
  }

  // Controles sin puntero (teclado, deslizadores, botones)
  ponerPunto(p: Punto): boolean {
    if (this.puntos.length >= MAX_PUNTOS) return false;
    this.puntos.push({ x: redondear(enDominio(p.x)), y: redondear(enDominio(p.y)) });
    return true;
  }

  fijarRecta(r: Recta, porPersona = true) {
    this.recta = { px: enDominio(r.px), py: r.py, m: limitarM(r.m) };
    if (porPersona) this.movida = true;
  }
}

const rango = (t?: Agarre) => (t === "pivote" ? 0 : t === "pendiente" ? 1 : 2);
const redondear = (v: number) => Math.round(v * 100) / 100;
