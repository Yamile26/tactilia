// Video y4m (640×480, 30 fps, 3 s en bucle) con una mano que se desliza de
// lado a lado, para la cámara falsa de Chromium. Lo usan recta.mjs y
// medir-manos.mjs. Se guarda en la carpeta temporal y se reutiliza.
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

const W = 640;
const H = 480;
const N = 90;
const limitar = (v) => Math.max(0, Math.min(255, Math.round(v)));

export async function videoDeMano() {
  const salida = join(tmpdir(), "tactilia-mano-v1.y4m");
  if (existsSync(salida)) return salida;
  const mano = await sharp(new URL("./recursos/mano-indice.jpg", import.meta.url).pathname).resize({ height: 420 }).toBuffer();
  const { width } = await sharp(mano).metadata();
  const partes = [Buffer.from(`YUV4MPEG2 W${W} H${H} F30:1 Ip A1:1 C420jpeg\n`)];
  for (let i = 0; i < N; i++) {
    const x = Math.round((W - width) / 2 + Math.sin((i / N) * 2 * Math.PI) * 120);
    const { data, info } = await sharp({ create: { width: W, height: H, channels: 3, background: { r: 205, g: 203, b: 200 } } })
      .composite([{ input: mano, left: x, top: 40 }])
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const c = info.channels;
    const Y = Buffer.alloc(W * H);
    const U = Buffer.alloc((W * H) / 4);
    const V = Buffer.alloc((W * H) / 4);
    for (let p = 0; p < W * H; p++) Y[p] = limitar(0.299 * data[p * c] + 0.587 * data[p * c + 1] + 0.114 * data[p * c + 2]);
    for (let y = 0; y < H / 2; y++)
      for (let x2 = 0; x2 < W / 2; x2++) {
        const p = (y * 2 * W + x2 * 2) * c;
        const [r, g, b] = [data[p], data[p + 1], data[p + 2]];
        U[(y * W) / 2 + x2] = limitar(128 - 0.168736 * r - 0.331264 * g + 0.5 * b);
        V[(y * W) / 2 + x2] = limitar(128 + 0.5 * r - 0.418688 * g - 0.081312 * b);
      }
    partes.push(Buffer.from("FRAME\n"), Y, U, V);
  }
  writeFileSync(salida, Buffer.concat(partes));
  return salida;
}
