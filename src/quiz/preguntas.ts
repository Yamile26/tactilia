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
  // 4 opciones por pregunta, con el vocabulario del módulo: «Inclinación (m)»,
  // «Altura en x = 0 (b)», «Ajuste óptimo», residuos como líneas punteadas.
  linear_regression: [
    {
      id: "error",
      enunciado: "¿Qué mide el error (MSE) de una recta?",
      opciones: [
        { id: "a", texto: "Cuántos puntos quedan exactamente sobre la recta" },
        { id: "b", texto: "Qué tan inclinada está la recta" },
        { id: "c", texto: "El promedio de las distancias verticales entre los puntos y la recta, al cuadrado" },
        { id: "d", texto: "La distancia entre el primer y el último punto" },
      ],
      correcta: "c",
      explicacion: "Cada línea punteada es lo que se equivoca la recta con un punto. Se eleva al cuadrado y se saca el promedio de todas.",
    },
    {
      id: "mejor",
      enunciado: "¿Qué significa que una recta sea la «mejor» para unos puntos (la del «Ajuste óptimo»)?",
      opciones: [
        { id: "a", texto: "Que tiene el menor error posible con esos puntos" },
        { id: "b", texto: "Que pasa por la mayor cantidad de puntos" },
        { id: "c", texto: "Que es la más inclinada" },
        { id: "d", texto: "Que pasa por el punto más alto" },
      ],
      correcta: "a",
      explicacion: "«Mejor» quiere decir que se equivoca lo menos posible con todos los puntos a la vez, aunque no toque ninguno.",
    },
    {
      id: "inclinacion",
      enunciado: "En y = m·x + b, ¿qué controla m?",
      opciones: [
        { id: "a", texto: "La altura de la recta en x = 0" },
        { id: "b", texto: "El error de la recta" },
        { id: "c", texto: "La cantidad de puntos" },
        { id: "d", texto: "La inclinación de la recta (qué tan empinada está)" },
      ],
      correcta: "d",
      explicacion: "m es la inclinación, también llamada pendiente: cuánto sube la recta por cada paso a la derecha. La altura en x = 0 es b.",
    },
  ],
  // 4 opciones por pregunta (las otras tienen 3). El orden se baraja al mostrarlas.
  gradient_descent: [
    {
      id: "que_hace",
      enunciado: "¿Qué hace el descenso de gradiente?",
      opciones: [
        { id: "a", texto: "Sube hasta el punto más alto del error" },
        { id: "b", texto: "Prueba valores al azar hasta acertar" },
        { id: "c", texto: "Mueve los parámetros en la dirección en que el error baja más rápido" },
        { id: "d", texto: "Memoriza los datos" },
      ],
      correcta: "c",
      explicacion: "En cada paso mira hacia dónde baja más rápido el error (lo contrario del gradiente) y mueve los parámetros un poco hacia allá.",
    },
    {
      id: "tasa_alta",
      enunciado: "¿Qué pasa si la tasa de aprendizaje es muy alta?",
      opciones: [
        { id: "a", texto: "Llega más lento, pero seguro" },
        { id: "b", texto: "Da pasos demasiado grandes, rebota y puede alejarse del mínimo" },
        { id: "c", texto: "No cambia nada" },
        { id: "d", texto: "Se queda quieta" },
      ],
      correcta: "b",
      explicacion: "Cada paso se pasa del fondo y cae al otro lado; si es muy grande, cae cada vez más arriba y se aleja.",
    },
    {
      id: "valles",
      enunciado: "En un paisaje con varios valles, ¿qué puede pasar al bajar siempre cuesta abajo?",
      opciones: [
        { id: "a", texto: "Siempre llega al valle más hondo" },
        { id: "b", texto: "Nunca se detiene" },
        { id: "c", texto: "Sube por la ladera" },
        { id: "d", texto: "Puede quedarse atascada en un valle que no es el más hondo (mínimo local)" },
      ],
      correcta: "d",
      explicacion: "Solo ve el terreno que tiene cerca: si alrededor todo sube, se detiene, aunque haya un valle más hondo en otra parte.",
    },
  ],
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
