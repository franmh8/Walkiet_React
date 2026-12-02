# Avisos de mensajes en la web

Web Push permite recibir un aviso con la pestaña de Walkiet cerrada. No depende
de Metro ni de mantener abierta otra pestaña. El navegador y el sistema deben
permitir notificaciones y tener conexión; cerrar por completo el navegador o
suspender el equipo puede retrasarlas. En Safari de iPhone/iPad se requiere la
web añadida a Inicio y una versión compatible con Web Push.

Los avisos muestran «Tienes un mensaje nuevo», sin el contenido de los chats.
Tocarlos abre la conversación. Se respetan el silencio de cada chat y grupo,
la preferencia de sonidos y la sesión registrada. El registro caduca con la
sesión: al volver a iniciar sesión se renueva. No se guarda la contraseña ni
el token de acceso dentro del service worker.

## Publicar en Alwaysdata

Requisitos: HTTPS, PHP **8.1 o posterior**, extensiones **curl, openssl y mbstring**,
Composer 2 y las migraciones anteriores de la instalación. GMP es recomendable
para acelerar las operaciones criptográficas. No necesita Firebase propio,
cuenta de Google ni una API key de otro servicio.

1. Ejecutar `migrations/015_chat_web_push.sql` en la base de la instalación.
   Es repetible y conserva datos. Las sesiones de `auth_sessions` deben usar
   InnoDB, como en la migración 002.
2. Subir al directorio PHP del backend:
   - `chat-web-push.php` y `chat-web-push-handler.php`.
   - La versión actual de `chat-push-dispatch.php` y `chat-thread-preferences.php`.
   - `composer.json`, `composer.lock` y `scripts/generate-web-push-keys.php`.
   Conservar `conexion.php` y las configuraciones privadas existentes.
3. Desde la terminal SSH, dentro del directorio PHP, instalar las dependencias:

   ```sh
   composer install --no-dev --prefer-dist --optimize-autoloader
   ```

   Si Composer se ejecuta en otro equipo, subir también la carpeta `vendor/`
   resultante. Debe ser compatible con el PHP del servidor; no omitir los
   requisitos de extensiones en producción. Se incluye el archivo lock para
   instalar las mismas versiones verificadas.

4. Crear las claves una sola vez. Sustituir el correo por el del administrador:

   ```sh
   php scripts/generate-web-push-keys.php mailto:correo-del-administrador@dominio.com
   ```

   El script guarda `../private/web-push-config.php` con permisos 0600 y nunca
   imprime la clave privada. Se niega a sobrescribir una configuración existente.
   La carpeta privada debe quedar fuera del directorio publicado por HTTP.
   Si la instalación usa otra ruta, definir `WALKIET_WEB_PUSH_CONFIG` con la ruta
   absoluta del archivo privado. No subir este archivo al repositorio.

   Conservar y respaldar estas claves: sustituirlas requiere renovar las
   suscripciones de los navegadores.

5. Publicar la compilación web actualizada, **incluido**
   `walkiet-notifications-sw.js` y `assets/favicon.png` de `dist/`, en el mismo
   origen de la página. `npm run build` los incluye. El worker no intercepta
   las peticiones del chat ni crea una caché de credenciales o mensajes.
6. Recargar Walkiet e ir a **Perfil → Ajustes → Avisos del navegador**.
   Activar el interruptor y aceptar el permiso del navegador. La app confirma
   el registro antes de guardar que los avisos están activos.

La web puede servirse con Vite o Express usando la URL del backend PHP de
Alwaysdata en sus ajustes. El registro web llama a ese backend; no requiere
otro servidor Node para despachar avisos. Los avisos de radio continúan ligados a la actividad
de la página; Web Push de esta actualización corresponde a **mensajes de chat**.

## Prueba de la instalación

Con dos cuentas de prueba:

1. Activar avisos en el navegador receptor y enviarle un mensaje desde otra cuenta.
2. Minimizar Walkiet y comprobar un aviso; abrirlo debe llevar al chat correcto.
3. Cerrar la pestaña y enviar otro mensaje. Comprobar que el aviso abre Walkiet.
4. Silenciar ese chat, enviar otro mensaje y comprobar que no aparezca el aviso.
5. Repetir con un grupo y con dos pestañas de la misma cuenta. Solo debe aparecer
   un aviso por mensaje. Recibir en segundo plano no debe marcarlo como leído.
6. Cerrar sesión en el navegador receptor y comprobar que ya no reciba avisos
   de esa sesión.

Si el navegador bloquea el permiso, habilitarlo en los permisos del sitio y
volver a activar el interruptor. No se puede forzar el permiso desde la app.
Si la activación muestra una migración o configuración pendiente, completar
los pasos anteriores: la app conserva desactivado el ajuste ante un fallo.

## Mantenimiento y límites

- Las claves VAPID son diferentes de las claves de radio y correo.
- Las suscripciones se asocian a la sesión autenticada. No se acepta un usuario
  enviado por el cliente. Se admiten hasta 20 registros por cuenta y se descartan
  los de sesiones vencidas al registrar uno nuevo.
- El servidor filtra destinatarios, pertenencia, preferencias y chats silenciados
  antes de contactar al proveedor del navegador. Un HTTP 404/410 elimina el
  registro vencido. Los errores no impiden guardar el mensaje del chat.
- Los avisos tienen un TTL de cinco minutos. La entrega depende del proveedor
  y no equivale a una confirmación de lectura. Esta versión realiza un intento
  de envío; no incorpora una cola de reintentos de Web Push.
- El worker verifica la vinculación activa y comparte un registro de IDs con
  las pestañas para evitar duplicados. No muestra avisos pendientes de una
  sesión cerrada o sustituida por otra cuenta.
- La primera consulta al entrar carga el historial sin notificarlo de nuevo.
  La recepción de la página continúa en segundo plano solo con avisos activados.

## Validación local

`tests/web-push-http.mjs` y `tests/web-push-dispatch.php` usan una base de pruebas
aislada y un transporte HTTP simulado: validan registro, permisos, destinos,
sesiones, destinatarios, cifrado AES128GCM, firma VAPID y baja de suscripciones.
`tests/web-message-notifications-ui.mjs` prueba la app compilada, un worker e
IndexedDB reales con Chromium; simula el proveedor de PushManager y la entrega
mediante CDP, sin enviar avisos a servicios externos. La entrega real se verifica
con las cuentas de prueba después de configurar esta instalación.
