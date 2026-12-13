/** Los experimentos de la portada. `concepto` es la idea de ML que enseña cada uno. */
export interface Modulo {
  id: string;
  concepto: string;
  nombre: string;
  descripcion: string;
}

export const MODULOS: Modulo[] = [
  { id: "dibujo", concepto: "convolución", nombre: "Dibuja un número", descripcion: "El modelo adivina tu trazo." },
  { id: "camara", concepto: "clasificación", nombre: "¿Qué ve la cámara?", descripcion: "Enséñale objetos." },
  { id: "entrenar", concepto: "transferencia", nombre: "Entrena tu modelo", descripcion: "Cinco fotos por grupo." },
  { id: "temperatura", concepto: "muestreo", nombre: "Ajusta la temperatura", descripcion: "Cómo elige palabras." },
];
