# Revisión · ronda 1 (guía visual, tokens, componentes)

Revisor: agente B. La dirección es buena: un solo acento reservado para lo
que se toca, escala de texto que no baja de 16 px y controles de 44/56 px.
Abajo, lo que hay que cambiar, por prioridad. Los contrastes los calculé
con la fórmula WCAG 2.x.

## Bloqueantes (accesibilidad y bugs)

1. **`src/estilos/componentes.css:323` y `src/guia.js:79-80`: números de la matriz ilegibles en valores 2 a 4.**
   Las celdas con valor 1 a 4 llevan `--c-texto-suave` sobre una mezcla cada
   vez más clara, y el contraste baja así: v=2 → 3,6:1, v=3 → 2,6:1, v=4 → 1,9:1
   (con la mezcla en oklab es todavía peor, porque los tonos medios salen más
   claros). Con v=5 y texto `--c-fondo` queda en 6,4:1 y está bien.
   Qué cambiar: el color del texto por defecto (v 1 a 3) pasa a ser
   `var(--c-texto)`, que da 6,9 y 4,9:1, y el umbral de `es-clara` baja a
   `valor >= 4` en `guia.js:80`. Comprueba v=3 y v=4 una vez renderizado en
   oklab.

2. **`src/estilos/tokens.css:13` `--c-borde-fuerte: #46557a`: contraste no textual de 2,3:1.**
   Es lo único que dibuja el contorno del botón secundario, del segmentado y
   de la pista del deslizador. WCAG 1.4.11 pide 3:1.
   Qué cambiar: `#5f6f96` da 3,4:1 sobre superficie y 3,1:1 sobre pozo. Revisa
   que la retícula del lienzo (`componentes.css:245`) no quede demasiado
   marcada. Si pasa, usa allí `--c-borde`.

3. **`guia-visual.html:138`: con teclado no se puede dibujar y el lector no anuncia el lienzo.**
   Un `<canvas>` con `aria-label` y sin rol no se anuncia.
   Qué cambiar: añade `role="img"` y un botón secundario "Dibujar un ejemplo"
   junto a "Borrar" (`guia-visual.html:140-145`) que pinte un 3 de muestra,
   para que quien usa teclado o lector también pueda ver cómo se llena la
   matriz.

4. **`src/guia.js:11-13`: vibra al empezar a hacer scroll.**
   `pointerdown` se dispara en cuanto el dedo toca un botón, también cuando
   la persona solo quiere desplazar la página. En móvil, al pasar por encima
   de los botones al hacer scroll, el teléfono vibra.
   Qué cambiar: vibra en `click`, que solo llega si de verdad se pulsó. El
   hundido visual de `:active` ya da la respuesta inmediata.

5. **`src/guia.js:119-135`: el multitáctil traza líneas fantasma.**
   Un segundo dedo lanza otro `pointerdown`, reescribe `ultimo` y el
   `pointermove` del primero dibuja una recta entre los dos dedos.
   Qué cambiar: guarda `let punteroActivo = null`. En `pointerdown`, ignóralo
   si ya hay uno activo. En `pointermove` y en `terminar`, filtra por
   `e.pointerId === punteroActivo`.

6. **`src/estilos/componentes.css:45-55` + `tokens.css:61`: el rebote de `--m-curva` en la pulsación hace que el canto asome por arriba.**
   Con `y2 = 1.4`, `translateY` se pasa del canto y el `box-shadow` llega a un
   offset negativo durante un instante, así que la sombra coral oscura se ve
   encima del botón.
   Qué cambiar: usa `--m-salida` para `transform` y `box-shadow` en `.boton`.
   Deja `--m-curva` solo para escalas (thumb, `.da-pulso`), donde el rebote
   no deja ver nada raro.

## Importantes

7. **`src/guia.js:177-192` + `componentes.css:74-81`: "Modelo cargado" usa el estilo de "deshabilitado".**
   El borde punteado ya significa "todavía no puedes", como en "Entrenar
   (añade 5 fotos)" en `guia-visual.html:206`. Usarlo para "hecho" mezcla dos
   significados.
   Qué cambiar: crea un estado `.boton--hecho`, por ejemplo con borde sólido
   `--c-borde-fuerte`, texto `--c-texto`, un icono ✓ y sin canto, o quita el
   botón cuando el modelo está listo.

8. **`guia-visual.html:256-258`: la carga indefinida no tiene semántica.**
   Qué cambiar: pon `role="progressbar"` y `aria-label="Preparando la cámara"`
   en `.carga__pista`, sin `aria-valuenow`, que es como se marca un progreso
   indeterminado.

9. **`guia-visual.html:238`, `componentes.css:385-387`: el "✓" de la ganadora se oye mal.**
   Un `content` en `::after` puede leerse como "marca de verificación" o no
   leerse. Qué cambiar: añade dentro del `li` ganador un
   `<span class="solo-lector">, la más probable</span>`. El ✓ visual se puede
   quedar con `content: " ✓" / ""` para que no se lea dos veces.

10. **`guia-visual.html:8-10`: fuentes servidas desde Google.**
    En el visor dice "Las imágenes no salen de tu teléfono"
    (`guia-visual.html:276`), pero cada visita manda la IP a Google, y la app
    sin red se queda sin tipografía. Qué cambiar: aloja los `woff2` en
    `src/fuentes/` con `@font-face` en `tokens.css`, solo con los ejes que se
    usan (Bricolage opsz/wdth/wght y Martian Mono wght), y `font-display: swap`.

11. **`src/estilos/componentes.css:202-219`: el thumb del deslizador puede quedar distinto en Chrome y en Firefox.**
    En webkit son 32 px con `margin-top: -12px`. En Firefox son 20 px más
    6+6 de borde, que solo suman 32 px si es content-box. El centrado
    correcto sobre una pista de 10 px es `-11px`.
    Qué cambiar: pon `box-sizing: border-box; width: 32px; height: 32px` en
    los dos pseudoelementos y `margin-top: calc((10px - 32px) / 2)`. Mejor
    aún, crea un token `--pista-alto: 10px`.

12. **`src/guia.js:50`: el lienzo se emborrona en cada resize.**
    Cada cambio de tamaño reescala el bitmap anterior, así que girar el
    teléfono varias veces deja el trazo borroso. Es aceptable para la guía,
    pero en la pantalla real conviene guardar los trazos como puntos
    normalizados (0 a 1) y redibujarlos.

## Menores

13. `guia-visual.html:180`: los espacios dobles en `0,82  0,11  0,04  0,03` se colapsan en uno. Usa `word-spacing: 0.75em` en `.especimen__mono` o separa cada valor en un `<span>`.
14. `componentes.css:103-109` repite `.solo-lector` de `base.css:152-158`. Mejor poner `class="solo-lector"` en el `legend`. Además, a `.solo-lector` le faltan `margin: -1px; padding: 0; border: 0;`.
15. `guia-visual.html:260`: `role="status"` en un aviso que ya está en la página al cargar no se anuncia. En la guía está bien, pero deja una nota en el componente: en la app hay que inyectarlo en un contenedor vivo que ya exista. Además, el borde blanco de 2 px de `.aviso` (`componentes.css:449`) se parece al anillo de foco (`base.css:148`). Prueba con `--c-texto-suave` y deja el icono en `--c-texto`.
16. `componentes.css:263-287`: el visor solo tiene 2 de las 4 esquinas de encuadre. Si es intencional, está bien, pero un visor de cámara se lee mejor con las 4 (puedes hacerlo con un `background` de 4 gradientes en lugar de `::before/::after`).
17. `componentes.css:111-123`: las opciones del segmentado no reaccionan al apretarlas, y con `tap-highlight` transparente (`base.css:81`) no queda ninguna señal. Añade `:active { transform: scale(0.97) }` para que sean coherentes con la regla "todo lo coral se siente".
18. `tokens.css:16`: el comentario dice 4,9:1 "sobre pozo", y está bien (4,95), pero sobre el fondo de las celdas con v≥1 ya no se usa. Conviene aclararlo para que nadie lo use como texto sobre superficie más clara.

## Lo que está bien y hay que mantener

- La regla del acento está bien documentada en `componentes.css:1-4` y se cumple.
- La matriz lee el canal alfa y no el color, así que el trazo coral no ensucia los datos.
- `prefers-reduced-motion` se respeta en los tokens, en las rayas de carga y en la vibración.
- El anillo de foco blanco con offset se ve bien sobre el coral.
