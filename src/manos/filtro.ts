/* Filtro «One Euro» (Casiez, Roussel y Vogel, CHI 2012) para el cursor.
 *
 * Un paso bajo cuya frecuencia de corte sube con la velocidad: con la mano
 * quieta corta fuerte (quita el temblor) y al moverse rápido casi no filtra
 * (sin retraso). Funciones puras, con pruebas (tests/unit/manos.test.ts).
 *
 * Unidades: posición normalizada (0 a 1) y tiempo en segundos, así que la
 * velocidad va en «pantallas por segundo».
 */

export interface AjusteOneEuro {
  /** Corte mínimo, en Hz: más bajo, menos temblor en reposo (y más retraso) */
  corteMin: number;
  /** Cuánto sube el corte con la velocidad: más alto, menos retraso al mover */
  beta: number;
  /** Corte del filtro de la derivada, en Hz */
  corteDerivada: number;
}

/** Elegidos para el cursor de la punta del índice a 15–30 inferencias por segundo */
export const AJUSTE_CURSOR: AjusteOneEuro = { corteMin: 1.2, beta: 6, corteDerivada: 1 };

const alfa = (corte: number, dt: number) => {
  const tau = 1 / (2 * Math.PI * corte);
  return 1 / (1 + tau / dt);
};

export class OneEuro {
  private x: number | null = null;
  private dx = 0;
  private t = 0;
  private readonly ajuste: AjusteOneEuro;

  constructor(ajuste: AjusteOneEuro = AJUSTE_CURSOR) {
    this.ajuste = ajuste;
  }

  /** Filtra un valor medido en el instante t (segundos) */
  filtrar(valor: number, t: number): number {
    if (this.x === null) {
      this.x = valor;
      this.t = t;
      return valor;
    }
    // Dos muestras en el mismo instante: se toma la nueva sin derivar
    const dt = Math.max(t - this.t, 1e-3);
    this.t = t;
    const derivada = (valor - this.x) / dt;
    this.dx += alfa(this.ajuste.corteDerivada, dt) * (derivada - this.dx);
    const corte = this.ajuste.corteMin + this.ajuste.beta * Math.abs(this.dx);
    this.x += alfa(corte, dt) * (valor - this.x);
    return this.x;
  }

  reiniciar() {
    this.x = null;
    this.dx = 0;
  }
}
