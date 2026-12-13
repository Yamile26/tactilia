# Pendientes de la revisión

Lo que la revisión señaló y no corregimos en la guía visual.

## Punto 12: el lienzo se emborrona al cambiar de tamaño

`src/guia.js`, `ajustarLienzo()`: cada resize reescala el bitmap anterior, así
que al girar el teléfono varias veces el trazo queda borroso.

**Por qué no se corrige ahora:** en la guía basta con que se vea bien. La
solución correcta es guardar los trazos como puntos normalizados (0 a 1) y
redibujarlos a cada tamaño, y eso es parte de la pantalla real de dibujo,
que todavía no está aprobada. Hacerlo dos veces no compensa.

**Cuándo:** al construir la pantalla «Dibuja un número». Nota para esa
pantalla: guarda los trazos como arrays de puntos normalizados, que además
sirven para deshacer.
