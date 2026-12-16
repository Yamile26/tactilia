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
  /** Cómo terminó el recorrido de ahora (null: no hay, o sigue). Mover la bolita lo borra */
  final: "fondo" | "fuera" | "pasos" | null;
}

const conMano = (a: EstadoDescenso) => a.fuente === "camara";

export const MISION_DESCENSO: Mision<EstadoDescenso> = {
  // El primer paso usa el propósito como idea (ver vistaPaso)
  proposito: "Verás la idea con que se entrenan muchas IA, como las que traducen textos.",
  analogia: "Como bajar una montaña con niebla: tanteas el suelo y das un paso cuesta abajo (descenso de gradiente).",
  pasos: [
    pasoFuente(
      undefined,
      "Toca «Activar cámara» o «Jugar con el dedo».",
      "¿Sin cámara? Toca «Jugar con el dedo». Es lo mismo.",
      "Sin cámara, toca «Jugar con el dedo». Es lo mismo.",
      "Ya puedes jugar: el mapa muestra el error en cada lugar.",
    ),
    {
      id: "mover",
      idea: "El mapa es el error: lo oscuro es poco error, lo claro mucho.",
      texto: "Arrastra la bolita hacia la zona más oscura.",
      objetivo: '[data-mision="mapa"]',
      demo: "arrastrar",
      pistas: ["Toca el mapa: la bolita te sigue.", "Mira el número del error: más bajo es mejor."],
      hecho: (a, ini) => a.movidas > ini.movidas,
      logro: "Moviste la bolita: el error depende del lugar donde está.",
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
      idea: "Sola, cada paso apunta cuesta abajo, como el agua (descenso de gradiente).",
      texto: "Toca «Soltar» y mira cómo baja sola.",
      objetivo: '[data-mision="soltar"]',
      demo: "tocar",
      pistas: ["Busca el botón «Soltar», junto a «Reiniciar».", "Con el teclado: Enter sobre el mapa."],
      hecho: (a, ini) => a.soltadas > ini.soltadas,
      logro: "La soltaste: sola, da cada paso hacia donde el mapa baja.",
      // paso = tasa × gradiente. En el fondo el gradiente es casi 0 (el recorrido termina con
      // |gradiente| < 0,01): el paso es casi 0 con cualquier tasa (≤ 2) y en cualquier paisaje.
      prediccion: {
        pregunta: "Si la bolita llega justo al fondo, ¿qué hará después?",
        opciones: [
          { id: "quieta", texto: "Se queda quieta" },
          { id: "baja", texto: "Sigue bajando" },
          { id: "sube", texto: "Vuelve a subir" },
        ],
        correcta: "quieta",
        esperando: "Suéltala y mira qué hace al llegar abajo.",
        resultado: (a) => (a.final === "fondo" ? "Llegó a un fondo y se quedó quieta." : null),
        explicacion: "Cada paso es la tasa por la pendiente: en el fondo, la pendiente es casi 0.",
      },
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
      idea: "La tasa decide el largo de cada paso (tasa de aprendizaje).",
      texto: "Mueve el control «Tasa» a otro valor.",
      objetivo: '[data-mision="tasa"]',
      demo: "deslizar",
      pistas: ["Busca el panel «Tasa de aprendizaje».", "También sirven los botones − y +."],
      hecho: (a, ini) => a.cambiosTasa > ini.cambiosTasa,
      logro: "Cambiaste la tasa: desde ahora, los pasos serán más largos o más cortos.",
    },
    {
      id: "comparar",
      idea: "Pasos muy largos se pasan del fondo y rebotan.",
      texto: "Suelta la bolita otra vez, con la nueva tasa.",
      objetivo: '[data-mision="soltar"]',
      pistas: ["Toca «Reiniciar» y después «Soltar».", "Prueba una tasa muy alta: ¿se sale del mapa?"],
      hecho: (a, ini) => a.soltadasOtraTasa > ini.soltadasOtraTasa,
      logro: "Con otra tasa, cada paso tiene otro largo: compara cómo baja ahora.",
    },
  ],
  final: "¡Lo lograste! Así aprende una IA: paso a paso, cuesta abajo.",
  resumen: {
    puntos: [
      "El mapa es el error: cuanto más abajo, menos error.",
      "Sola, la bolita da cada paso hacia donde el error baja.",
      "La tasa decide el largo de los pasos: si es muy alta, se pasa del fondo.",
    ],
    vidaReal: "Variantes de este método entrenan muchas IA, como las que reconocen voz.",
    idea: "Aprender es bajar el error poco a poco, siguiendo la pendiente.",
  },
};

/** Estados con los que se ven todos los textos de espera y las variantes (para docs y pruebas) */
export const MUESTRAS_DESCENSO: EstadoDescenso[] = [
  { fuente: "ninguna", camara: "error", movidas: 0, soltadas: 0, cambiosTasa: 0, soltadasOtraTasa: 0, final: null },
  { fuente: "camara", camara: "activa", movidas: 0, soltadas: 0, cambiosTasa: 0, soltadasOtraTasa: 0, final: null },
];
