/* Geometría del gráfico: de la escena (normalizada 0–1 y en px CSS) a los
 * datos ([0, 10] × [0, 10]) y de vuelta. Función pura, con pruebas. */
import { DOMINIO, type Punto } from "./regresion.ts";

/** Márgenes del área de datos, en px CSS: a la izquierda y abajo van los números de los ejes */
export const MARGEN = { izquierda: 30, derecha: 12, arriba: 12, abajo: 28 } as const;

export interface Grafico {
  ancho: number;
  alto: number;
  /** Área de datos, en px CSS */
  area: { x: number; y: number; ancho: number; alto: number };
  /** Escena normalizada → datos (sin limitar) */
  aDatos(nx: number, ny: number): Punto;
  /** Datos → px CSS */
  aPx(p: Punto): { x: number; y: number };
  /** ¿El punto normalizado cae en el área de datos? (con tolerancia en px) */
  dentro(nx: number, ny: number, tolerancia?: number): boolean;
}

export function crearGrafico(ancho: number, alto: number): Grafico {
  const area = {
    x: MARGEN.izquierda,
    y: MARGEN.arriba,
    ancho: Math.max(1, ancho - MARGEN.izquierda - MARGEN.derecha),
    alto: Math.max(1, alto - MARGEN.arriba - MARGEN.abajo),
  };
  return {
    ancho,
    alto,
    area,
    aDatos: (nx, ny) => ({
      x: ((nx * ancho - area.x) / area.ancho) * DOMINIO,
      y: (1 - (ny * alto - area.y) / area.alto) * DOMINIO,
    }),
    aPx: (p) => ({ x: area.x + (p.x / DOMINIO) * area.ancho, y: area.y + (1 - p.y / DOMINIO) * area.alto }),
    dentro: (nx, ny, t = 0) => {
      const x = nx * ancho;
      const y = ny * alto;
      return x >= area.x - t && x <= area.x + area.ancho + t && y >= area.y - t && y <= area.y + area.alto + t;
    },
  };
}
