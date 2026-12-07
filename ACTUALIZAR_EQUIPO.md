# Actualizar el equipo conservando los cambios locales

Si `git status --short` muestra modificaciones de `package.json`, de
`backend-infinityfree/config.php` y una carpeta `ios/` sin seguimiento, Git está
mostrando archivos locales. Los pasos siguientes conservan el trabajo de ese
estado antes de actualizar.

## 1. Respaldo y guardado de los dos archivos modificados

Ejecutar desde la raíz de `Walkiet_React`, en la misma terminal:

```sh
backup_walkiet=$(mktemp -d ../walkiet-respaldo.XXXXXX)
cp package.json "$backup_walkiet/package.json"
cp backend-infinityfree/config.php "$backup_walkiet/config-anterior.php"
if [ -f .env ]; then cp .env "$backup_walkiet/.env"; fi
git stash push -m "respaldo-config-antigua" -- backend-infinityfree/config.php
git stash push -m "respaldo-package-ios" -- package.json
```

Esto guarda por separado el cambio del backend retirado y el de dependencias.
La carpeta `ios/` permanece en el equipo y no se incluye en esos stashes.

## 2. Descargar main

```sh
git switch main
git pull --ff-only origin main
cp .env.example .env
git stash list -2
```

`.env` pasa a ser configuración local ignorada por Git. La copia anterior queda
en el respaldo; la nueva usa la URL de Alwaysdata y deja vacías las credenciales
del servidor Node opcional. Si necesitas ajustes adicionales, recupera solo los
valores correspondientes al entorno actual. Las carpetas nativas generadas
`ios/` y `android/` se ignoran y sus archivos permanecen en el equipo.

## 3. Recuperar únicamente el cambio de package.json

Si la primera entrada de `git stash list -2` corresponde a
**respaldo-package-ios**, aplicar esa entrada:

```sh
git stash apply 'stash@{0}'
```

El stash de la configuración del backend retirado se conserva como respaldo y no
se reaplica. Si Git muestra un conflicto en `package.json`, resolverlo antes de
instalar dependencias; el respaldo y los stashes siguen disponibles.

Después de aplicar los cambios sin conflictos:

```sh
npm install
npx expo start --dev-client --clear
```

`npm install` coordina el archivo de bloqueo con las dependencias locales
recuperadas. Si no se recuperaron cambios de dependencias, se puede usar `npm ci`.

## 4. Backend activo

La carpeta activa es `backend-alwaysdata/`. Sus alias `config.php` y
`api/status.php` reutilizan la conexión y el diagnóstico principales. Si se
utilizan estos alias en el servidor, publicar sus versiones actualizadas
conservando el `conexion.php` de la instalación.

Para el PR #22, publicar también `backend-alwaysdata/chat-push-dispatch.php`
según las dependencias de las guías. El PR #22 no agrega SQL nuevo. La limpieza
del repositorio tampoco exige ejecutar nuevamente el esquema inicial.

## 5. Nombre e iconos de C5i Walkiet

El nombre visible es **C5i Walkiet** en web, Android e iOS. Los iconos se generan
desde `assets/c5i-logo.png`, conservando el logo institucional. El identificador
de las apps sigue siendo `com.c5i.hidalgo.walkiet`.

Después de descargar los cambios e instalar las dependencias, si ya existen las
carpetas nativas en el equipo, ejecutar:

```sh
npm run branding:sync
```

Este comando actualiza los iconos, `CFBundleDisplayName` de iOS y `app_name` de
Android. Conserva el proyecto de Xcode, la firma, los identificadores y las
capacidades. No necesita `expo prebuild --clean`.

Para instalar el cambio en el iPhone conectado:

```sh
npx expo run:ios --device
```

Para instalarlo en un Android conectado:

```sh
npx expo run:android --device
```

Si todavía no existe un proyecto nativo, Expo toma el nombre y los iconos de
`app.base.json` al crearlo. El cambio de icono y nombre requiere una nueva
compilación e instalación; reiniciar Metro o una actualización JavaScript no
cambia los recursos del lanzador.

Para web, `npm run build` genera `dist/` con el título y los iconos actualizados.
Publicar esa carpeta en el alojamiento web correspondiente. El favicon y el
icono para agregar a Inicio están incluidos en `public/assets/`.

Si se reemplaza el logo original, regenerar los recursos con
`npm run branding:assets` antes de sincronizar y compilar.

<a id="6-opciones-de-los-chats-de-grupo"></a>
## 6. Opciones de chats individuales y grupos

En Chats, deslizar cualquier conversación hacia la izquierda descubre dos
botones laterales: **Silenciar / Activar** y **Eliminar**. Deslizar hacia la
derecha cierra el panel; solo una fila queda abierta. Mantener presionado o
hacer clic derecho también abre las opciones del chat.

- **Silenciar / Activar avisos**: cambia los avisos y sonidos de ese chat
  solo para la cuenta actual. Conserva mensajes y no leídos; no cambia el PTT.
- **Eliminar chat**: pide confirmación y lo quita solo de esa lista. Conserva
  la conversación y el historial para los demás; vuelve a aparecer al llegar
  un mensaje nuevo. En grupos se conserva también la membresía.

Ambos ajustes se guardan en MySQL por cuenta y se comparten con sus dispositivos.
Para habilitarlos en Alwaysdata:

1. Actualizar el código local desde `main`.
2. Ejecutar `backend-alwaysdata/migrations/013_chat_thread_preferences.sql` en
   la base de datos de la instalación, después de las migraciones anteriores.
   Se puede repetir: conserva las preferencias existentes y no borra mensajes.
3. Subir primero `backend-alwaysdata/chat-thread-preferences.php` y después
   `backend-alwaysdata/chat-push-dispatch.php` y `backend-alwaysdata/chat-sync.php`
   al mismo directorio del backend. Conservar el `conexion.php` del servidor.
4. Recargar la app de desarrollo. Para una APK/IPA distribuida, generar e
   instalar su nueva versión. En web, publicar la compilación actualizada.
   Si el iPhone usa la compilación independiente de Metro, reinstalar con
   `npx expo run:ios --device --configuration Release` desde la raíz del proyecto.

Si la migración 013 ya está instalada, no hace falta otra migración para admitir
chats individuales. Sí hay que publicar las versiones actuales de
`chat-thread-preferences.php` y `chat-sync.php`; el servidor anuncia esa
compatibilidad y conserva los ajustes de grupos que ya estaban guardados.

Sin los PHP y la migración, las opciones explican que el servicio necesita
actualizarse; la app no anuncia cambios guardados ni oculta chats solo en memoria.

## 7. Perfil y edición de datos

La pantalla Perfil muestra foto, nombre y Radio. La flecha junto al nombre abre
el editor de foto, nombre, teléfono y correo. Ajustes y las acciones de cuenta
siguen disponibles en la pantalla principal.

- El nombre se guarda al terminar de escribir o salir del campo. La foto se
  guarda al seleccionarla o quitarla. No aparece una confirmación de éxito.
  Si falla el nombre, se conserva el texto y se ofrece Reintentar.
- Correo: escribir la nueva dirección y pulsar Continuar envía el código al
  **nuevo correo**, sin el cuadro previo de confirmación ni contraseña actual.
- Teléfono: el código se envía al **correo registrado en la cuenta**. No se
  envía SMS. Se admiten los 10 dígitos del registro y se conserva el Radio.
- Los datos de acceso no cambian hasta validar el código de seis dígitos.
  Caduca en tres minutos, permite cinco intentos y queda ligado a la sesión.

Para publicar esta versión en una instalación con correo ya configurado:

1. Ejecutar `backend-alwaysdata/migrations/014_profile_phone_change.sql`, después
   de la 006. Se puede repetir y conserva datos y cambios pendientes.
2. Subir `security-handler.php` y `security-mail-template.php` de
   `backend-alwaysdata/` al backend de Alwaysdata. Conservar `conexion.php` y
   la configuración privada de correo; no se necesitan otras credenciales.
3. Actualizar y recompilar la app instalada y publicar la web actualizada.
   Para iPhone independiente: `npx expo run:ios --device --configuration Release`.

Si aún no está configurado el envío, seguir
[Correo y recuperación](backend-alwaysdata/CORREO_SEGURIDAD_DESPLIEGUE.md).

## 8. Notificaciones de mensajes en web

Los mensajes admiten Web Push incluso con la pestaña cerrada. Requiere publicar
la web actualizada, aplicar la migración **015_chat_web_push.sql**, instalar las
dependencias PHP y generar las claves VAPID privadas del servidor. Después,
activar **Perfil → Ajustes → Avisos del navegador** y aceptar el permiso.

Seguir [Avisos web: despliegue y prueba](backend-alwaysdata/AVISOS_WEB_DESPLIEGUE.md).
No basta con ejecutar `git pull`: la web, los PHP y la configuración del servidor
deben estar actualizados. Los avisos de Android/iOS conservan su implementación.

## 9. Carga del historial de mensajes

El historial muestra primero el texto y los datos de los últimos 100 mensajes,
sin esperar fotos, audios o documentos. Descarga los adjuntos visibles de dos
en dos y reutiliza los que ya tiene en memoria durante la sesión. En web, el
sondeo de mensajes recibidos también evita transferir los archivos; los móviles
conservan su recepción para el guardado automático de fotos.

Durante la primera consulta aparece **Cargando mensajes…**. Si falla, se puede
reintentar; el aviso **Sin mensajes** solo aparece después de una respuesta vacía.
Los archivos que fallen tienen su propio reintento y conservan los permisos de
la conversación y las eliminaciones privadas o para todos.

Para aplicar esta mejora en Alwaysdata:

1. Actualizar el repositorio con `git pull --ff-only origin main`.
2. Subir **chat-sync.php** y **chat-receipts.php** de `backend-alwaysdata/` a
   **/home/walkiet/www/**. Conservar `conexion.php` y los datos privados.
3. Ejecutar `npm run build -- --base=/app/` y subir el **contenido** de `dist/`
   a **/home/walkiet/www/app/**. Recargar la web con `⌘⇧R` o `Ctrl+Shift+R`.
   Android/iOS reciben el cambio al actualizar su compilación.

No requiere migraciones SQL, claves nuevas ni ejecutar Composer de nuevo.
Con un PHP anterior, la app sigue admitiendo los archivos inline pero esa
instalación no obtiene la reducción del tamaño inicial.

Prueba local: preparar primero las fixtures de cuenta y preferencias; después,
`CONTACTS_TEST_SOCKET=... php tests/fixtures/chat-history-mysql.php` crea
`contacts_test_history` con 100 mensajes, una foto y 29 archivos de 256 KiB.
Servir una copia privada del backend local en `127.0.0.1:8118` mediante
`tests/fixtures/prepare-private-backend.php`, con su DSN de pruebas. Ejecutar
`HISTORY_TEST_BACKEND=http://127.0.0.1:8118 CONTACTS_TEST_SOCKET=... node --import tsx tests/chat-history-http.ts`;
para la interfaz, `tests/chat-history-ui.mjs` usa la misma URL, Playwright y la
web compilada en `ACCOUNT_UI_URL`. Estas pruebas no contactan proveedores de push.

## 10. Formulario de acceso centrado y teclado

El formulario queda centrado horizontal y verticalmente cuando cabe en la
pantalla. Si falta espacio, se puede desplazar sin recortar los primeros campos.
Al abrir el teclado se mantiene visible el campo seleccionado; al cerrarlo,
vuelve al centro y conserva lo escrito.

- Web: utiliza la altura y el desplazamiento de `visualViewport`, con respaldo
  en `innerHeight` y `resize` cuando el navegador no ofrece esa API.
- Android: utiliza el modo `resize` ya configurado en `app.config.ts`, sin
  descontar dos veces la altura del teclado. Revisa las medidas del campo
  enfocado también al cambiar el tamaño de la ventana, aunque no llegue un
  evento del teclado.
- iOS conserva el ajuste mediante `padding` y el desplazamiento del formulario.

Para publicar la web: actualizar `main`, ejecutar
`npm run build -- --base=/app/`, subir el contenido de `dist/` a
`/home/walkiet/www/app/` y recargar con `⌘⇧R` o `Ctrl+Shift+R`.
En una APK instalada, compilar e instalar la versión nueva; en desarrollo con
Metro, recargar la app. No requiere actualizar PHP, SQL ni Composer.

Validación: `tests/login-layout-web.mjs` comprueba la página compilada en
`ACCOUNT_UI_URL` (por defecto `http://127.0.0.1:3002`) con Playwright.
`tests/login-layout-native.mjs` comprueba las ramas iOS/Android con eventos y
medidas nativas simulados, incluido `resize` sin `keyboardDidShow`. Estas pruebas
no sustituyen una comprobación con el teclado de un teléfono físico.

## 11. Administradores e invitaciones

Solo los administradores pueden crear y eliminar canales. Todos pueden unirse
por PIN/QR, sintonizar y salir. El permiso se verifica en PHP/Node con la sesión
autenticada y se sincroniza en web, Android e iOS.

El registro incluye **Usuario / Administrador**. Administrador exige una
invitación privada vinculada al correo, de un solo uso y con vigencia de 72
horas, además de verificar ese correo. La primera invitación se genera por SSH;
no es necesario tener un administrador previo.

Aplicar `016_channel_administrators.sql`, actualizar los PHP y el script de
administración, y publicar la web/compilación móvil. Las cuentas existentes no
reciben permisos automáticamente. Seguir los comandos y pasos de
[Administradores de canales](backend-alwaysdata/ADMINISTRADORES_CANALES_DESPLIEGUE.md).
