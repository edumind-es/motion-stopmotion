# Seguridad

## Avisar de un fallo

Si encuentras un fallo de seguridad o de privacidad, **no abras un issue público**.
Escribe a <contacto@edumind.es> con:

- qué has encontrado y cómo se reproduce;
- en qué dispositivo y navegador;
- qué crees que podría pasar si alguien lo aprovechase.

No envíes fotos, vídeos ni audios en los que aparezca alumnado.

Motion lo mantiene una sola persona en su tiempo libre. No hay plazos garantizados ni
recompensas, pero los avisos se leen, se responden y, si se confirman, se corrigen antes
que cualquier otra cosa. Si quieres, se te citará en el registro de cambios.

## Qué versión se mantiene

Solo la última publicada. Las versiones anteriores a la 4.0.0, que tenían inicio de sesión
y nube, no reciben correcciones.

## Qué protege Motion y cómo

Lo que hay que proteger son las fotos, la voz y los proyectos del alumnado. La defensa
principal es que **no salen del dispositivo**:

- No hay cuentas, ni servidor de aplicación, ni analítica. Los proyectos se guardan en el
  navegador (IndexedDB).
- La app no hace peticiones a otros dominios. La única excepción es la búsqueda de
  pictogramas en ARASAAC, que solo se hace cuando alguien la pide y envía el término
  buscado. Las pruebas en navegador comprueban que no hay ninguna otra.
- Tipografías, iconos y código se sirven desde el propio sitio.

Interesa especialmente saber de cualquier cosa que rompa lo anterior, y además:

- un archivo de proyecto o un vídeo preparado para hacer daño al abrirlo en la app;
- contenido de ARASAAC o de un archivo que acabe ejecutándose como código en la página;
- una dependencia comprometida que termine dentro de la app.

## Lo que queda fuera

- **Quien tiene el dispositivo en la mano ve lo que hay en él.** Motion no cifra ni pone
  contraseña a los proyectos. En tabletas compartidas, «Borrar todos los datos» (en «Más
  herramientas») deja el dispositivo limpio.
- La seguridad del servidor web donde cada cual publique su copia.
- La carpeta `server/`, que se conserva como referencia y que la aplicación no usa. No la
  pongas en marcha tal como está.

## Dependencias

Dentro de la app solo viajan `idb`, `jszip`, `pdf-lib`, `mp4-muxer`, `gifenc` y
`workbox-window`. El resto de paquetes son herramientas de compilación y de pruebas, o
pertenecen al andamiaje nativo que no se usa. `npm audit` se revisa a mano antes de
publicar cada versión.
