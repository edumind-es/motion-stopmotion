# Pruebas en navegador

`app.mjs` recorre la aplicación entera en un Chromium real, con la cámara y el
micrófono simulados del propio navegador: hace fotos, las ve, borra y deshace,
usa cada herramienta, graba un clip y una narración, saca el vídeo, el archivo
de proyecto y la plantilla de un juguete óptico, cambia de proyecto y borra los
datos. Comprueba también que ninguna petición sale a otro dominio, que no
aparecen diálogos del navegador ni errores de consola, y unos mínimos de
accesibilidad (nombres, etiquetas, tamaño de los botones).

`video.mjs` saca el vídeo (con y sin narración) y el GIF y los abre con
`ffprobe` para comprobar que son lo que dicen ser: H.264 en MP4, una imagen por
foto, la duración exacta y la narración dentro. Comprueba también que la
narración suena al ver la animación y que el vídeo se puede cancelar.

`pwa.mjs` comprueba que la app arranca en galego si el navegador está en
galego, que hay un solo manifiesto y que **sin conexión** se abre, conserva las
fotos y deja seguir trabajando. Va contra el paquete compilado, que es donde
existe el service worker.

`a11y.mjs` pasa [axe-core](https://github.com/dequelabs/axe-core) (WCAG 2.2 AA
y buenas prácticas) por cada pantalla y ventana, y en móvil.

Complementan a las pruebas unitarias (`npm test`), que no ven la pantalla.

## Cómo se lanzan

Todas de una vez, contra el paquete compilado (lo que se publica):

```bash
npm run test:e2e
```

Hace falta Chromium (`npx playwright-core install chromium`, una sola vez) y
`ffprobe`, que viene con ffmpeg. `playwright-core` y `axe-core` son
dependencias de desarrollo del proyecto: no van dentro de la app.

Una sola batería, contra el servidor de desarrollo o el de vista previa:

```bash
npm run dev -- --port 5199 --strictPort &
node scripts/e2e/app.mjs http://127.0.0.1:5199/ /tmp/motion-e2e
```

Cada una termina con `TODO OK (N comprobaciones)` y código de salida 0, o con
la lista de fallos y código 1. `pwa.mjs` solo tiene sentido contra el paquete
compilado, que es donde existe el service worker.

El CI de GitHub (`.github/workflows/ci.yml`) las pasa en cada PR, después de
las pruebas unitarias.

Con un Chromium sin códecs propietarios, como el de las pruebas, la narración
entra en el MP4 como Opus; en Chrome entra como AAC.
