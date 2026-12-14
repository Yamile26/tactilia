/* Quiz antes/después de cada módulo: 3 preguntas de opción múltiple.
 * Las explicaciones solo se muestran tras el quiz final. */
import type { IdModuloAnalytics } from "../servicios/analytics";

export interface Opcion {
  id: string;
  texto: string;
}

export interface Pregunta {
  id: string;
  enunciado: string;
  opciones: Opcion[];
  correcta: string;
  explicacion: string;
}

export const PREGUNTAS: Record<IdModuloAnalytics, Pregunta[]> = {
  convolution: [
    {
      id: "imagen",
      enunciado: "Para una computadora, una imagen es…",
      opciones: [
        { id: "a", texto: "un dibujo" },
        { id: "b", texto: "una tabla de números" },
        { id: "c", texto: "un sonido" },
      ],
      correcta: "b",
      explicacion: "Cada píxel guarda un número (su brillo), así que la imagen entera es una tabla de números.",
    },
    {
      id: "filtro",
      enunciado: "¿Qué hace un filtro 3×3 sobre cada píxel?",
      opciones: [
        { id: "a", texto: "Lo borra" },
        { id: "b", texto: "Lo combina con sus 8 vecinos, multiplicando por los números del filtro" },
        { id: "c", texto: "Lo pinta de un solo color" },
      ],
      correcta: "b",
      explicacion: "Multiplica el píxel y sus 8 vecinos por los 9 números de la cuadrícula y suma: ese es el nuevo valor.",
    },
    {
      id: "bordes",
      enunciado: "Quieres resaltar bordes. ¿Qué tipo de filtro sirve?",
      opciones: [
        { id: "a", texto: "Todos los números iguales" },
        { id: "b", texto: "Números positivos y negativos que contrastan" },
        { id: "c", texto: "Todos ceros" },
      ],
      correcta: "b",
      explicacion: "Con positivos y negativos, las zonas parejas se anulan y solo quedan los cambios bruscos: los bordes.",
    },
  ],
  knn: [
    {
      id: "compara",
      enunciado: "¿Con qué compara k-NN el ejemplo nuevo?",
      opciones: [
        { id: "a", texto: "Con los ejemplos que tú le enseñaste" },
        { id: "b", texto: "Con una lista fija de la nube" },
        { id: "c", texto: "Con nada: adivina" },
      ],
      correcta: "a",
      explicacion: "k-NN no trae nada aprendido: compara el cuadro con los ejemplos que guardaste en tu dispositivo.",
    },
    {
      id: "k1",
      enunciado: "Con k = 1, la respuesta depende de…",
      opciones: [
        { id: "a", texto: "el vecino más parecido" },
        { id: "b", texto: "la mayoría de 10 vecinos" },
        { id: "c", texto: "el azar" },
      ],
      correcta: "a",
      explicacion: "Con k = 1 vota un solo vecino: decide el ejemplo más parecido.",
    },
    {
      id: "postura",
      enunciado: "Si solo enseñas una postura por clase, ¿qué pasa?",
      opciones: [
        { id: "a", texto: "Acierta siempre" },
        { id: "b", texto: "Se confunde si cambias de postura" },
        { id: "c", texto: "No cambia nada" },
      ],
      correcta: "b",
      explicacion: "Una postura nueva no se parece a ningún ejemplo guardado, y los vecinos más cercanos pueden ser de otra clase.",
    },
  ],
  linear_regression: [
    {
      id: "error",
      enunciado: "¿Qué mide el error (MSE) de una recta?",
      opciones: [
        { id: "a", texto: "Cuántos puntos hay" },
        { id: "b", texto: "Qué tan lejos quedan los puntos de la recta, en promedio y al cuadrado" },
        { id: "c", texto: "Qué tan inclinada está la recta" },
      ],
      correcta: "b",
      explicacion: "Cada punto aporta su distancia vertical a la recta, al cuadrado; el MSE es el promedio de todas.",
    },
    {
      id: "mejor",
      enunciado: "La «mejor» recta para unos datos es la que…",
      opciones: [
        { id: "a", texto: "pasa por el primer y el último punto" },
        { id: "b", texto: "tiene el menor error con todos los puntos" },
        { id: "c", texto: "es horizontal" },
      ],
      correcta: "b",
      explicacion: "«Mejor» quiere decir que se equivoca lo menos posible con todos los puntos a la vez: el menor error.",
    },
    {
      id: "residuo",
      enunciado: "Un residuo es…",
      opciones: [
        { id: "a", texto: "la distancia vertical entre un punto y la recta" },
        { id: "b", texto: "un punto que sobra" },
        { id: "c", texto: "la pendiente de la recta" },
      ],
      correcta: "a",
      explicacion: "Es cuánto se equivoca la recta en ese punto: lo que mide el dato menos lo que predice la recta.",
    },
  ],
  // PENDIENTE(quiz descenso): las 3 preguntas de «Bajar la montaña» las escribe
  // el equipo. Mientras esta lista esté vacía, el módulo no muestra el quiz
  // previo ni el final (Cierre.tsx y ModuloDescenso.tsx lo comprueban con
  // tieneQuiz) y todo lo demás funciona igual. Al llenarla (3 preguntas con el
  // mismo formato que las de arriba), el quiz aparece solo, antes y después.
  gradient_descent: [],
};

/** ¿El módulo ya tiene sus preguntas? (si no, se salta el quiz) */
export const tieneQuiz = (m: IdModuloAnalytics) => PREGUNTAS[m].length > 0;

/** Copia barajada (Fisher–Yates); azar inyectable para las pruebas */
export function barajar<T>(lista: readonly T[], azar: () => number = Math.random): T[] {
  const r = [...lista];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** Aciertos: respuestas por id de pregunta */
export function puntuar(preguntas: readonly Pregunta[], respuestas: Readonly<Record<string, string>>): number {
  return preguntas.filter((p) => respuestas[p.id] === p.correcta).length;
}
