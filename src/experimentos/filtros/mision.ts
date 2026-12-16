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
  /** Veces que se aplicó el filtro listo «Bordes» (el de la predicción) */
  bordes: number;
}

export const MISION_FILTROS: Mision<EstadoFiltros> = {
  // El primer paso usa el propósito como idea (ver vistaPaso)
  proposito: "Vas a crear filtros que desenfocan o dan nitidez, como en una app de fotos.",
  analogia: "Como una ventanita de 3 × 3 que recorre la foto mezclando vecinos (convolución).",
  pasos: [
    pasoFuente(
      undefined,
      "Toca «Activar cámara» para empezar.",
      "¿Sin cámara? Toca «Probar sin cámara». Funciona igual.",
      "Sin cámara, toca «Probar sin cámara». Funciona igual.",
      // aGrises() pasa cada píxel a un gris de 0 (negro) a 255 (blanco)
      "Ya hay imagen: para la computadora, cada puntito es un número del 0 al 255.",
    ),
    {
      id: "preset",
      idea: "Un filtro mezcla cada puntito con sus vecinos (convolución).",
      texto: "Toca un filtro listo, por ejemplo «Bordes».",
      objetivo: '[data-mision="presets"]',
      demo: "tocar",
      pistas: ["Baja hasta «Filtros listos», debajo de la cuadrícula.", "Prueba «Desenfoque»: la imagen se suaviza."],
      hecho: (a, ini) => a.presets > ini.presets,
      logro: "Elegiste un filtro: sus 9 números son ahora la receta para toda la imagen.",
      // Los números de «Bordes» suman 0: en una zona lisa (todos los vecinos iguales)
      // la cuenta da 0, que es negro. No depende de la imagen (prueba en misiones.test.ts).
      prediccion: {
        pregunta: "Con el filtro «Bordes», ¿de qué color se verá una pared de un solo color?",
        opciones: [
          { id: "negra", texto: "Negra" },
          { id: "blanca", texto: "Blanca" },
          { id: "igual", texto: "Igual que antes" },
        ],
        correcta: "negra",
        esperando: "Toca «Bordes» y mira las zonas lisas de la imagen.",
        resultado: (a) => (a.bordes > 0 ? "Con «Bordes», lo liso se ve negro o casi, y brillan los cambios." : null),
        explicacion: "Los números de «Bordes» suman 0: donde todo es igual, la cuenta da 0, que es negro.",
      },
    },
    {
      id: "editar",
      idea: "Los 9 números son la receta del filtro (kernel).",
      texto: "Cambia un número de la cuadrícula con − o +.",
      objetivo: '[data-mision="cuadricula"]',
      demo: "tocar",
      pistas: ["Toca un número para elegirlo. Después usa − o +.", "También puedes arrastrar el número hacia arriba o abajo."],
      hecho: (a, ini) => a.ediciones > ini.ediciones,
      logro: "Cambiaste un número: esa casilla ahora pesa distinto en la cuenta de cada puntito.",
    },
    {
      id: "congelar",
      idea: "Como pausar un video, para mirar un solo puntito.",
      texto: "Toca «Congelar imagen».",
      objetivo: '[data-mision="congelar"]',
      demo: "tocar",
      pistas: ["El botón está debajo de las dos imágenes."],
      hecho: (a) => a.quieta,
      logro: "La imagen está quieta: así puedes revisar la cuenta de un solo puntito.",
    },
    {
      id: "pixel",
      idea: "Cada puntito nuevo suma sus 9 vecinos, multiplicados por la receta.",
      texto: "Toca un punto de la imagen para ver su cuenta.",
      objetivo: '[data-mision="imagen"]',
      demo: "lienzo",
      pistas: ["Toca la imagen de la izquierda, la «Original».", "Con el teclado, usa las flechas sobre la imagen."],
      hecho: (a, ini) => a.pixeles > ini.pixeles,
      logro: "Viste la cuenta: 9 vecinos por 9 números, sumados, dan el puntito nuevo.",
    },
  ],
  final: "¡Lo lograste! Ya sabes cómo ve una computadora. Ahora explora libre.",
  resumen: {
    puntos: [
      "Para la computadora, una foto es una cuadrícula de números.",
      "Un filtro calcula cada puntito nuevo con sus 9 vecinos y una receta.",
      "Si cambias los 9 números de la receta, cambias el filtro.",
    ],
    vidaReal: "Muchas IA que reconocen imágenes aprenden solas recetas como estas.",
    idea: "Un filtro es una receta de números que mezcla cada puntito con sus vecinos.",
  },
};

/** Estados con los que se ven todos los textos de espera y las variantes (para docs y pruebas) */
export const MUESTRAS_FILTROS: EstadoFiltros[] = [
  { fuente: "ninguna", camara: "error", presets: 0, ediciones: 0, quieta: false, pixeles: 0, bordes: 0 },
];
