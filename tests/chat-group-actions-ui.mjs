import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.THREAD_TEST_BACKEND,url=process.env.THREAD_UI_URL||'http://127.0.0.1:3002';
if(base!=='http://127.0.0.1:8113')throw new Error('Usa solo la fixture contacts_test_thread_actions local.');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:430,height:932},hasTouch:true,colorScheme:'light'});
 await context.route('**/walkiet.alwaysdata.net/**',r=>r.abort());
 await context.addInitScript(server=>{
  localStorage.setItem('c5i_native_server_url',server);localStorage.setItem('c5i_app_theme','light');
  localStorage.setItem('c5i_native_user',JSON.stringify({id:'pref-a',name:'Prueba a',phone_number:'7710000601',badge:'TEST',role:'user',unit:'Pruebas',authToken:'a'.repeat(64)}));
  window.testTones=0;window.inboxReads=0;
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(Audio){const original=Audio.prototype.createOscillator;Audio.prototype.createOscillator=function(...args){window.testTones++;return original.apply(this,args);};}
  const fetcher=window.fetch;window.fetch=async(...args)=>{const result=await fetcher(...args);if(String(args[0]).includes('action=inbox'))window.inboxReads++;return result;};
 },base);
 await context.route(base+'/api/account',async r=>{
  const data=r.request().postDataJSON();let result={success:true,user:{id:'pref-a',name:'Prueba a',phone_number:'7710000601',correo:null,unit:'Pruebas',role:'user',callsign:'TEST',avatar_url:null},settings:{theme:'light',pttMode:'hold',messageSounds:true,rogerBeep:false,backgroundNotifications:false,showLastSeen:true,readReceipts:true,autoSavePhotos:false}};
  if(data.action==='avatars')result={success:true,avatars:(data.ids||[]).map(id=>({id,revision:null,image:null}))};
  if(data.action==='presence')result={success:true,now:Date.now(),peers:(data.ids||[]).map(id=>({id,online:false,lastSeen:null,onlineUntil:null}))};
  await r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:result});
 });
 await context.route(base+'/api/contacts*',r=>r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{success:true,contacts:[],has_more:false,next_cursor:null}}));
 await context.route(base+'/api/channels*',r=>r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{success:true,channels:[]}}));
 let failMute=true,failHide=false,hideWrites=0;
 await context.route(base+'/chat-sync.php',async r=>{
  const data=r.request().postDataJSON();if(data?.action==='hide_thread')hideWrites++;
  if(data?.action==='hide_thread'&&failHide){failHide=false;return r.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'},json:{success:false,message:'No se pudo eliminar el chat de prueba.'}});}
  if(data?.action==='thread_settings'&&failMute){failMute=false;return r.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'},json:{success:false,message:'No se pudo guardar el silencio de prueba.'}});}
  return r.continue();
 });
 const page=await context.newPage(),errors=[];page.setDefaultTimeout(15000);page.on('pageerror',e=>{errors.push(e.message);console.error('UI ERROR',e.stack);});
 const group=()=>page.getByRole('button',{name:'Abrir chat Grupo de prueba',exact:true});
 const openMenu=async()=>{const box=await group().boundingBox();assert.ok(box);await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.getByRole('button',{name:/^(Silenciar grupo|Activar avisos)$/}).waitFor();await page.mouse.up();};
 const send=async(thread,text)=>{const response=await fetch(base+'/chat-sync.php',{method:'POST',headers:{Authorization:'Bearer '+'b'.repeat(64),'Content-Type':'text/plain'},body:JSON.stringify({action:'send',thread_id:thread,mediaType:'text',text})});assert.equal(response.status,201);};
 await page.goto(url);await page.getByText('Chat',{exact:true}).click();await group().waitFor();
 await openMenu();assert.equal(await page.getByLabel('Volver a los chats',{exact:true}).count(),0,'Mantener pulsado no abre también el chat.');
 await page.getByRole('button',{name:'Silenciar grupo',exact:true}).click();await page.getByText('No se pudo guardar el silencio de prueba.',{exact:true}).waitFor();assert.equal(await group().getByLabel('Grupo silenciado').count(),0);
 await page.getByRole('button',{name:'Silenciar grupo',exact:true}).click();await group().getByLabel('Grupo silenciado').waitFor();
 await page.reload();await page.getByText('Chat',{exact:true}).click();await group().getByLabel('Grupo silenciado').waitFor();
 await page.waitForFunction(()=>window.inboxReads>0);await page.waitForTimeout(250);const before=await page.evaluate(()=>window.testTones);
 await send('pref-group','Mensaje de grupo silenciado');await group().getByText('Mensaje de grupo silenciado',{exact:true}).waitFor();await page.waitForTimeout(1800);
 assert.equal(await page.evaluate(()=>window.testTones),before,'El grupo silenciado conserva mensajes sin reproducir el tono.');
 await send('pref-empty','Mensaje del grupo sin silenciar');await page.waitForFunction(value=>window.testTones>value,before);
 await page.getByRole('button',{name:'Abrir chat Grupo vacío',exact:true}).getByText('Mensaje del grupo sin silenciar',{exact:true}).waitFor();
 await openMenu();await page.getByRole('button',{name:'Activar avisos',exact:true}).click();await group().getByLabel('Grupo silenciado').waitFor({state:'detached'});

 const touch=await context.newCDPSession(page);
 const swipe=async(dx,dy=0,row=page.getByTestId('chat-row-pref-group'))=>{const box=await row.boundingBox();assert.ok(box);const x=box.x+(dx<0?box.width-50:40),y=box.y+box.height/2;
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(const fraction of [0.2,0.5,0.8,1]){await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*fraction,y:y+dy*fraction}]});await page.waitForTimeout(25);}
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(200);
 };
 await swipe(-140);
 const groupActions=page.getByTestId('chat-swipe-actions-pref-group');
 await groupActions.getByRole('button',{name:'Silenciar chat Grupo de prueba',exact:true}).waitFor();
 await page.screenshot({path:'/tmp/walkiet-left-swipe-light.png'});
 await groupActions.getByRole('button',{name:'Eliminar chat Grupo de prueba',exact:true}).click();await page.getByText('Eliminar chat de mi lista',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal(hideWrites,0);
 await swipe(140);await page.waitForTimeout(150);assert.equal(await page.getByLabel('Volver a los chats',{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Silenciar grupo',exact:true}).count(),0);
 await swipe(5,110);await page.waitForTimeout(150);assert.equal(await page.getByRole('button',{name:'Silenciar grupo',exact:true}).count(),0,'El desplazamiento vertical no abre opciones.');
 await openMenu();await page.getByRole('button',{name:'Eliminar chat',exact:true}).click();
 await page.getByLabel('Confirmar eliminación del chat',{exact:true}).evaluate(button=>{button.click();button.click();});await group().waitFor({state:'detached'});assert.equal(hideWrites,1);
 await page.reload();await page.getByText('Chat',{exact:true}).click();await page.getByRole('button',{name:'Abrir chat Grupo vacío',exact:true}).waitFor();assert.equal(await group().count(),0);
 const other=await(await fetch(base+'/chat-sync.php?action=threads',{headers:{Authorization:'Bearer '+'b'.repeat(64)}})).json();assert.ok(other.threads.some(t=>t.id==='pref-group'));
 await send('pref-group','Nuevo mensaje que restaura la conversación');await group().waitFor();assert.equal(await page.getByRole('button',{name:'Silenciar grupo',exact:true}).count(),0,'Un chat que reaparece no reabre el menú anterior.');
 // El panel queda abierto en la fila; se cierra con el gesto contrario o al abrir otro.
 const direct=page.getByTestId('chat-row-pref-direct'),directActions=page.getByTestId('chat-swipe-actions-pref-direct');
 await swipe(-140);await groupActions.getByRole('button',{name:/^Silenciar chat /}).waitFor();
 await swipe(140);await groupActions.getByRole('button',{name:/^Silenciar chat /}).waitFor({state:'hidden'});
 assert.equal(await groupActions.evaluate(el=>getComputedStyle(el).opacity),'0','El panel cerrado no deja bordes de color detrás de la tarjeta.');
 await swipe(-140);await groupActions.getByRole('button',{name:/^Silenciar chat /}).waitFor();
 await swipe(-140,0,direct);await directActions.getByRole('button',{name:/^Silenciar chat /}).waitFor();
 await groupActions.getByRole('button',{name:/^Silenciar chat /}).waitFor({state:'hidden'});
 await directActions.getByRole('button',{name:/^Silenciar chat /}).click();await direct.getByLabel('Chat silenciado',{exact:true}).waitFor();
 await page.reload();await page.getByText('Chat',{exact:true}).click();await direct.getByLabel('Chat silenciado',{exact:true}).waitFor();
 await swipe(-140,0,direct);await directActions.getByRole('button',{name:/^Activar avisos del chat /}).waitFor();
 await page.screenshot({path:'/tmp/walkiet-left-swipe-direct.png'});
 await directActions.getByRole('button',{name:/^Eliminar chat /}).click();
 failHide=true;await page.getByLabel('Confirmar eliminación del chat',{exact:true}).click();await page.getByText('No se pudo eliminar el chat de prueba.',{exact:true}).waitFor();
 assert.equal(await direct.count(),1,'Un error no quita el chat individual solo de la pantalla.');
 await page.getByLabel('Confirmar eliminación del chat',{exact:true}).evaluate(button=>{button.click();button.click();});await direct.waitFor({state:'detached'});assert.equal(hideWrites,3);
 await page.reload();await page.getByText('Chat',{exact:true}).click();await group().waitFor();assert.equal(await direct.count(),0);
 await page.waitForFunction(()=>window.inboxReads>0);await page.waitForTimeout(250);const hiddenTone=await page.evaluate(()=>window.testTones);
 await send('pref-direct','Nuevo mensaje privado silenciado');await direct.getByLabel('Chat silenciado',{exact:true}).waitFor();await page.waitForTimeout(1800);
 assert.equal(await page.evaluate(()=>window.testTones),hiddenTone,'Un chat individual oculto conserva el silencio al reaparecer, incluso tras reiniciar.');
 assert.equal(await directActions.getAttribute('aria-hidden'),'true');
 const peers=await(await fetch(base+'/chat-sync.php?action=threads',{headers:{Authorization:'Bearer '+'b'.repeat(64)}})).json();assert.equal(peers.threads.find(t=>t.id==='pref-direct').muted,false);
 assert.deepEqual(errors,[]);
 console.log('OK UI/MySQL: mantener pulsado/panel lateral al deslizar izquierda, desplazamiento normal, errores sin cambios locales, silencio persistente y selectivo, reactivación, cancelación y eliminación privada confirmada sin duplicados en grupos y chats individuales.');
}catch(error){const page=browser.contexts()[0]?.pages()[0];if(page){console.error((await page.locator('body').innerText()).slice(-3000));await page.screenshot({path:'/tmp/walkiet-swipe-failure.png'});}throw error;}finally{await browser.close();}
