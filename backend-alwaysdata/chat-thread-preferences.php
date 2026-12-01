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
function chatSetThreadMuted(PDO $db, array $data, string $owner): array {
    if (!chatThreadPreferencesReady($db)) throw new ChatThreadPreferenceError(503,'Actualiza el servicio de chats y ejecuta la migración 013 para guardar los avisos de grupos.');
    $thread=$data['thread_id']??null;
    if (!is_string($thread)||!preg_match('/^[A-Za-z0-9_-]{1,64}$/D',$thread)||!is_bool($data['muted']??null)) {
        throw new ChatThreadPreferenceError(422,'Selecciona un grupo y una opción de avisos válidos.');
    }
    $db->beginTransaction();
    try {
        $stmt=$db->prepare('SELECT id FROM users WHERE id=? FOR UPDATE');$stmt->execute([$owner]);
        $stmt=$db->prepare('SELECT kind FROM chat_threads WHERE id=? FOR UPDATE');$stmt->execute([$thread]);
        $kind=$stmt->fetchColumn();
        if (!$kind||!chatIsMember($db,$thread,$owner)) throw new ChatThreadPreferenceError(403,'No tienes acceso a este grupo.');
        if ($kind!=='group') throw new ChatThreadPreferenceError(422,'Esta opción corresponde a un chat de grupo.');
        $db->prepare('INSERT INTO chat_thread_preferences(thread_id,user_id,muted) VALUES(?,?,?) ON DUPLICATE KEY UPDATE muted=VALUES(muted)')
            ->execute([$thread,$owner,$data['muted']?1:0]);
        $db->commit();
        return ['success'=>true,'thread_id'=>$thread,'muted'=>$data['muted']];
    } catch (Throwable $error) { if ($db->inTransaction()) $db->rollBack(); throw $error; }
}
function chatHideThread(PDO $db, array $data, string $owner): array {
    if (!chatThreadPreferencesReady($db)) throw new ChatThreadPreferenceError(503,'Ejecuta la migración 013 para eliminar el chat de tu lista.');
    $thread=$data['thread_id']??null;
    if (!is_string($thread)||!preg_match('/^[A-Za-z0-9_-]{1,64}$/D',$thread)) throw new ChatThreadPreferenceError(422,'Grupo inválido.');
    $db->beginTransaction();
    try {
        $stmt=$db->prepare('SELECT id FROM users WHERE id=? FOR UPDATE');$stmt->execute([$owner]);
        $stmt=$db->prepare('SELECT kind FROM chat_threads WHERE id=? FOR UPDATE');$stmt->execute([$thread]);
        if ($stmt->fetchColumn()!=='group'||!chatIsMember($db,$thread,$owner)) throw new ChatThreadPreferenceError(403,'No tienes acceso a este grupo.');
        $visible=chatActionsReady($db)?' AND NOT EXISTS(SELECT 1 FROM chat_message_hidden h WHERE h.message_id=m.id AND h.user_id=?)':'';
        $stmt=$db->prepare('SELECT m.id FROM chat_thread_messages m WHERE m.thread_id=?'.$visible.' ORDER BY m.created_at DESC,m.id DESC LIMIT 1');
        $stmt->execute($visible?[$thread,$owner]:[$thread]);
        $last=$stmt->fetchColumn();
        $db->prepare('INSERT INTO chat_thread_preferences(thread_id,user_id,hidden,hidden_message_id) VALUES(?,?,1,?) ON DUPLICATE KEY UPDATE hidden=1,hidden_message_id=VALUES(hidden_message_id)')
            ->execute([$thread,$owner,$last===false?null:$last]);
        $db->commit();return ['success'=>true,'thread_id'=>$thread,'hidden'=>true];
    } catch (Throwable $error) { if ($db->inTransaction()) $db->rollBack(); throw $error; }
}
