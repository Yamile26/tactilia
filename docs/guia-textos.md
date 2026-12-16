# Textos de las misiones guiadas

Para revisar. Todos los textos que dice la guía, por módulo y paso. Ninguno está marcado PENDIENTE.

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

Algunos pasos tienen una **variante**: otra instrucción, demostración o pistas según con qué se juega. Por ejemplo, con la cámara se pide el pellizco y con el dedo, tocar. Sin cámara, el primer paso resalta la alternativa («Probar sin cámara» o «Jugar con el dedo»).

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
| lienzo | tocar un punto de la imagen |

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

### Decisiones confirmadas
- «Fotos» simplifica «cuadros de la cámara» (cada ejemplo es una imagen del video).
- «Mano abierta» y «puño» son una sugerencia: se puede enseñar cualquier cosa. La intro usa el mismo ejemplo.

## Filtros en vivo (convolución)

Código: `src/experimentos/filtros/mision.ts`.

### Paso 1 · Elegir la imagen
- **Control resaltado:** botón «Activar cámara». Sin cámara: «Probar sin cámara».
- **Demostración:** tocar.
- **Se completa** al entrar al laboratorio, con la cámara o con la imagen de ejemplo.
- **Idea:** Cada puntito de una foto es un número para la computadora (píxel).
- **Instrucción:** Toca «Activar cámara» para empezar.
- **Pista 1:** Busca el botón azul que dice «Activar cámara».
- **Pista 2:** ¿Sin cámara? Toca «Probar sin cámara». Funciona igual.
- **Variante sin cámara (sin permiso o sin dispositivo; sin pistas):** Sin cámara, toca «Probar sin cámara». Funciona igual.

### Paso 2 · Probar un filtro listo
- **Control resaltado:** los botones de «Filtros listos».
- **Demostración:** tocar.
- **Se completa** al tocar cualquier filtro listo.
- **Idea:** Un filtro mezcla cada puntito con sus vecinos (convolución).
- **Instrucción:** Toca un filtro listo, por ejemplo «Bordes».
- **Pista 1:** Baja hasta «Filtros listos», debajo de la cuadrícula.
- **Pista 2:** Prueba «Desenfoque»: la imagen se suaviza.

### Paso 3 · Cambiar un número
- **Control resaltado:** la cuadrícula de 3×3 con sus botones − y +.
- **Demostración:** tocar.
- **Se completa** al cambiar cualquier número (con − y +, arrastrando o con el teclado).
- **Idea:** Los 9 números son la receta del filtro (kernel).
- **Instrucción:** Cambia un número de la cuadrícula con − o +.
- **Pista 1:** Toca un número para elegirlo. Después usa − o +.
- **Pista 2:** También puedes arrastrar el número hacia arriba o abajo.

### Paso 4 · Congelar la imagen
- **Control resaltado:** botón «Congelar imagen».
- **Demostración:** tocar.
- **Se completa** cuando la imagen está quieta. Con la imagen de ejemplo ya lo está: el paso se marca solo.
- **Idea:** Como pausar un video, para mirar un solo puntito.
- **Instrucción:** Toca «Congelar imagen».
- **Pista 1:** El botón está debajo de las dos imágenes.

### Paso 5 · Ver la cuenta de un píxel
- **Control resaltado:** la imagen «Original».
- **Demostración:** tocar un punto de la imagen.
- **Se completa** al elegir un píxel (tocando o con las flechas).
- **Idea:** Cada puntito nuevo suma sus 9 vecinos, multiplicados por la receta.
- **Instrucción:** Toca un punto de la imagen para ver su cuenta.
- **Pista 1:** Toca la imagen de la izquierda, la «Original».
- **Pista 2:** Con el teclado, usa las flechas sobre la imagen.

### Al terminar
¡Lo lograste! Ya sabes cómo ve una computadora. Ahora explora libre.

### Para revisar
- «Un número» por píxel es exacto aquí porque el módulo trabaja en blanco y negro (en color serían tres).
- La idea del paso 5 sigue al texto del laboratorio («multiplica sus 9 vecinos por esos números y suma»). Los 9 incluyen al propio píxel.

## Recta con la mano (regresión lineal)

Código: `src/experimentos/recta/mision.ts`.

### Paso 1 · Elegir cómo jugar
- **Control resaltado:** botón «Activar cámara». Sin cámara: «Jugar con el dedo».
- **Demostración:** tocar.
- **Se completa** al entrar al laboratorio, con la cámara o con el dedo.
- **Idea:** Una IA aprende de ejemplos, como tú al practicar.
- **Instrucción:** Toca «Activar cámara» o «Jugar con el dedo».
- **Pista 1:** Busca el botón azul que dice «Activar cámara».
- **Pista 2:** ¿Sin cámara? Toca «Jugar con el dedo». Es lo mismo.
- **Variante sin cámara (sin pistas):** Sin cámara, toca «Jugar con el dedo». Es lo mismo.

### Paso 2 · Poner 5 puntos
- **Control resaltado:** el gráfico.
- **Se completa** cuando hay 5 puntos o más (también con «Datos de ejemplo»).
- **Idea:** Cada punto es un dato, como horas de estudio y nota.
- **Con el dedo:**
  - **Demostración:** tocar un punto de la imagen.
  - **Instrucción:** Toca el gráfico para poner 5 puntos.
  - **Pista 1:** Toca en distintos lugares del gráfico.
  - **Pista 2:** ¿Sin ideas? Toca «Datos de ejemplo».
- **Con la cámara:**
  - **Demostración:** pellizco.
  - **Instrucción:** Junta pulgar e índice en el aire para poner 5 puntos.
  - **Pista 1:** Junta los dedos frente a la cámara, como una pinza.
  - **Pista 2:** También puedes tocar el gráfico con el dedo.

### Paso 3 · Pasar a mover la recta
- **Control resaltado:** el selector «Poner puntos / Mover recta».
- **Demostración:** tocar.
- **Se completa** al elegir «Mover recta» (o si ya se movió la recta con los controles).
- **Idea:** La recta es una regla para adivinar datos nuevos (modelo).
- **Instrucción:** Toca «Mover recta».
- **Pista 1:** Está junto a «Poner puntos».
- **Pista 2 (solo con la cámara):** Con la mano: cierra el puño un segundo.

### Paso 4 · Acercar la recta a los puntos
- **Control resaltado:** el gráfico.
- **Se completa** al mover la recta (con la mano, el dedo, los controles «La recta en números» o el teclado).
- **Idea:** Las rayitas punteadas muestran cuánto falla con cada punto (residuo).
- **Con el dedo:**
  - **Demostración:** arrastrar.
  - **Instrucción:** Arrastra la recta para acercarla a los puntos.
  - **Pista 1:** Mira el error: si baja, vas bien.
  - **Pista 2:** Con un segundo dedo, o con el rombo, la inclinas.
- **Con la cámara:**
  - **Demostración:** pellizco.
  - **Instrucción:** Pellizca cerca de la recta y mueve la mano.
  - **Pista 1:** Mira el error: si baja, vas bien.
  - **Pista 2:** Con la otra mano, la inclinas.

### Paso 5 · Comparar con la mejor
- **Control resaltado:** botón «Ajuste óptimo».
- **Demostración:** tocar.
- **Se completa** cuando «Ajuste óptimo» lleva la recta a la mejor.
- **Idea:** La mejor recta es la que menos se equivoca (mínimos cuadrados).
- **Instrucción:** Toca «Ajuste óptimo» para ver la mejor recta.
- **Pista 1:** Está junto a «Poner puntos» y «Mover recta».
- **Pista 2:** Fíjate cuánto baja el error al tocarlo.

### Al terminar
¡Lo lograste! Ahora intenta llegar al mínimo por tu cuenta.

(Invita a la meta del módulo: dejar la recta, uno mismo, cerca del mínimo.)

### Para revisar
- «Horas de estudio y nota» es un ejemplo mío, no sale del módulo. Se puede cambiar por otro (por ejemplo, edad y estatura).
- «Modelo» no aparece en el módulo. Es el nombre técnico correcto de la recta que se usa para predecir.

## Bajar la montaña (descenso de gradiente)

Código: `src/experimentos/descenso/mision.ts`.

### Paso 1 · Elegir cómo jugar
- **Control resaltado:** botón «Activar cámara». Sin cámara: «Jugar con el dedo».
- **Demostración:** tocar.
- **Se completa** al entrar al laboratorio, con la cámara o con el dedo.
- **Idea:** Una IA aprende equivocándose cada vez menos, paso a paso.
- **Instrucción:** Toca «Activar cámara» o «Jugar con el dedo».
- **Pista 1:** Busca el botón azul que dice «Activar cámara».
- **Pista 2:** ¿Sin cámara? Toca «Jugar con el dedo». Es lo mismo.
- **Variante sin cámara (sin pistas):** Sin cámara, toca «Jugar con el dedo». Es lo mismo.

### Paso 2 · Mover la bolita
- **Control resaltado:** el mapa.
- **Se completa** al mover la bolita (al soltar el arrastre, o con las flechas).
- **Idea:** El mapa es el error: lo oscuro es poco error, lo claro mucho.
- **Con el dedo:**
  - **Demostración:** arrastrar.
  - **Instrucción:** Arrastra la bolita hacia la zona más oscura.
  - **Pista 1:** Toca el mapa: la bolita te sigue.
  - **Pista 2:** Mira el número del error: más bajo es mejor.
- **Con la cámara:**
  - **Demostración:** pellizco.
  - **Instrucción:** Pellizca y mueve la mano para llevar la bolita.
  - **Pista 1:** Junta los dedos frente a la cámara, como una pinza.
  - **Pista 2:** También puedes tocar el mapa con el dedo.

### Paso 3 · Soltarla
- **Control resaltado:** botón «Soltar».
- **Se completa** al soltar la bolita (botón, palma abierta o Enter sobre el mapa).
- **Idea:** Sola, baja como el agua: siempre cuesta abajo (descenso de gradiente).
- **Con el dedo:**
  - **Demostración:** tocar.
  - **Instrucción:** Toca «Soltar» y mira cómo baja sola.
  - **Pista 1:** Busca el botón «Soltar», junto a «Reiniciar».
  - **Pista 2:** Con el teclado: Enter sobre el mapa.
- **Con la cámara:**
  - **Demostración:** abrir la mano (palma).
  - **Instrucción:** Abre la mano para soltar la bolita.
  - **Pista 1:** Abre bien los cinco dedos frente a la cámara.
  - **Pista 2:** También puedes tocar «Soltar».

### Paso 4 · Cambiar la tasa
- **Control resaltado:** el control «Tasa», con sus botones − y +.
- **Demostración:** deslizar.
- **Se completa** al cambiar la tasa (control, botones o dos manos; con las manos, cuando se quedan quietas).
- **Idea:** La tasa es el largo de cada paso (tasa de aprendizaje).
- **Instrucción:** Mueve el control «Tasa» a otro valor.
- **Pista 1:** Busca el panel «Tasa de aprendizaje».
- **Pista 2:** También sirven los botones − y +.

### Paso 5 · Soltarla con la nueva tasa
- **Control resaltado:** botón «Soltar».
- **Demostración:** ninguna (ya se vio en el paso 3).
- **Se completa** al soltar la bolita con una tasa distinta de la vez anterior. «Seguir» tras una pausa no cuenta: no es una salida nueva.
- **Idea:** Pasos muy largos se pasan del fondo y rebotan.
- **Instrucción:** Suelta la bolita otra vez, con la nueva tasa.
- **Pista 1:** Toca «Reiniciar» y después «Soltar».
- **Pista 2:** Prueba una tasa muy alta: ¿se sale del mapa?

### Al terminar
¡Lo lograste! Así aprende una IA: paso a paso, cuesta abajo.

### Para revisar
- El paso 2 no lleva nombre técnico: el módulo lo llama «Mapa del error» y no usa otro término.
