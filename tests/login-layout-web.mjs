// Vista real compilada. Simula el viewport visual del teclado, no un teclado físico.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext();
 await context.route('**/walkiet.alwaysdata.net/**',r=>r.abort());
 await context.addInitScript(()=>{
  const viewport=new EventTarget();let height=null,top=0;
  Object.defineProperties(viewport,{height:{get:()=>height??innerHeight},offsetTop:{get:()=>top}});
  Object.defineProperty(window,'visualViewport',{configurable:true,value:viewport});
  window.keyboardViewport=(nextHeight,nextTop=0)=>{height=nextHeight;top=nextTop;viewport.dispatchEvent(new Event('resize'));viewport.dispatchEvent(new Event('scroll'));};
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(8000);
 await page.setViewportSize({width:1440,height:1000});await page.goto(process.env.ACCOUNT_UI_URL||'http://127.0.0.1:3002');
 const card=page.getByTestId('login-card'),scroll=page.getByTestId('login-scroll');await card.waitFor();
 const centered=async()=>{
  await page.waitForFunction(()=>{const card=document.querySelector('[data-testid="login-card"]').getBoundingClientRect(),view=visualViewport;return Math.abs(card.y+card.height/2-(view.offsetTop+view.height/2))<2;});
 };
 await centered();
 let box=await card.boundingBox();assert.ok(Math.abs(box.x+box.width/2-720)<2,'Centrado horizontal en escritorio.');
 await page.screenshot({path:'/tmp/walkiet-login-desktop-centered.png'});
 await page.setViewportSize({width:390,height:844});await centered();
 const identifier=page.getByPlaceholder('Ingresa tu teléfono o correo',{exact:true}),password=page.getByPlaceholder('Ingresa tu contraseña',{exact:true});
 await identifier.fill('7710000000');await password.fill('synthetic-password');
 // Safari/Chrome pueden reducir solo visualViewport y desplazarlo sin redimensionar window.
 await page.evaluate(()=>window.keyboardViewport(320,80));
 await page.waitForFunction(()=>{
  const input=document.activeElement.getBoundingClientRect(),view=visualViewport;
  return input.top>=view.offsetTop&&input.bottom<=view.offsetTop+view.height-8;
 });
 assert.equal(await page.evaluate(()=>innerHeight),844,'La prueba no redujo el viewport de diseño.');
 assert.ok(await scroll.evaluate(node=>node.scrollHeight>node.clientHeight),'Todo el formulario sigue accesible mediante scroll.');
 await page.screenshot({path:'/tmp/walkiet-login-keyboard-visible.png'});
 await page.evaluate(()=>{document.querySelector('input[placeholder="Ingresa tu teléfono o correo"]').focus();});
 await page.waitForFunction(()=>{const rect=document.activeElement.getBoundingClientRect();return rect.top>=visualViewport.offsetTop&&rect.bottom<=visualViewport.offsetTop+visualViewport.height;});
 await page.evaluate(()=>{document.activeElement.blur();window.keyboardViewport(null,0);});await centered();
 assert.equal(await identifier.inputValue(),'7710000000');assert.equal(await password.inputValue(),'synthetic-password');
 await page.setViewportSize({width:320,height:480});
 await page.getByText('Registrarse',{exact:true}).scrollIntoViewIfNeeded();assert.ok(await page.getByText('Registrarse',{exact:true}).isVisible());
 await identifier.scrollIntoViewIfNeeded();assert.ok(await identifier.isVisible());
 await page.setViewportSize({width:1440,height:1000});await centered();
 assert.deepEqual(errors,[]);
 console.log('PASS web real: centrado horizontal/vertical, viewport visual reducido y desplazado, cambio de campo con teclado, recenter sin perder datos y pantalla pequeña.');
 // Navegador sin VisualViewport: utiliza innerHeight y resize.
 const fallback=await browser.newContext();await fallback.route('**/walkiet.alwaysdata.net/**',r=>r.abort());
 await fallback.addInitScript(()=>Object.defineProperty(window,'visualViewport',{configurable:true,value:undefined}));
 const other=await fallback.newPage();await other.goto(process.env.ACCOUNT_UI_URL||'http://127.0.0.1:3002');await other.getByTestId('login-card').waitFor();
 await other.setViewportSize({width:390,height:350});
 await other.getByPlaceholder('Ingresa tu contraseña',{exact:true}).focus();
 await other.waitForFunction(()=>{const rect=document.activeElement.getBoundingClientRect();return rect.top>=0&&rect.bottom<=innerHeight;});
 console.log('PASS web sin VisualViewport: resize y desplazamiento del campo activo.');
}finally{await browser.close();}
