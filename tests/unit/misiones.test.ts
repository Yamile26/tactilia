// Motor de las misiones guiadas y textos de cada misión. Ejecutar: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  avanzar,
  esperaActual,
  estadoInicial,
  INACTIVIDAD_MS,
  mostrarPista,
  palabrasFraseMasLarga,
  pistaActual,
  terminada,
  textosDe,
  tocaPista,
  type Mision,
} from "../../src/misiones/motor.ts";
import { ESTADOS_DE_ESPERA_KNN, MISION_KNN, type EstadoKnn } from "../../src/experimentos/camara/mision.ts";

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
  assert.equal(pistaActual(M, e), null);
  e = mostrarPista(e);
  assert.equal(pistaActual(M, e), "p1");
  assert.equal(tocaPista(M, e, ini, 9000), true);
  e = mostrarPista(e);
  assert.equal(pistaActual(M, e), "p2");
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
  assert.equal(pistaActual(M, r.estado), null);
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
const base: EstadoKnn = { fase: "permiso", camara: "inactiva", ejemplos: [0, 0], maximo: 30, cambiosK: 0 };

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

// ---------- Textos ----------
const MISIONES = [{ nombre: "k-NN", mision: MISION_KNN, esperas: ESTADOS_DE_ESPERA_KNN }];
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

  test(`${nombre}: 2 pistas por paso, distintas`, () => {
    for (const p of mision.pasos) {
      assert.ok(p.pistas.length <= 2, p.id);
      assert.equal(new Set(p.pistas).size, p.pistas.length, p.id);
    }
  });
}
