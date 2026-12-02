<?php
// Solo tablas y cuentas sintéticas. Sin envíos a proveedores reales.
$socket=getenv('CONTACTS_TEST_SOCKET');if(!$socket)throw new RuntimeException('Socket de MySQL local requerido.');
$db=new PDO('mysql:unix_socket='.$socket.';charset=utf8mb4','root','',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$db->exec('CREATE DATABASE IF NOT EXISTS contacts_test_web_push CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');$db->exec('USE contacts_test_web_push');
$db->exec('SET FOREIGN_KEY_CHECKS=0');$db->exec('DROP TABLE IF EXISTS chat_web_push_subscriptions');
foreach(['users','auth_sessions','user_settings','account_avatars','account_privacy','account_read_privacy','account_presence','account_media_preferences','contactos','channels','channel_members','chat_threads','chat_thread_members','chat_thread_messages','chat_message_receipts','chat_message_annotations','chat_message_hidden','chat_channel_threads','chat_thread_preferences']as$table){
    $db->exec('DROP TABLE IF EXISTS '.$table);$source=in_array($table,['chat_thread_preferences','chat_threads','chat_thread_members','chat_thread_messages','chat_message_receipts','chat_message_annotations','chat_message_hidden','chat_channel_threads'],true)?'contacts_test_thread_actions':'contacts_test_account';
    $db->exec('CREATE TABLE '.$table.' LIKE '.$source.'.'.$table);
}
$db->exec('SET FOREIGN_KEY_CHECKS=1');
foreach(['a','b','c']as$i=>$letter){$id='web-'.$letter;
    $db->prepare('INSERT INTO users(id,phone_number,name,correo,password_hash,callsign,role) VALUES(?,?,?,?,?,?,?)')->execute([$id,'771000080'.($i+1),'Prueba web '.$letter,$id.'@example.test',password_hash('web-test-password',PASSWORD_BCRYPT,['cost'=>4]),'RADIO-080'.($i+1),'Pruebas']);
    $db->prepare('INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))')->execute([hash('sha256',str_repeat($letter,64)),$id]);
    $db->prepare('INSERT INTO user_settings(user_id,push_notifications,theme_mode) VALUES(?,0,\'light\')')->execute([$id]);
}
foreach([['web-group','group','Grupo web'],['web-direct','direct',null]]as[$id,$kind,$name]){
    $db->prepare('INSERT INTO chat_threads(id,kind,name,creator_id) VALUES(?,?,?,?)')->execute([$id,$kind,$name,'web-a']);
    foreach(['web-a','web-b']as$user)$db->prepare('INSERT INTO chat_thread_members(thread_id,user_id) VALUES(?,?)')->execute([$id,$user]);
}
$migration=file_get_contents(__DIR__.'/../../backend-alwaysdata/migrations/015_chat_web_push.sql');$db->exec($migration);$db->exec($migration);
require_once __DIR__.'/../../backend-alwaysdata/vendor/autoload.php';
$path='/tmp/walkiet-web-push-test-config.php';
if(!is_file($path)){$config=\Minishlink\WebPush\VAPID::createVapidKeys();$config['subject']='mailto:synthetic@example.test';file_put_contents($path,"<?php return ".var_export($config,true).";\n");chmod($path,0600);}
echo "Fixture contacts_test_web_push lista; migración 015 repetible y VAPID sintético privado.\n";
