<?php
require_once __DIR__.'/chat-thread-preferences.php';
class WebPushRequestError extends RuntimeException {
    public $status;
    public function __construct(int $status,string $message){parent::__construct($message);$this->status=$status;}
}
function chatWebPushReady(PDO $db):bool {
    if($db->getAttribute(PDO::ATTR_DRIVER_NAME)==='sqlite')return (bool)$db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='chat_web_push_subscriptions'")->fetchColumn();
    return (bool)$db->query("SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chat_web_push_subscriptions'")->fetchColumn();
}
function chatWebPushConfig():array {
    $file=getenv('WALKIET_WEB_PUSH_CONFIG') ?: dirname(__DIR__).'/private/web-push-config.php';
    $value=is_file($file)?require $file:[];
    if(!is_array($value)||!is_string($value['publicKey']??null)||!preg_match('/^[A-Za-z0-9_-]{87}$/D',$value['publicKey'])||!is_string($value['privateKey']??null)||!preg_match('/^[A-Za-z0-9_-]{43}$/D',$value['privateKey'])||!is_string($value['subject']??null)||!preg_match('#^(mailto:[^\s@]+@[^\s@]+|https://[^\s]+)$#D',$value['subject']))throw new WebPushRequestError(503,'Falta configurar las claves de los avisos web en Alwaysdata.');
    if(!is_file(__DIR__.'/vendor/autoload.php')||!extension_loaded('openssl')||!extension_loaded('mbstring')||!extension_loaded('curl'))throw new WebPushRequestError(503,'Instala las dependencias PHP de los avisos web.');
    return $value;
}
function chatWebPushEndpoint($endpoint):string {
    if(!is_string($endpoint)||strlen($endpoint)>2048)throw new WebPushRequestError(422,'Suscripción web inválida.');
    $url=parse_url($endpoint);$host=strtolower($url['host']??'');
    $known=in_array($host,['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'],true)||preg_match('/^[a-z0-9-]+\.notify\.windows\.com$/D',$host);
    if(!$known||($url['scheme']??'')!=='https'||isset($url['user'])||isset($url['pass'])||isset($url['fragment'])||isset($url['port'])&&$url['port']!==443||preg_match('/[\x00-\x20\x7f]/',$endpoint))throw new WebPushRequestError(422,'Este servicio de notificaciones del navegador no está admitido.');
    return $endpoint;
}
function chatWebPushKey($key,int $bytes):string {
    if(!is_string($key)||!preg_match('/^[A-Za-z0-9_-]+$/D',$key)||strlen($key)>100||strlen(base64_decode(strtr($key,'-_','+/'),true)?:'')!==$bytes)throw new WebPushRequestError(422,'Claves de suscripción inválidas.');
    return $key;
}
function handleChatWebPush(PDO $db,array $data,string $owner,string $token):array {
    if(!chatWebPushReady($db))throw new WebPushRequestError(503,'Ejecuta la migración 015 para activar los avisos web.');
    $action=$data['action']??'';
    if($action==='config'){$config=chatWebPushConfig();return ['success'=>true,'publicKey'=>$config['publicKey']];}
    $subscription=$data['subscription']??null;
    if(!is_array($subscription))throw new WebPushRequestError(422,'Suscripción web inválida.');
    $endpoint=chatWebPushEndpoint($subscription['endpoint']??null);$hash=hash('sha256',$endpoint);
    if($action==='unregister'){
        $db->prepare('DELETE FROM chat_web_push_subscriptions WHERE endpoint_hash=? AND user_id=? AND session_hash=?')->execute([$hash,$owner,hash('sha256',$token)]);
        return ['success'=>true];
    }
    if($action!=='register')throw new WebPushRequestError(422,'Acción no disponible.');
    chatWebPushConfig();
    $key=chatWebPushKey($subscription['keys']['p256dh']??null,65);$auth=chatWebPushKey($subscription['keys']['auth']??null,16);
    if(ord(base64_decode(strtr($key,'-_','+/'))[0])!==4)throw new WebPushRequestError(422,'Clave pública de suscripción inválida.');
    $server=$data['server']??null;$parsed=is_string($server)?parse_url($server):false;
    if(!is_string($server)||strlen($server)>512||!$parsed||!in_array($parsed['scheme']??'',['http','https'],true)||empty($parsed['host'])||isset($parsed['user'])||isset($parsed['pass'])||isset($parsed['query'])||isset($parsed['fragment']))throw new WebPushRequestError(422,'Servidor del aviso inválido.');
    $server=rtrim($server,'/');$session=hash('sha256',$token);
    $db->beginTransaction();
    try{
        $q=$db->prepare('SELECT token_hash FROM auth_sessions WHERE token_hash=? AND user_id=? AND expires_at>UTC_TIMESTAMP() FOR UPDATE');$q->execute([$session,$owner]);
        if(!$q->fetchColumn())throw new WebPushRequestError(401,'Tu sesión venció.');
        $q=$db->prepare('SELECT binding_id,session_hash FROM chat_web_push_subscriptions WHERE endpoint_hash=? FOR UPDATE');$q->execute([$hash]);$old=$q->fetch(PDO::FETCH_ASSOC);
        $db->prepare('DELETE FROM chat_web_push_subscriptions WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM auth_sessions session WHERE session.token_hash=chat_web_push_subscriptions.session_hash AND session.expires_at>UTC_TIMESTAMP())')->execute([$owner]);
        $q=$db->prepare('SELECT COUNT(*) FROM chat_web_push_subscriptions WHERE user_id=?');$q->execute([$owner]);
        if((!$old||!hash_equals($old['session_hash'],$session))&&(int)$q->fetchColumn()>=20)throw new WebPushRequestError(429,'Has alcanzado el límite de navegadores registrados. Cierra sesiones anteriores.');
        $binding=$old&&hash_equals($old['session_hash'],$session)?$old['binding_id']:bin2hex(random_bytes(16));
        $db->prepare('INSERT INTO chat_web_push_subscriptions(endpoint_hash,endpoint,p256dh,auth,binding_id,server_url,user_id,session_hash) VALUES(?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE endpoint=VALUES(endpoint),p256dh=VALUES(p256dh),auth=VALUES(auth),binding_id=VALUES(binding_id),server_url=VALUES(server_url),user_id=VALUES(user_id),session_hash=VALUES(session_hash),last_seen_at=UTC_TIMESTAMP()')->execute([$hash,$endpoint,$key,$auth,$binding,$server,$owner,$session]);
        $db->commit();return ['success'=>true,'bindingId'=>$binding];
    }catch(Throwable $error){if($db->inTransaction())$db->rollBack();throw $error;}
}
function chatWebPushRecipients(PDO $db,string $thread,string $sender):array {
    if(!chatWebPushReady($db))return [];
    $preferences=chatThreadPreferencesReady($db);
    $join=$preferences?' LEFT JOIN chat_thread_preferences preference ON preference.thread_id=m.thread_id AND preference.user_id=m.user_id':'';
    $unmuted=$preferences?' AND COALESCE(preference.muted,0)=0':'';
    require_once __DIR__.'/chat-channels.php';
    $access=chatChannelAccessSql($db,'m.thread_id','m.user_id');
    $query=$db->prepare('SELECT d.*,COALESCE(settings.channel_message_sounds,1) AS sounds FROM chat_web_push_subscriptions d JOIN chat_thread_members m ON m.user_id=d.user_id JOIN auth_sessions session ON session.token_hash=d.session_hash AND session.user_id=d.user_id LEFT JOIN user_settings settings ON settings.user_id=d.user_id '.$join.' WHERE m.thread_id=? AND m.user_id<>? AND session.expires_at>UTC_TIMESTAMP() AND COALESCE(settings.push_notifications,0)=1 AND '.$access.$unmuted);
    $query->execute([$thread,$sender]);return $query->fetchAll(PDO::FETCH_ASSOC);
}
function walkietSendWebChatPush(PDO $db,string $thread,string $sender,string $messageId,$push=null):void {
    if(!chatWebPushReady($db))return;
    $recipients=chatWebPushRecipients($db,$thread,$sender);if(!$recipients)return;
    $config=chatWebPushConfig();require_once __DIR__.'/vendor/autoload.php';
    $push=$push ?: new \Minishlink\WebPush\WebPush(['VAPID'=>$config],['TTL'=>300,'urgency'=>'high'],5,['allow_redirects'=>false]);
    $push->setReuseVAPIDHeaders(true);
    foreach($recipients as$recipient){
        $data=['kind'=>'walkiet-open-chat','server'=>$recipient['server_url'],'userId'=>(string)$recipient['user_id'],'threadId'=>$thread,'messageId'=>$messageId,'bindingId'=>$recipient['binding_id'],'silent'=>!(bool)$recipient['sounds']];
        $subscription=\Minishlink\WebPush\Subscription::create(['endpoint'=>$recipient['endpoint'],'publicKey'=>$recipient['p256dh'],'authToken'=>$recipient['auth'],'contentEncoding'=>'aes128gcm']);
        $push->queueNotification($subscription,json_encode($data,JSON_UNESCAPED_UNICODE));
    }
    foreach($push->flush()as$report){
        if($report->isSubscriptionExpired())$db->prepare('DELETE FROM chat_web_push_subscriptions WHERE endpoint_hash=?')->execute([hash('sha256',$report->getEndpoint())]);
        elseif(!$report->isSuccess())error_log('[web-push] No se pudo entregar un aviso al proveedor.');
    }
}
