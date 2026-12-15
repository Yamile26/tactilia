/* Los paisajes de error de «Bajar la montaña». Funciones puras y
 * deterministas, con pruebas (tests/unit/descenso.test.ts): el gradiente
 * analítico se compara con el numérico (diferencias centrales).
 *
 * Los dos parámetros se llaman a y b (como los de una recta: el modelo que se
 * está ajustando) y viven en [−4, 4] × [−3, 3], un rectángulo 4:3 como la escena.
 *
 * Nivel 1, «valle simple»: un cuenco cuadrático, alargado y girado. Un solo
 * mínimo. Su curvatura más fuerte (λ = 2,4) fija los límites de la tasa:
 *   - por encima de 1/λ ≈ 0,42 cada paso se pasa del fondo: rebota;
 *   - por encima de 2/λ ≈ 0,83 cada rebote cae más alto que el anterior: diverge.
 * Nivel 2, «varios valles»: tres pozos gaussianos sobre un cuenco suave. El
 * más hondo es el mínimo global; los otros dos son mínimos locales.
 */

export interface Punto {
  a: number;
  b: number;
}

export interface Gradiente {
  da: number;
  db: number;
}

export type Nivel = 1 | 2;

export const DOMINIO = { aMin: -4, aMax: 4, bMin: -3, bMax: 3 } as const;

export interface Paisaje {
  nivel: Nivel;
  nombre: string;
  error(p: Punto): number;
  gradiente(p: Punto): Gradiente;
  /** Donde empieza la bolita */
  inicio: Punto;
  /** Mínimos (puntos estacionarios estables), el global primero. Comprobados en las pruebas. */
  minimos: readonly { p: Punto; error: number; global: boolean }[];
  /** Error del techo del mapa de color: lo que pasa de aquí se pinta con el último color */
  techo: number;
  /** El color sigue (error / techo) ^ curva: con 0,5 el fondo del valle tiene más detalle */
  curva: number;
}

// ---------- Nivel 1: cuenco girado ----------
const C1 = { a: 1, b: 0 };
const GIRO = Math.PI / 6;
const COS = Math.cos(GIRO);
const SIN = Math.sin(GIRO);
/** Curvaturas a lo largo de los ejes del cuenco: la suave y la empinada */
export const LAMBDA = { suave: 0.5, empinada: 2.4 } as const;

function giro(p: Punto) {
  const x = p.a - C1.a;
  const y = p.b - C1.b;
  return { u: COS * x + SIN * y, v: -SIN * x + COS * y };
}

const cuenco: Paisaje = {
  nivel: 1,
  nombre: "Valle simple",
  error(p) {
    const { u, v } = giro(p);
    return 0.5 * (LAMBDA.suave * u * u + LAMBDA.empinada * v * v);
  },
  gradiente(p) {
    const { u, v } = giro(p);
    const gu = LAMBDA.suave * u;
    const gv = LAMBDA.empinada * v;
    // De vuelta a (a, b): la transpuesta del giro
    return { da: COS * gu - SIN * gv, db: SIN * gu + COS * gv };
  },
  // Abajo a la izquierda: con una tasa alta, los rebotes se ven dentro del mapa antes de salirse
  inicio: { a: -2.8, b: -2.2 },
  minimos: [{ p: C1, error: 0, global: true }],
  techo: 30,
  curva: 0.5,
};

// ---------- Nivel 2: varios valles ----------
interface Pozo {
  a: number;
  b: number;
  hondo: number;
  ancho: number;
}
/** El primero es el más hondo (el mínimo global) */
export const POZOS: readonly Pozo[] = [
  { a: 1.9, b: -1.0, hondo: 2.0, ancho: 0.8 },
  { a: -2.0, b: 1.4, hondo: 1.3, ancho: 0.7 },
  { a: -0.9, b: -1.9, hondo: 1.0, ancho: 0.6 },
];
const SUELO = 0.05;
/** Suma constante: deja el mínimo global en ~0,1 (no es negativo y se lee igual que el nivel 1) */
const BASE2 = 1.8767;

const valles: Paisaje = {
  nivel: 2,
  nombre: "Varios valles",
  error(p) {
    let e = BASE2 + SUELO * (p.a * p.a + p.b * p.b);
    for (const z of POZOS) {
      const r2 = (p.a - z.a) ** 2 + (p.b - z.b) ** 2;
      e -= z.hondo * Math.exp(-r2 / (2 * z.ancho * z.ancho));
    }
    return e;
  },
  gradiente(p) {
    let da = 2 * SUELO * p.a;
    let db = 2 * SUELO * p.b;
    for (const z of POZOS) {
      const s2 = z.ancho * z.ancho;
      const r2 = (p.a - z.a) ** 2 + (p.b - z.b) ** 2;
      const k = (z.hondo * Math.exp(-r2 / (2 * s2))) / s2;
      da += k * (p.a - z.a);
      db += k * (p.b - z.b);
    }
    return { da, db };
  },
  // Arriba a la izquierda: con la tasa de siempre cae en el pozo de al lado (un mínimo local)
  inicio: { a: -3.2, b: 2.5 },
  // Calculados con descenso de gradiente desde una cuadrícula de inicios (ver las pruebas)
  minimos: [
    { p: { a: 1.8409, b: -0.9689 }, error: 0.1, global: true },
    { p: { a: -1.9268, b: 1.3487 }, error: 0.8638, global: false },
    { p: { a: -0.864, b: -1.8321 }, error: 1.087, global: false },
  ],
  techo: 3.05,
  curva: 1,
};

export const PAISAJES: Record<Nivel, Paisaje> = { 1: cuenco, 2: valles };

export const normaGradiente = (g: Gradiente) => Math.hypot(g.da, g.db);

export const dentroDelMapa = (p: Punto, holgura = 0) =>
  p.a >= DOMINIO.aMin - holgura && p.a <= DOMINIO.aMax + holgura && p.b >= DOMINIO.bMin - holgura && p.b <= DOMINIO.bMax + holgura;

/** El descenso sigue aunque la bolita salga del mapa visible (se dibuja en el borde y su
 *  zigzag cruza el mapa): solo «se sale» de verdad más allá de LIMITE_FUERA veces el mapa. */
export const LIMITE_FUERA = 3;
export const dentroDelLimite = (p: Punto) =>
  Math.abs(p.a) <= DOMINIO.aMax * LIMITE_FUERA && Math.abs(p.b) <= DOMINIO.bMax * LIMITE_FUERA;

export const limitarAlMapa = (p: Punto): Punto => ({
  a: Math.min(DOMINIO.aMax, Math.max(DOMINIO.aMin, p.a)),
  b: Math.min(DOMINIO.bMax, Math.max(DOMINIO.bMin, p.b)),
});

/** Gradiente numérico por diferencias centrales (para las pruebas y como respaldo) */
export function gradienteNumerico(f: (p: Punto) => number, p: Punto, h = 1e-5): Gradiente {
  return {
    da: (f({ a: p.a + h, b: p.b }) - f({ a: p.a - h, b: p.b })) / (2 * h),
    db: (f({ a: p.a, b: p.b + h }) - f({ a: p.a, b: p.b - h })) / (2 * h),
  };
}

/** El mínimo de los conocidos en cuya cuenca cayó p (el más cercano), si está cerca */
export function minimoCercano(paisaje: Paisaje, p: Punto, radio = 0.25) {
  let mejor: Paisaje["minimos"][number] | null = null;
  let d = radio;
  for (const m of paisaje.minimos) {
    const dm = Math.hypot(m.p.a - p.a, m.p.b - p.b);
    if (dm <= d) {
      d = dm;
      mejor = m;
    }
  }
  return mejor;
}
