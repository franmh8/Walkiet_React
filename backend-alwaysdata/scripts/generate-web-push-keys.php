<?php
// Ejecutar solo por SSH/CLI; nunca publicar claves privadas en el navegador.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once dirname(__DIR__).'/vendor/autoload.php';
$subject=$argv[1]??'';
if(!preg_match('#^(mailto:[^\s@]+@[^\s@]+|https://[^\s]+)$#D',$subject)){
    fwrite(STDERR,"Uso: php scripts/generate-web-push-keys.php mailto:correo-del-administrador\n");exit(1);
}
$directory=dirname(__DIR__,2).'/private';
if(!is_dir($directory)&&!mkdir($directory,0700,true))throw new RuntimeException('No se pudo crear el directorio privado.');
$path=$directory.'/web-push-config.php';
$handle=@fopen($path,'x');if(!$handle){fwrite(STDERR,"Ya existe la configuración privada; se conserva.\n");exit(1);}
try{
    chmod($path,0600);$keys=\Minishlink\WebPush\VAPID::createVapidKeys();$keys['subject']=$subject;
    if(fwrite($handle,"<?php\nreturn ".var_export($keys,true).";\n")===false)throw new RuntimeException('No se pudo escribir la configuración.');
    fclose($handle);echo "Claves VAPID creadas en el directorio privado. No compartas ese archivo.\n";
}catch(Throwable $error){fclose($handle);unlink($path);throw $error;}
