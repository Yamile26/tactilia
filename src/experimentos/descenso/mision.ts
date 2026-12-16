/* Misión guiada de «Bajar la montaña» (descenso de gradiente). Los textos se
 * revisan en docs/guia-textos.md (una prueba comprueba que estén todos allí). */
import type { EstadoCamara } from "../../camara/useCamara";
import { pasoFuente } from "../../misiones/comunes.ts";
import type { Mision } from "../../misiones/motor";

/** Lo que la guía mira del módulo (el estado real, no temporizadores) */
export interface EstadoDescenso {
  fuente: "ninguna" | "camara" | "dedo";
  camara: EstadoCamara;
  /** Veces que la persona movió la bolita (mano, dedo o teclado) */
  movidas: number;
  /** Veces que se soltó la bolita (un recorrido nuevo, no «Seguir» tras una pausa) */
  soltadas: number;
  /** Veces que se cambió la tasa */
  cambiosTasa: number;
  /** Veces que se soltó con una tasa distinta de la vez anterior */
  soltadasOtraTasa: number;
}

const conMano = (a: EstadoDescenso) => a.fuente === "camara";

export const MISION_DESCENSO: Mision<EstadoDescenso> = {
  pasos: [
    pasoFuente(
      "Una IA aprende equivocándose cada vez menos, paso a paso.",
      "Toca «Activar cámara» o «Jugar con el dedo».",
      "¿Sin cámara? Toca «Jugar con el dedo». Es lo mismo.",
      "Sin cámara, toca «Jugar con el dedo». Es lo mismo.",
    ),
    {
      id: "mover",
      idea: "El mapa es el error: lo oscuro es poco error, lo claro mucho.",
      texto: "Arrastra la bolita hacia la zona más oscura.",
      objetivo: '[data-mision="mapa"]',
      demo: "arrastrar",
      pistas: ["Toca el mapa: la bolita te sigue.", "Mira el número del error: más bajo es mejor."],
      hecho: (a, ini) => a.movidas > ini.movidas,
      segun: (a) =>
        conMano(a)
          ? {
              texto: "Pellizca y mueve la mano para llevar la bolita.",
              demo: "pellizco",
              pistas: ["Junta los dedos frente a la cámara, como una pinza.", "También puedes tocar el mapa con el dedo."],
            }
          : null,
    },
    {
      id: "soltar",
      idea: "Sola, baja como el agua: siempre cuesta abajo (descenso de gradiente).",
      texto: "Toca «Soltar» y mira cómo baja sola.",
      objetivo: '[data-mision="soltar"]',
      demo: "tocar",
      pistas: ["Busca el botón «Soltar», junto a «Reiniciar».", "Con el teclado: Enter sobre el mapa."],
      hecho: (a, ini) => a.soltadas > ini.soltadas,
      segun: (a) =>
        conMano(a)
          ? {
              texto: "Abre la mano para soltar la bolita.",
              demo: "palma",
              pistas: ["Abre bien los cinco dedos frente a la cámara.", "También puedes tocar «Soltar»."],
            }
          : null,
    },
    {
      id: "tasa",
      idea: "La tasa es el largo de cada paso (tasa de aprendizaje).",
      texto: "Mueve el control «Tasa» a otro valor.",
      objetivo: '[data-mision="tasa"]',
      demo: "deslizar",
      pistas: ["Busca el panel «Tasa de aprendizaje».", "También sirven los botones − y +."],
      hecho: (a, ini) => a.cambiosTasa > ini.cambiosTasa,
    },
    {
      id: "comparar",
      idea: "Pasos muy largos se pasan del fondo y rebotan.",
      texto: "Suelta la bolita otra vez, con la nueva tasa.",
      objetivo: '[data-mision="soltar"]',
      pistas: ["Toca «Reiniciar» y después «Soltar».", "Prueba una tasa muy alta: ¿se sale del mapa?"],
      hecho: (a, ini) => a.soltadasOtraTasa > ini.soltadasOtraTasa,
    },
  ],
  final: "¡Lo lograste! Así aprende una IA: paso a paso, cuesta abajo.",
};

/** Estados con los que se ven todos los textos de espera y las variantes (para docs y pruebas) */
export const MUESTRAS_DESCENSO: EstadoDescenso[] = [
  { fuente: "ninguna", camara: "error", movidas: 0, soltadas: 0, cambiosTasa: 0, soltadasOtraTasa: 0 },
  { fuente: "camara", camara: "activa", movidas: 0, soltadas: 0, cambiosTasa: 0, soltadasOtraTasa: 0 },
];
