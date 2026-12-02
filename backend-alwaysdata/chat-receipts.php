<?php
require_once __DIR__.'/chat-actions.php';
// Las entregas son acuses del dispositivo, nunca una inferencia de presencia.
function chatMessageRows(PDO $db, $where, array $args, $limit = 100, $descending = true, $summary = false, array $knownMedia = [], $viewer = null, $deferMedia = false) {
    $direction = $descending ? 'DESC' : 'ASC';
    $prefix=[];$joins='';$joinArgs=[];
    $fields=$summary ? 'm.id,m.sender_id,m.thread_id,m.created_at' : 'm.*';
    if (!$summary && ($knownMedia || $deferMedia)) {
        $known=$knownMedia?'m.id IN ('.implode(',',array_fill(0,count($knownMedia),'?')).')':'0';
        // El cliente conserva los archivos inmutables de estos mensajes.
        // No volver a transferir megabytes para actualizar solo las palomitas.
        $fields="m.id,m.thread_id,m.sender_id,m.content,m.media_type,m.file_name,m.created_at,
          CASE WHEN $known OR ".($deferMedia?'1':'0')." THEN NULL ELSE m.media_url END AS media_url,
          ($known AND m.media_url IS NOT NULL) AS media_unchanged";
        $prefix=array_merge($knownMedia,$knownMedia);
        if($deferMedia){$fields.=",(NOT ($known) AND m.media_url IS NOT NULL) AS media_pending";$prefix=array_merge($prefix,$knownMedia);}
    }
    if(!$summary && chatActionsReady($db)) {
        $fields.=',a.reply_to_id,a.edited_at,a.deleted_at,a.forwarded,q.id AS reply_message_id,q.sender_id AS quote_sender_id,
          qu.name AS quote_sender_name,q.content AS quote_text,q.media_type AS quote_media_type,qa.deleted_at AS quote_deleted,qh.message_id AS quote_hidden';
        $joins=' LEFT JOIN chat_message_annotations a ON a.message_id=m.id
          LEFT JOIN chat_thread_messages q ON q.id=a.reply_to_id AND q.thread_id=m.thread_id
          LEFT JOIN users qu ON qu.id=q.sender_id
          LEFT JOIN chat_message_annotations qa ON qa.message_id=q.id
          LEFT JOIN chat_message_hidden qh ON qh.message_id=q.id AND qh.user_id=?';
        $joinArgs=[$viewer];
    }
    $stmt = $db->prepare("SELECT $fields,u.name AS sender_name,u.callsign AS sender_callsign,
        (SELECT COUNT(*) FROM chat_thread_members cm WHERE cm.thread_id=m.thread_id AND cm.user_id<>m.sender_id) AS recipient_count,
        (SELECT COUNT(*) FROM chat_message_receipts r JOIN chat_thread_members cm ON cm.thread_id=m.thread_id AND cm.user_id=r.user_id
          WHERE r.message_id=m.id AND r.user_id<>m.sender_id) AS delivered_count,
        (SELECT COUNT(*) FROM chat_message_receipts r JOIN chat_thread_members cm ON cm.thread_id=m.thread_id AND cm.user_id=r.user_id
          LEFT JOIN account_read_privacy p ON p.user_id=r.user_id
          WHERE r.message_id=m.id AND r.user_id<>m.sender_id AND r.read_at IS NOT NULL AND COALESCE(p.read_receipts,1)=1) AS read_count,
        UNIX_TIMESTAMP(m.created_at) AS sent_epoch
        FROM chat_thread_messages m LEFT JOIN users u ON u.id=m.sender_id $joins
        WHERE $where ORDER BY m.created_at $direction,m.id $direction LIMIT $limit");
    $stmt->execute(array_merge($prefix,$joinArgs,$args));
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    return $descending ? array_reverse($rows) : $rows;
}
function chatMessageStatus(array $row, $owner) {
    if ((string)$row['sender_id']!==$owner) return null;
    $count=(int)$row['recipient_count'];
    return $count>0 && (int)$row['read_count']>=$count ? 'read' :
        ($count>0 && (int)$row['delivered_count']>=$count ? 'delivered' : 'sent');
}
function chatMessageDto(array $row, $zone, $timestampColumn, $owner) {
    return array_merge([
        'id'=>(string)$row['id'], 'thread_id'=>(string)$row['thread_id'], 'sender_id'=>(string)$row['sender_id'],
        'sender_name'=>$row['sender_name'] ?: 'Oficial', 'sender_callsign'=>$row['sender_callsign'] ?: '',
        'text'=>!empty($row['deleted_at'])?'Mensaje eliminado':$row['content'], 'mediaType'=>!empty($row['deleted_at'])?'text':$row['media_type'], 'mediaUrl'=>!empty($row['deleted_at'])?null:$row['media_url'],
        'fileName'=>!empty($row['deleted_at'])?null:$row['file_name'], 'created_at'=>$row['created_at'],
        'media_unchanged'=>empty($row['deleted_at'])&&!empty($row['media_unchanged']),
        'mediaPending'=>empty($row['deleted_at'])&&!empty($row['media_pending']),
        'deleted'=>!empty($row['deleted_at']), 'editedAt'=>!empty($row['edited_at'])?str_replace(' ','T',$row['edited_at']).'Z':null,
        'forwarded'=>empty($row['deleted_at'])&&!empty($row['forwarded']), 'reply'=>empty($row['deleted_at'])?chatReplyDto($row):null,
        // Solo el remitente obtiene la confirmación de sus propios mensajes.
        'status'=>chatMessageStatus($row,$owner),
    ],chatTimeFields($row['created_at'],$zone,$timestampColumn ? $row['sent_epoch'] : null));
}
function chatAcknowledge(PDO $db, array $data, $owner) {
    $thread = $data['thread_id'] ?? '';
    $ids = $data['message_ids'] ?? null;
    $read = $data['read'] ?? false;
    $markSeen = $read; // Estado privado: independiente de la privacidad de palomitas.
    if (!chatString($thread,64) || $thread==='' || !is_bool($read) || !is_array($ids) ||
        array_values($ids)!==$ids || count($ids)<1 || count($ids)>100) {
        chatRespond(422,['success'=>false,'message'=>'Confirmación de mensajes inválida.']);
    }
    foreach ($ids as $id) if (!chatString($id,64) || $id==='') chatRespond(422,['success'=>false,'message'=>'Mensaje inválido.']);
    if (!chatIsMember($db,$thread,$owner)) chatRespond(403,['success'=>false,'message'=>'No tienes acceso a esta conversación.']);
    $ids = array_values(array_unique($ids));
    $db->beginTransaction();
    // El mismo bloqueo que ajustes: apagar la privacidad y confirmar lecturas
    // se serializan; la opción se aplica aunque el cliente envíe read=true.
    $stmt=$db->prepare('SELECT id FROM users WHERE id=? FOR UPDATE'); $stmt->execute([$owner]);
    $stmt=$db->prepare('SELECT read_receipts FROM account_read_privacy WHERE user_id=?'); $stmt->execute([$owner]);
    $setting=$stmt->fetchColumn(); $read=$read && ($setting===false || (bool)$setting);
    $marks=implode(',',array_fill(0,count($ids),'?'));
    $stmt=$db->prepare("SELECT id FROM chat_thread_messages WHERE thread_id=? AND sender_id<>? AND id IN ($marks)");
    $stmt->execute(array_merge([$thread,$owner],$ids)); $valid=$stmt->fetchAll(PDO::FETCH_COLUMN);
    if (count($valid)!==count($ids)) {
        $db->rollBack(); chatRespond(422,['success'=>false,'message'=>'Solo puedes confirmar mensajes recibidos en este chat.']);
    }
    $stamp=(new DateTimeImmutable('now',new DateTimeZone('UTC')))->format('Y-m-d H:i:s.u');
    $stmt=$db->prepare('INSERT INTO chat_message_receipts(message_id,user_id,delivered_at,read_at,seen_at) VALUES(?,?,?,?,?)
        ON DUPLICATE KEY UPDATE read_at=COALESCE(read_at,VALUES(read_at)),seen_at=COALESCE(seen_at,VALUES(seen_at))');
    foreach ($ids as $id) $stmt->execute([$id,$owner,$stamp,$read ? $stamp : null,$markSeen ? $stamp : null]);
    $db->commit();
    return ['success'=>true,'read_recorded'=>$read,'seen_recorded'=>$markSeen];
}
