import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createECDH,randomBytes} from 'node:crypto';
import mysql from 'mysql2/promise';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.WEB_PUSH_TEST_BACKEND,url=process.env.WEB_PUSH_UI_URL||'http://127.0.0.1:3002';
if(base!=='http://127.0.0.1:8117'||!process.env.CONTACTS_TEST_SOCKET)throw Error('Solo fixture local contacts_test_web_push.');
const db=await mysql.createConnection({socketPath:process.env.CONTACTS_TEST_SOCKET,user:'root',database:'contacts_test_web_push'});
const ec=createECDH('prime256v1');ec.generateKeys();const keys={p256dh:ec.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
const errors=[];
try{
 const context=await browser.newContext({viewport:{width:430,height:932},permissions:['notifications']});
 await context.route('**/walkiet.alwaysdata.net/**',route=>route.abort());
 // Simula la entrega del proveedor del navegador; servidor, SW e IndexedDB son reales.
 await context.addInitScript(({base,keys})=>{
   window.notificationInboxReads=0;const originalFetch=window.fetch;window.fetch=async(...args)=>{const result=await originalFetch(...args);if(String(args[0]).includes('action=inbox'))window.notificationInboxReads++;return result;};
   localStorage.setItem('c5i_native_server_url',base);localStorage.setItem('c5i_app_theme','light');
   if(!localStorage.getItem('notification_test_initialized')){localStorage.setItem('notification_test_initialized','1');localStorage.setItem('c5i_native_user',JSON.stringify({id:'web-a',name:'Prueba web a',authToken:'a'.repeat(64),role:'Pruebas',unit:'Pruebas',callsign:'RADIO-0801'}));}
   const existing=()=>{const stored=localStorage.getItem('mock_web_subscription');if(!stored)return null;const data=JSON.parse(stored);return {endpoint:data.endpoint,options:{applicationServerKey:new Uint8Array(data.key).buffer},toJSON:()=>({endpoint:data.endpoint,keys}),unsubscribe:async()=>{localStorage.removeItem('mock_web_subscription');return true;}};};
   const originalShow=ServiceWorkerRegistration.prototype.showNotification;
   ServiceWorkerRegistration.prototype.showNotification=async function(title,options){await originalShow.call(this,title,options);this.active?.postMessage({kind:'walkiet-test-local-shown',title,options});};
   PushManager.prototype.getSubscription=async()=>existing();
   PushManager.prototype.subscribe=async function(options){localStorage.setItem('mock_web_subscription',JSON.stringify({endpoint:'https://fcm.googleapis.com/fcm/send/synthetic-browser-ui',key:Array.from(new Uint8Array(options.applicationServerKey))}));return existing();};
 },{base,keys});
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
 await page.goto(url);await page.getByText('Perfil',{exact:true}).click();await page.getByLabel('Configuración y ajustes',{exact:true}).click();
 let sends=0;await page.route(base+'/chat-web-push.php',async route=>{if(route.request().postDataJSON()?.action==='register')sends++;return route.continue();});
 await page.getByLabel('Activar notificaciones',{exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('[aria-label="Activar notificaciones"]').checked===true);
 assert.ok(sends>=1);const [[row]]=await db.query("SELECT * FROM chat_web_push_subscriptions WHERE user_id='web-a'");assert.ok(row);
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 await worker.evaluate(()=>{self.testHidden=true;const match=self.clients.matchAll.bind(self.clients);self.clients.matchAll=async options=>(await match(options)).map(client=>self.testHidden?{url:client.url,focused:false,visibilityState:'hidden',postMessage:value=>client.postMessage(value),focus:()=>client.focus()}:client);self.testAlerts=[];self.addEventListener('message',event=>{if(event.data?.kind==='walkiet-test-local-shown')self.testAlerts.push([event.data.title,event.data.options]);});self.testDebug=[];self.addEventListener('push',event=>{self.testDebug.push({push:event.data?.text()});});self.addEventListener('unhandledrejection',event=>{self.testDebug.push({error:String(event.reason)});});const show=self.registration.showNotification.bind(self.registration);self.registration.showNotification=async(...args)=>{self.testAlerts.push(args);return show(...args);};});
 let cdp=await context.newCDPSession(page);let registrationId;
 cdp.on('ServiceWorker.workerRegistrationUpdated',event=>{for(const item of event.registrations)if(item.scopeURL===new URL('./',url).href)registrationId=item.registrationId;});
 await cdp.send('ServiceWorker.enable');
 await new Promise(async(resolve,reject)=>{for(let i=0;i<40;i++){if(registrationId)return resolve();await new Promise(r=>setTimeout(r,50));}reject(new Error('No se encontró el registro del service worker.'));});
 const payload=id=>({kind:'walkiet-open-chat',server:base,userId:'web-a',threadId:'web-group',messageId:id,bindingId:row.binding_id,silent:true});
 const deliver=async data=>{await cdp.send('ServiceWorker.deliverPushMessage',{origin:new URL(url).origin,registrationId,data:JSON.stringify(data)});};
 const count=()=>worker.evaluate(()=>self.testAlerts.length);
 // Al minimizar, un push real del navegador despierta el SW y muestra el aviso.
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
 const blank=await context.newPage();await blank.goto('about:blank');await blank.bringToFront();
 const second=await context.newPage();await second.goto(url);await second.waitForFunction(()=>window.notificationInboxReads>0);await page.waitForFunction(()=>window.notificationInboxReads>0);await new Promise(r=>setTimeout(r,250));
 await second.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
 await db.execute("INSERT INTO chat_thread_messages(id,thread_id,sender_id,content,media_type) VALUES('web-ui-poll','web-group','web-b','Contenido privado de prueba','text')");
 await new Promise(async(resolve,reject)=>{for(let i=0;i<120;i++){if(await count()===1)return resolve();await new Promise(r=>setTimeout(r,50));}console.error('POLL',await count(),await worker.evaluate(()=>self.testAlerts));reject(new Error('No apareció el aviso de recepción en segundo plano.'));});
 let [[receipt]]=await db.query("SELECT delivered_at,read_at FROM chat_message_receipts WHERE message_id='web-ui-poll' AND user_id='web-a'");assert.ok(receipt?.delivered_at);assert.equal(receipt.read_at,null,'Recibir oculto no confirma lectura.');
 await deliver(payload('web-ui-poll'));await new Promise(r=>setTimeout(r,300));assert.equal(await count(),1,'La consulta de mensajes y el push comparten el control entre pestañas.');
 const muted=await page.evaluate(async base=>(await fetch(base+'/chat-sync.php',{method:'POST',headers:{Authorization:'Bearer '+'a'.repeat(64),'Content-Type':'text/plain'},body:JSON.stringify({action:'thread_settings',thread_id:'web-group',muted:true})})).status,base);assert.equal(muted,200);
 await db.execute("INSERT INTO chat_thread_messages(id,thread_id,sender_id,content,media_type) VALUES('web-ui-muted','web-group','web-b','Mensaje de grupo silenciado','text')");
 await new Promise(r=>setTimeout(r,2500));assert.equal(await count(),1,'La recepción del grupo silenciado no avisa en ninguna pestaña.');
 await second.close();
 await deliver(payload('web-ui-one'));
 await new Promise(async(resolve,reject)=>{for(let i=0;i<60;i++){if(await count()===2)return resolve();await new Promise(r=>setTimeout(r,50));}console.error(await worker.evaluate(async()=>({debug:self.testDebug,clients:(await self.clients.matchAll({type:'window',includeUncontrolled:true})).map(c=>({url:c.url,focused:c.focused,visibility:c.visibilityState}))})));reject(new Error('No apareció el primer aviso.'));});
 let alerts=await worker.evaluate(()=>self.testAlerts);assert.equal(alerts.at(-1)[0],'C5i Walkiet');assert.equal(alerts.at(-1)[1].silent,true);assert.equal(alerts.at(-1)[1].body,'Tienes un mensaje nuevo.');
 await deliver(payload('web-ui-one'));await new Promise(r=>setTimeout(r,350));assert.equal(await count(),2,'El mismo mensaje no se notifica dos veces.');
 await deliver({...payload('web-ui-old-account'),bindingId:'0'.repeat(32)});await new Promise(r=>setTimeout(r,250));assert.equal(await count(),2,'Un aviso pendiente de otra sesión no se muestra.');
 // Sin pestañas de la aplicación abiertas, el worker conserva la suscripción.
 cdp=await context.newCDPSession(blank);await cdp.send('ServiceWorker.enable');
 await page.close();
 await deliver(payload('web-ui-closed'));
 await new Promise(async(resolve,reject)=>{for(let i=0;i<60;i++){if(await count()===3)return resolve();await new Promise(r=>setTimeout(r,50));}reject(new Error('No apareció el aviso con la pestaña cerrada.'));});
 const target=await worker.evaluate(async data=>{let pending;const opened=[];const originalMatch=self.clients.matchAll.bind(self.clients),originalOpen=self.clients.openWindow.bind(self.clients);
   self.clients.matchAll=async()=>[];self.clients.openWindow=async url=>{opened.push(url);return null;};
   const event=new Event('notificationclick');Object.assign(event,{notification:{data,close(){}},waitUntil:value=>{pending=value;}});self.dispatchEvent(event);await pending;
   self.clients.matchAll=originalMatch;self.clients.openWindow=originalOpen;return opened[0];
 },{...payload('web-ui-closed')});
 assert.ok(target?.startsWith(new URL('./',url).href+'#walkiet-chat='));
 const reopened=await context.newPage();reopened.on('pageerror',error=>errors.push(error.message));await reopened.goto(target);
 await reopened.getByLabel('Volver a los chats',{exact:true}).waitFor();await reopened.getByText('Grupo web',{exact:true}).first().waitFor();
 assert.equal(new URL(reopened.url()).hash,'','La intención se consume sin dejar IDs en la URL.');
 await reopened.getByLabel('Volver a los chats',{exact:true}).click();await reopened.getByText('Perfil',{exact:true}).click();
 await db.execute("UPDATE user_settings SET push_notifications=1 WHERE user_id='web-b'");
 const denied=await browser.newContext({viewport:{width:430,height:932}});let deniedRegistrations=0;
 await denied.route('**/walkiet.alwaysdata.net/**',route=>route.abort());
 await denied.route(base+'/chat-web-push.php',route=>{deniedRegistrations++;return route.continue();});
 await denied.addInitScript(base=>{localStorage.setItem('c5i_native_server_url',base);localStorage.setItem('c5i_native_user',JSON.stringify({id:'web-b',name:'Prueba web b',authToken:'b'.repeat(64),role:'Pruebas',unit:'Pruebas'}));Notification.requestPermission=async()=>'denied';},base);
 const deniedPage=await denied.newPage();await deniedPage.goto(url);await deniedPage.getByText('Perfil',{exact:true}).click();await deniedPage.getByLabel('Configuración y ajustes',{exact:true}).click();
 await deniedPage.getByLabel('Activar avisos en este navegador',{exact:true}).click();await deniedPage.getByText('Autoriza las notificaciones en los permisos del navegador.',{exact:true}).waitFor();
 assert.equal(deniedRegistrations,0,'No registra el navegador sin permiso, aunque la cuenta tenga avisos activados en otro equipo.');
 await denied.close();
 await reopened.getByLabel('Cerrar sesión',{exact:true}).click();await reopened.getByText('Iniciar Sesión',{exact:true}).waitFor();
 await new Promise(r=>setTimeout(r,500));await deliver(payload('web-ui-logged-out'));await new Promise(r=>setTimeout(r,250));assert.equal(await count(),3,'Cerrar sesión descarta también los avisos pendientes.');
 assert.deepEqual(errors,[]);
 console.log('OK web: permiso/registro, SW real, push simulado por CDP, aviso con pestaña cerrada, privacidad y sonido, sin duplicados, descarte de otra sesión, apertura del chat, permiso denegado en otro navegador y revocación al salir.');
}catch(error){for(const item of browser.contexts())for(const page of item.pages())if(page.url().startsWith(url)){console.error(page.url(),(await page.locator('body').innerText()).slice(-2500));await page.screenshot({path:'/tmp/web-notification-failure.png'}).catch(()=>{});}throw error;}
finally{await browser.close();await db.end();}
