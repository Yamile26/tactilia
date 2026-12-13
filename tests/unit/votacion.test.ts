// La votación que se muestra (vecinos y votos) al cambiar k. Ejecutar: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { votar } from "../../src/experimentos/camara/votacion.ts";

const sims = [0.9, 0.2, 0.8, 0.85, 0.1, 0.7];
const clases = ["a", "b", "a", "b", "b", "a"];

test("k = 1: decide el vecino más cercano", () => {
  const v = votar(sims, clases, 1)!;
  assert.deepEqual(v.vecinos.map((x) => x.indice), [0]);
  assert.equal(v.ganadora, "a");
});

test("k = 3: votan los tres más parecidos, en orden", () => {
  const v = votar(sims, clases, 3)!;
  assert.deepEqual(v.vecinos.map((x) => x.indice), [0, 3, 2]);
  assert.deepEqual(v.votos, { a: 2, b: 1 });
  assert.equal(v.ganadora, "a");
  assert.ok(Math.abs(v.vecinos[0].distancia - 0.1) < 1e-9);
});

test("k mayor que los ejemplos: votan todos", () => {
  const v = votar(sims, clases, 10)!;
  assert.equal(v.k, 6);
  assert.equal(v.vecinos.length, 6);
});

test("empate: gana la clase del vecino más cercano", () => {
  const v = votar(sims, clases, 2)!;
  assert.ok(v.empate);
  assert.equal(v.ganadora, "a");
});

test("sin ejemplos no hay votación", () => {
  assert.equal(votar([], [], 3), null);
});
