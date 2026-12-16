/* Misión guiada de «Filtros en vivo» (convolución). Los textos se revisan en
 * docs/guia-textos.md (una prueba comprueba que estén todos allí). */
import type { EstadoCamara } from "../../camara/useCamara";
import { pasoFuente } from "../../misiones/comunes.ts";
import type { Mision } from "../../misiones/motor";

/** Lo que la guía mira del módulo (el estado real, no temporizadores) */
export interface EstadoFiltros {
  fuente: "ninguna" | "camara" | "ejemplo";
  camara: EstadoCamara;
  /** Veces que se tocó un filtro listo */
  presets: number;
  /** Veces que se cambió un número de la cuadrícula */
  ediciones: number;
  /** La imagen está quieta (congelada, o la imagen de ejemplo) */
  quieta: boolean;
  /** Veces que se eligió un píxel para ver su cuenta */
  pixeles: number;
}

export const MISION_FILTROS: Mision<EstadoFiltros> = {
  pasos: [
    pasoFuente(
      "Cada puntito de una foto es un número para la computadora (píxel).",
      "Toca «Activar cámara» para empezar.",
      "¿Sin cámara? Toca «Probar sin cámara». Funciona igual.",
      "Sin cámara, toca «Probar sin cámara». Funciona igual.",
    ),
    {
      id: "preset",
      idea: "Un filtro mezcla cada puntito con sus vecinos (convolución).",
      texto: "Toca un filtro listo, por ejemplo «Bordes».",
      objetivo: '[data-mision="presets"]',
      demo: "tocar",
      pistas: ["Baja hasta «Filtros listos», debajo de la cuadrícula.", "Prueba «Desenfoque»: la imagen se suaviza."],
      hecho: (a, ini) => a.presets > ini.presets,
    },
    {
      id: "editar",
      idea: "Los 9 números son la receta del filtro (kernel).",
      texto: "Cambia un número de la cuadrícula con − o +.",
      objetivo: '[data-mision="cuadricula"]',
      demo: "tocar",
      pistas: ["Toca un número para elegirlo. Después usa − o +.", "También puedes arrastrar el número hacia arriba o abajo."],
      hecho: (a, ini) => a.ediciones > ini.ediciones,
    },
    {
      id: "congelar",
      idea: "Como pausar un video, para mirar un solo puntito.",
      texto: "Toca «Congelar imagen».",
      objetivo: '[data-mision="congelar"]',
      demo: "tocar",
      pistas: ["El botón está debajo de las dos imágenes."],
      hecho: (a) => a.quieta,
    },
    {
      id: "pixel",
      idea: "Cada puntito nuevo suma sus 9 vecinos, multiplicados por la receta.",
      texto: "Toca un punto de la imagen para ver su cuenta.",
      objetivo: '[data-mision="imagen"]',
      demo: "lienzo",
      pistas: ["Toca la imagen de la izquierda, la «Original».", "Con el teclado, usa las flechas sobre la imagen."],
      hecho: (a, ini) => a.pixeles > ini.pixeles,
    },
  ],
  final: "¡Lo lograste! Ya sabes cómo ve una computadora. Ahora explora libre.",
};

/** Estados con los que se ven todos los textos de espera y las variantes (para docs y pruebas) */
export const MUESTRAS_FILTROS: EstadoFiltros[] = [
  { fuente: "ninguna", camara: "error", presets: 0, ediciones: 0, quieta: false, pixeles: 0 },
];
