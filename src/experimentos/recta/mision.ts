/* Misión guiada de «Recta con la mano» (regresión lineal). Los textos se
 * revisan en docs/guia-textos.md (una prueba comprueba que estén todos allí). */
import type { EstadoCamara } from "../../camara/useCamara";
import { pasoFuente } from "../../misiones/comunes.ts";
import type { Mision } from "../../misiones/motor";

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
}

export const PUNTOS_MISION = 5;

const conMano = (a: EstadoRecta) => a.fuente === "camara";

export const MISION_RECTA: Mision<EstadoRecta> = {
  pasos: [
    pasoFuente(
      "Una IA aprende de ejemplos, como tú al practicar.",
      "Toca «Activar cámara» o «Jugar con el dedo».",
      "¿Sin cámara? Toca «Jugar con el dedo». Es lo mismo.",
      "Sin cámara, toca «Jugar con el dedo». Es lo mismo.",
    ),
    {
      id: "puntos",
      idea: "Cada punto es un dato, como horas de estudio y nota.",
      texto: "Toca el gráfico para poner 5 puntos.",
      objetivo: '[data-mision="grafico"]',
      demo: "lienzo",
      pistas: ["Toca en distintos lugares del gráfico.", "¿Sin ideas? Toca «Datos de ejemplo»."],
      hecho: (a) => a.puntos >= PUNTOS_MISION,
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
    },
  ],
  final: "¡Lo lograste! Ahora intenta llegar al mínimo por tu cuenta.",
};

/** Estados con los que se ven todos los textos de espera y las variantes (para docs y pruebas) */
export const MUESTRAS_RECTA: EstadoRecta[] = [
  { fuente: "ninguna", camara: "error", puntos: 0, modo: "puntos", movidas: 0, optimos: 0 },
  { fuente: "camara", camara: "activa", puntos: 0, modo: "puntos", movidas: 0, optimos: 0 },
];
