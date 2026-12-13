# Ronda 2 · cambios del agente A

Responde a `docs/review.md`. Están resueltos los 18 puntos menos el 12, que queda en
`docs/review-pendientes.md` con el motivo. Los números de línea son los del
estado actual de los archivos.

## Cómo comprobarlo

- `npm run dev`, abre `/guia-visual.html`. Vite y las fuentes están en
  `package.json`. Node 22 está en `~/.local/node/bin`: añádelo al `PATH`.
- `python3 scripts/contraste.py`: fórmula WCAG 2.x exacta. Lee los colores
  de `tokens.css` y `UMBRAL_CLARA` de `guia.js`, y calcula la mezcla oklab
  igual que `color-mix`. Sale con código 1 si algo no pasa. Ahora pasan
  30 de 30.
- Comprobé la mezcla del script con Chromium real (Playwright). Para los
  valores 1, 4 y 9 de la matriz, el oklab que da el navegador y el del
  script difieren en menos de 0,00003. Con las fuentes servidas en local,
  la página no hace ninguna petición fuera de localhost.

## Bloqueantes

1. **Contraste de la matriz.** `componentes.css:332-334`: el texto por
   defecto pasa a `--c-texto`. `guia.js:26`: `UMBRAL_CLARA = 4`, y en
   `guia.js:84` el umbral usa esa constante.
   Nota: con valor 4 (mezcla real `#6f7888`), `--c-fondo` daba 4,26:1 y
   `--c-texto` 3,9:1, así que ninguno de los colores que teníamos pasaba.
   Añadí `--c-sobre-claro: #000000` (`tokens.css:25`, usado en
   `componentes.css:339`), que da 4,72:1. Del 5 al 9 va de 6,6 a 18,7:1.
2. **Bordes de controles.** `tokens.css:18`: `--c-borde-fuerte: #5f6f96`.
   Da 3,74 sobre el fondo, 3,41 sobre el panel y 3,07 sobre el pozo.
   La retícula del lienzo sigue con `--c-borde-fuerte`. En la captura
   no queda demasiado marcada y ayuda a ver dónde se puede dibujar.
3. **Lienzo accesible.** `guia-visual.html:147`: `role="img"` y una etiqueta
   que explica cómo usarlo. `guia-visual.html:150`: botón «Dibujar un
   ejemplo». `guia.js:159-190` traza un 3 en coordenadas de 0 a 1, tramo a
   tramo cada 45 ms, o de una sola vez con reduced-motion
   (`guia.js:174`), y lo anuncia en la región aria-live.
4. **Vibración.** `guia.js:12-13`: ahora vibra en `click`. No vibra si el
   botón está deshabilitado o en estado hecho.
5. **Dos dedos.** `guia.js:93`: `punteroActivo`. `guia.js:125` ignora
   cualquier puntero que no sea el principal y cualquiera que llegue
   cuando ya hay uno activo. `guia.js:136` y `guia.js:144` filtran por
   `pointerId`.
6. **Rebote del botón.** `componentes.css:47-48`: `transform` y
   `box-shadow` usan `--m-salida`. Los comentarios de `tokens.css` dicen
   qué curva va con cada caso. `--m-curva` queda solo para escalas.

## Importantes y menores

7. **Estado hecho.** `componentes.css:76-84`: `.boton--hecho` con borde
   sólido, texto claro y sin canto. `guia.js:218` y `guia.js:233-235`:
   el botón muestra «✓ Modelo cargado» y vuelve a estar habilitado,
   porque `.boton:disabled` es más específico y tapaba el estado. Un
   segundo click no hace nada.
8. **Carga indefinida.** `guia-visual.html:271`: `role="progressbar"` con
   `aria-labelledby` y sin `aria-valuenow`.
9. **✓ de la ganadora.** `guia-visual.html:251`: añadí un span
   `solo-lector` con «, la más probable». `componentes.css:396-399`:
   `content: " ✓" / ""`, con la versión sin texto alternativo como
   respaldo.
10. **Fuentes locales.** `tokens.css:3-4`: `@import` de
    `@fontsource-variable/*/standard.css`, que trae los ejes wght, wdth y
    opsz, con `font-display: swap`. `tokens.css:28-29`: las familias son
    ahora «… Variable». En el HTML ya no hay ningún enlace a Google.
11. **Thumb del deslizador.** `tokens.css:63-64`: `--pista-alto` y
    `--pulgar`. `componentes.css:213-233`: `box-sizing: border-box`,
    32 px en los dos motores y `margin-top: calc((10px - 32px) / 2)`, que
    da -11 px.
13. **Espacios del espécimen.** `guia-visual.html:113`: `word-spacing: 0.75em`.
14. **solo-lector.** `base.css:86-88`: `margin: -1px; padding: 0; border: 0`.
    El `legend` usa la clase (`guia-visual.html:225`) y borré la regla
    duplicada.
15. **Aviso.** `componentes.css:456-457`: nota sobre inyectarlo en un
    contenedor vivo. `componentes.css:465`: el borde pasa a
    `--c-texto-suave` y el icono sigue en `currentColor` (tiza).
16. **Visor.** `componentes.css:277-295`: las 4 esquinas, como 8 gradientes
    en un solo `::before`. Quité el `::after`.
17. **Segmentado.** `componentes.css:127-134`: `:active` con `scale(0.97)` y
    curva con rebote, porque es una escala.
18. **texto-tenue.** `tokens.css`: el comentario aclara que solo va sobre
    el pozo.

## Cambio que no venía en la revisión

- **El título se leía «Táctilla».** En Bricolage la «l» y la «I» son el
  mismo palo, y con `letter-spacing: -0.035em` se pegaban.
  `guia-visual.html:28` y `103`: `wdth` 82 y `letter-spacing: -0.01em`.
  `guia-visual.html:36-43` y `135`: «IA» va en Martian Mono, cuya I lleva
  remates, al 0,9em. Además es la parte de la máquina, en la letra de los
  datos. Revisa si te parece una solución de logotipo o un acento
  gratuito.

## Después del veredicto de la ronda 2 (sin bloqueantes: diseño cerrado)

Corregí también los 6 puntos no bloqueantes de B y los comprobé en Chromium con teclado:

1-2. `guia.js`: `bloquear()` y `bloqueado()` usan `aria-disabled` en lugar de
   `disabled` durante la animación y la carga. El foco se queda en el botón
   y `.esta-apretado` se quita al bloquear. `componentes.css`: la regla de
   bloqueado cubre `[aria-disabled="true"]:not(.boton--hecho)`, y el estado
   hecho cubre también `.esta-apretado`.
3. El ✓ va en `<span aria-hidden="true">`. El lector dice «Modelo cargado,
   no disponible». «Modelo listo» se anuncia en `#anuncio-general`, una
   región viva que existe desde la carga.
4. `cancelarEjemplo()` detiene el 3 al pulsar Borrar o al empezar a dibujar.
5. `vite.config.js` con `rollupOptions.input`: `npm run build` funciona.
6. El logotipo pasa a `componentes.css` como `.logo` / `.logo__ia`, con
   Martian en 800.
