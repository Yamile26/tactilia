/* Imagen de ejemplo para usar el módulo sin cámara: formas con bordes
 * nítidos, un degradado y rayas finas, para que cada filtro se note. */
export function crearImagenEjemplo(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 240;
  const g = c.getContext("2d")!;
  const fondo = g.createLinearGradient(0, 0, 320, 240);
  fondo.addColorStop(0, "#1b2156");
  fondo.addColorStop(1, "#9da3da");
  g.fillStyle = fondo;
  g.fillRect(0, 0, 320, 240);
  // Rayas finas (el desenfoque las borra, los bordes las marcan)
  g.fillStyle = "#f1f2ff";
  for (let x = 16; x < 120; x += 8) g.fillRect(x, 24, 3, 84);
  // Círculo claro
  g.beginPath();
  g.arc(220, 80, 52, 0, Math.PI * 2);
  g.fillStyle = "#f1f2ff";
  g.fill();
  // Cuadrado oscuro girado
  g.save();
  g.translate(92, 176);
  g.rotate(Math.PI / 7);
  g.fillStyle = "#070b28";
  g.fillRect(-40, -40, 80, 80);
  g.restore();
  // Texto grande
  g.fillStyle = "#070b28";
  g.font = "700 64px 'JetBrains Mono', monospace";
  g.fillText("IA", 180, 212);
  return c;
}
