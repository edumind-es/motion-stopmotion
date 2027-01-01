# Privacidad y protección de datos — Motion

Este documento describe qué datos trata la aplicación. Está escrito para tres lectores: el docente que la usa, el responsable de protección de datos de un centro, y quien quiera auditar el código.

No es asesoramiento jurídico. Todo lo que se afirma aquí se puede comprobar en el código, que está bajo AGPL-3.0-or-later o EUPL-1.2.

## 1. El principio de diseño

**Todo ocurre en el dispositivo.** No hay cuentas, ni inicio de sesión, ni nube. La aplicación no tiene ningún servidor al que enviar fotos, voz ni proyectos: se puede grabar una animación entera, exportarla y usarla en clase sin conexión.

## 2. Qué datos se tratan

Las fotos, la narración, los proyectos y los ajustes viven en el almacenamiento del navegador del dispositivo donde se usa la app. En concreto:

| Dónde | Qué | Cuánto tiempo |
|---|---|---|
| IndexedDB `motion_v1_db` (`src/storage.ts`) | fotogramas (fotos de cámara o pictogramas), proyectos y narración grabada | hasta que se borra el proyecto, se pulsa «Borrar todos los datos» o se borran los datos del sitio en el navegador |
| localStorage | ajustes (`motion_defaults`), cámara elegida (`motion_camera`), objetivo de fotos (`motion_frame_target`), bienvenida vista (`motion_welcome_dismissed`), aviso de grabación leído (`motion_media_consent_v1`), último proyecto abierto (`motion_last_project`), cuenta atrás (`motion_countdown`), idioma (`motion_lang`) | igual |

**La cámara y el micrófono se usan en local.** La imagen y el sonido no se transmiten: se capturan fotogramas o se graba la narración, y se quedan en el dispositivo.

**Las descargas las controla quien usa la app.** El vídeo, el ZIP de fotos, las plantillas de juguetes ópticos y el archivo de proyecto se descargan al dispositivo. Ten en cuenta que el archivo de proyecto contiene todas las fotos y la narración: quien lo reciba puede verlas y oírla.

## 3. Analítica y cargas de terceros

**No hay analítica**: ni Matomo, ni Google Analytics, ni píxeles, ni contadores de ningún tipo. Las tipografías se sirven desde el propio sitio (`public/fonts/edumind`), no desde Google Fonts. Al abrir la app, el navegador solo habla con el dominio que la sirve.

La app se comunica con otro dominio en **un único caso, y solo si el usuario lo pide**:

| Dominio | Cuándo | Qué se envía |
|---|---|---|
| `api.arasaac.org`, `static.arasaac.org` | al marcar «Buscar en ARASAAC online» en el selector de pictogramas | el término buscado; la petición lleva, como toda petición HTTP, la IP y el user-agent |

## 4. Cómo borrar los datos

- **Una foto**: tócala en la tira y pulsa «Borrar»; mientras no se cierre la app se puede recuperar con «Deshacer».
- **Un proyecto**: «Vaciar este proyecto» (en «Más herramientas») borra las fotos y la narración del proyecto abierto. Desde «Mis proyectos» se borra cualquier otro, con su narración.
- **Todo**: «Borrar todos los datos» (en «Más herramientas») elimina todos los proyectos, sus fotos y narraciones, y los ajustes guardados en ese dispositivo.
- También se borra todo al eliminar los datos del sitio desde el navegador o al desinstalar la app.

El borrado es real: los datos se eliminan de la base de datos del navegador, no se marcan como ocultos.

## 5. Versiones anteriores: cuentas y nube

Hasta la versión 3.0.1 la aplicación permitía iniciar sesión (Authentik, por OIDC) y subir proyectos a un servidor. **A partir de la versión 4.0.0 esa función no existe**: la app no puede subir proyectos ni leer los que se subieron.

- El código de aquel servidor se conserva en [`server/`](server/) como referencia. Guardaba, por cada proyecto subido: un identificador opaco de la cuenta, el nombre del proyecto, su contenido, si era público y las fechas de creación y modificación. No guardaba nombre, apellidos, correo ni centro.
- Al abrir la versión actual en un navegador que usó una anterior, se eliminan los restos de la sesión que pudieran quedar en él.
- Si subiste algún proyecto a la instancia de EDUmind con una versión anterior y quieres que se borre, escribe a **contacto@edumind.es**.

## 6. Quién es responsable de qué

- **EDUmind no recibe datos de quien usa la app**: no hay nada que se le envíe. Lo que se graba queda bajo el control de quien usa el dispositivo.
- **En un centro educativo**, las fotos y grabaciones en las que aparece alumnado se rigen por las normas y autorizaciones del propio centro, igual que cualquier otra foto o vídeo que se haga en clase. La app lo recuerda antes de la primera grabación de voz o vídeo.

## 7. Si publicas tu propia copia

1. El resultado de `npm run build` es estático: sirve con cualquier servidor web. No hace falta base de datos ni variables de entorno.
2. Sírvelo por HTTPS: la cámara y el service worker no funcionan por HTTP salvo en `localhost`.
3. Si añades analítica o cualquier servicio externo, documéntalo aquí: esta app se distribuye sin ninguno.

## Contacto

EDUmind® — Luis Vilela Acuña · <contacto@edumind.es>

Si detectas un fallo que exponga datos personales, no abras un issue público: ver [SECURITY.md](SECURITY.md).
