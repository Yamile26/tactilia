// Regresión: «El modelo dejó de responder» en backends lentos (wasm/cpu).
// Ejecutar: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { esLento, intervaloMs, limiteVigilanteMs, textoCadencia, tipoDeError } from "../../src/experimentos/camara/ritmo.ts";

test("el calentamiento (sin medidas) no tiene límite de vigilante", () => {
  for (const b of ["webgl", "wasm", "cpu"] as const) assert.equal(limiteVigilanteMs(b, 0, 0), Infinity);
});

test("el vigilante nunca salta en una inferencia normal, ni el doble de lenta, en ningún backend", () => {
  // Medidas reales del módulo: WebGL 83–179 ms, wasm 50–72 ms, cpu 690–984 ms (CPU ×4 y ×6)
  const casos = [
    ["webgl", 180],
    ["wasm", 72],
    ["cpu", 984],
    ["cpu", 2500], // un móvil muy viejo
  ] as const;
  for (const [b, media] of casos) {
    const limite = limiteVigilanteMs(b, media, 10);
    assert.ok(limite >= media * 5, `${b}: ${limite} ms debe ser ≥ 5 × ${media} ms`);
    assert.ok(limite > media * 2 + 1000, `${b}: una inferencia el doble de lenta no es «colgada»`);
  }
});

test("mínimo generoso por backend: wasm y cpu esperan mucho más que WebGL", () => {
  assert.ok(limiteVigilanteMs("webgl", 10, 5) >= 5000);
  assert.ok(limiteVigilanteMs("wasm", 10, 5) >= 15000);
  assert.ok(limiteVigilanteMs("cpu", 10, 5) >= 20000);
});

test("con WebGL rápido se predice hasta ~10 veces por segundo", () => {
  assert.equal(intervaloMs("webgl", 20, false), 100);
  assert.ok(!esLento("webgl", 20));
});

test("en backends lentos se predice de 1 a 3 veces por segundo, no a 10", () => {
  for (const [b, media] of [["wasm", 50], ["wasm", 200], ["cpu", 600]] as const) {
    const i = intervaloMs(b, media, false);
    assert.ok(esLento(b, media));
    assert.ok(i >= 333 && i <= 1000, `${b} ${media} ms → ${i} ms entre predicciones`);
  }
});

test("la inferencia nunca ocupa más de 2/3 del hilo en un backend lento", () => {
  for (const media of [50, 300, 700, 984, 1600]) {
    assert.ok(media / intervaloMs("cpu", media, false) <= 2 / 3 + 1e-9, `cpu ${media} ms`);
    assert.ok(media / intervaloMs("cpu", media, true) <= 2 / 3 + 1e-9, `cpu ${media} ms enseñando`);
  }
});

test("una GPU lenta también cuenta como lenta", () => {
  assert.ok(esLento("webgl", 400));
  assert.ok(intervaloMs("webgl", 400, false) >= 333);
});

test("la nota de cadencia: veces por segundo, o segundos redondeados a medio", () => {
  assert.equal(textoCadencia(333), "unas 3 veces por segundo");
  assert.equal(textoCadencia(500), "unas 2 veces por segundo");
  assert.equal(textoCadencia(1000), "cada ~1 s");
  assert.equal(textoCadencia(1476), "cada ~1,5 s");
});

test("solo se culpa a la memoria si el error lo dice", () => {
  assert.equal(tipoDeError(new RangeError("WebAssembly.Memory(): could not allocate memory")), "memoria");
  assert.equal(tipoDeError(new Error("Out of memory")), "memoria");
  assert.equal(tipoDeError(new Error("Tensor is disposed.")), "error");
  assert.equal(tipoDeError(new TypeError("Cannot read properties of null")), "error");
});
