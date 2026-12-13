/* Genera los íconos y la imagen para redes desde el logo oficial.
 *
 *   node scripts/generar-iconos.mjs
 *
 * Fuente: public/branding/logo-fuente.png (2048×2048, PNG con transparencia:
 * símbolo «Ti» con ondas, wordmark «TáctilIA» y cursor). La fuente no se
 * sube al repositorio (.gitignore) ni entra al build: sin ella, este script
 * no corre, pero los archivos generados sí están en el repo.
 *
 * Reglas: solo recortes y escalas proporcionales (nunca se deforma) y sin
 * recolorear; el fondo es el azul noche de la app. Para 16 y 32 px las ondas
 * y el brillo no se leen: se usa solo el «Ti» (los trazos, con su color).
 * Cada PNG se guarda en la versión más liviana (paleta o color real) que no
 * se aparte del original más que un umbral imperceptible.
 */
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const FUENTE = "public/branding/logo-fuente.png";
const AZUL_NOCHE = "#0d1033"; // --c-fondo, igual que theme_color y background_color
const AZUL = { r: 0x0d, g: 0x10, b: 0x33, alpha: 1 };
const TRANSPARENTE = { r: 0, g: 0, b: 0, alpha: 0 };

// Medidas en la fuente (ver docs/estado.md, sección Logo)
const SIMBOLO_MAX_Y = 1295; // debajo empieza el brillo del wordmark y del cursor
const CENTRO_BRILLO = { x: 1035, y: 835 }; // centro de la caja del símbolo con su brillo y ondas
const LOCKUP = { x0: 400, y0: 380, x1: 1712, y1: 1645 }; // símbolo + wordmark + cursor, con su brillo

const { data, info } = await sharp(FUENTE).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
const crudo = (buf) => sharp(buf, { raw: { width: W, height: H, channels: 4 } });

/** Capa con solo el símbolo (sin wordmark ni cursor) */
const capaSimbolo = Buffer.from(data);
for (let y = SIMBOLO_MAX_Y; y < H; y++) capaSimbolo.fill(0, y * W * 4, (y + 1) * W * 4);

/** Capa con solo los trazos del «Ti»: fuera ondas (R ≈ 100) y brillo (R ≈ 80);
 *  los trazos (R ≥ 150) conservan su color y su opacidad */
const capaTi = Buffer.from(capaSimbolo);
let cajaTi = [W, H, 0, 0];
for (let i = 0; i < capaTi.length; i += 4) {
  const k = Math.min(1, Math.max(0, (capaTi[i] - 112) / 30));
  capaTi[i + 3] = Math.round(capaTi[i + 3] * k);
  const p = i / 4, x = p % W, y = (p / W) | 0;
  // Resto de una onda junto al extremo de la barra de la T
  if (x > 1016 && x < 1060 && y > 540 && y < 760) capaTi[i + 3] = 0;
  if (capaTi[i + 3] > 128) cajaTi = [Math.min(cajaTi[0], x), Math.min(cajaTi[1], y), Math.max(cajaTi[2], x), Math.max(cajaTi[3], y)];
}

/** Radio máximo, desde el centro, de lo que es opaco en una capa (para la zona segura) */
function radioOpaco(capa, cx, cy, umbral = 128) {
  let r = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (capa[(y * W + x) * 4 + 3] > umbral) r = Math.max(r, Math.hypot(x - cx, y - cy));
  return r;
}
/** Caja de lo opaco (para centrar) */
function caja(capa, umbral = 128) {
  const c = [W, H, 0, 0];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (capa[(y * W + x) * 4 + 3] > umbral) {
        c[0] = Math.min(c[0], x); c[1] = Math.min(c[1], y); c[2] = Math.max(c[2], x); c[3] = Math.max(c[3], y);
      }
  return c;
}

/** Recorte cuadrado de una capa (rellenando con transparente si se sale) */
async function recorte(capa, cx, cy, lado) {
  const left = Math.round(cx - lado / 2), top = Math.round(cy - lado / 2);
  const ext = { top: Math.max(0, -top), left: Math.max(0, -left), bottom: Math.max(0, top + lado - H), right: Math.max(0, left + lado - W), background: TRANSPARENTE };
  const base = await crudo(capa).extend(ext).png().toBuffer();
  return sharp(base).extract({ left: left + ext.left, top: top + ext.top, width: lado, height: lado }).png().toBuffer();
}

/** Escala y pone sobre el azul noche; devuelve RGBA crudo del tamaño pedido */
async function sobreAzul(png, ancho, alto = ancho) {
  return sharp(png).resize(ancho, alto, { fit: "contain", background: TRANSPARENTE, kernel: "lanczos3" }).flatten({ background: AZUL }).png().toBuffer();
}

/** Guarda en la variante más liviana que se mantenga fiel: error medio < 1,1 y máximo < 64 por canal (RGB, sobre el azul noche)
 *  (comparado a ojo con zoom: q80 no se distingue del color real; ver docs/estado.md) */
async function guardar(png, ruta) {
  // Se compara lo que se ve: cada versión compuesta sobre el azul noche (en una
  // imagen con transparencia, el color de un píxel invisible no importa)
  const visible = (buf) => sharp(buf).flatten({ background: AZUL }).raw().toBuffer();
  const ref = await visible(png);
  // quality es la calidad mínima que libimagequant debe alcanzar: más baja, menos colores
  const opciones = [100, 90, 80, 70].map((quality) => ({ palette: true, quality, dither: 1, effort: 10, compressionLevel: 9 }));
  let mejor = await sharp(png).png({ compressionLevel: 9, effort: 10, adaptiveFiltering: true }).toBuffer();
  if (process.env.DEPURAR) console.log(`  ${ruta} color real: ${(mejor.length / 1024).toFixed(1)} KB`);
  for (const o of opciones) {
    const cand = await sharp(png).png(o).toBuffer();
    const dec = await visible(cand);
    let suma = 0, max = 0;
    for (let i = 0; i < ref.length; i++) { const d = Math.abs(ref[i] - dec[i]); suma += d; if (d > max) max = d; }
    const medio = suma / ref.length;
    if (process.env.DEPURAR) console.log(`  ${ruta} q${o.quality}: ${(cand.length / 1024).toFixed(1)} KB, error medio ${medio.toFixed(2)}, máx ${max}`);
    if (medio < UMBRAL_MEDIO && max < UMBRAL_MAX && cand.length < mejor.length) mejor = cand;
  }
  await writeFile(ruta, mejor);
  return mejor;
}

const UMBRAL_MEDIO = Number(process.env.UMBRAL_MEDIO ?? 1.1);
const UMBRAL_MAX = Number(process.env.UMBRAL_MAX ?? 64);

/** ICO con PNG dentro (16, 32 y 48 px) */
function ico(pngs) {
  const cab = Buffer.alloc(6 + 16 * pngs.length);
  cab.writeUInt16LE(0, 0); cab.writeUInt16LE(1, 2); cab.writeUInt16LE(pngs.length, 4);
  let desp = cab.length;
  pngs.forEach(({ lado, buf }, i) => {
    const e = 6 + 16 * i;
    cab.writeUInt8(lado % 256, e); cab.writeUInt8(lado % 256, e + 1);
    cab.writeUInt16LE(1, e + 4); cab.writeUInt16LE(32, e + 6);
    cab.writeUInt32LE(buf.length, e + 8); cab.writeUInt32LE(desp, e + 12);
    desp += buf.length;
  });
  return Buffer.concat([cab, ...pngs.map((p) => p.buf)]);
}

const pesos = {};
const anotar = (ruta, buf) => (pesos[ruta] = buf.length);

// 1. Íconos «any»: símbolo completo (ondas y brillo), el sólido ocupa ~73 % del alto
const simboloAny = await recorte(capaSimbolo, CENTRO_BRILLO.x, CENTRO_BRILLO.y, 960);
for (const n of [192, 512]) anotar(`public/icon-${n}.png`, await guardar(await sobreAzul(simboloAny, n), `public/icon-${n}.png`));

// 2. Maskable: todo lo opaco del símbolo dentro del círculo seguro (radio 40 %)
const cajaSolida = caja(capaSimbolo, 200);
const centroSolido = { x: (cajaSolida[0] + cajaSolida[2]) / 2, y: (cajaSolida[1] + cajaSolida[3]) / 2 };
const radio = radioOpaco(capaSimbolo, centroSolido.x, centroSolido.y, 200);
const ladoMask = Math.ceil(radio / 0.4);
const simboloMask = await recorte(capaSimbolo, centroSolido.x, centroSolido.y, ladoMask);
anotar("public/icon-maskable-512.png", await guardar(await sobreAzul(simboloMask, 512), "public/icon-maskable-512.png"));
const fraccion = { ancho: (cajaSolida[2] - cajaSolida[0]) / ladoMask, alto: (cajaSolida[3] - cajaSolida[1]) / ladoMask };

// 3. Apple: iOS redondea las esquinas; un poco más de aire que «any»
const simboloApple = await recorte(capaSimbolo, CENTRO_BRILLO.x, CENTRO_BRILLO.y, 1010);
anotar("public/apple-touch-icon.png", await guardar(await sobreAzul(simboloApple, 180), "public/apple-touch-icon.png"));

// 4. Favicon: 16 y 32 solo con el «Ti»; 48 con el símbolo completo (ahí las ondas se leen)
const cxTi = (cajaTi[0] + cajaTi[2]) / 2, cyTi = (cajaTi[1] + cajaTi[3]) / 2;
const ladoTi = Math.round(Math.max(cajaTi[2] - cajaTi[0], cajaTi[3] - cajaTi[1]) * 1.1);
const ti = await recorte(capaTi, cxTi, cyTi, ladoTi);
const fav32 = await guardar(await sobreAzul(ti, 32), "public/favicon-32.png");
anotar("public/favicon-32.png", fav32);
const fav16 = await sharp(await sobreAzul(ti, 16)).png({ palette: true, colours: 64, effort: 10, compressionLevel: 9 }).toBuffer();
const fav48 = await sharp(await sobreAzul(await recorte(capaSimbolo, CENTRO_BRILLO.x, CENTRO_BRILLO.y, 900), 48)).png({ palette: true, effort: 10, compressionLevel: 9 }).toBuffer();
const icoBuf = ico([{ lado: 16, buf: fav16 }, { lado: 32, buf: fav32 }, { lado: 48, buf: fav48 }]);
await writeFile("public/favicon.ico", icoBuf);
anotar("public/favicon.ico", icoBuf);

// 5. Redes (1200×630): el logo completo, centrado, alto ~84 % del lienzo
const lockup = await crudo(data).extract({ left: LOCKUP.x0, top: LOCKUP.y0, width: LOCKUP.x1 - LOCKUP.x0, height: LOCKUP.y1 - LOCKUP.y0 }).png().toBuffer();
const altoLogo = 530;
const anchoLogo = Math.round(((LOCKUP.x1 - LOCKUP.x0) / (LOCKUP.y1 - LOCKUP.y0)) * altoLogo);
const logoRed = await sharp(lockup).resize(anchoLogo, altoLogo, { kernel: "lanczos3" }).png().toBuffer();
const og = await sharp({ create: { width: 1200, height: 630, channels: 4, background: AZUL } })
  .composite([{ input: logoRed, left: Math.round((1200 - anchoLogo) / 2), top: Math.round((630 - altoLogo) / 2) }])
  .png()
  .toBuffer();
anotar("public/og-image.png", await guardar(og, "public/og-image.png"));

// 6. Símbolo para la portada (transparente, con su brillo; se ve a 112 px → 2x)
await mkdir("src/assets", { recursive: true });
const portada = await sharp(simboloAny).resize(224, 224, { kernel: "lanczos3" }).png().toBuffer();
anotar("src/assets/simbolo.png", await guardar(portada, "src/assets/simbolo.png"));

console.log(`Azul noche: ${AZUL_NOCHE}`);
console.log(`Maskable: lo opaco del símbolo cabe en el círculo seguro; ocupa ${Math.round(fraccion.ancho * 100)} % × ${Math.round(fraccion.alto * 100)} % del ícono`);
console.log(`«Ti» para el favicon: caja ${cajaTi.join(", ")}`);
for (const [r, b] of Object.entries(pesos)) console.log(`${r.padEnd(32)} ${(b / 1024).toFixed(1).padStart(6)} KB`);
