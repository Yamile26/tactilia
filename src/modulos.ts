/** Los experimentos de la portada. `concepto` es la idea de ML que enseña cada uno. */
export interface Modulo {
  id: string;
  concepto: string;
  nombre: string;
  descripcion: string;
  /** false: se muestra como «Próximamente», sin enlace */
  disponible: boolean;
}

export const MODULOS: Modulo[] = [
  {
    id: "filtros",
    concepto: "convolución",
    nombre: "Filtros en vivo",
    descripcion: "Cambia los números y mira cómo cambia tu cámara.",
    disponible: true,
  },
  {
    id: "camara",
    concepto: "clasificación",
    nombre: "¿Qué ve la cámara?",
    descripcion: "Aprende a reconocer lo que tú le enseñes.",
    disponible: true,
  },
  {
    id: "recta",
    concepto: "regresión",
    nombre: "Recta con la mano",
    descripcion: "Mueve una recta con la mano y baja el error.",
    disponible: true,
  },
  {
    id: "descenso",
    concepto: "descenso de gradiente",
    nombre: "Bajar la montaña",
    descripcion: "Suelta una bolita y mira cómo baja sola el error.",
    disponible: true,
  },
  { id: "entrenar", concepto: "transferencia", nombre: "Entrena tu modelo", descripcion: "Cinco fotos por grupo.", disponible: false },
  { id: "dibujo", concepto: "red neuronal", nombre: "Dibuja un número", descripcion: "El modelo adivina tu trazo.", disponible: false },
  { id: "temperatura", concepto: "muestreo", nombre: "Ajusta la temperatura", descripcion: "Cómo elige palabras.", disponible: false },
];
