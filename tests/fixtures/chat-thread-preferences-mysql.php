<?php
// Agenda/chat sintéticos en una base separada de las demás pruebas y de producción.
$socket=getenv('CONTACTS_TEST_SOCKET');if(!$socket)throw new RuntimeException('Se requiere el socket MySQL local de pruebas.');
$db=new PDO('mysql:unix_socket='.$socket.';charset=utf8mb4','root','',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$db->exec('CREATE DATABASE IF NOT EXISTS contacts_test_thread_actions CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
$db->exec('USE contacts_test_thread_actions');$db->exec("SET time_zone='+00:00'");
$tables=['users','auth_sessions','contactos','channels','channel_members','chat_threads','chat_thread_members','chat_thread_messages','chat_channel_threads','chat_message_receipts','chat_message_annotations','chat_message_hidden','account_read_privacy','user_settings'];
$db->exec('SET FOREIGN_KEY_CHECKS=0');$db->exec('DROP TABLE IF EXISTS chat_thread_preferences,chat_push_devices');
foreach($tables as$table){$db->exec('DROP TABLE IF EXISTS '.$table);$db->exec('CREATE TABLE '.$table.' LIKE contacts_test_account.'.$table);}
$db->exec('SET FOREIGN_KEY_CHECKS=1');
$db->exec('CREATE TABLE chat_push_devices(expo_token VARCHAR(255),user_id VARCHAR(64),enabled TINYINT NOT NULL DEFAULT 1)');
foreach(['a','b','c']as$i=>$letter){
 $id='pref-'.$letter;$db->prepare('INSERT INTO users(id,name,phone_number) VALUES(?,?,?)')->execute([$id,'Prueba '.$letter,'771000060'.($i+1)]);
 $db->prepare('INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))')->execute([hash('sha256',str_repeat($letter,64)),$id]);
 $db->prepare('INSERT INTO chat_push_devices(expo_token,user_id) VALUES(?,?)')->execute(['ExpoPushToken[synthetic-'.$letter.']',$id]);
}
foreach([['pref-group','group','Grupo de prueba'],['pref-empty','group','Grupo vacío'],['pref-direct','direct',null]]as[$id,$kind,$name]){
 $db->prepare('INSERT INTO chat_threads(id,kind,name,creator_id) VALUES(?,?,?,?)')->execute([$id,$kind,$name,'pref-a']);
 foreach(['pref-a','pref-b']as$user)$db->prepare('INSERT INTO chat_thread_members(thread_id,user_id) VALUES(?,?)')->execute([$id,$user]);
 if($id!=='pref-empty')$db->prepare("INSERT INTO chat_thread_messages(id,thread_id,sender_id,content,media_type,created_at) VALUES(?,?,?,'Mensaje de prueba','text',DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 HOUR))")->execute([$id.'-message',$id,'pref-b']);
}
$db->exec("INSERT INTO channels(id,name,created_by) VALUES('pref-channel','Canal de prueba','pref-a')");
foreach(['pref-a','pref-b']as$user)$db->prepare('INSERT INTO channel_members(id,channel_id,user_id) VALUES(?,?,?)')->execute(['pref-membership-'.$user,'pref-channel',$user]);
require_once __DIR__.'/../../backend-alwaysdata/chat-channels.php';
$db->beginTransaction();chatEnsureChannelThread($db,['id'=>'pref-channel','name'=>'Canal de prueba','created_by'=>'pref-a']);$db->commit();
$migration=file_get_contents(__DIR__.'/../../backend-alwaysdata/migrations/013_chat_thread_preferences.sql');
$db->exec($migration);$db->exec($migration);
echo "Fixture contacts_test_thread_actions lista: tres cuentas, grupos normal/vacío/de canal y chat directo; migración 013 repetible.\n";
