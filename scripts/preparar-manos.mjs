#!/usr/bin/env node
/* Prepara el detector de manos (MediaPipe Hand Landmarker) para servirlo
 * desde nuestro dominio, sin CDN:
 *
 *   1. Modelo: descarga hand_landmarker.task (float16, Apache 2.0) a
 *      public/modelos/<CARPETA_MODELO>/ y comprueba su SHA-256. Se hace UNA
 *      vez y el archivo va al repositorio (como los pesos de MobileNet).
 *   2. wasm: copia las dos variantes del wasm (módulo para el Web Worker y
 *      clásica para el hilo principal) de node_modules a
 *      public/modelos/<CARPETA_WASM>/ (fuera del repositorio: sale de la
 *      versión exacta instalada).
 *
 * Uso:
 *   node scripts/preparar-manos.mjs           descarga el modelo si falta y copia el wasm
 *   node scripts/preparar-manos.mjs --sin-red solo copia el wasm y verifica el modelo
 *                                             (corre solo antes de dev y build)
 *
 * Carpetas, versión, tamaño y hash: src/manos/recursos.ts.
 */
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CARPETA_MODELO, CARPETA_WASM, MODELO, VERSION_MEDIAPIPE, WASM } from "../src/manos/recursos.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const PAQUETE = join(RAIZ, "node_modules/@mediapipe/tasks-vision");
const DESTINO_MODELO = join(RAIZ, "public/modelos", CARPETA_MODELO, MODELO.archivo);
const DESTINO_WASM = join(RAIZ, "public/modelos", CARPETA_WASM);
const sinRed = process.argv.includes("--sin-red");

const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const existe = (r) => stat(r).then((s) => s, () => null);

async function modelo() {
  const actual = await readFile(DESTINO_MODELO).catch(() => null);
  if (actual && sha256(actual) === MODELO.sha256) return console.log(`modelo: ya está (${(actual.length / 1e6).toFixed(1)} MB, hash correcto)`);
  if (sinRed) {
    throw new Error(
      `falta el modelo de manos o su hash no coincide (${DESTINO_MODELO}).\n` + "Ejecuta una vez: node scripts/preparar-manos.mjs",
    );
  }
  console.log(`modelo: descargando ${MODELO.origen}`);
  const r = await fetch(MODELO.origen);
  if (!r.ok) throw new Error(`descarga del modelo: HTTP ${r.status}`);
  const datos = Buffer.from(await r.arrayBuffer());
  if (sha256(datos) !== MODELO.sha256) throw new Error(`el modelo descargado no tiene el hash esperado (${sha256(datos)})`);
  await mkdir(dirname(DESTINO_MODELO), { recursive: true });
  await writeFile(`${DESTINO_MODELO}.tmp`, datos);
  await rename(`${DESTINO_MODELO}.tmp`, DESTINO_MODELO);
  console.log(`modelo: guardado (${(datos.length / 1e6).toFixed(1)} MB)`);
}

async function wasm() {
  const { version } = JSON.parse(await readFile(join(PAQUETE, "package.json"), "utf8"));
  if (version !== VERSION_MEDIAPIPE) {
    throw new Error(`@mediapipe/tasks-vision instalado es ${version}, pero src/manos/recursos.ts dice ${VERSION_MEDIAPIPE}`);
  }
  await mkdir(DESTINO_WASM, { recursive: true });
  let copiados = 0;
  for (const nombre of Object.values(WASM).flatMap((v) => [v.cargador, v.binario])) {
    const origen = join(PAQUETE, "wasm", nombre);
    const destino = join(DESTINO_WASM, nombre);
    const [a, b] = await Promise.all([stat(origen), existe(destino)]);
    if (b && b.size === a.size && b.mtimeMs >= a.mtimeMs) continue;
    await copyFile(origen, destino);
    copiados++;
  }
  for (const v of Object.values(WASM)) {
    const binario = await stat(join(DESTINO_WASM, v.binario));
    if (binario.size !== v.bytesBinario) {
      throw new Error(`${v.binario} mide ${binario.size} bytes y recursos.ts dice ${v.bytesBinario}: actualiza WASM`);
    }
  }
  console.log(`wasm: ${copiados ? `copiados ${copiados} archivos` : "ya está"} (${CARPETA_WASM}, variantes módulo y clásica)`);
}

try {
  await modelo();
  await wasm();
} catch (e) {
  console.error(`[preparar-manos] ${e.message}`);
  process.exit(1);
}
