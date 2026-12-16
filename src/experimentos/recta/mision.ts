/* Misión guiada de «Recta con la mano» (regresión lineal). Los textos se
 * revisan en docs/guia-textos.md (una prueba comprueba que estén todos allí). */
import type { EstadoCamara } from "../../camara/useCamara";
import { pasoFuente } from "../../misiones/comunes.ts";
import type { Mision } from "../../misiones/motor";
import { formatear } from "./regresion.ts";

/** Lo que la guía mira del módulo (el estado real, no temporizadores) */
export interface EstadoRecta {
  fuente: "ninguna" | "camara" | "dedo";
  camara: EstadoCamara;
  /** Puntos en el gráfico */
  puntos: number;
  modo: "puntos" | "recta";
  /** Veces que la persona movió la recta (mano, dedo, controles o teclado) */
  movidas: number;
  /** Veces que «Ajuste óptimo» llevó la recta a la mejor */
  optimos: number;
  /** Error de la recta de ahora (error cuadrático medio) */
  error: number;
  /** El error de la mejor recta (mínimos cuadrados); null si no hay dos puntos con x distinta */
  minimo: number | null;
}

export const PUNTOS_MISION = 5;

const conMano = (a: EstadoRecta) => a.fuente === "camara";
/** La recta de ahora es la mejor (tras la animación de «Ajuste óptimo») */
const enElMinimo = (a: EstadoRecta) => a.minimo !== null && a.error - a.minimo <= 1e-9 * Math.max(1, a.minimo);

export const MISION_RECTA: Mision<EstadoRecta> = {
  // El primer paso usa el propósito como idea (ver vistaPaso)
  proposito: "Buscarás la recta que mejor predice, como el precio de una casa según su tamaño.",
  analogia: "Como un promedio, pero en forma de recta: la que menos falla con todos (mínimos cuadrados).",
  pasos: [
    pasoFuente(
      undefined,
      "Toca «Activar cámara» o «Jugar con el dedo».",
      "¿Sin cámara? Toca «Jugar con el dedo». Es lo mismo.",
      "Sin cámara, toca «Jugar con el dedo». Es lo mismo.",
      "Ya puedes jugar: cada punto que pongas será un dato para aprender.",
    ),
    {
      id: "puntos",
      idea: "Cada punto es un dato, como horas de estudio y nota.",
      texto: "Toca el gráfico para poner 5 puntos.",
      objetivo: '[data-mision="grafico"]',
      demo: "lienzo",
      pistas: ["Toca en distintos lugares del gráfico.", "¿Sin ideas? Toca «Datos de ejemplo»."],
      hecho: (a) => a.puntos >= PUNTOS_MISION,
      logro: "Pusiste 5 puntos: ya hay datos para buscar una tendencia.",
      segun: (a) =>
        conMano(a)
          ? {
              texto: "Junta pulgar e índice en el aire para poner 5 puntos.",
              demo: "pellizco",
              pistas: ["Junta los dedos frente a la cámara, como una pinza.", "También puedes tocar el gráfico con el dedo."],
            }
          : null,
    },
    {
      id: "modo",
      idea: "La recta es una regla para adivinar datos nuevos (modelo).",
      texto: "Toca «Mover recta».",
      objetivo: '[data-mision="modo-recta"]',
      demo: "tocar",
      pistas: ["Está junto a «Poner puntos»."],
      hecho: (a, ini) => a.modo === "recta" || a.movidas > ini.movidas,
      logro: "Pasaste a mover la recta: ahora pruebas reglas distintas para predecir.",
      segun: (a) =>
        conMano(a) ? { pistas: ["Está junto a «Poner puntos».", "Con la mano: cierra el puño un segundo."] } : null,
    },
    {
      id: "mover",
      idea: "Las rayitas punteadas muestran cuánto falla con cada punto (residuo).",
      texto: "Arrastra la recta para acercarla a los puntos.",
      objetivo: '[data-mision="grafico"]',
      demo: "arrastrar",
      pistas: ["Mira el error: si baja, vas bien.", "Con un segundo dedo, o con el rombo, la inclinas."],
      hecho: (a, ini) => a.movidas > ini.movidas,
      logro: "Moviste la recta: el error mide sus fallos.",
      segun: (a) =>
        conMano(a)
          ? {
              texto: "Pellizca cerca de la recta y mueve la mano.",
              demo: "pellizco",
              pistas: ["Mira el error: si baja, vas bien.", "Con la otra mano, la inclinas."],
            }
          : null,
    },
    {
      id: "optimo",
      idea: "La mejor recta es la que menos se equivoca (mínimos cuadrados).",
      texto: "Toca «Ajuste óptimo» para ver la mejor recta.",
      objetivo: '[data-mision="optimo"]',
      demo: "tocar",
      pistas: ["Está junto a «Poner puntos» y «Mover recta».", "Fíjate cuánto baja el error al tocarlo."],
      hecho: (a, ini) => a.optimos > ini.optimos,
      logro: "Tocaste «Ajuste óptimo»: la computadora calculó la recta de menor error.",
      // minimosCuadrados() da la recta de menor error cuadrático medio: ninguna otra lo baja
      // (es la única mínima si hay dos x distintas, y sin eso el botón no hace nada).
      prediccion: {
        pregunta: "Tras el «Ajuste óptimo», ¿podrás mover la recta y bajar más el error?",
        opciones: [
          { id: "si", texto: "Sí, un poco" },
          { id: "no", texto: "No, nunca" },
        ],
        correcta: "no",
        esperando: "Toca «Ajuste óptimo» y mira el error.",
        resultado: (a) =>
          a.optimos > 0 && a.minimo !== null && enElMinimo(a)
            ? `El error quedó en ${formatear(a.minimo)}: el más bajo posible con estos puntos.`
            : null,
        explicacion: "Esa recta deja el error más bajo posible: cualquier otra recta falla más.",
      },
    },
  ],
  final: "¡Lo lograste! Ahora intenta llegar al mínimo por tu cuenta.",
  resumen: {
    puntos: [
      "Cada punto es un dato, y la recta es una regla para predecir.",
      "El error promedia las distancias de los puntos a la recta, al cuadrado.",
      "La recta con menos error se puede calcular: es el ajuste óptimo.",
    ],
    vidaReal: "Se usa para predecir ventas, precios o temperaturas a partir de datos.",
    idea: "Aprender de datos es buscar la regla que menos se equivoca con ellos.",
  },
};

/** Estados con los que se ven todos los textos de espera y las variantes (para docs y pruebas) */
export const MUESTRAS_RECTA: EstadoRecta[] = [
  { fuente: "ninguna", camara: "error", puntos: 0, modo: "puntos", movidas: 0, optimos: 0, error: 0, minimo: null },
  { fuente: "camara", camara: "activa", puntos: 0, modo: "puntos", movidas: 0, optimos: 0, error: 0, minimo: null },
];
