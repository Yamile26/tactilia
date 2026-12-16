# Textos de las misiones guiadas

Para revisar. Todos los textos que dice la guía, por módulo y paso.

**Reglas:**
- Español muy sencillo (nivel de secundaria) y sin jerga.
- Primero la idea, con un ejemplo cotidiano. El nombre técnico va después y entre paréntesis.
- Frases de 12 palabras como mucho.

`tests/unit/misiones.test.ts` comprueba que cada texto del código esté aquí, escrito igual, y que ninguna frase pase de 12 palabras. Si cambias un texto aquí, cámbialo también en el archivo de la misión (se indica en cada módulo), o la prueba avisará.

**PENDIENTE** marca lo que necesita revisión técnica antes de publicarse.

## Cómo se ve cada paso

La barra va fija al pie de la pantalla y muestra:
1. El orbe de TáctilIA.
2. «Paso N de M» y las marcas de los pasos (✓ en los hechos).
3. **La idea:** una frase corta, en gris.
4. **La instrucción:** en negrita.
5. **La pista:** solo si pasan unos 8 segundos sin hacer nada. Hay dos como mucho por paso.

Si el paso no se puede hacer ahora (por ejemplo, sin cámara o mientras carga), la instrucción se cambia por un **texto de espera**, y ese paso no da pistas.

## Textos comunes (todos los módulos)

| Dónde | Texto |
|---|---|
| Nombre de la barra (lector de pantalla) | Guía paso a paso |
| Cabecera | Paso N de M |
| Marcas de los pasos (lector) | Paso N: hecho / ahora / pendiente |
| Etiqueta de la pista | Pista |
| Botón | Explorar por mi cuenta |
| Botón | Saltar guía |
| Botón (tras «Explorar por mi cuenta») | Seguir la guía |
| Botón (al terminar) | Cerrar |
| En las instrucciones reabiertas con «?» o «Ver instrucciones» | Ver la guía otra vez |
| Demostración (lector, con animación) | Ver otra vez cómo se hace: *gesto* |
| Demostración (lector, movimiento reducido) | Dibujo: *gesto* |

**Nombres de los gestos** (los usa la demostración para el lector de pantalla):

| Gesto | Texto |
|---|---|
| tocar | tocar el botón |
| mantener | mantener pulsado el botón |
| deslizar | deslizar el control |
| arrastrar | arrastrar con el dedo |
| pellizco | juntar pulgar e índice (pellizco) |
| palma | abrir la mano para soltar |

**Qué hace cada botón:**
- **«Saltar guía»** cierra la guía. Vuelve con «Ver la guía otra vez».
- **«Explorar por mi cuenta»** la esconde y deja el botón «Seguir la guía». Mientras tanto, los pasos se siguen marcando solos.

## ¿Qué ve la cámara? (k-NN)

Código: `src/experimentos/camara/mision.ts`.

### Paso 1 · Encender la cámara
- **Control resaltado:** botón «Activar cámara».
- **Demostración:** tocar.
- **Se completa** cuando la cámara está encendida y se ve el laboratorio.
- **Idea:** Voy a aprender a reconocer cosas, como un niño mirando fotos.
- **Instrucción:** Toca «Activar cámara» para empezar.
- **Pista 1:** Busca el botón azul que dice «Activar cámara».
- **Pista 2:** Si el navegador pregunta, elige «Permitir».
- **Espera (mientras carga el modelo):** Estoy preparando todo. Espera unos segundos.
- **Espera (sin cámara o sin permiso):** Sin cámara no puedo aprender. Puedes saltar la guía.

### Paso 2 · Enseñar el grupo A
- **Control resaltado:** botón «Mantén pulsado para enseñar» de la clase A.
- **Demostración:** mantener pulsado.
- **Se completa** cuando la clase A tiene 5 ejemplos más que al empezar la guía (o está llena).
- **Idea:** Cada foto que guardas es un ejemplo para aprender (datos de entrenamiento).
- **Instrucción:** Muestra tu mano abierta y mantén pulsado el botón A.
- **Pista 1:** Deja el dedo apretado sobre el botón unos segundos.
- **Pista 2:** Mueve un poco la mano mientras aprietas. Así aprendo mejor.
- **Espera (cámara encendiéndose):** Espera a que se encienda la cámara.
- **Espera (sin cámara):** Sin cámara no puedo aprender. Puedes saltar la guía.

### Paso 3 · Enseñar el grupo B
- **Control resaltado:** botón «Mantén pulsado para enseñar» de la clase B.
- **Demostración:** mantener pulsado.
- **Se completa** cuando la clase B tiene 5 ejemplos más que al empezar la guía (o está llena).
- **Idea:** Ahora otro grupo distinto, para poder comparar (otra clase).
- **Instrucción:** Haz un puño y mantén pulsado el botón B.
- **Pista 1:** El botón B está debajo del grupo A.
- **Pista 2:** Cada grupo necesita al menos 5 fotos.
- **Espera:** las mismas del paso 2.

### Paso 4 · Cambiar cuántos votan
- **Control resaltado:** el control «k: cuántos vecinos votan», con sus botones − y +.
- **Demostración:** deslizar.
- **Se completa** cuando se cambia k (con el deslizador, los botones o el teclado).
- **Idea:** Ya adivino: las fotos más parecidas votan (vecinos más cercanos, k-NN).
- **Instrucción:** Mueve el control k para cambiar cuántas fotos votan.
- **Pista 1:** Busca «Quién votó» y arrastra el círculo del control.
- **Pista 2:** También puedes tocar los botones − y + junto al control.

### Al terminar
¡Lo lograste! Ya enseñaste a una IA. Ahora explora libre.

### Para revisar
- «Fotos» simplifica «cuadros de la cámara» (cada ejemplo es una imagen del video). Me parece correcto para este nivel.
- «Mano abierta» y «puño» son una sugerencia: se puede enseñar cualquier cosa. La intro usa el mismo ejemplo.

## Filtros en vivo (convolución)

Siguiente fase, después de que pruebes k-NN.

## Recta con la mano (regresión lineal)

Siguiente fase.

## Bajar la montaña (descenso de gradiente)

Siguiente fase.
