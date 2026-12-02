import assert from 'node:assert/strict';
import {createECDH,randomBytes} from 'node:crypto';
import mysql from 'mysql2/promise';
const base=process.env.WEB_PUSH_TEST_BACKEND;
if(base!=='http://127.0.0.1:8117'||!process.env.CONTACTS_TEST_SOCKET)throw Error('Solo fixture local contacts_test_web_push.');
const db=await mysql.createConnection({socketPath:process.env.CONTACTS_TEST_SOCKET,user:'root',database:'contacts_test_web_push'});
const call=async(action,data={},user='a')=>{const result=await fetch(base+'/chat-web-push.php',{method:'POST',headers:{'Content-Type':'text/plain',...(user?{Authorization:'Bearer '+user.repeat(64)}:{})},body:JSON.stringify({action,...data})});return {status:result.status,body:await result.json()};};
const key=createECDH('prime256v1');key.generateKeys();
const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/synthetic-web-test',keys:{p256dh:key.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
try{
 assert.equal((await call('config',{},null)).status,401);
 const config=await call('config');assert.equal(config.status,200);assert.deepEqual(Object.keys(config.body).sort(),['publicKey','success']);assert.equal(config.body.publicKey.length,87);
 for(const endpoint of ['http://fcm.googleapis.com/test','https://127.0.0.1/internal','https://fcm.googleapis.com.evil.test/test','https://user:pass@fcm.googleapis.com/test','https://fcm.googleapis.com:8443/test'])assert.equal((await call('register',{server:base,subscription:{...subscription,endpoint}})).status,422);
 assert.equal((await call('register',{server:base,subscription:{...subscription,keys:{p256dh:'invalid',auth:'invalid'}}})).status,422);
 let record=await call('register',{server:base,subscription,user_id:'web-b'});assert.equal(record.status,200);assert.match(record.body.bindingId,/^[a-f0-9]{32}$/);
 let [rows]=await db.query('SELECT user_id,session_hash FROM chat_web_push_subscriptions');assert.equal(rows.length,1);assert.equal(rows[0].user_id,'web-a');assert.equal(rows[0].session_hash.length,64);
 const again=await call('register',{server:base,subscription});assert.equal(again.body.bindingId,record.body.bindingId,'Reactivar la misma sesión conserva su vinculación.');
 await call('unregister',{subscription},'b');[[rows]]=await db.query('SELECT COUNT(*) AS n FROM chat_web_push_subscriptions');assert.equal(rows.n,1,'Otra cuenta no puede quitar la suscripción.');
 const reassigned=await call('register',{server:base,subscription},'b');assert.equal(reassigned.status,200);assert.notEqual(reassigned.body.bindingId,record.body.bindingId);
 await call('unregister',{subscription},'a');[[rows]]=await db.query('SELECT user_id FROM chat_web_push_subscriptions');assert.equal(rows.user_id,'web-b');
 await db.query('DELETE FROM auth_sessions WHERE user_id=?',['web-b']);[[rows]]=await db.query('SELECT COUNT(*) AS n FROM chat_web_push_subscriptions');assert.equal(rows.n,0,'Cerrar o revocar una sesión elimina sus suscripciones mediante FK.');
 for(let i=0;i<20;i++)assert.equal((await call('register',{server:base,subscription:{...subscription,endpoint:subscription.endpoint+'-'+i}})).status,200);
 assert.equal((await call('register',{server:base,subscription:{...subscription,endpoint:subscription.endpoint+'-limit'}})).status,429);
 console.log('OK API Web Push: claves públicas, autenticación, propietario real, validación de endpoints/claves, vinculación estable por sesión y revocación sin afectar otras cuentas.');
}finally{await db.end();}
