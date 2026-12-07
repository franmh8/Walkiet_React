# Administradores e invitaciones de C5i Walkiet

En el registro se elige **Usuario** o **Administrador**. Usuario es la opción
inicial. Administrador requiere una invitación privada vinculada al correo y
verificar ese mismo correo con el código habitual. Elegir la opción, modificar
el perfil o enviar una bandera `is_admin` no concede permisos.

| Cuenta | Unirse por PIN/QR y salir | Crear canales | Eliminar canales |
| --- | --- | --- | --- |
| Usuario | Sí | No | No |
| Administrador | Sí | Sí | Sí |

La lista conserva los canales a los que pertenece cada cuenta. Un administrador
puede unirse a un canal existente para gestionarlo y eliminarlo aunque lo haya
creado otra persona. La eliminación borra el canal para sus participantes;
quitar un chat de la lista personal es una operación distinta.

## 1. Actualizar la base de datos

En phpMyAdmin de Alwaysdata, seleccionar la base de Walkiet e importar o ejecutar
`migrations/016_channel_administrators.sql`. La tabla `users` debe usar InnoDB,
como en las migraciones anteriores. La migración hereda el tipo y la collation
del ID de usuario, se puede repetir y conserva los datos.

Crea `account_administrators` y `account_admin_invitations`. No asigna permisos
a nadie automáticamente: las cuentas existentes, incluidos los antiguos
creadores de canales, serán usuarios normales hasta que se autoricen.
El campo `users.role` sigue describiendo el puesto de trabajo.

## 2. Subir los PHP

Desde el repositorio actualizado, subir estos archivos a `/home/walkiet/www/`:

- `channel-administration.php` (primero, es el helper compartido).
- `channels-handler.php`.
- `registration-handler.php`.
- `account-handler.php`.

Subir también `scripts/channel-admin.php` a
`/home/walkiet/www/scripts/channel-admin.php`. Conservar `conexion.php`, los
datos privados, las claves y los demás PHP ya instalados. El script de
administración solo funciona por CLI/SSH y devuelve 404 por HTTP.

No requiere cambiar Composer ni generar otras claves de correo o notificaciones.

## 3. Generar la primera invitación

Puede hacerse sin una cuenta administradora previa: el propietario del
alojamiento tiene acceso autorizado por SSH. En la Terminal del equipo:

```sh
ssh walkiet@ssh-walkiet.alwaysdata.net
cd /home/walkiet/www
php scripts/channel-admin.php invite "correo-del-invitado@dominio.com"
```

Usar el correo real de la persona autorizada. El comando muestra un código
privado de 64 caracteres: compartirlo únicamente con esa persona. Caduca en
**72 horas**, solo sirve para ese correo y se consume una vez, al terminar el
registro. La base guarda su hash SHA-256; no permite recuperar el código original.
Crear una invitación nueva para el mismo correo anula las anteriores pendientes.

La persona abre **Registrarse → Administrador**, pega la invitación y completa
sus datos con el mismo correo. Luego introduce el código de seis dígitos que
recibe por email. La cuenta y el permiso se crean en una sola transacción. Tras
iniciar sesión verá **Unirse** y **Crear**; los usuarios normales solo **Unirse**.

## 4. Administrar permisos e invitaciones

Todos estos comandos se ejecutan por SSH dentro de `/home/walkiet/www`:

```sh
# Ver administradores actuales, sin mostrar códigos de invitación.
php scripts/channel-admin.php list

# Cancelar las invitaciones sin usar de un correo.
php scripts/channel-admin.php cancel "correo@dominio.com"

# Autorizar una cuenta que ya existe.
php scripts/channel-admin.php grant "correo@dominio.com"

# Retirar permisos a una cuenta existente.
php scripts/channel-admin.php revoke "correo@dominio.com"
```

`grant` y `revoke` también aceptan teléfono, Radio o ID exacto. Si el dato es
ambiguo, el comando no modifica cuentas. No se ejecutan desde la consola del
navegador ni se comparten las credenciales SSH con los usuarios de la app.

Cancelar una invitación pendiente no retira un permiso ya concedido: usar
`revoke` para eso. La revocación afecta las siguientes operaciones de servidor
sin cerrar sesión y se refleja en los controles de la app al sincronizar.

## 5. Publicar la app

Después de actualizar SQL y PHP, desde la Terminal local:

```sh
git pull --ff-only origin main
npm ci
npm run build -- --base=/
scp -r dist/. walkiet@ssh-walkiet.alwaysdata.net:/home/walkiet/www/
```

Abrir `https://walkiet.alwaysdata.net/` y recargar con `⌘⇧R` o `Ctrl+Shift+R`.
Si se sigue publicando bajo `/app/`, compilar con `--base=/app/` y subir el
contenido de `dist/` a `/home/walkiet/www/app/`.
En Android/iOS instalados, generar e instalar una compilación actualizada.

Un frontend nuevo sobre PHP anterior oculta las opciones administrativas al no
recibir un permiso explícito; el registro de administradores indica que falta
actualizar el servidor. Publicar también el backend es necesario para impedir
que clientes antiguos creen canales. Sin la migración, los usuarios pueden
consultar y unirse, pero crear/eliminar queda bloqueado.

## Comprobación

1. Registrar un Usuario y comprobar que puede unirse por PIN/QR y salir, pero no
   aparecen Crear ni Eliminar.
2. Generar una invitación, registrar un Administrador y verificar el correo.
   Comprobar que puede crear un canal y que el usuario normal puede unirse.
3. Probar una invitación con otro correo, vencida o cancelada: debe rechazarse.
4. Retirar el permiso de un administrador conectado: no debe poder crear ni
   eliminar y debe cerrarse un editor de creación abierto al sincronizar.

Las pruebas automatizadas usan `contacts_test_admin` y un proveedor de correo
local que no entrega mensajes externos: `tests/channel-admin-http.mjs`,
`tests/channel-admin-node.ts`, `tests/channel-admin-api.ts` y
`tests/channel-admin-ui.mjs`. La fixture es
`tests/fixtures/channel-admin-mysql.php`; la copia PHP privada se prepara con
`tests/fixtures/prepare-private-backend.php`. No usan la conexión de producción.
