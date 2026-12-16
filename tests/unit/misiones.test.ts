// Motor de las misiones guiadas y textos de cada misión. Ejecutar: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  acierta,
  avanzar,
  esperaActual,
  estadoInicial,
  INACTIVIDAD_MS,
  logroDe,
  mostrarPista,
  palabrasFraseMasLarga,
  pasoPrediccion,
  pistaActual,
  terminada,
  textosDe,
  textosSentido,
  tocaPista,
  vistaPaso,
  vistaPrediccion,
  type Mision,
} from "../../src/misiones/motor.ts";
import { votar } from "../../src/experimentos/camara/votacion.ts";
import { convolucionar, PRESETS, sumaKernel } from "../../src/experimentos/filtros/kernel.ts";
import { minimosCuadrados, mse, type Punto as PuntoRecta } from "../../src/experimentos/recta/regresion.ts";
import { PAISAJES, normaGradiente } from "../../src/experimentos/descenso/paisajes.ts";
import { avanzar as avanzarDescenso, GRADIENTE_FONDO, nuevoRecorrido, paso as pasoDescenso, simular, TASA } from "../../src/experimentos/descenso/descenso.ts";
import { NOMBRE_DEMO } from "../../src/misiones/demos.ts";
import { ESTADOS_DE_ESPERA_KNN, MISION_KNN, type EstadoKnn } from "../../src/experimentos/camara/mision.ts";
import { MISION_FILTROS, MUESTRAS_FILTROS, type EstadoFiltros } from "../../src/experimentos/filtros/mision.ts";
import { MISION_RECTA, MUESTRAS_RECTA, type EstadoRecta } from "../../src/experimentos/recta/mision.ts";
import { MISION_DESCENSO, MUESTRAS_DESCENSO, type EstadoDescenso } from "../../src/experimentos/descenso/mision.ts";

interface E {
  a: boolean;
  b: number;
  bloqueado?: boolean;
}
const M: Mision<E> = {
  pasos: [
    { id: "uno", texto: "Haz a.", pistas: ["p1", "p2"], hecho: (x) => x.a, espera: (x) => (x.bloqueado ? "espera" : null) },
    { id: "dos", texto: "Sube b.", pistas: ["q1"], hecho: (x, ini) => x.b > ini.b },
    { id: "tres", texto: "Sin pistas.", pistas: [], hecho: (x) => x.b >= 10 },
  ],
  final: "¡Bien!",
};
const ini: E = { a: false, b: 0 };

test("no avanza si el paso actual no está hecho", () => {
  const r = avanzar(M, estadoInicial(), ini, ini);
  assert.deepEqual(r.completados, []);
  assert.equal(r.estado.paso, 0);
});

test("avanza un paso cuando el estado del módulo lo cumple", () => {
  const r = avanzar(M, estadoInicial(), { a: true, b: 0 }, ini);
  assert.deepEqual(r.completados, [0]);
  assert.equal(r.estado.paso, 1);
});

test("en orden: lo hecho de antemano se marca al llegar a su paso", () => {
  // b ya subió antes de hacer a: al hacer a, se completan uno y dos juntos
  let r = avanzar(M, estadoInicial(), { a: false, b: 3 }, ini);
  assert.equal(r.estado.paso, 0, "dos no se marca antes que uno");
  r = avanzar(M, r.estado, { a: true, b: 3 }, ini);
  assert.deepEqual(r.completados, [0, 1]);
  assert.equal(r.estado.paso, 2);
});

test("el estado de inicio cuenta: lo de antes de la guía no completa un paso relativo", () => {
  const inicio = { a: true, b: 5 };
  const r = avanzar(M, estadoInicial(), { a: true, b: 5 }, inicio);
  assert.deepEqual(r.completados, [0]);
  assert.equal(r.estado.paso, 1, "b no subió desde el inicio");
});

test("termina al completar el último paso", () => {
  const r = avanzar(M, estadoInicial(), { a: true, b: 10 }, ini);
  assert.deepEqual(r.completados, [0, 1, 2]);
  assert.ok(terminada(M, r.estado));
  assert.deepEqual(avanzar(M, r.estado, { a: true, b: 11 }, ini).completados, [], "terminada no avanza más");
});

test("pistas: solo tras ~8 s sin acción", () => {
  const e = estadoInicial();
  assert.equal(INACTIVIDAD_MS, 8000);
  assert.equal(tocaPista(M, e, ini, 7999), false);
  assert.equal(tocaPista(M, e, ini, 8000), true);
});

test("pistas: como mucho 2 por paso, sin repetir y en orden", () => {
  let e = estadoInicial();
  assert.equal(pistaActual(M, e, ini), null);
  e = mostrarPista(e);
  assert.equal(pistaActual(M, e, ini), "p1");
  assert.equal(tocaPista(M, e, ini, 9000), true);
  e = mostrarPista(e);
  assert.equal(pistaActual(M, e, ini), "p2");
  assert.equal(tocaPista(M, e, ini, 60_000), false, "no hay tercera");
});

test("pistas: un paso con una sola pista solo da una; sin pistas, ninguna", () => {
  let e = { paso: 1, pistas: 0 };
  assert.equal(tocaPista(M, e, ini, 9000), true);
  e = mostrarPista(e);
  assert.equal(tocaPista(M, e, ini, 9000), false);
  assert.equal(tocaPista(M, { paso: 2, pistas: 0 }, ini, 9000), false);
});

test("pistas: se reinician al pasar de paso", () => {
  const e = mostrarPista(mostrarPista(estadoInicial()));
  const r = avanzar(M, e, { a: true, b: 0 }, ini);
  assert.equal(r.estado.pistas, 0);
  assert.equal(pistaActual(M, r.estado, ini), null);
});

test("espera: sustituye la instrucción y no da pistas (no ayudarían)", () => {
  const bloqueado = { a: false, b: 0, bloqueado: true };
  assert.equal(esperaActual(M, estadoInicial(), bloqueado), "espera");
  assert.equal(tocaPista(M, estadoInicial(), bloqueado, 60_000), false);
  assert.equal(esperaActual(M, estadoInicial(), ini), null);
});

test("frases: cuenta las palabras de la más larga", () => {
  assert.equal(palabrasFraseMasLarga("Una dos tres. Cuatro cinco."), 3);
  assert.equal(palabrasFraseMasLarga("«Hola», dijo (la IA): sí"), 4);
});

// ---------- k-NN ----------
const base: EstadoKnn = { fase: "permiso", camara: "inactiva", ejemplos: [0, 0], maximo: 30, cambiosK: 0, ganadora: null };

test("k-NN: el flujo completo con el estado real del módulo", () => {
  let e = estadoInicial();
  const paso = (x: Partial<EstadoKnn>) => {
    const r = avanzar(MISION_KNN, e, { ...base, ...x }, base);
    e = r.estado;
    return r.completados;
  };
  assert.deepEqual(paso({ fase: "carga" }), []);
  assert.equal(esperaActual(MISION_KNN, e, { ...base, fase: "carga" }), "Estoy preparando todo. Espera unos segundos.");
  assert.deepEqual(paso({ fase: "lab", camara: "activa" }), [0]);
  assert.deepEqual(paso({ fase: "lab", camara: "activa", ejemplos: [4, 0] }), []);
  assert.deepEqual(paso({ fase: "lab", camara: "activa", ejemplos: [5, 0] }), [1]);
  assert.deepEqual(paso({ fase: "lab", camara: "activa", ejemplos: [5, 7] }), [2]);
  assert.deepEqual(paso({ fase: "lab", camara: "activa", ejemplos: [5, 7], cambiosK: 1 }), [3]);
  assert.ok(terminada(MISION_KNN, e));
});

test("k-NN: con la clase llena al empezar, enseñarla ya cuenta", () => {
  const inicio = { ...base, fase: "lab" as const, camara: "activa" as const, ejemplos: [30, 28] as [number, number] };
  const r = avanzar(MISION_KNN, estadoInicial(), { ...inicio, ejemplos: [30, 30] }, inicio);
  assert.equal(r.estado.paso, 3, "A llena, B llena: queda cambiar k");
});

test("k-NN: sin cámara lo dice y no da pistas", () => {
  const sin = { ...base, camara: "error" as const };
  assert.match(esperaActual(MISION_KNN, estadoInicial(), sin) ?? "", /Sin cámara/);
  assert.equal(tocaPista(MISION_KNN, estadoInicial(), sin, 60_000), false);
});

// ---------- Capa de sentido ----------
const MS: Mision<E> = {
  proposito: "Para qué sirve.",
  pasos: [
    { id: "uno", idea: "Idea uno.", texto: "Haz a.", pistas: [], hecho: (x) => x.a, logro: "Hiciste a." },
    {
      id: "dos",
      idea: "Idea dos.",
      texto: "Sube b.",
      pistas: [],
      hecho: (x) => x.b > 0,
      prediccion: {
        pregunta: "¿Subirá?",
        opciones: [
          { id: "si", texto: "Sí" },
          { id: "no", texto: "No" },
        ],
        correcta: "si",
        esperando: "Súbelo y mira.",
        resultado: (x) => (x.b > 0 ? `Subió a ${x.b}.` : null),
        explicacion: "Porque sí.",
      },
    },
    { id: "tres", idea: "Idea tres.", texto: "Sin logro.", pistas: [], hecho: (x) => x.b >= 10 },
  ],
  final: "¡Bien!",
};

test("sentido: el primer paso dice para qué sirve (el propósito, en lugar de su idea)", () => {
  assert.equal(vistaPaso(MS, 0, ini).idea, "Para qué sirve.");
  assert.equal(vistaPaso(MS, 1, ini).idea, "Idea dos.");
  assert.equal(vistaPaso(M, 0, ini).idea, undefined, "sin propósito, la idea del paso");
});

test("sentido: «qué acaba de pasar» es el del último paso completado que lo tenga", () => {
  assert.equal(logroDe(MS, [0]), "Hiciste a.");
  assert.equal(logroDe(MS, [0, 1]), "Hiciste a.", "el dos no tiene: queda el del uno");
  assert.equal(logroDe(MS, [2]), null);
  assert.equal(logroDe(MS, []), null);
});

test("predicción: se pregunta en su paso, antes de responder", () => {
  assert.equal(pasoPrediccion(MS), 1);
  assert.equal(pasoPrediccion(M), -1);
  assert.equal(vistaPrediccion(MS, { paso: 0, pistas: 0 }, null), null);
  assert.equal(vistaPrediccion(MS, { paso: 1, pistas: 0 }, null), "pregunta");
  assert.equal(vistaPrediccion(MS, { paso: 2, pistas: 0 }, null), null, "si se hizo sin responder, ya no se pregunta");
  assert.equal(vistaPrediccion(M, { paso: 1, pistas: 0 }, null), null, "sin predicción, nada");
});

test("predicción: tras responder, el resultado en su paso y el siguiente, hasta «Seguir»", () => {
  const r = { opcion: "no", cerrada: false };
  assert.equal(vistaPrediccion(MS, { paso: 1, pistas: 0 }, r), "resultado");
  assert.equal(vistaPrediccion(MS, { paso: 2, pistas: 0 }, r), "resultado");
  assert.equal(vistaPrediccion(MS, { paso: 3, pistas: 0 }, r), null, "al completar el siguiente se va");
  assert.equal(vistaPrediccion(MS, { paso: 2, pistas: 0 }, { ...r, cerrada: true }), null, "«Seguir» la cierra");
});

test("predicción: el resultado sale del estado real; acierta solo es para métricas", () => {
  const q = MS.pasos[1].prediccion!;
  assert.equal(q.resultado(ini), null);
  assert.equal(q.resultado({ a: true, b: 3 }), "Subió a 3.");
  assert.equal(acierta(MS, "si"), true);
  assert.equal(acierta(MS, "no"), false);
  assert.equal(acierta(M, "si"), false);
});

test("sentido: textosSentido reúne propósito, logros, predicción y resumen", () => {
  assert.deepEqual(textosSentido(MS), ["Para qué sirve.", "Hiciste a.", "¿Subirá?", "Sí", "No", "Súbelo y mira.", "Porque sí."]);
});

test("k-NN: la predicción dice lo que hace la votación de verdad (siempre elige un grupo enseñado)", () => {
  const q = MISION_KNN.pasos[pasoPrediccion(MISION_KNN)].prediccion!;
  assert.equal(q.correcta, "grupo");
  // Algo «nuevo»: lejos de todos los ejemplos (similitudes bajas, incluso negativas)
  for (const sim of [[-0.9, -0.8, -0.95, -0.7], [0.01, 0.02, 0, 0.01], [0.5, 0.5, 0.5, 0.5]]) {
    for (const k of [1, 2, 3, 4]) {
      const v = votar(sim, ["A", "A", "B", "B"], k)!;
      assert.ok(["A", "B"].includes(v.ganadora), `k=${k}: ${v.ganadora}`);
    }
  }
  assert.equal(q.resultado({ ...base, ganadora: null }), null);
  assert.equal(q.resultado({ ...base, ganadora: "Puño" }), "Ahora digo «Puño».");
  assert.ok(doc.includes("Ahora digo «*nombre del grupo*»."), "la plantilla del resultado está en el documento");
});

test("k-NN: se pregunta antes de ver (en el paso del grupo B, cuando aún no adivina)", () => {
  const i = pasoPrediccion(MISION_KNN);
  assert.equal(MISION_KNN.pasos[i].id, "clase-b");
  const q = MISION_KNN.pasos[i].prediccion!;
  assert.ok(q.opciones.length >= 2 && q.opciones.length <= 3);
  assert.ok(q.opciones.some((o) => o.id === q.correcta));
});

// ---------- Las predicciones de Filtros, Recta y Descenso: su respuesta sale del código ----------
const prediccionDe = <T,>(m: Mision<T>) => m.pasos[pasoPrediccion(m)].prediccion!;

test("Filtros: predicción en «Filtro listo»; con «Bordes», una zona de un solo color da 0 (negro), sea cual sea el gris", () => {
  assert.equal(MISION_FILTROS.pasos[pasoPrediccion(MISION_FILTROS)].id, "preset");
  const q = prediccionDe(MISION_FILTROS);
  assert.equal(q.correcta, "negra");
  const bordes = PRESETS.find((p) => p.id === "bordes")!.kernel;
  assert.equal(sumaKernel(bordes), 0, "los números de «Bordes» suman 0");
  for (const gris of [0, 1, 37, 128, 200, 255]) {
    const origen = new Uint8ClampedArray(25).fill(gris);
    const destino = new Uint8ClampedArray(25).fill(99);
    convolucionar(origen, destino, 5, 5, bordes);
    assert.ok(destino.every((v) => v === 0), `gris ${gris}`);
  }
  const base = MUESTRAS_FILTROS[0];
  assert.equal(q.resultado({ ...base, bordes: 0 }), null, "sin «Bordes» aún no se ve");
  assert.match(q.resultado({ ...base, bordes: 1 }) ?? "", /lo liso se ve negro/);
});

test("Recta: predicción en «Ajuste óptimo»; ninguna otra recta baja el error de la óptima", () => {
  assert.equal(MISION_RECTA.pasos[pasoPrediccion(MISION_RECTA)].id, "optimo");
  const q = prediccionDe(MISION_RECTA);
  assert.equal(q.correcta, "no");
  let s = 11;
  const azar = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let n = 0; n < 40; n++) {
    const pts: PuntoRecta[] = Array.from({ length: 2 + (n % 9) }, () => ({ x: azar() * 10, y: azar() * 10 }));
    const optima = minimosCuadrados(pts);
    if (!optima) continue;
    const min = mse(pts, optima);
    for (let k = 0; k < 30; k++) {
      const otra = { px: optima.px + (azar() - 0.5) * 2, py: optima.py + (azar() - 0.5) * 2, m: optima.m + (azar() - 0.5) * 2 };
      assert.ok(mse(pts, otra) >= min - 1e-9, `datos ${n}, recta ${k}`);
    }
  }
  const base = MUESTRAS_RECTA[0];
  assert.equal(q.resultado({ ...base, optimos: 1, error: 2, minimo: 1.5 }), null, "durante la animación aún no");
  assert.equal(q.resultado({ ...base, optimos: 0, error: 1.5, minimo: 1.5 }), null, "sin tocar el botón, no");
  assert.equal(q.resultado({ ...base, optimos: 1, error: 1.5, minimo: 1.5 }), "El error quedó en 1,50: el más bajo posible con estos puntos.");
  assert.ok(doc.includes("El error quedó en *mínimo*: el más bajo posible con estos puntos."), "la plantilla está en el documento");
});

test("Descenso: predicción en «Soltar»; al llegar al fondo, el paso siguiente es casi 0 con cualquier tasa y en los dos paisajes", () => {
  assert.equal(MISION_DESCENSO.pasos[pasoPrediccion(MISION_DESCENSO)].id, "soltar");
  const q = prediccionDe(MISION_DESCENSO);
  assert.equal(q.correcta, "quieta");
  for (const P of Object.values(PAISAJES)) {
    for (const m of P.minimos) {
      for (const tasa of [TASA.min, TASA.inicial, 1, TASA.max]) {
        const d = pasoDescenso(P, m.p, tasa);
        assert.ok(Math.hypot(d.a - m.p.a, d.b - m.p.b) <= tasa * GRADIENTE_FONDO, `nivel ${P.nivel}, tasa ${tasa}`);
      }
    }
    // Un recorrido que llega al fondo termina ahí: no da más pasos
    const r = simular(P, P.inicio, TASA.inicial);
    if (r.final === "fondo") {
      const n = r.camino.length;
      avanzarDescenso(P, r);
      assert.equal(r.camino.length, n, "terminado en el fondo, ya no se mueve");
      assert.ok(normaGradiente(P.gradiente(r.camino[n - 1])) < GRADIENTE_FONDO);
    }
  }
  assert.equal(simular(PAISAJES[1], PAISAJES[1].inicio, TASA.inicial).final, "fondo", "con la tasa inicial, el valle simple llega al fondo");
  void nuevoRecorrido;
  const base = MUESTRAS_DESCENSO[0];
  assert.equal(q.resultado({ ...base, final: null }), null);
  assert.equal(q.resultado({ ...base, final: "fuera" }), null, "si se sale, no llegó al fondo");
  assert.equal(q.resultado({ ...base, final: "fondo" }), "Llegó a un fondo y se quedó quieta.");
});

// ---------- Variantes (con la cámara o con el dedo) ----------
interface V {
  mano: boolean;
  hecho: boolean;
}
const MV: Mision<V> = {
  pasos: [
    {
      id: "uno",
      texto: "Toca.",
      demo: "tocar",
      objetivo: "#a",
      pistas: ["t1", "t2"],
      hecho: (x) => x.hecho,
      segun: (x) => (x.mano ? { texto: "Pellizca.", demo: "pellizco", pistas: ["m1"] } : null),
    },
  ],
  final: "Fin.",
};

test("variantes: sin variante, el paso tal cual", () => {
  const v = vistaPaso(MV, 0, { mano: false, hecho: false });
  assert.deepEqual([v.texto, v.demo, v.objetivo, v.pistas], ["Toca.", "tocar", "#a", ["t1", "t2"]]);
});

test("variantes: con la mano cambian instrucción, demo y pistas; lo demás se queda", () => {
  const v = vistaPaso(MV, 0, { mano: true, hecho: false });
  assert.deepEqual([v.texto, v.demo, v.objetivo, v.pistas], ["Pellizca.", "pellizco", "#a", ["m1"]]);
});

test("variantes: las pistas siguen a la variante (una sola con la mano)", () => {
  const mano = { mano: true, hecho: false };
  let e = estadoInicial();
  assert.ok(tocaPista(MV, e, mano, INACTIVIDAD_MS));
  e = mostrarPista(e);
  assert.equal(pistaActual(MV, e, mano), "m1");
  assert.ok(!tocaPista(MV, e, mano, INACTIVIDAD_MS), "no hay segunda pista con la mano");
  assert.equal(pistaActual(MV, e, { mano: false, hecho: false }), "t1");
});

test("variantes: textosDe incluye los textos de las variantes", () => {
  const t = textosDe(MV, [{ mano: true, hecho: false }]);
  for (const x of ["Toca.", "t1", "t2", "Pellizca.", "m1", "Fin."]) assert.ok(t.includes(x), x);
});

// ---------- Filtros ----------
const filtros = (c: Partial<EstadoFiltros> = {}): EstadoFiltros => ({
  fuente: "ninguna",
  camara: "inactiva",
  presets: 0,
  ediciones: 0,
  quieta: false,
  pixeles: 0,
  ...c,
});

test("Filtros: el flujo completo con la cámara", () => {
  const ini = filtros();
  const pasos = [
    filtros({ fuente: "camara", camara: "activa" }),
    filtros({ fuente: "camara", camara: "activa", presets: 1 }),
    filtros({ fuente: "camara", camara: "activa", presets: 1, ediciones: 1 }),
    filtros({ fuente: "camara", camara: "activa", presets: 1, ediciones: 1, quieta: true }),
    filtros({ fuente: "camara", camara: "activa", presets: 1, ediciones: 1, quieta: true, pixeles: 1 }),
  ];
  let e = estadoInicial();
  pasos.forEach((a, i) => {
    e = avanzar(MISION_FILTROS, e, a, ini).estado;
    assert.equal(e.paso, i + 1, `tras la acción ${i + 1}`);
  });
  assert.ok(terminada(MISION_FILTROS, e));
});

test("Filtros: con la imagen de ejemplo (quieta), «Congelar» se marca solo", () => {
  const ini = filtros();
  const r = avanzar(MISION_FILTROS, { paso: 2, pistas: 0 }, filtros({ fuente: "ejemplo", presets: 1, ediciones: 1, quieta: true }), ini);
  assert.deepEqual(r.completados, [2, 3]);
  assert.equal(MISION_FILTROS.pasos[r.estado.paso].id, "pixel");
});

test("Filtros: sin cámara, el paso 1 resalta «Probar sin cámara» y no da pistas", () => {
  const a = filtros({ camara: "error" });
  const v = vistaPaso(MISION_FILTROS, 0, a);
  assert.match(v.texto, /Probar sin cámara/);
  assert.equal(v.objetivo, '[data-mision="sin-camara"]');
  assert.ok(!tocaPista(MISION_FILTROS, estadoInicial(), a, 60_000));
});

// ---------- Recta ----------
const recta = (c: Partial<EstadoRecta> = {}): EstadoRecta => ({
  fuente: "ninguna",
  camara: "inactiva",
  puntos: 0,
  modo: "puntos",
  movidas: 0,
  optimos: 0,
  ...c,
});

test("Recta: el flujo completo con el dedo", () => {
  const ini = recta();
  const d = { fuente: "dedo" } as const;
  const pasos = [
    recta(d),
    recta({ ...d, puntos: 5 }),
    recta({ ...d, puntos: 5, modo: "recta" }),
    recta({ ...d, puntos: 5, modo: "recta", movidas: 1 }),
    recta({ ...d, puntos: 5, modo: "recta", movidas: 1, optimos: 1 }),
  ];
  let e = estadoInicial();
  pasos.forEach((a, i) => {
    e = avanzar(MISION_RECTA, e, a, ini).estado;
    assert.equal(e.paso, i + 1, `tras la acción ${i + 1}`);
  });
  assert.ok(terminada(MISION_RECTA, e));
});

test("Recta: 4 puntos no bastan; con la cámara se pide el pellizco", () => {
  const e = { paso: 1, pistas: 0 };
  assert.equal(avanzar(MISION_RECTA, e, recta({ fuente: "dedo", puntos: 4 }), recta()).estado.paso, 1);
  assert.equal(vistaPaso(MISION_RECTA, 1, recta({ fuente: "dedo" })).demo, "lienzo");
  const mano = vistaPaso(MISION_RECTA, 1, recta({ fuente: "camara", camara: "activa" }));
  assert.equal(mano.demo, "pellizco");
  assert.match(mano.texto, /pulgar e índice/);
});

test("Recta: mover la recta con los controles también pasa el paso «Mover recta»", () => {
  const r = avanzar(MISION_RECTA, { paso: 2, pistas: 0 }, recta({ fuente: "dedo", puntos: 5, movidas: 1 }), recta());
  assert.deepEqual(r.completados, [2, 3]);
});

// ---------- Descenso ----------
const descenso = (c: Partial<EstadoDescenso> = {}): EstadoDescenso => ({
  fuente: "ninguna",
  camara: "inactiva",
  movidas: 0,
  soltadas: 0,
  cambiosTasa: 0,
  soltadasOtraTasa: 0,
  ...c,
});

test("Descenso: el flujo completo con el dedo", () => {
  const ini = descenso();
  const d = { fuente: "dedo" } as const;
  const pasos = [
    descenso(d),
    descenso({ ...d, movidas: 1 }),
    descenso({ ...d, movidas: 1, soltadas: 1 }),
    descenso({ ...d, movidas: 1, soltadas: 1, cambiosTasa: 1 }),
    descenso({ ...d, movidas: 1, soltadas: 2, cambiosTasa: 1, soltadasOtraTasa: 1 }),
  ];
  let e = estadoInicial();
  pasos.forEach((a, i) => {
    e = avanzar(MISION_DESCENSO, e, a, ini).estado;
    assert.equal(e.paso, i + 1, `tras la acción ${i + 1}`);
  });
  assert.ok(terminada(MISION_DESCENSO, e));
});

test("Descenso: soltar otra vez con la misma tasa no completa el último paso", () => {
  const ini = descenso({ fuente: "dedo", movidas: 1, soltadas: 1, cambiosTasa: 1 });
  const r = avanzar(MISION_DESCENSO, { paso: 4, pistas: 0 }, descenso({ fuente: "dedo", movidas: 1, soltadas: 2, cambiosTasa: 1 }), ini);
  assert.equal(r.estado.paso, 4);
});

test("Descenso: con la cámara, soltar es abrir la mano", () => {
  const v = vistaPaso(MISION_DESCENSO, 2, descenso({ fuente: "camara", camara: "activa" }));
  assert.equal(v.demo, "palma");
  assert.match(v.texto, /Abre la mano/);
});

// ---------- Textos ----------
const MISIONES = [
  { nombre: "k-NN", mision: MISION_KNN, esperas: ESTADOS_DE_ESPERA_KNN },
  { nombre: "Filtros", mision: MISION_FILTROS, esperas: MUESTRAS_FILTROS },
  { nombre: "Recta", mision: MISION_RECTA, esperas: MUESTRAS_RECTA },
  { nombre: "Descenso", mision: MISION_DESCENSO, esperas: MUESTRAS_DESCENSO },
];
const doc = readFileSync(new URL("../../docs/guia-textos.md", import.meta.url), "utf8");

for (const { nombre, mision, esperas } of MISIONES) {
  test(`${nombre}: todos los textos están en docs/guia-textos.md`, () => {
    const faltan = textosDe(mision as Mision<unknown>, esperas).filter((t) => !doc.includes(t));
    assert.deepEqual(faltan, []);
  });

  test(`${nombre}: frases de 12 palabras como mucho`, () => {
    const largas = textosDe(mision as Mision<unknown>, esperas).filter((t) => palabrasFraseMasLarga(t) > 12);
    assert.deepEqual(largas, []);
  });

  test(`${nombre}: 2 pistas por paso, distintas (también en cada variante)`, () => {
    for (const p of mision.pasos) {
      const listas = [p.pistas, ...(esperas as unknown[]).map((s) => (p as { segun?(s: unknown): { pistas?: readonly string[] } | null }).segun?.(s)?.pistas).filter((x) => x !== undefined)];
      for (const l of listas) {
        assert.ok(l.length <= 2, p.id);
        assert.equal(new Set(l).size, l.length, p.id);
      }
    }
  });

  test(`${nombre}: cada paso tiene idea, y la idea va antes del nombre técnico (si lo hay, entre paréntesis al final)`, () => {
    mision.pasos.forEach((p, i) => {
      // El primer paso puede usar el propósito como idea
      const idea = vistaPaso(mision as Mision<unknown>, i, esperas[0]).idea;
      assert.ok(idea, `${p.id} sin idea`);
      const parentesis = idea.match(/\(([^)]*)\)/g) ?? [];
      assert.ok(parentesis.length <= 1, p.id);
      if (parentesis.length) assert.match(idea, /\([^)]*\)\.$/, `${p.id}: el nombre técnico va al final`);
    });
  });
}

// ---------- Textos de la capa de sentido ----------
const CON_SENTIDO = MISIONES;
/** Frases que la usuaria escribió y aprobó tal cual, aunque pasen de 15 palabras */
const APROBADAS_TAL_CUAL = new Set([
  "Algunos sistemas de recomendación buscan a las personas más parecidas a ti y te sugieren lo que a ellas les gustó.",
]);

for (const { nombre, mision } of CON_SENTIDO) {
  const m = mision as Mision<unknown>;
  test(`${nombre} · sentido: todos los textos están en docs/guia-textos.md`, () => {
    assert.deepEqual(textosSentido(m).filter((t) => !doc.includes(t)), []);
  });

  test(`${nombre} · sentido: frases de 15 palabras como mucho`, () => {
    assert.deepEqual(textosSentido(m).filter((t) => palabrasFraseMasLarga(t) > 15 && !APROBADAS_TAL_CUAL.has(t)), []);
  });

  test(`${nombre} · sentido: propósito, analogía (nombre técnico al final), un «qué pasó» por paso, una predicción y el resumen`, () => {
    assert.ok(m.proposito);
    assert.match(m.analogia ?? "", /\([^)]*\)\.$/);
    for (const p of m.pasos) assert.ok(p.logro, `${p.id} sin «qué acaba de pasar»`);
    assert.equal(m.pasos.filter((p) => p.prediccion).length, 1, "una sola pregunta de predicción");
    assert.equal(m.resumen?.puntos.length, 3);
    assert.ok(m.resumen?.vidaReal && m.resumen.idea);
  });
}

test("los nombres de los gestos están en docs/guia-textos.md", () => {
  for (const [gesto, nombre] of Object.entries(NOMBRE_DEMO)) assert.ok(doc.includes(`| ${gesto} | ${nombre} |`), gesto);
});
