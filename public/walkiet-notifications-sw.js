// Solo avisos: no intercepta peticiones ni guarda credenciales o contenido de mensajes.
const DB='walkiet_message_alerts_v1';
const scopeOf=data=>JSON.stringify([data.server.replace(/\/+$/,''),data.userId]);
function database(){return new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('shown')){const store=db.createObjectStore('shown',{keyPath:'key'});store.createIndex('time','time');}if(!db.objectStoreNames.contains('context'))db.createObjectStore('context',{keyPath:'key'});};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
});}
async function activeContext(){const db=await database();return new Promise((resolve,reject)=>{
  const transaction=db.transaction('context','readonly');let value;
  transaction.objectStore('context').get('active').onsuccess=event=>{value=event.target.result;};
  transaction.oncomplete=()=>{db.close();resolve(value);};transaction.onerror=()=>{db.close();reject(transaction.error);};
});}
async function claim(scope,id){const db=await database();return new Promise((resolve,reject)=>{
  const transaction=db.transaction('shown','readwrite'),store=transaction.objectStore('shown');let fresh=false;
  const key=JSON.stringify([scope,id]);store.get(key).onsuccess=event=>{if(!event.target.result){fresh=true;store.put({key,time:Date.now()});}};
  transaction.oncomplete=()=>{db.close();resolve(fresh);};transaction.onerror=()=>{db.close();reject(transaction.error);};
});}
function valid(data){return data?.kind==='walkiet-open-chat'&&typeof data.threadId==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(data.threadId)&&typeof data.userId==='string'&&typeof data.server==='string';}
function matches(data,context){return valid(data)&&context&&context.scope===scopeOf(data)&&context.bindingId===data.bindingId;}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
  event.waitUntil((async()=>{
    let data;try{data=event.data?.json();}catch{return;}
    const context=await activeContext();
    if(!matches(data,context)||typeof data.messageId!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(data.messageId))return;
    if(!await claim(context.scope,data.messageId))return;
    const pages=await self.clients.matchAll({type:'window',includeUncontrolled:true}),app=new URL(self.registration.scope);
    let focused=false;
    for(const page of pages){const url=new URL(page.url);if(url.origin===app.origin&&url.pathname.startsWith(app.pathname)){
      page.postMessage({...data,kind:'walkiet-message-arrived'});if(page.focused&&page.visibilityState==='visible')focused=true;
    }}
    if(focused||!matches(data,await activeContext()))return;
    await self.registration.showNotification('C5i Walkiet',{body:'Tienes un mensaje nuevo.',tag:'walkiet-chat-'+context.scope+'-'+data.threadId,
      icon:new URL('./assets/favicon.png',self.registration.scope).href,silent:data.silent===true,data});
  })());
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();const data=event.notification.data;
  event.waitUntil((async()=>{
    const context=await activeContext();
    // Los avisos locales comparten la vinculación y no contienen credenciales.
    if(!matches(data,context))return;
    const pages=await self.clients.matchAll({type:'window',includeUncontrolled:true}),app=new URL(self.registration.scope);
    for(const page of pages){const url=new URL(page.url);if(url.origin===app.origin&&url.pathname.startsWith(app.pathname)){
      await page.focus();page.postMessage(data);return;
    }}
    app.hash='walkiet-chat='+encodeURIComponent(JSON.stringify(data));await self.clients.openWindow(app.href);
  })());
});
