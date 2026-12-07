<?php
// Base exclusiva de pruebas, con esquemas sintéticos de las fixtures de cuenta/chat.
$socket=getenv('CONTACTS_TEST_SOCKET');if(!$socket)throw new RuntimeException('Socket MySQL de pruebas requerido.');
$db=new PDO('mysql:unix_socket='.$socket.';charset=utf8mb4','root','',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$db->exec('CREATE DATABASE IF NOT EXISTS contacts_test_admin CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');$db->exec('USE contacts_test_admin');
$db->exec('SET FOREIGN_KEY_CHECKS=0');
$db->exec('DROP TABLE IF EXISTS account_admin_invitations,account_administrators,registration_email_challenges,security_rate_limits');
foreach(['users','auth_sessions','user_settings','account_avatars','account_privacy','account_read_privacy','account_presence','account_media_preferences','contactos','channels','channel_members','chat_threads','chat_thread_members','chat_thread_messages','chat_message_receipts','chat_message_annotations','chat_message_hidden','chat_channel_threads','chat_thread_preferences']as$table){
 $db->exec('DROP TABLE IF EXISTS '.$table);$source=strpos($table,'chat_')===0?'contacts_test_thread_actions':'contacts_test_account';
 $db->exec('CREATE TABLE '.$table.' LIKE '.$source.'.'.$table);
}
$db->exec('SET FOREIGN_KEY_CHECKS=1');
foreach(['a','b','c']as$i=>$letter){$id='admin-'.$letter;
 $db->prepare('INSERT INTO users(id,phone_number,name,correo,password_hash,callsign,role) VALUES(?,?,?,?,?,?,?)')->execute([$id,'771000095'.($i+1),'Prueba permisos '.$letter,$id.'@example.test',password_hash('admin-test-password',PASSWORD_BCRYPT,['cost'=>4]),'RADIO-095'.($i+1),$letter==='b'?'Administrador':'Pruebas']);
 $db->prepare('INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))')->execute([hash('sha256',str_repeat($letter,64)),$id]);
 $db->prepare('INSERT INTO user_settings(user_id,push_notifications,theme_mode) VALUES(?,0,\'light\')')->execute([$id]);
}
$db->exec("INSERT INTO channels(id,name,access_code,created_by) VALUES('old-user-channel','Canal anterior','9091','admin-b')");
$db->exec("INSERT INTO channel_members(id,channel_id,user_id) VALUES('old-member-b','old-user-channel','admin-b')");
$db->exec(file_get_contents(__DIR__.'/../../backend-alwaysdata/migrations/011_registration_email.sql'));
$migration=file_get_contents(__DIR__.'/../../backend-alwaysdata/migrations/016_channel_administrators.sql');$db->exec($migration);$db->exec($migration);
if((int)$db->query('SELECT COUNT(*) FROM account_administrators')->fetchColumn()!==0)throw new RuntimeException('La migración no debe crear administradores.');
echo "Fixture contacts_test_admin: tres usuarios normales, incluso uno con puesto Administrador; 016 repetible y canal anterior conservado.\n";
