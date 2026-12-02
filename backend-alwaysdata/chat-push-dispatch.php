<?php
/** Envío simple de push una vez confirmado el mensaje en MySQL.
 * Nota: para producción es recomendable añadir cola persistente, reintentos y comprobación de recibos Expo.
 */
require_once __DIR__.'/chat-thread-preferences.php';
function walkietChatPushMessages(PDO $pdo, string $threadId, string $senderId): array {
  $preferences=chatThreadPreferencesReady($pdo);
  $preferenceJoin=$preferences?' LEFT JOIN chat_thread_preferences preference ON preference.thread_id=m.thread_id AND preference.user_id=m.user_id':'';
  $unmuted=$preferences?' AND COALESCE(preference.muted,0)=0':'';
  $stmt = $pdo->prepare('SELECT DISTINCT d.expo_token,d.user_id,COALESCE(s.channel_message_sounds,1) AS sounds FROM chat_push_devices d
    INNER JOIN chat_thread_members m ON m.user_id=d.user_id
    LEFT JOIN user_settings s ON s.user_id=d.user_id
    '.$preferenceJoin.' WHERE m.thread_id=? AND m.user_id<>? AND d.enabled=1'.$unmuted);
  $stmt->execute([$threadId, $senderId]);
  $tokens = $stmt->fetchAll(PDO::FETCH_ASSOC);
  $messages = [];
  foreach ($tokens as $device) {
    $messages[] = [
      'to'=>$device['expo_token'],
      'title'=>'Walkiet C5i',
      'body'=>'Tienes un mensaje nuevo', // No exponer contenidos de chats en pantalla bloqueada.
      'sound'=>(bool)$device['sounds'] ? 'default' : null,
      'priority'=>'high',
      'channelId'=>(bool)$device['sounds'] ? 'messages' : 'messages-silent',
      'data'=>['kind'=>'chat','threadId'=>$threadId,'recipientUserId'=>(string)$device['user_id']],
    ];
  }
  return $messages;
}

function walkietSendChatPush(PDO $pdo, string $threadId, string $senderId, string $messageId = ''): void {
  // Web Push es independiente de Expo y se filtra por sesión y preferencias.
  if (is_file(__DIR__.'/chat-web-push-handler.php')) {
    require_once __DIR__.'/chat-web-push-handler.php';
    try { walkietSendWebChatPush($pdo,$threadId,$senderId,$messageId); }
    catch (Throwable $error) { error_log('[web-push] No se pudo procesar el aviso.'); }
  }
  if (!function_exists('curl_init')) {
    error_log('[chat-push] La extensión cURL no está habilitada.');
    return;
  }
  $messages = walkietChatPushMessages($pdo, $threadId, $senderId);
  foreach (array_chunk($messages, 100) as $batch) {
    $handle = curl_init('https://exp.host/--/api/v2/push/send');
    $headers = ['Content-Type: application/json', 'Accept: application/json'];
    $accessToken = getenv('EXPO_PUSH_ACCESS_TOKEN');
    if (is_string($accessToken) && $accessToken !== '') $headers[]='Authorization: Bearer '.$accessToken;
    curl_setopt_array($handle, [
      CURLOPT_POST=>true,
      CURLOPT_POSTFIELDS=>json_encode($batch, JSON_UNESCAPED_UNICODE),
      CURLOPT_HTTPHEADER=>$headers,
      CURLOPT_RETURNTRANSFER=>true,
      CURLOPT_CONNECTTIMEOUT=>2,
      CURLOPT_TIMEOUT=>5,
    ]);
    $result = curl_exec($handle);
    $status = (int)curl_getinfo($handle, CURLINFO_HTTP_CODE);
    if ($result === false || $status < 200 || $status >= 300) {
      error_log('[chat-push] Falló la solicitud Expo HTTP '.$status.': '.curl_error($handle));
    } else {
      $response = json_decode($result, true);
      // El ticket aceptado no garantiza entrega: validar recibos en una fase posterior.
      if (!is_array($response) || isset($response['errors'])) error_log('[chat-push] Expo devolvió errores de ticket.');
    }
    curl_close($handle);
  }
}

function walkietRespondSavedWithPush(PDO $pdo, array $response, string $threadId, string $senderId): void {
  // Mantener ágil el envío normal: responder antes de solicitar push cuando PHP-FPM lo permite.
  http_response_code(201);
  header('Content-Type: application/json; charset=UTF-8');
  header('Cache-Control: no-store');
  echo json_encode($response, JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);
  if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
  try { walkietSendChatPush($pdo, $threadId, $senderId,(string)($response['id']??'')); }
  catch (Throwable $e) { error_log('[chat-push] '.$e->getMessage()); }
  exit;
}
