/* Misión guiada de «¿Qué ve la cámara?» (k-NN). Los textos se revisan en
 * docs/guia-textos.md (una prueba comprueba que estén todos allí). */
import type { EstadoCamara } from "../../camara/useCamara";
import type { Mision } from "../../misiones/motor";

/** Lo que la guía mira del módulo (el estado real, no temporizadores) */
export interface EstadoKnn {
  /** quiz, carga, permiso o lab */
  fase: "quiz" | "carga" | "permiso" | "lab";
  camara: EstadoCamara;
  /** Ejemplos de las dos primeras clases (A y B) */
  ejemplos: [number, number];
  /** Máximo de ejemplos por clase */
  maximo: number;
  /** Veces que se cambió k */
  cambiosK: number;
}

export const EJEMPLOS_POR_CLASE = 5;

/** Una clase está lista con 5 ejemplos más que al empezar la guía (o llena) */
const ensenada = (i: 0 | 1) => (a: EstadoKnn, ini: EstadoKnn) =>
  a.ejemplos[i] >= Math.min(a.maximo, ini.ejemplos[i] + EJEMPLOS_POR_CLASE);

const sinCamara = (a: EstadoKnn) =>
  a.camara === "error" ? "Sin cámara no puedo aprender. Puedes saltar la guía." : null;

export const MISION_KNN: Mision<EstadoKnn> = {
  pasos: [
    {
      id: "camara",
      idea: "Voy a aprender a reconocer cosas, como un niño mirando fotos.",
      texto: "Toca «Activar cámara» para empezar.",
      objetivo: '[data-mision="activar-camara"]',
      demo: "tocar",
      pistas: ["Busca el botón azul que dice «Activar cámara».", "Si el navegador pregunta, elige «Permitir»."],
      hecho: (a) => a.fase === "lab" && a.camara === "activa",
      espera: (a) =>
        a.fase === "carga" ? "Estoy preparando todo. Espera unos segundos." : a.fase === "permiso" ? sinCamara(a) : null,
    },
    {
      id: "clase-a",
      idea: "Cada foto que guardas es un ejemplo para aprender (datos de entrenamiento).",
      texto: "Muestra tu mano abierta y mantén pulsado el botón A.",
      objetivo: '[data-mision="ensenar-0"]',
      demo: "mantener",
      pistas: [
        "Deja el dedo apretado sobre el botón unos segundos.",
        "Mueve un poco la mano mientras aprietas. Así aprendo mejor.",
      ],
      hecho: ensenada(0),
      espera: (a) => (a.camara === "error" ? sinCamara(a) : a.camara !== "activa" ? "Espera a que se encienda la cámara." : null),
    },
    {
      id: "clase-b",
      idea: "Ahora otro grupo distinto, para poder comparar (otra clase).",
      texto: "Haz un puño y mantén pulsado el botón B.",
      objetivo: '[data-mision="ensenar-1"]',
      demo: "mantener",
      pistas: ["El botón B está debajo del grupo A.", "Cada grupo necesita al menos 5 fotos."],
      hecho: ensenada(1),
      espera: (a) => (a.camara === "error" ? sinCamara(a) : a.camara !== "activa" ? "Espera a que se encienda la cámara." : null),
    },
    {
      id: "votar",
      idea: "Ya adivino: las fotos más parecidas votan (vecinos más cercanos, k-NN).",
      texto: "Mueve el control k para cambiar cuántas fotos votan.",
      objetivo: '[data-mision="control-k"]',
      demo: "deslizar",
      pistas: [
        "Busca «Quién votó» y arrastra el círculo del control.",
        "También puedes tocar los botones − y + junto al control.",
      ],
      hecho: (a, ini) => a.cambiosK > ini.cambiosK,
    },
  ],
  final: "¡Lo lograste! Ya enseñaste a una IA. Ahora explora libre.",
};

/** Estados con los que se ven todos los textos de espera (para docs y pruebas) */
export const ESTADOS_DE_ESPERA_KNN: EstadoKnn[] = [
  { fase: "carga", camara: "inactiva", ejemplos: [0, 0], maximo: 30, cambiosK: 0 },
  { fase: "permiso", camara: "error", ejemplos: [0, 0], maximo: 30, cambiosK: 0 },
  { fase: "lab", camara: "error", ejemplos: [0, 0], maximo: 30, cambiosK: 0 },
  { fase: "lab", camara: "pidiendo", ejemplos: [0, 0], maximo: 30, cambiosK: 0 },
];
