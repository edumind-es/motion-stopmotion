# Créditos y material ajeno

Todo lo que Motion usa y no es obra de Luis Vilela Acuña, con su origen y licencia. Si
encuentras algo que falte, abre un issue.

## Pictogramas

Los cinco pictogramas del catálogo local (`public/pictos/arasaac/`) y los que se obtienen al
marcar «Buscar en ARASAAC online»:

> Autor pictogramas: Sergio Palao. Origen: ARASAAC (http://www.arasaac.org). Licencia:
> CC BY-NC-SA. Propiedad: Gobierno de Aragón (España)

| Fichero | Etiqueta en la app | ID ARASAAC |
|---|---|---|
| `feliz.png` | feliz | 9907 |
| `camara.png` | cámara | 24925 |
| `comer.png` | comer | 6456 |
| `jugar.png` | jugar | 23392 |
| `escuela.png` | colegio | 32446 |

La licencia CC BY-NC-SA 4.0 obliga a mantener esta atribución también en los vídeos y
fichas que se exporten con pictogramas. La app la muestra en el pie; si reutilizas los
fotogramas fuera de la app, añádela tú.

## Tipografías

| Tipografía | Autor | Origen | Licencia |
|---|---|---|---|
| Fraunces (variable) | The Fraunces Project Authors | https://github.com/undercasetype/Fraunces | SIL Open Font License 1.1 — [`public/fonts/edumind/OFL.txt`](public/fonts/edumind/OFL.txt) |
| Space Grotesk (variable) | The Space Grotesk Project Authors | https://github.com/floriankarsten/space-grotesk | SIL Open Font License 1.1 — [`public/fonts/edumind/OFL.txt`](public/fonts/edumind/OFL.txt) |
| Archivo (variable) | The Archivo Project Authors | https://github.com/Omnibus-Type/Archivo | SIL Open Font License 1.1 — [`public/fonts/edumind/OFL.txt`](public/fonts/edumind/OFL.txt) |
| JetBrains Mono (variable) | The JetBrains Mono Project Authors | https://github.com/JetBrains/JetBrainsMono | SIL Open Font License 1.1 — [`public/fonts/edumind/OFL.txt`](public/fonts/edumind/OFL.txt) |

Fraunces y Space Grotesk son las de la aplicación y la guía del alumnado; Archivo y
JetBrains Mono, las de la guía docente. Se sirven desde el propio sitio; no se pide nada a
Google Fonts.

## Iconos e ilustraciones

`public/icons/*` (icono de la PWA) es obra propia de
Luis Vilela Acuña, igual que los iconos de trazo de la interfaz (`src/icons.ts`). Los emojis de los pictogramas sin imagen los dibuja la tipografía del sistema. La
marca EDUmind® se puede compartir gratis con la app sin modificar: ver [TRADEMARKS.md](TRADEMARKS.md).

## Librerías principales

| Librería | Para qué | Licencia |
|---|---|---|
| Vite y vite-plugin-pwa | compilación y service worker | MIT |
| TypeScript | tipos | Apache-2.0 |
| idb | IndexedDB con promesas | ISC |
| gifenc | exportar la animación en GIF | MIT |
| jszip | exportar ZIP | MIT o GPL-3.0-or-later (dual) |
| mp4-muxer | exportar el vídeo en MP4 | MIT |
| pdf-lib | exportar PDF y plantillas A4 | MIT |
| workbox-window | actualización de la PWA | MIT |
| Capacitor (core, camera, android, ios) | empaquetado móvil, no usado en la web | MIT |
| Express, cors, better-sqlite3, jose (servidor) | API de proyectos de las versiones anteriores a la 4.0.0; la app ya no la usa | MIT |
| dotenv (servidor) | leer `.env` | BSD-2-Clause |
| Vitest, happy-dom y fake-indexeddb | pruebas | MIT (fake-indexeddb: Apache-2.0) |

Las versiones exactas están en `package.json` y `server/package.json`.
