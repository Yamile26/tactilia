/* El mapa de contornos: geometría (escena ↔ parámetros a, b) y el dibujo del
 * paisaje en un búfer RGBA. Funciones puras, con pruebas: el búfer se calcula
 * UNA vez por tamaño y nivel (en un lienzo fuera de pantalla) y no se rehace
 * en cada fotograma.
 *
 * Colores: bajo = oscuro (el fondo del valle, como la noche de la app) y alto
 * = claro, en 6 paradas del índigo al lavanda. Bandas de nivel con líneas de
 * contorno finas, más oscuras. La bolita va en luz con un aro del color de
 * fondo: se ve sobre cualquier color del mapa (scripts/contraste.py mide los
 * dos extremos: COLORES_MAPA[0] y el último).
 */
import { DOMINIO, type Paisaje, type Punto } from "./paisajes.ts";

/** Márgenes del área del mapa, en px CSS: a la izquierda y abajo van los números de los ejes */
export const MARGEN = { izquierda: 30, derecha: 12, arriba: 12, abajo: 28 } as const;

/** Del valle (error bajo) a la cima (error alto). contraste.py lee esta lista. */
export const COLORES_MAPA = ["#0e1238", "#1d2463", "#2f3a8f", "#4f5cb3", "#8189cf", "#bfc3ec"] as const;
/** Cuántas bandas de nivel (líneas de contorno) */
export const BANDAS = 12;
/** Opacidad de las líneas de contorno (del color de fondo); decorativas */
export const ALFA_CONTORNO = 0.45;

export interface Mapa {
  ancho: number;
  alto: number;
  /** Área del mapa, en px CSS */
  area: { x: number; y: number; ancho: number; alto: number };
  /** Escena normalizada (0–1) → parámetros (sin limitar) */
  aParametros(nx: number, ny: number): Punto;
  /** Parámetros → px CSS */
  aPx(p: Punto): { x: number; y: number };
  /** ¿El punto normalizado cae en el área del mapa? (con tolerancia en px) */
  dentro(nx: number, ny: number, tolerancia?: number): boolean;
}

const ANCHO_A = DOMINIO.aMax - DOMINIO.aMin;
const ALTO_B = DOMINIO.bMax - DOMINIO.bMin;

export function crearMapa(ancho: number, alto: number): Mapa {
  const area = {
    x: MARGEN.izquierda,
    y: MARGEN.arriba,
    ancho: Math.max(1, ancho - MARGEN.izquierda - MARGEN.derecha),
    alto: Math.max(1, alto - MARGEN.arriba - MARGEN.abajo),
  };
  return {
    ancho,
    alto,
    area,
    aParametros: (nx, ny) => ({
      a: DOMINIO.aMin + ((nx * ancho - area.x) / area.ancho) * ANCHO_A,
      b: DOMINIO.bMax - ((ny * alto - area.y) / area.alto) * ALTO_B,
    }),
    aPx: (p) => ({
      x: area.x + ((p.a - DOMINIO.aMin) / ANCHO_A) * area.ancho,
      y: area.y + ((DOMINIO.bMax - p.b) / ALTO_B) * area.alto,
    }),
    dentro: (nx, ny, t = 0) => {
      const x = nx * ancho;
      const y = ny * alto;
      return x >= area.x - t && x <= area.x + area.ancho + t && y >= area.y - t && y <= area.y + area.alto + t;
    },
  };
}

// ---------- Color ----------
type Rgb = [number, number, number];
const hexARgb = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PARADAS: Rgb[] = COLORES_MAPA.map(hexARgb);

/** Altura normalizada 0–1 del error en este paisaje (0 = el mínimo global, 1 = el techo) */
export function altura(paisaje: Paisaje, error: number): number {
  const piso = paisaje.minimos[0].error;
  const t = (error - piso) / (paisaje.techo - piso);
  return Math.min(1, Math.max(0, t)) ** paisaje.curva;
}

/** Color (RGB) de una altura 0–1, interpolado entre las paradas */
export function colorDeAltura(t: number): Rgb {
  const x = Math.min(1, Math.max(0, t)) * (PARADAS.length - 1);
  const i = Math.min(PARADAS.length - 2, Math.floor(x));
  const f = x - i;
  const a = PARADAS[i];
  const b = PARADAS[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/**
 * Pinta el paisaje en un búfer RGBA de ancho × alto píxeles que cubre el área
 * del mapa (ya multiplicada por la densidad de píxeles). Una línea de contorno
 * donde la banda cambia respecto del vecino de la derecha o de abajo.
 * `fondo` es el color de las líneas.
 */
export function pintarPaisaje(paisaje: Paisaje, ancho: number, alto: number, fondo: string): Uint8ClampedArray {
  const n = ancho * alto;
  const alturas = new Float32Array(n);
  for (let y = 0; y < alto; y++) {
    const b = DOMINIO.bMax - ((y + 0.5) / alto) * ALTO_B;
    for (let x = 0; x < ancho; x++) {
      const a = DOMINIO.aMin + ((x + 0.5) / ancho) * ANCHO_A;
      alturas[y * ancho + x] = altura(paisaje, paisaje.error({ a, b }));
    }
  }
  const datos = new Uint8ClampedArray(n * 4);
  const linea = hexARgb(fondo);
  const k = ALFA_CONTORNO;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = y * ancho + x;
      const h = alturas[i];
      let [r, g, b] = colorDeAltura(h);
      const banda = Math.floor(h * BANDAS);
      const derecha = x + 1 < ancho ? Math.floor(alturas[i + 1] * BANDAS) : banda;
      const abajo = y + 1 < alto ? Math.floor(alturas[i + ancho] * BANDAS) : banda;
      if (banda !== derecha || banda !== abajo) {
        r += (linea[0] - r) * k;
        g += (linea[1] - g) * k;
        b += (linea[2] - b) * k;
      }
      datos[i * 4] = r;
      datos[i * 4 + 1] = g;
      datos[i * 4 + 2] = b;
      datos[i * 4 + 3] = 255;
    }
  }
  return datos;
}
