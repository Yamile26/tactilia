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
  /** Lo que adivina ahora (nombre del grupo ganador); null si aún no adivina */
  ganadora: string | null;
}

export const EJEMPLOS_POR_CLASE = 5;

/** Una clase está lista con 5 ejemplos más que al empezar la guía (o llena) */
const ensenada = (i: 0 | 1) => (a: EstadoKnn, ini: EstadoKnn) =>
  a.ejemplos[i] >= Math.min(a.maximo, ini.ejemplos[i] + EJEMPLOS_POR_CLASE);

const sinCamara = (a: EstadoKnn) =>
  a.camara === "error" ? "Sin cámara no puedo aprender. Puedes saltar la guía." : null;

export const MISION_KNN: Mision<EstadoKnn> = {
  // El primer paso usa el propósito como idea (ver vistaPaso)
  proposito: "Vas a enseñarle a tu cámara a reconocer cosas, como una app que reconoce caras.",
  analogia: "Como el refrán: dime con quién andas y te diré quién eres (vecinos más cercanos, k-NN).",
  pasos: [
    {
      id: "camara",
      texto: "Toca «Activar cámara» para empezar.",
      objetivo: '[data-mision="activar-camara"]',
      demo: "tocar",
      pistas: ["Busca el botón azul que dice «Activar cámara».", "Si el navegador pregunta, elige «Permitir»."],
      hecho: (a) => a.fase === "lab" && a.camara === "activa",
      logro: "Encendiste la cámara, así que ya puedo ver lo que me muestras.",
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
      logro: "Me diste fotos del grupo A: así aprendo, viendo ejemplos.",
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
      logro: "Ya tengo dos grupos para comparar: por eso empecé a adivinar.",
      // Las predicciones aparecen cuando dos grupos tienen ejemplos: se pregunta antes de verlas.
      // votar() siempre elige uno de los grupos enseñados (no hay «no sé»): es una regla fija.
      prediccion: {
        pregunta: "Si me muestras algo nuevo, como una taza, ¿qué diré?",
        opciones: [
          { id: "no-se", texto: "«No sé»" },
          { id: "taza", texto: "«Taza»" },
          { id: "grupo", texto: "«A» o «B»" },
        ],
        correcta: "grupo",
        esperando: "Enseña el grupo B. Después muéstrame algo nuevo y mira qué digo.",
        resultado: (a) => (a.ganadora ? `Ahora digo «${a.ganadora}».` : null),
        explicacion: "Solo conozco tus grupos: siempre elijo el más parecido, aunque sea otra cosa.",
      },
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
      logro: "Cambiaste k: votan más o menos fotos, y eso puede cambiar mi respuesta.",
    },
  ],
  final: "¡Lo lograste! Ya enseñaste a una IA. Ahora explora libre.",
  resumen: {
    puntos: [
      "Aprendió de los ejemplos que tú le diste.",
      "Para adivinar, compara lo que ve con esos ejemplos.",
      "Los k ejemplos más parecidos votan, y gana el grupo con más votos.",
    ],
    vidaReal: "Algunos sistemas de recomendación buscan a las personas más parecidas a ti y te sugieren lo que a ellas les gustó.",
    idea: "Una IA puede reconocer cosas comparándolas con ejemplos que ya conoce.",
  },
};

/** Estados con los que se ven todos los textos de espera (para docs y pruebas) */
export const ESTADOS_DE_ESPERA_KNN: EstadoKnn[] = [
  { fase: "carga", camara: "inactiva", ejemplos: [0, 0], maximo: 30, cambiosK: 0, ganadora: null },
  { fase: "permiso", camara: "error", ejemplos: [0, 0], maximo: 30, cambiosK: 0, ganadora: null },
  { fase: "lab", camara: "error", ejemplos: [0, 0], maximo: 30, cambiosK: 0, ganadora: null },
  { fase: "lab", camara: "pidiendo", ejemplos: [0, 0], maximo: 30, cambiosK: 0, ganadora: null },
];
