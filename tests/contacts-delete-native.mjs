// React and the real contact directory/API with a simulated native modal presenter.
// The iOS adapter rejects a second sibling presentation while a contact modal is open.
// All contacts and HTTP responses are synthetic; this does not access the user's agenda.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const iconNames=[...(await readFile('src/native/icons.tsx','utf8')).matchAll(/export const (\w+)/g)].map(match=>match[1]);
const bundle=await build({write:false,bundle:true,format:'iife',platform:'browser',define:{'process.env.NODE_ENV':'"production"'},stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import React from 'react';import {createRoot} from 'react-dom/client';import {View} from 'react-native-web';
import {ContactsScreen} from './src/native/contacts/ContactsScreen';
import {useContactsDirectory} from './src/native/contacts/useContactsDirectory';
window.platform='ios';window.nativeModals=new Set();window.presentationFailures=0;
window.deleteCalls=[];window.failDelete=false;window.pauseDelete=false;window.releaseDelete=null;
window.contacts=[{id:'contact-a',name:'Contacto Alfa',phone_number:'7710000001',callsign:'RADIO-0001',email:'',unit:'Pruebas',status:'offline'},
 {id:'contact-b',name:'Contacto Beta',phone_number:'7710000002',callsign:'RADIO-0002',email:'',unit:'Pruebas',status:'offline'}];
window.fetch=async(url,request={})=>{
 if(!String(url).startsWith('https://synthetic.example.test/api/contacts'))throw new Error('Unexpected test URL');
 if(!request.method||request.method==='GET')return Response.json({success:true,contacts:window.contacts,has_more:false,next_cursor:null});
 const data=JSON.parse(request.body);if(data.action!=='delete')throw new Error('Unexpected test mutation');
 window.deleteCalls.push(data.id);
 if(window.pauseDelete)await new Promise(resolve=>window.releaseDelete=resolve);
 if(window.failDelete)return Response.json({success:false,message:'No se pudo borrar el contacto de prueba.'},{status:503});
 window.contacts=window.contacts.filter(contact=>contact.id!==data.id);return Response.json({success:true,id:data.id});
};
let user='synthetic-user';let generation=0;const root=createRoot(document.getElementById('root'));
function App(){const directory=useContactsDirectory('https://synthetic.example.test',{userId:user,token:'synthetic-token-'+user});return <View style={{flex:1}}>
 <ContactsScreen visible serverUrl="https://synthetic.example.test" directory={directory} avatars={{}} onStartChat={()=>{}} onContactUpdated={()=>{}}/>
</View>;}
window.mount=platform=>{window.platform=platform;root.render(<App key={++generation}/>);};
window.switchAccount=()=>{user='another-user';root.render(<App key={generation}/>);};
`},plugins:[{name:'native-contact-adapters',setup(builder){
 builder.onResolve({filter:/^react-native$/},()=>({path:'react-native',namespace:'native-contacts'}));
 builder.onLoad({filter:/.*/,namespace:'native-contacts'},()=>({loader:'jsx',resolveDir:process.cwd(),contents:`
import React from 'react';import * as Web from 'react-native-web';export * from 'react-native-web';
export const Platform=new Proxy({}, {get:(_target,key)=>key==='OS'?window.platform:undefined});
const Owner=React.createContext(null);let nextId=0;
export function Modal({visible=true,children,transparent}){
 const owner=React.useContext(Owner),id=React.useRef(++nextId).current;const [presented,setPresented]=React.useState(false);
 React.useLayoutEffect(()=>{
  if(!visible)return;
  if(window.platform==='ios'&&!owner&&window.nativeModals.size){window.presentationFailures++;return;}
  window.nativeModals.add(id);setPresented(true);return()=>{window.nativeModals.delete(id);};
 },[visible,owner,id]);
 if(!visible||!presented)return null;
 return <Owner.Provider value={id}><Web.View dataSet={{nativeModal:id}} style={[Web.StyleSheet.absoluteFillObject,{zIndex:100+id,backgroundColor:transparent?'transparent':'white'}]}>{children}</Web.View></Owner.Provider>;
}
` }));
 builder.onResolve({filter:/(^|\/)AppTheme$/},()=>({path:'theme',namespace:'contact-theme'}));
 builder.onLoad({filter:/.*/,namespace:'contact-theme'},()=>({loader:'js',contents:`export function useAppTheme(){return {dark:false,palette:{background:'#f8fafc',card:'#ffffff',text:'#0f172a',secondary:'#475569',muted:'#64748b',border:'#e2e8f0',accent:'#691c32',soft:'#f8edf0',danger:'#ef254d',dangerSoft:'#fff1f2',input:'#f8fafc',control:'#691c32',shadow:'#0f172a'}};}` }));
 builder.onResolve({filter:/(^|\/)icons$/},()=>({path:'icons',namespace:'contact-icons'}));
 builder.onLoad({filter:/.*/,namespace:'contact-icons'},()=>({loader:'js',contents:iconNames.map(name=>'export const '+name+'=()=>null;').join('')}));
 builder.onResolve({filter:/(^|\/)PeerAvatar$/},()=>({path:'avatar',namespace:'contact-avatar'}));
 builder.onLoad({filter:/.*/,namespace:'contact-avatar'},()=>({loader:'jsx',resolveDir:process.cwd(),contents:`import React from 'react';import {View} from 'react-native-web';export function PeerAvatar({children,style}){return <View style={style}>{children}</View>;}` }));
}}]});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:430,height:932}}),errors=[];page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://localhost:3002/contacts-native-test',r=>r.fulfill({contentType:'text/html',body:'<style>html,body,#root{height:100%;margin:0}#root{display:flex;flex-direction:column}body{overflow:hidden}</style><div id="root"></div>'}));
 await page.goto('http://localhost:3002/contacts-native-test');await page.addScriptTag({content:bundle.outputFiles[0].text});
 await page.evaluate(()=>window.mount('ios'));await page.getByText('Contacto Alfa',{exact:true}).click();
 await page.getByText('Eliminar Contacto',{exact:true}).click();await page.getByLabel('Confirmar acción',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.nativeModals.size),1,'La confirmación usa la ventana de la ficha.');
 assert.equal(await page.evaluate(()=>window.presentationFailures),0);
 await page.getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal(await page.evaluate(()=>window.deleteCalls.length),0);
 await page.getByText('Eliminar Contacto',{exact:true}).click();await page.evaluate(()=>window.failDelete=true);
 await page.getByLabel('Confirmar acción',{exact:true}).click();await page.getByText('No se pudo borrar el contacto de prueba.',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.contacts.length),2,'El contacto se conserva si falla el servidor.');
 assert.equal(await page.evaluate(()=>window.nativeModals.size),1);await page.getByRole('button',{name:'Entendido',exact:true}).click();
 await page.getByText('Eliminar Contacto',{exact:true}).click();await page.evaluate(()=>{window.failDelete=false;window.pauseDelete=true;});
 await page.getByLabel('Confirmar acción',{exact:true}).evaluate(button=>{button.click();button.click();});
 await page.getByText('Eliminando…',{exact:true}).waitFor();assert.equal(await page.getByLabel('Confirmar acción',{exact:true}).getAttribute('aria-disabled'),'true');
 assert.deepEqual(await page.evaluate(()=>window.deleteCalls),['contact-a','contact-a'],'Un solo envío por confirmación, incluido el reintento después del fallo.');
 await page.evaluate(()=>{window.pauseDelete=false;window.releaseDelete();});
 await page.getByText('Contacto "Contacto Alfa" eliminado de la BD',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Entendido',exact:true}).click();await page.getByText('1 contactos cargados',{exact:true}).waitFor();
 assert.equal(await page.getByText('Contacto Alfa',{exact:true}).count(),0);assert.equal(await page.evaluate(()=>window.nativeModals.size),0);

 await page.getByText('Contacto Beta',{exact:true}).click();await page.getByText('Editar',{exact:true}).click();
 await page.getByPlaceholder('Ej. Juan Carlos',{exact:true}).fill('Borrador conservado');
 await page.getByText('Eliminar Contacto',{exact:true}).click();await page.getByRole('button',{name:'Cancelar',exact:true}).click();
 assert.equal(await page.getByPlaceholder('Ej. Juan Carlos',{exact:true}).inputValue(),'Borrador conservado');
 await page.getByText('Eliminar Contacto',{exact:true}).click();await page.getByLabel('Confirmar acción',{exact:true}).click();
 await page.getByText('Contacto "Contacto Beta" eliminado de la BD',{exact:true}).waitFor();await page.getByRole('button',{name:'Entendido',exact:true}).click();
 await page.getByText('0 contactos cargados',{exact:true}).waitFor();assert.deepEqual(await page.evaluate(()=>window.contacts),[]);
 assert.equal(await page.evaluate(()=>window.presentationFailures),0,'No hay presentaciones nativas bloqueadas en detalle, edición, error o éxito.');
 console.log('PASS iOS: confirmación accesible en ficha/edición, cancelar conserva contacto/borrador, error conserva contacto, doble pulsación no duplica el envío y éxito actualiza la lista.');

 await page.evaluate(()=>{window.contacts=[{id:'contact-c',name:'Contacto Cambio',phone_number:'7710000003',callsign:'RADIO-0003',email:'',unit:'Pruebas',status:'offline'}];window.mount('ios');});
 await page.getByText('Contacto Cambio',{exact:true}).click();await page.getByText('Eliminar Contacto',{exact:true}).click();
 const before=await page.evaluate(()=>window.deleteCalls.length);await page.evaluate(()=>window.switchAccount());
 await page.getByLabel('Confirmar acción',{exact:true}).waitFor({state:'detached'});assert.equal(await page.evaluate(()=>window.deleteCalls.length),before);
 assert.equal(await page.evaluate(()=>window.nativeModals.size),0,'Cambiar de cuenta cierra la ficha y su confirmación.');
 for(const platform of ['android','web']){
  await page.evaluate(platform=>window.mount(platform),platform);await page.getByText('Contacto Cambio',{exact:true}).click();
  await page.getByText('Eliminar Contacto',{exact:true}).click();await page.getByLabel('Confirmar acción',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.nativeModals.size),2,'Se mantiene la presentación existente en '+platform);
  await page.getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal(await page.evaluate(()=>window.deleteCalls.length),before);
  await page.getByLabel('Cerrar detalle del contacto',{exact:true}).click();
 }
 assert.deepEqual(errors,[]);console.log('PASS: cambio de cuenta cancela la confirmación pendiente y Android/web conservan su presentación.');
}finally{await browser.close();}
