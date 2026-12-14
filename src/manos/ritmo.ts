/* Ritmo adaptativo del detector de manos. Funciones puras, con pruebas
 * (tests/unit/manos.test.ts).
 *
 * La inferencia corre en el hilo de la interfaz: si se lleva demasiado
 * tiempo, la interfaz pierde fluidez. Se empieza en el nivel 0 (30 por
 * segundo, entrada de 320 px) y se baja un nivel si, durante 1,5 s, la
 * inferencia ocupa más del 45 % del hilo o la interfaz cae de 45 fps. Se
 * vuelve a subir si, durante 4 s, el nivel de arriba ocuparía menos del 30 %
 * y la interfaz va a 55 fps o más.
 */

export interface Nivel {
  /** Inferencias por segundo, como mucho */
  fps: number;
  /** Ancho de la imagen que entra al detector (el alto sigue el aspecto del video) */
  ancho: number;
}

export const NIVELES: readonly Nivel[] = [
  { fps: 30, ancho: 320 },
  { fps: 24, ancho: 320 },
  { fps: 15, ancho: 256 },
  { fps: 10, ancho: 256 },
];

export const RITMO = {
  cargaMala: 0.45,
  fpsUiMalo: 45,
  cargaBuena: 0.3,
  fpsUiBueno: 55,
  msParaBajar: 1500,
  msParaSubir: 4000,
  /** En el nivel más bajo, con la interfaz por debajo de esto durante msParaAgotar, el equipo no da más */
  fpsUiAgotado: 30,
  msParaAgotar: 3000,
} as const;

export interface EstadoRitmo {
  nivel: number;
  /** Desde cuándo (ms) va mal o va bien; null si no */
  malDesde: number | null;
  bienDesde: number | null;
  /** Desde cuándo (ms) la interfaz va lenta en el nivel más bajo; null si no */
  lentoDesde?: number | null;
  /** Ya en el nivel más bajo, la interfaz sigue lenta: con GPU, conviene pasar a CPU */
  agotado?: boolean;
}

export const ritmoInicial = (): EstadoRitmo => ({ nivel: 0, malDesde: null, bienDesde: null });

export interface Muestra {
  /** Media móvil de lo que tarda una inferencia, en ms */
  msInferencia: number;
  /** Media móvil de los fps de la interfaz */
  fpsUi: number;
  ahora: number;
}

/** Fracción del hilo que se lleva la inferencia a un nivel */
export const carga = (msInferencia: number, nivel: number) => (msInferencia * NIVELES[nivel].fps) / 1000;

export function siguienteRitmo(e: EstadoRitmo, m: Muestra): EstadoRitmo {
  const r = ajustarNivel(e, m);
  // En el nivel más bajo, la interfaz lenta no se arregla bajando más
  const ultimo = r.nivel === NIVELES.length - 1;
  const lento = ultimo && m.fpsUi < RITMO.fpsUiAgotado;
  const lentoDesde = lento ? (e.lentoDesde ?? m.ahora) : null;
  return { ...r, lentoDesde, agotado: lentoDesde !== null && m.ahora - lentoDesde >= RITMO.msParaAgotar };
}

function ajustarNivel(e: EstadoRitmo, m: Muestra): EstadoRitmo {
  const mal = carga(m.msInferencia, e.nivel) > RITMO.cargaMala || m.fpsUi < RITMO.fpsUiMalo;
  const bien = e.nivel > 0 && carga(m.msInferencia, e.nivel - 1) < RITMO.cargaBuena && m.fpsUi >= RITMO.fpsUiBueno;

  if (mal) {
    const malDesde = e.malDesde ?? m.ahora;
    if (m.ahora - malDesde >= RITMO.msParaBajar && e.nivel < NIVELES.length - 1) {
      return { nivel: e.nivel + 1, malDesde: null, bienDesde: null };
    }
    return { nivel: e.nivel, malDesde, bienDesde: null };
  }
  if (bien) {
    const bienDesde = e.bienDesde ?? m.ahora;
    if (m.ahora - bienDesde >= RITMO.msParaSubir) return { nivel: e.nivel - 1, malDesde: null, bienDesde: null };
    return { nivel: e.nivel, malDesde: null, bienDesde };
  }
  return { nivel: e.nivel, malDesde: null, bienDesde: null };
}

/** Media móvil exponencial (peso del valor nuevo: 0,1) */
export const media = (antes: number | null, nuevo: number, peso = 0.1) => (antes === null ? nuevo : antes + peso * (nuevo - antes));
