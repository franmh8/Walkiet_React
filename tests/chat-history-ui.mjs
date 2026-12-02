import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.HISTORY_TEST_BACKEND,url=process.env.ACCOUNT_UI_URL||'http://127.0.0.1:3002';
if(base!=='http://127.0.0.1:8118')throw Error('Usa solo contacts_test_history local.');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
let releaseHistory=()=>{},releaseMedia=()=>{};
try{
 const context=await browser.newContext({viewport:{width:1100,height:850}});
 await context.route('**/walkiet.alwaysdata.net/**',r=>r.abort());
 await context.route('**/api/ptt',r=>r.fulfill({status:503,contentType:'application/json',body:'{"success":false,"message":"Radio de prueba"}'}));
 await context.addInitScript(server=>localStorage.setItem('c5i_native_server_url',server),base);
 let holdHistory=true,failEmpty=true,failAttachment=true,mediaCalls=0,mediaActive=0,maximum=0;
 let historyGate=new Promise(resolve=>{releaseHistory=resolve;});
 const mediaGate=new Promise(resolve=>{releaseMedia=resolve;});
 await context.route('**/chat-sync.php**',async route=>{
  const u=new URL(route.request().url()),action=u.searchParams.get('action');
  if(action==='messages'){
   if(u.searchParams.get('thread_id')==='history-empty'&&failEmpty)return route.fulfill({status:503,json:{success:false,message:'Conexión de prueba interrumpida'}});
   if(holdHistory)await historyGate;
  }
  if(action==='message_media'){
   ++mediaCalls;++mediaActive;maximum=Math.max(maximum,mediaActive);
   await mediaGate;
   try{
    if(failAttachment){failAttachment=false;return await route.fulfill({status:503,json:{success:false,message:'Fallo de archivo simulado'}});}
    const response=await route.fetch();return await route.fulfill({response});
   }finally{--mediaActive;}
  }
  return route.continue();
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);
 await page.getByPlaceholder('Ingresa tu teléfono o correo',{exact:true}).fill('7710000901');
 await page.getByPlaceholder('Ingresa tu contraseña',{exact:true}).fill('history-test-password');
 await page.getByText('Iniciar Sesión',{exact:true}).click();await page.getByText('PTT',{exact:true}).waitFor();
 await page.getByText('Chat',{exact:true}).click();await page.getByText('Historial grande',{exact:true}).click();
 await page.getByText('Cargando mensajes…',{exact:true}).waitFor();
 assert.equal(await page.getByText('Sin mensajes en esta conversación',{exact:true}).count(),0);
 holdHistory=false;releaseHistory();
 await page.getByText('Mensaje de prueba 99',{exact:true}).waitFor();
 await page.waitForFunction(()=>document.querySelectorAll('[aria-label="Reintentar archivo"]').length===0);
 for(let n=0;n<30&&mediaCalls<2;n++)await page.waitForTimeout(50);
 assert.equal(mediaCalls,2,'Solo dos archivos en vuelo mientras están detenidos.');assert.equal(maximum,2);
 assert.equal(await page.getByText('Cargando mensajes…',{exact:true}).count(),0,'El texto aparece antes de terminar los adjuntos.');
 releaseMedia();
 await page.getByLabel('Reintentar archivo',{exact:true}).waitFor();await page.getByLabel('Reintentar archivo',{exact:true}).click();
 await page.getByLabel('Reintentar archivo',{exact:true}).waitFor({state:'detached'});
 await page.getByLabel('Foto del chat',{exact:true}).waitFor();
 await page.waitForFunction(()=>{const image=document.querySelector('img[alt="Foto del chat"]');return image?.complete&&image.naturalWidth>0;});
 assert.ok(mediaCalls<30,'No descarga adjuntos fuera de pantalla.');assert.ok(maximum<=2);
 await page.getByLabel('Volver a los chats',{exact:true}).click();await page.getByText('Chat vacío',{exact:true}).click();
 await page.getByText('No se pudo cargar el historial',{exact:true}).waitFor();
 assert.equal(await page.getByText('Sin mensajes en esta conversación',{exact:true}).count(),0);
 failEmpty=false;await page.getByLabel('Reintentar historial',{exact:true}).click();
 await page.getByText('Sin mensajes en esta conversación',{exact:true}).waitFor();
 // Una respuesta tardía de otro hilo no cambia el historial abierto.
 await page.getByLabel('Volver a los chats',{exact:true}).click();
 historyGate=new Promise(resolve=>{releaseHistory=resolve;});holdHistory=true;
 await page.getByText('Historial grande',{exact:true}).click();await page.waitForTimeout(150);
 await page.getByLabel('Volver a los chats',{exact:true}).click();holdHistory=false;
 await page.getByText('Chat vacío',{exact:true}).click();await page.getByText('Sin mensajes en esta conversación',{exact:true}).waitFor();
 releaseHistory();await page.waitForTimeout(250);
 assert.equal(await page.getByText('Mensaje de prueba 99',{exact:true}).count(),0);assert.deepEqual(errors,[]);
 await page.screenshot({path:'/tmp/walkiet-history-empty.png'});
 console.log('OK UI historial: carga real, texto antes de adjuntos lentos, imagen renderizada, dos descargas visibles, reintento de archivo/historial, vacío solo confirmado y aislamiento entre hilos.');
}catch(error){for(const context of browser.contexts())for(const page of context.pages())await page.screenshot({path:'/tmp/walkiet-history-failure.png'}).catch(()=>{});throw error;}
finally{releaseHistory();releaseMedia();await browser.close();}
