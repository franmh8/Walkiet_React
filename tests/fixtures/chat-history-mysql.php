<?php
// Exclusivamente datos sintéticos; reutiliza esquemas locales de las otras fixtures.
$socket=getenv('CONTACTS_TEST_SOCKET');if(!$socket)throw new RuntimeException('Socket MySQL de pruebas requerido.');
$db=new PDO('mysql:unix_socket='.$socket.';charset=utf8mb4','root','',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$db->exec('CREATE DATABASE IF NOT EXISTS contacts_test_history CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');$db->exec('USE contacts_test_history');
$db->exec('SET FOREIGN_KEY_CHECKS=0');
foreach(['users','auth_sessions','user_settings','account_avatars','account_privacy','account_read_privacy','account_presence','account_media_preferences','contactos','channels','channel_members','chat_threads','chat_thread_members','chat_thread_messages','chat_message_receipts','chat_message_annotations','chat_message_hidden','chat_channel_threads','chat_thread_preferences']as$table){
 $db->exec('DROP TABLE IF EXISTS '.$table);
 $source=strpos($table,'chat_')===0?'contacts_test_thread_actions':'contacts_test_account';
 $db->exec('CREATE TABLE '.$table.' LIKE '.$source.'.'.$table);
}
$db->exec('SET FOREIGN_KEY_CHECKS=1');
foreach(['a','b','c']as$i=>$letter){$id='history-'.$letter;
 $db->prepare('INSERT INTO users(id,phone_number,name,correo,password_hash,callsign,role) VALUES(?,?,?,?,?,?,?)')->execute([$id,'771000090'.($i+1),'Historial '.$letter,$id.'@example.test',password_hash('history-test-password',PASSWORD_BCRYPT,['cost'=>4]),'RADIO-090'.($i+1),'Pruebas']);
 $db->prepare('INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))')->execute([hash('sha256',str_repeat($letter,64)),$id]);
 $db->prepare('INSERT INTO user_settings(user_id,push_notifications,theme_mode) VALUES(?,0,\'light\')')->execute([$id]);
}
foreach(['history-full'=>'Historial grande','history-empty'=>'Chat vacío']as$id=>$name){
 $db->prepare("INSERT INTO chat_threads(id,kind,name,creator_id) VALUES(?,'group',?,'history-a')")->execute([$id,$name]);
 foreach(['history-a','history-b']as$user)$db->prepare('INSERT INTO chat_thread_members(thread_id,user_id) VALUES(?,?)')->execute([$id,$user]);
}
$file='data:application/pdf;base64,'.str_repeat('YQ==',65536);
$photo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=';
$stmt=$db->prepare("INSERT INTO chat_thread_messages(id,thread_id,sender_id,content,media_type,media_url,file_name,created_at) VALUES(?,'history-full','history-a',?,?,?,?,?)");
for($n=0;$n<100;$n++){
 $attachment=$n>=70;$id='cm-'.str_pad(dechex($n+1),32,'0',STR_PAD_LEFT);
 $stmt->execute([$id,'Mensaje de prueba '.$n,$n===97?'image':($attachment?'document':'text'),$n===97?$photo:($attachment?$file:null),$n===97?'prueba.png':($attachment?'prueba.pdf':null),gmdate('Y-m-d H:i:s',1700000000+$n)]);
}
echo "Fixture contacts_test_history: 100 mensajes, una foto, 29 archivos de 256 KiB, tres usuarios y chat vacío.\n";
