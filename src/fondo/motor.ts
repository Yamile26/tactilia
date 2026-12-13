/* TáctilIA · fondo animado en Canvas 2D, sin librerías.
 *
 * Tres modos:
 *   red    nodos que derivan despacio, conectados por líneas finas. El dedo
 *          atrae a los cercanos y un toque lanza un pulso que los enciende.
 *   ondas  líneas finas que ondulan lento, con perspectiva hacia abajo.
 *          El dedo las aparta y un toque deja una onda que se expande.
 *   mixto  red arriba, ondas abajo y un punto de luz que sigue al dedo.
 *
 * Colores y alfas salen de los tokens de la página (--c-trazo, --alfa-trazo,
 * --c-luz, --alfa-luz, --alfa-halo). scripts/contraste.py comprueba el texto
 * sobre el peor píxel que pueden pintar, así que el motor nunca pasa de esas
 * alfas (salvo el núcleo de 5 a 7 px del punto de luz).
 *
 * Movimiento propio: los nodos derivan y oscilan (las líneas se estiran y
 * acortan) y las ondas respiran, cada una con su fase. No hace falta tocar.
 *
 * Rendimiento: el fondo se dibuja a 30 fps (también con movimiento reducido)
 * y a 12 fps en las pantallas con cámara (setIntensidad sutil); la interfaz sigue a la frecuencia de la pantalla (60 fps o más).
 * Mide los fps de la interfaz (cada requestAnimationFrame, se dibuje o no)
 * en ventanas de 1 s: si quedan por debajo de 40 durante 2 s, pasa al modo
 * ligero (mitad de nodos y líneas); si tampoco llega, baja la resolución.
 * Se pausa con la pestaña oculta y con setPausa(), que deja un cuadro fijo.
 *
 * Movimiento reducido (prefers-reduced-motion, o ?motion=reduced): no se
 * congela. Ondas y nodos siguen moviéndose al 15 % de la velocidad, sin
 * pulsos ni destellos. ?motion=on fuerza el completo.
 * ?nivel=N fuerza un nivel (para medir).
 *
 * crearFondo() devuelve el control del fondo; destruir() quita todas las
 * escuchas (React lo llama al desmontar <FondoAnimado />).
 */

import { movimientoReducido, alCambiarMovimiento } from "../lib/movimiento";

export type ModoFondo = "red" | "ondas" | "mixto";

export interface EstadisticasFondo {
  modo: ModoFondo;
  movimiento: "" | "completo" | "reducido";
  /** fps de dibujo del fondo (tope 30) */
  fps: number;
  /** fps de la interfaz (requestAnimationFrame), última ventana de 1 s */
  fpsUI: number;
  msDibujo: number;
  nivel: number;
  elementos: number;
  dpr: number;
  cuadros: number;
  tiempo: number;
}

export interface ControlFondo {
  stats: EstadisticasFondo;
  /** 1 normal, ~0.2 en pantallas con cámara: el fondo no compite con el video */
  setIntensidad(v: number): void;
  /** Detiene o reanuda la animación (queda un cuadro fijo) */
  setPausa(si: boolean): void;
  readonly pausado: boolean;
  /** Lleva el punto de luz a una posición (y lanza un pulso si no hubo uno reciente) */
  atraer(x: number, y: number): void;
  /** Para la animación y quita todas las escuchas */
  destruir(): void;
}

interface Nodo {
  x: number; y: number; vx: number; vy: number; r: number; brillo: number;
  fase: number; amp: number; w: number; px: number; py: number;
}
interface Pulso { x: number; y: number; t0: number }

// Movimiento reducido: fracción de la velocidad normal (menos del 20 %)
const LENTO = 0.15;

/** Cuadros por segundo del dibujo del fondo, en todos los modos y niveles */
const FPS_FONDO = 30;
/** En pantallas con cámara (intensidad sutil) basta con menos: deja la CPU al procesado */
const FPS_SUTIL = 12;
/** Por debajo de estos fps de la interfaz durante 2 s, baja un nivel */
const FPS_UI_MINIMO = 40;

// Nivel 0: completo. Nivel 1 (modo ligero): la mitad de nodos y líneas.
// Nivel 2: además, menos resolución (solo si el ligero tampoco llega).
const NIVELES = [
  { dpr: 2, escala: 1 },
  { dpr: 1.5, escala: 0.5 },
  { dpr: 1, escala: 0.5 },
];

const TAU = Math.PI * 2;

function token(nombre: string, porDefecto: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
  return v || porDefecto;
}

function hexARgb(hex: string): number[] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

// Generador pseudoaleatorio con semilla: el cuadro fijo (reduced-motion) sale igual siempre
function azar(semilla: number): () => number {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function crearFondo(lienzo: HTMLCanvasElement, { modo = "red" }: { modo?: ModoFondo } = {}): ControlFondo {
  const ctx = lienzo.getContext("2d")!;
  let reducido = movimientoReducido();
  const esMovil = () => Math.min(innerWidth, innerHeight) < 720;

  const color = { trazo: token("--c-trazo", "#7f9cc8"), luz: token("--c-luz", "#7fe6ff") };
  const alfaLuz = parseFloat(token("--alfa-luz", "0.5"));
  const alfa = {
    trazo: parseFloat(token("--alfa-trazo", "0.3")),
    luz: alfaLuz,
    halo: parseFloat(token("--alfa-halo", String(alfaLuz))),
  };
  const rgbLuz = hexARgb(color.luz);

  let ancho = 0;
  let alto = 0;
  let dpr = 1;
  // ?nivel=N en la dirección fuerza el nivel inicial (para medir)
  const nivelForzado = new URLSearchParams(location.search).get("nivel");
  let nivel = nivelForzado !== null ? Math.min(NIVELES.length - 1, Math.max(0, Number(nivelForzado) || 0))
    : 0;
  let intensidad = 1;
  let intensidadMeta = 1;
  let velocidad = 1;
  let tiempo = 0; // segundos de animación
  let reloj = 0; // segundos reales desde el arranque (para pulsos)
  let raf = 0;
  let ultimo = 0; // último cuadro ideal del calendario del tope de fps
  let ultimoDibujo = 0; // instante real del último cuadro dibujado
  let ultimoRaf = 0; // instante del último requestAnimationFrame (fps de la interfaz)
  let forzar = false;
  const aleatorio = azar(7); // uno solo: los nodos que se añaden no repiten posiciones
  let calentando = 0; // ms que se ignoran al arrancar o redimensionar
  let ventanaMs = 0;
  let ventanaCuadros = 0;
  let ventanasLentas = 0;
  let pausado = false; // el usuario detuvo el fondo (WCAG 2.2.2)

  const puntero = { x: 0, y: 0, presencia: 0, apretado: false, ultimoMov: -10 };
  const pulsos: Pulso[] = [];
  const stats: EstadisticasFondo = { modo, movimiento: "", fps: 0, fpsUI: 0, msDibujo: 0, nivel, elementos: 0, dpr: 1, cuadros: 0, tiempo: 0 };

  /* ---------- Sprite del brillo del punto de luz (se dibuja con drawImage) ---------- */
  let sprite: HTMLCanvasElement | null = null;
  let spriteTam = 0;
  function crearSprite(radioCss: number) {
    spriteTam = radioCss * 2;
    sprite = document.createElement("canvas");
    sprite.width = sprite.height = Math.ceil(spriteTam * dpr);
    const s = sprite.getContext("2d")!;
    const r = sprite.width / 2;
    const g = s.createRadialGradient(r, r, 0, r, r, r);
    const [R, G, B] = rgbLuz;
    g.addColorStop(0, `rgba(${R},${G},${B},${alfa.halo})`);
    g.addColorStop(0.12, `rgba(${R},${G},${B},${alfa.halo * 0.7})`);
    g.addColorStop(0.45, `rgba(${R},${G},${B},${alfa.halo * 0.2})`);
    g.addColorStop(1, `rgba(${R},${G},${B},0)`);
    s.fillStyle = g;
    s.fillRect(0, 0, sprite.width, sprite.height);
  }

  /* ---------- Red de nodos ---------- */
  let nodos: Nodo[] = [];
  let zonaRed: [number, number] = [0, 1]; // fracción vertical que ocupa la red
  function cantidadNodos() {
    const base = modo === "mixto" ? (esMovil() ? 18 : 28) : esMovil() ? 30 : 46;
    return Math.max(8, Math.round(base * NIVELES[nivel].escala));
  }
  function crearNodos() {
    const n = cantidadNodos();
    const r = aleatorio;
    const y0 = zonaRed[0] * alto;
    const y1 = zonaRed[1] * alto;
    // Conserva los que había (al bajar de nivel no salta todo)
    nodos = nodos.slice(0, n);
    for (let i = nodos.length; i < n; i++) {
      const ang = r() * TAU;
      const v = 5 + r() * 9;
      nodos.push({
        x: r() * ancho,
        y: y0 + r() * (y1 - y0),
        vx: Math.cos(ang) * v,
        vy: Math.sin(ang) * v,
        r: 1.3 + r() * 1.2,
        brillo: 0,
        // Oscilación propia sobre la deriva: así las líneas se estiran y acortan
        fase: r() * TAU,
        amp: 5 + r() * 9,
        w: 0.35 + r() * 0.5,
        px: 0,
        py: 0,
      });
    }
  }
  function distanciaRed() {
    return Math.max(120, Math.min(175, Math.max(ancho, alto) * 0.19));
  }

  // Posición visible = deriva + oscilación propia
  function oscilar(n: Nodo) {
    n.px = n.x + Math.sin(tiempo * n.w + n.fase) * n.amp;
    n.py = n.y + Math.cos(tiempo * n.w * 0.83 + n.fase * 1.7) * n.amp;
  }

  function moverNodos(dt: number) {
    const y0 = zonaRed[0] * alto;
    const y1 = zonaRed[1] * alto;
    const R = 140;
    const decae = Math.exp(-dt * 1.6);
    for (const n of nodos) {
      n.x += n.vx * dt * velocidad;
      n.y += n.vy * dt * velocidad;
      if (n.x < -20) { n.x = -20; n.vx = Math.abs(n.vx); }
      if (n.x > ancho + 20) { n.x = ancho + 20; n.vx = -Math.abs(n.vx); }
      if (n.y < y0 - 20) { n.y = y0 - 20; n.vy = Math.abs(n.vy); }
      if (n.y > y1 + 20) { n.y = y1 + 20; n.vy = -Math.abs(n.vy); }
      n.brillo *= decae;
      oscilar(n);
      if (puntero.presencia > 0.01) {
        const dx = puntero.x - n.px;
        const dy = puntero.y - n.py;
        const d = Math.hypot(dx, dy);
        if (d < R) {
          const f = (1 - d / R) * puntero.presencia;
          n.brillo = Math.max(n.brillo, f);
          if (d > 34) {
            // Atracción suave hacia el dedo, sin colapsar sobre él
            n.x += (dx / d) * 46 * f * dt;
            n.y += (dy / d) * 46 * f * dt;
          }
        }
      }
      for (const p of pulsos) {
        const edad = reloj - p.t0;
        const radio = edad * 280;
        const d = Math.hypot(n.px - p.x, n.py - p.y);
        if (Math.abs(d - radio) < 20) n.brillo = Math.max(n.brillo, 1 - edad / 1.6);
      }
    }
  }

  // Agrupa trazos por alfa cuantizada: pocas llamadas a stroke() aunque haya cientos de líneas
  const CUBETAS = 6;
  const cubetasTrazo: number[][] = Array.from({ length: CUBETAS }, () => []);
  const cubetasLuz: number[][] = Array.from({ length: CUBETAS }, () => []);
  function vaciarCubetas() {
    for (let i = 0; i < CUBETAS; i++) {
      cubetasTrazo[i].length = 0;
      cubetasLuz[i].length = 0;
    }
  }
  function aCubeta(f: number) {
    return Math.min(CUBETAS - 1, Math.max(0, Math.round(f * (CUBETAS - 1))));
  }
  function trazarCubetas(cubetas: number[][], col: string, alfaMax: number) {
    ctx.strokeStyle = col;
    for (let i = 1; i < CUBETAS; i++) {
      const lista = cubetas[i];
      if (!lista.length) continue;
      ctx.globalAlpha = (alfaMax * i * intensidad) / (CUBETAS - 1);
      ctx.beginPath();
      for (let k = 0; k < lista.length; k += 4) {
        ctx.moveTo(lista[k], lista[k + 1]);
        ctx.lineTo(lista[k + 2], lista[k + 3]);
      }
      ctx.stroke();
    }
  }

  function dibujarRed(luzX?: number, luzY?: number) {
    const D = distanciaRed();
    const D2 = D * D;
    vaciarCubetas();
    for (let i = 0; i < nodos.length; i++) {
      const a = nodos[i];
      for (let j = i + 1; j < nodos.length; j++) {
        const b = nodos[j];
        const dx = a.px - b.px;
        if (dx > D || dx < -D) continue;
        const dy = a.py - b.py;
        const d2 = dx * dx + dy * dy;
        if (d2 > D2) continue;
        const f = 1 - Math.sqrt(d2) / D;
        const br = Math.max(a.brillo, b.brillo);
        if (br > 0.2) cubetasLuz[aCubeta(f * br)].push(a.px, a.py, b.px, b.py);
        else cubetasTrazo[aCubeta(f)].push(a.px, a.py, b.px, b.py);
      }
      // En el modo mixto, los nodos cercanos se conectan con el punto de luz
      if (luzX !== undefined && luzY !== undefined) {
        const d = Math.hypot(a.px - luzX, a.py - luzY);
        const alcance = D * 1.35;
        if (d < alcance) {
          const f = 1 - d / alcance;
          a.brillo = Math.max(a.brillo, f);
          cubetasLuz[aCubeta(f)].push(a.px, a.py, luzX, luzY);
        }
      }
    }
    ctx.lineWidth = 1;
    trazarCubetas(cubetasTrazo, color.trazo, alfa.trazo);
    trazarCubetas(cubetasLuz, color.luz, alfa.luz);

    // Nodos: los apagados en un solo trazado, los encendidos aparte
    ctx.fillStyle = color.trazo;
    ctx.globalAlpha = alfa.trazo * intensidad;
    ctx.beginPath();
    for (const n of nodos) {
      if (n.brillo > 0.2) continue;
      ctx.moveTo(n.px + n.r, n.py);
      ctx.arc(n.px, n.py, n.r, 0, TAU);
    }
    ctx.fill();
    ctx.fillStyle = color.luz;
    for (const n of nodos) {
      if (n.brillo <= 0.2) continue;
      ctx.globalAlpha = alfa.luz * n.brillo * intensidad;
      ctx.beginPath();
      ctx.arc(n.px, n.py, n.r + n.brillo, 0, TAU);
      ctx.fill();
    }
  }

  /* ---------- Ondas ---------- */
  let zonaOndas: [number, number] = [0.4, 1];
  function cantidadLineas() {
    const base = modo === "mixto" ? (esMovil() ? 12 : 16) : esMovil() ? 22 : 32;
    return Math.max(6, Math.round(base * NIVELES[nivel].escala));
  }

  function dibujarOndas(luzX?: number, luzY?: number) {
    const L = cantidadLineas();
    const paso = Math.min(24, Math.max(10, 12 / NIVELES[nivel].escala));
    const y0z = zonaOndas[0] * alto;
    const y1z = zonaOndas[1] * alto;
    const px = puntero.x;
    const py = puntero.y;
    const pres = modo === "ondas" ? puntero.presencia : 0;
    ctx.lineWidth = 1;
    for (let i = 0; i < L; i++) {
      const t = L === 1 ? 1 : i / (L - 1);
      // Respiración: cada línea sube y baja y cambia de amplitud con su propia fase
      const base =
        y0z + (y1z - y0z) * Math.pow(t, 1.55) + Math.sin(tiempo * 0.42 + i * 0.73) * (2 + 4 * t);
      const respira = 0.65 + 0.35 * Math.sin(tiempo * 0.55 + i * 0.61);
      const amp = (4 + 16 * t) * respira * (0.6 + 0.4 * velocidad);
      let brillo = 0;
      if (pres > 0.01) brillo = pres * Math.exp(-((base - py) ** 2) / (2 * 48 * 48));
      if (luzX !== undefined && luzY !== undefined) {
        brillo = Math.max(brillo, 0.8 * Math.exp(-((base - luzY) ** 2) / (2 * 120 * 120)));
      }
      ctx.beginPath();
      let prevX = 0;
      let prevY = 0;
      for (let x = -paso, k = 0; x <= ancho + paso; x += paso, k++) {
        let y =
          base +
          amp *
            (0.62 * Math.sin(x * 0.0105 + tiempo * 0.5 + i * 0.47) +
              0.38 * Math.sin(x * 0.0217 - tiempo * 0.33 + i * 0.91));
        if (pres > 0.01) {
          const d2 = (x - px) ** 2 + (base - py) ** 2;
          y += (base >= py ? 1 : -1) * 24 * pres * Math.exp(-d2 / (2 * 72 * 72));
        }
        for (const p of pulsos) {
          const edad = reloj - p.t0;
          const radio = edad * 170;
          const d = Math.hypot(x - p.x, base - p.y);
          const g = Math.exp(-((d - radio) ** 2) / (2 * 26 * 26)) * Math.exp(-edad * 1.4);
          y += 13 * g;
          if (g > 0.3) brillo = Math.max(brillo, g * 0.8);
        }
        if (luzX !== undefined && luzY !== undefined) {
          // El punto de luz levanta las ondas que tiene debajo
          const cerca = Math.exp(-((luzY - base) ** 2) / (2 * 220 * 220));
          y -= 26 * cerca * Math.exp(-((x - luzX) ** 2) / (2 * 90 * 90));
        }
        if (k === 0) ctx.moveTo(x, y);
        else ctx.quadraticCurveTo(prevX, prevY, (prevX + x) / 2, (prevY + y) / 2);
        prevX = x;
        prevY = y;
      }
      ctx.lineTo(prevX, prevY);
      const aBase = alfa.trazo * (0.3 + 0.7 * t);
      if (brillo > 0.25) {
        ctx.strokeStyle = color.luz;
        ctx.globalAlpha = Math.max(aBase, alfa.luz * brillo) * intensidad;
      } else {
        ctx.strokeStyle = color.trazo;
        ctx.globalAlpha = aBase * intensidad;
      }
      ctx.stroke();
    }
  }

  /* ---------- Punto de luz (modo mixto) ---------- */
  const luz = { x: 0, y: 0 };
  function moverLuz(dt: number) {
    const casa = {
      // Casa: el hueco entre la portada y los módulos, donde no hay texto que tapar
      x: ancho * 0.8 + Math.cos(tiempo * 0.23) * 30,
      y: alto * 0.46 + Math.sin(tiempo * 0.31) * 18,
    };
    const siguiendo = reloj - puntero.ultimoMov < 2.6;
    const meta = siguiendo ? puntero : casa;
    const k = 1 - Math.exp(-dt * (siguiendo ? 3.2 : 0.9));
    luz.x += (meta.x - luz.x) * k;
    luz.y += (meta.y - luz.y) * k;
  }
  function dibujarLuz() {
    ctx.globalAlpha = intensidad;
    if (sprite) ctx.drawImage(sprite, luz.x - spriteTam / 2, luz.y - spriteTam / 2, spriteTam, spriteTam);
    ctx.fillStyle = color.luz;
    ctx.globalAlpha = Math.min(1, 0.55 + intensidad * 0.45);
    ctx.beginPath();
    ctx.arc(luz.x, luz.y, modo === "mixto" ? 3.5 : 2.5, 0, TAU);
    ctx.fill();
  }

  function dibujarPulsos() {
    ctx.strokeStyle = color.luz;
    ctx.lineWidth = 1;
    for (const p of pulsos) {
      const edad = reloj - p.t0;
      ctx.globalAlpha = alfa.luz * 0.7 * Math.max(0, 1 - edad / 1.4) * intensidad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, edad * (modo === "ondas" ? 170 : 280), 0, TAU);
      ctx.stroke();
    }
  }

  /* ---------- Ciclo ---------- */
  function configurarZonas() {
    if (modo === "red") zonaRed = [0, 1];
    if (modo === "ondas") zonaOndas = [0.42, 1.04];
    if (modo === "mixto") {
      zonaRed = [0.04, 0.6];
      zonaOndas = [0.66, 1.04];
    }
  }

  function redimensionar() {
    const w = lienzo.clientWidth;
    const h = lienzo.clientHeight;
    if (!w || !h) return;
    const nuevoDpr = Math.min(devicePixelRatio || 1, NIVELES[nivel].dpr);
    const viejoW = ancho;
    const viejoH = alto;
    if (!forzar && w === ancho && h === alto && nuevoDpr === dpr && nodos.length) return;
    forzar = false;
    ancho = w;
    alto = h;
    dpr = nuevoDpr;
    lienzo.width = Math.round(w * dpr);
    lienzo.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (viejoW && viejoH) {
      for (const n of nodos) {
        n.x *= w / viejoW;
        n.y *= h / viejoH;
      }
      luz.x *= w / viejoW;
      luz.y *= h / viejoH;
    } else {
      luz.x = w * 0.8;
      luz.y = h * 0.46;
    }
    configurarZonas();
    if (modo !== "ondas") crearNodos();
    crearSprite(modo === "mixto" ? 120 : 46);
    stats.dpr = dpr;
    stats.elementos = modo === "ondas" ? cantidadLineas() : modo === "red" ? nodos.length : nodos.length + cantidadLineas();
    calentando = 800;
    if (pausado) dibujar();
  }

  function paso(dtReal: number) {
    // En movimiento reducido todo avanza a cámara lenta; los pulsos y la
    // presencia del dedo usan el tiempo real
    const dt = reducido ? dtReal * LENTO : dtReal;
    tiempo += dt * velocidad;
    reloj += dtReal;
    intensidad += (intensidadMeta - intensidad) * (1 - Math.exp(-dtReal * 4));
    velocidad = 0.3 + 0.7 * Math.min(1, intensidad / 0.6);
    const objetivo = puntero.apretado || reloj - puntero.ultimoMov < 0.4 ? 1 : 0;
    puntero.presencia += (objetivo - puntero.presencia) * (1 - Math.exp(-dtReal * (objetivo ? 8 : 1.6) * (reducido ? 0.25 : 1)));
    for (let i = pulsos.length - 1; i >= 0; i--) if (reloj - pulsos[i].t0 > 1.8) pulsos.splice(i, 1);
    if (modo !== "ondas") moverNodos(dt);
    if (modo === "mixto") moverLuz(dt);
  }

  function dibujar() {
    for (const n of nodos) oscilar(n); // también en el cuadro fijo (pausa)
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, ancho, alto);
    if (modo === "red") {
      dibujarRed();
      dibujarPulsos();
      // Un solo punto de luz de acento: el primer nodo
      if (nodos[0]) {
        luz.x = nodos[0].px;
        luz.y = nodos[0].py;
        dibujarLuz();
      }
    } else if (modo === "ondas") {
      dibujarOndas();
      dibujarPulsos();
    } else {
      dibujarOndas(luz.x, luz.y);
      dibujarRed(luz.x, luz.y);
      dibujarPulsos();
      dibujarLuz();
    }
    ctx.globalAlpha = 1;
  }

  function cambiarNivel(nuevo: number) {
    nivel = Math.max(0, Math.min(NIVELES.length - 1, nuevo));
    stats.nivel = nivel;
    ventanasLentas = 0;
    forzar = true; // redimensiona con la nueva resolución sin perder posiciones
    redimensionar();
  }

  // Mide los fps de la interfaz en ventanas de 1 s: si dos seguidas (2 s)
  // quedan por debajo de 40, baja un nivel: el primero es el modo ligero. No
  // vuelve a subir: el coste real está en rasterizar el lienzo, no en el JS,
  // así que subir por "JS rápido" oscilaría.
  function adaptar(intervalo: number) {
    if (calentando > 0) {
      calentando -= intervalo;
      ventanaMs = 0;
      ventanaCuadros = 0;
      return;
    }
    if (intervalo > 250) return; // salto de pestaña o pausa del sistema
    ventanaMs += intervalo;
    ventanaCuadros++;
    if (ventanaMs < 1000) return;
    const fpsVentana = (ventanaCuadros * 1000) / ventanaMs;
    stats.fpsUI = fpsVentana;
    ventanasLentas = fpsVentana < FPS_UI_MINIMO ? ventanasLentas + 1 : 0;
    ventanaMs = 0;
    ventanaCuadros = 0;
    if (ventanasLentas >= 2 && nivel < NIVELES.length - 1) cambiarNivel(nivel + 1);
  }

  function cuadro(ahora: number) {
    raf = requestAnimationFrame(cuadro);
    // Fps de la interfaz: cuenta cada cuadro de la pantalla, se dibuje o no
    adaptar(ahora - ultimoRaf);
    ultimoRaf = ahora;
    const objetivo = 1000 / (intensidadMeta < 0.5 ? FPS_SUTIL : FPS_FONDO);
    // Tope de 30 fps a cualquier frecuencia de pantalla (60 a 144 Hz):
    // calendario de cuadros ideales cada `objetivo` ms, con un 25 % de
    // tolerancia, así no cae a 20 o 15. Si se queda atrás más de un cuadro,
    // se resincroniza con el reloj.
    const siguiente = ultimo + objetivo;
    if (ahora < siguiente - objetivo * 0.25) return;
    ultimo = ahora - siguiente > objetivo ? ahora : siguiente;
    const intervalo = ahora - ultimoDibujo;
    ultimoDibujo = ahora;
    const dt = Math.min(intervalo, 100) / 1000;
    const t0 = performance.now();
    paso(dt);
    dibujar();
    const trabajo = performance.now() - t0;
    stats.cuadros++;
    stats.tiempo = tiempo; // segundos de animación (para medir la velocidad)
    stats.fps += (1000 / intervalo - stats.fps) * 0.08;
    stats.msDibujo += (trabajo - stats.msDibujo) * 0.08;
  }

  function arrancar() {
    cancelAnimationFrame(raf);
    stats.movimiento = reducido ? "reducido" : "completo";
    if (document.hidden || pausado) {
      dibujar();
      return;
    }
    ultimo = ultimoDibujo = ultimoRaf = performance.now();
    calentando = 800;
    raf = requestAnimationFrame(cuadro);
  }

  /* ---------- Entrada: el lienzo no recibe eventos (pointer-events: none) ---------- */
  function mover(e: PointerEvent) {
    if (e.pointerType !== "mouse" && !puntero.apretado) return;
    puntero.x = e.clientX;
    puntero.y = e.clientY;
    puntero.ultimoMov = reloj;
  }
  function bajar(e: PointerEvent) {
    if (!e.isPrimary) return;
    puntero.apretado = true;
    puntero.x = e.clientX;
    puntero.y = e.clientY;
    puntero.ultimoMov = reloj;
    if (!reducido && pulsos.length < 4) pulsos.push({ x: e.clientX, y: e.clientY, t0: reloj });
  }
  function soltar(e?: PointerEvent) {
    if (!e || e.isPrimary) puntero.apretado = false;
  }
  addEventListener("pointermove", mover, { passive: true });
  addEventListener("pointerdown", bajar, { passive: true });
  addEventListener("pointerup", soltar, { passive: true });
  addEventListener("pointercancel", soltar, { passive: true });
  const alPerderFoco = () => soltar();
  addEventListener("blur", alPerderFoco);

  const observador = new ResizeObserver(redimensionar);
  observador.observe(lienzo);
  const alCambiarVisibilidad = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      soltar();
    } else arrancar();
  };
  document.addEventListener("visibilitychange", alCambiarVisibilidad);
  const dejarDeOirMovimiento = alCambiarMovimiento((si) => {
    reducido = si;
    pulsos.length = 0;
    arrancar();
  });

  redimensionar();
  arrancar();

  return {
    stats,
    setIntensidad(v) {
      intensidadMeta = v;
      if (pausado) {
        intensidad = v;
        dibujar();
      }
    },
    setPausa(si) {
      pausado = si;
      arrancar();
    },
    get pausado() {
      return pausado;
    },
    /** Lleva el punto de luz a una posición. Lanza un pulso solo si no hubo
     *  uno hace nada (el pointerdown ya lo lanzó; con teclado no lo hay). */
    atraer(x, y) {
      puntero.x = x;
      puntero.y = y;
      puntero.ultimoMov = reloj;
      const reciente = pulsos.some((p) => reloj - p.t0 < 0.6);
      if (!reducido && !reciente && pulsos.length < 4) pulsos.push({ x, y, t0: reloj });
    },
    destruir() {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", mover);
      removeEventListener("pointerdown", bajar);
      removeEventListener("pointerup", soltar);
      removeEventListener("pointercancel", soltar);
      removeEventListener("blur", alPerderFoco);
      observador.disconnect();
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      dejarDeOirMovimiento();
    },
  };
}
