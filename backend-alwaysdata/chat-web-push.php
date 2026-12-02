<?php
require_once __DIR__.'/cors.php';
require_once __DIR__.'/conexion.php';
require_once __DIR__.'/auth-session.php';
require_once __DIR__.'/chat-web-push-handler.php';
header('Cache-Control: no-store');
try{
    if(($_SERVER['REQUEST_METHOD']??'')!=='POST')throw new WebPushRequestError(405,'Usa POST.');
    $token=contactsBearerToken($_SERVER);$owner=authenticateContactOwner($pdo,$token);
    if(!$owner)throw new WebPushRequestError(401,'Inicia sesión nuevamente.');
    $data=getJsonInput();if(!is_array($data))throw new WebPushRequestError(422,'Datos de suscripción inválidos.');
    echo json_encode(handleChatWebPush($pdo,$data,$owner,$token),JSON_UNESCAPED_UNICODE);
}catch(WebPushRequestError $error){http_response_code($error->status);echo json_encode(['success'=>false,'message'=>$error->getMessage()],JSON_UNESCAPED_UNICODE);}
catch(Throwable $error){error_log('[web-push] Falló la operación '.get_class($error));http_response_code(503);echo json_encode(['success'=>false,'message'=>'No se pudo guardar la suscripción web.']);}
