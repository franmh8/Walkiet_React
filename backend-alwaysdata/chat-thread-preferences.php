<?php
class ChatThreadPreferenceError extends RuntimeException {
    public $status;
    public function __construct($status, $message) { parent::__construct($message); $this->status=$status; }
}
function chatThreadPreferencesReady(PDO $db): bool {
    if ($db->getAttribute(PDO::ATTR_DRIVER_NAME)==='sqlite') {
        return (bool)$db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='chat_thread_preferences'")->fetchColumn();
    }
    return (bool)$db->query("SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chat_thread_preferences'")->fetchColumn();
}
function chatMutedThreadIds(PDO $db, string $owner): array {
    if(!chatThreadPreferencesReady($db))return [];
    $access=chatChannelAccessSql($db,'mine.thread_id','mine.user_id');
    $stmt=$db->prepare("SELECT preference.thread_id FROM chat_thread_preferences preference
        JOIN chat_thread_members mine ON mine.thread_id=preference.thread_id AND mine.user_id=preference.user_id
        WHERE preference.user_id=? AND preference.muted=1 AND $access");
    $stmt->execute([$owner]);return array_map('strval',$stmt->fetchAll(PDO::FETCH_COLUMN));
}
function chatSetThreadMuted(PDO $db, array $data, string $owner): array {
    if (!chatThreadPreferencesReady($db)) throw new ChatThreadPreferenceError(503,'Actualiza el servicio de chats y ejecuta la migración 013 para guardar los avisos de chats.');
    $thread=$data['thread_id']??null;
    if (!is_string($thread)||!preg_match('/^[A-Za-z0-9_-]{1,64}$/D',$thread)||!is_bool($data['muted']??null)) {
        throw new ChatThreadPreferenceError(422,'Selecciona un chat y una opción de avisos válidos.');
    }
    $db->beginTransaction();
    try {
        $stmt=$db->prepare('SELECT id FROM users WHERE id=? FOR UPDATE');$stmt->execute([$owner]);
        $stmt=$db->prepare('SELECT kind FROM chat_threads WHERE id=? FOR UPDATE');$stmt->execute([$thread]);
        $kind=$stmt->fetchColumn();
        if (!$kind||!chatIsMember($db,$thread,$owner)) throw new ChatThreadPreferenceError(403,'No tienes acceso a este chat.');
        if (!in_array($kind,['direct','group'],true)) throw new ChatThreadPreferenceError(422,'Conversación inválida.');
        $db->prepare('INSERT INTO chat_thread_preferences(thread_id,user_id,muted) VALUES(?,?,?) ON DUPLICATE KEY UPDATE muted=VALUES(muted)')
            ->execute([$thread,$owner,$data['muted']?1:0]);
        $db->commit();
        return ['success'=>true,'thread_id'=>$thread,'muted'=>$data['muted']];
    } catch (Throwable $error) { if ($db->inTransaction()) $db->rollBack(); throw $error; }
}
function chatHideThread(PDO $db, array $data, string $owner): array {
    if (!chatThreadPreferencesReady($db)) throw new ChatThreadPreferenceError(503,'Ejecuta la migración 013 para eliminar el chat de tu lista.');
    $thread=$data['thread_id']??null;
    if (!is_string($thread)||!preg_match('/^[A-Za-z0-9_-]{1,64}$/D',$thread)) throw new ChatThreadPreferenceError(422,'Chat inválido.');
    $db->beginTransaction();
    try {
        $stmt=$db->prepare('SELECT id FROM users WHERE id=? FOR UPDATE');$stmt->execute([$owner]);
        $stmt=$db->prepare('SELECT kind FROM chat_threads WHERE id=? FOR UPDATE');$stmt->execute([$thread]);
        if (!in_array($stmt->fetchColumn(),['direct','group'],true)||!chatIsMember($db,$thread,$owner)) throw new ChatThreadPreferenceError(403,'No tienes acceso a este chat.');
        $visible=chatActionsReady($db)?' AND NOT EXISTS(SELECT 1 FROM chat_message_hidden h WHERE h.message_id=m.id AND h.user_id=?)':'';
        $stmt=$db->prepare('SELECT m.id FROM chat_thread_messages m WHERE m.thread_id=?'.$visible.' ORDER BY m.created_at DESC,m.id DESC LIMIT 1');
        $stmt->execute($visible?[$thread,$owner]:[$thread]);
        $last=$stmt->fetchColumn();
        $db->prepare('INSERT INTO chat_thread_preferences(thread_id,user_id,hidden,hidden_message_id) VALUES(?,?,1,?) ON DUPLICATE KEY UPDATE hidden=1,hidden_message_id=VALUES(hidden_message_id)')
            ->execute([$thread,$owner,$last===false?null:$last]);
        $db->commit();return ['success'=>true,'thread_id'=>$thread,'hidden'=>true];
    } catch (Throwable $error) { if ($db->inTransaction()) $db->rollBack(); throw $error; }
}
