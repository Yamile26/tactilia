/* La votación de k-NN, a la vista.
 *
 * knn-classifier calcula la similitud coseno entre el cuadro y cada ejemplo
 * guardado (similarities()). Con esa lista, aquí se eligen los k más
 * parecidos y se cuentan sus votos, igual que hace la biblioteca en
 * predictClass(), pero quedándonos con quiénes votaron: así la pantalla
 * muestra exactamente los vecinos que decidieron, y al cambiar k no hace
 * falta volver a pasar la imagen por la red.
 *
 * Diferencia con la biblioteca: en un empate de votos (posible con k par),
 * knn-classifier gana la clase que se creó antes; aquí gana la del vecino más
 * cercano entre las empatadas, que se puede explicar mirando la pantalla.
 */

export interface Vecino {
  /** Posición del ejemplo en el orden del clasificador */
  indice: number;
  clase: string;
  /** Similitud coseno, de −1 a 1 */
  similitud: number;
  /** 1 − similitud: 0 es idéntico */
  distancia: number;
}

export interface Votacion {
  vecinos: Vecino[];
  /** Votos por id de clase (las que tienen ejemplos, aunque saquen 0) */
  votos: Record<string, number>;
  ganadora: string;
  /** k efectivo: no puede pasar del número de ejemplos */
  k: number;
  empate: boolean;
}

/**
 * @param similitudes una por ejemplo, en el orden del clasificador
 * @param clases la clase de cada ejemplo, en el mismo orden
 */
export function votar(similitudes: ArrayLike<number>, clases: readonly string[], k: number): Votacion | null {
  const n = Math.min(similitudes.length, clases.length);
  if (n === 0) return null;
  const kEf = Math.max(1, Math.min(Math.round(k), n));
  const orden = Array.from({ length: n }, (_, i) => i);
  // sort es estable: a igual similitud, el ejemplo anterior va primero
  orden.sort((a, b) => similitudes[b] - similitudes[a]);
  const vecinos = orden.slice(0, kEf).map((i) => ({
    indice: i,
    clase: clases[i],
    similitud: similitudes[i],
    distancia: 1 - similitudes[i],
  }));
  const votos: Record<string, number> = {};
  for (const c of clases.slice(0, n)) votos[c] = 0;
  for (const v of vecinos) votos[v.clase]++;
  const maximo = Math.max(...Object.values(votos));
  const empatadas = new Set(Object.keys(votos).filter((c) => votos[c] === maximo));
  // Los vecinos van del más cercano al más lejano: el primero de una empatada desempata
  const ganadora = vecinos.find((v) => empatadas.has(v.clase))!.clase;
  return { vecinos, votos, ganadora, k: kEf, empate: empatadas.size > 1 };
}
