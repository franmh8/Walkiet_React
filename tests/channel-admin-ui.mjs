import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import {createRequire} from 'node:module';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ADMIN_TEST_BACKEND,socket=process.env.CONTACTS_TEST_SOCKET,php=process.env.TEST_PHP;
if(base!=='http://127.0.0.1:8120'||!socket?.startsWith('/tmp/')||!php)throw Error('Solo contacts_test_admin local.');
const db=await mysql.createConnection({socketPath:socket,user:'root',database:'contacts_test_admin'});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
const errors=[];
const setup=async()=>{
 const context=await browser.newContext({viewport:{width:430,height:932}});
 await context.route('**/walkiet.alwaysdata.net/**',r=>r.abort());
 await context.route('**/api/ptt',r=>r.fulfill({status:503,json:{success:false,message:'Radio de prueba detenida'}}));
 await context.addInitScript(server=>localStorage.setItem('c5i_native_server_url',server),base);
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(process.env.ADMIN_UI_URL||'http://127.0.0.1:3002');return page;
};
const login=async(page,phone,password='admin-test-password')=>{
 await page.getByPlaceholder('Ingresa tu teléfono o correo',{exact:true}).fill(phone);await page.getByPlaceholder('Ingresa tu contraseña',{exact:true}).fill(password);
 await page.getByText('Iniciar Sesión',{exact:true}).click();await page.getByText('PTT',{exact:true}).waitFor();await page.getByText('Grupos',{exact:true}).click();
};
try{
 const [leftovers]=await db.query("SELECT id FROM channels WHERE name='Canal prueba de permisos' AND access_code='9331'");
 for(const channel of leftovers)await fetch(base+'/channels.php',{method:'POST',headers:{Authorization:'Bearer '+'a'.repeat(64),'Content-Type':'text/plain'},body:JSON.stringify({action:'delete',id:channel.id})});
 const a=await setup();await login(a,'7710000951');await a.getByLabel('Crear un nuevo canal táctico',{exact:true}).click();
 await a.getByLabel('Nombre del grupo',{exact:true}).fill('Canal prueba de permisos');await a.getByLabel('PIN del nuevo grupo',{exact:true}).fill('9331');
 await a.getByText('CREAR Y SINTONIZAR CANAL',{exact:true}).click();await a.getByText('COMENZAR A TRANSMITIR',{exact:true}).click();await a.getByText('Grupos',{exact:true}).click();
 const b=await setup();await login(b,'7710000952');
 const [existing]=await db.query("SELECT c.name FROM channels c JOIN channel_members m ON m.channel_id=c.id WHERE m.user_id='admin-b'");
 await b.getByText(existing[0]?.name||'Únete a un canal con su PIN o QR.',{exact:true}).waitFor();
 assert.equal(await b.getByLabel('Crear un nuevo canal táctico',{exact:true}).count(),0);assert.equal(await b.getByText('Crear Canal',{exact:true}).count(),0);
 await b.getByLabel('Unirse a un canal con PIN o QR',{exact:true}).click();await b.getByLabel('PIN para unirse al grupo',{exact:true}).fill('9331');await b.getByText('UNIRME AL CANAL',{exact:true}).click();
 await b.getByText('COMENZAR A TRANSMITIR',{exact:true}).click();await b.getByText('Grupos',{exact:true}).click();
 const [[joined]]=await db.query("SELECT id FROM channels WHERE name='Canal prueba de permisos' AND access_code='9331'");
 await b.getByTestId('channel-'+joined.id).getByLabel('Ver código QR y configuración del canal',{exact:true}).click();assert.equal(await b.getByText('Eliminar Grupo',{exact:true}).count(),0);
 await b.getByText('Salir del Grupo',{exact:true}).click();await b.getByText('ENTENDIDO',{exact:true}).click();
 await db.query("INSERT INTO account_administrators(user_id) VALUES('admin-b')");
 await b.getByLabel('Crear un nuevo canal táctico',{exact:true}).waitFor({timeout:12000});
 await db.query("DELETE FROM account_administrators WHERE user_id='admin-b'");
 await b.getByLabel('Crear un nuevo canal táctico',{exact:true}).waitFor({state:'detached',timeout:12000});
 await a.getByLabel('Crear un nuevo canal táctico',{exact:true}).click();await a.getByLabel('Nombre del grupo',{exact:true}).fill('No debe guardarse');
 await db.query("DELETE FROM account_administrators WHERE user_id='admin-a'");
 await a.getByLabel('Nombre del grupo',{exact:true}).waitFor({state:'detached',timeout:12000});
 await a.screenshot({path:'/tmp/walkiet-channel-user-permissions.png'});
 await db.query("INSERT INTO account_administrators(user_id) VALUES('admin-a')");

 const p=await setup();await p.getByText('Registrarse',{exact:true}).click();
 assert.equal(await p.getByRole('radio',{name:'Usuario',exact:true}).getAttribute('aria-checked'),'true');
 await p.getByRole('radio',{name:'Administrador',exact:true}).click();await p.getByLabel('Código de invitación de administrador',{exact:true}).waitFor();
 const email='admin-ui@example.test',phone='7710090090',password='Synthetic-password-28!';
 await p.getByPlaceholder('Roberto Morales',{exact:true}).fill('Invitado Navegador');await p.getByPlaceholder('7712345678',{exact:true}).fill(phone);
 await p.getByPlaceholder('usuario@dominio.com',{exact:true}).fill(email);await p.getByPlaceholder('Contraseña',{exact:true}).fill(password);await p.getByPlaceholder('Repite',{exact:true}).fill(password);
 await p.getByText('Continuar',{exact:true}).click();await p.getByText('Pega el código de invitación que recibiste para este correo.',{exact:true}).waitFor();
 await p.getByLabel('Código de invitación de administrador',{exact:true}).fill('f'.repeat(64));await p.getByText('Continuar',{exact:true}).click();
 await p.getByText('La invitación no es válida para este correo, caducó o ya se usó.',{exact:true}).waitFor();
 const {stdout}=await promisify(execFile)(php,['/tmp/walkiet-admin-backend/scripts/channel-admin.php','invite',email],{env:{...process.env,CONTACTS_TEST_DSN:`mysql:unix_socket=${socket};dbname=contacts_test_admin;charset=utf8mb4`,CONTACTS_TEST_USER:'root'}});
 const code=stdout.match(/^[a-f0-9]{64}$/m)?.[0];assert.ok(code);
 await db.query('DELETE FROM security_rate_limits');await p.getByLabel('Código de invitación de administrador',{exact:true}).fill(code);
 await p.screenshot({path:'/tmp/walkiet-admin-registration.png'});
 await p.getByText('Continuar',{exact:true}).click();await p.getByText('Verificar correo',{exact:true}).waitFor();
 const message=(await(await fetch('http://127.0.0.1:8110/test/events')).json()).filter(m=>m.to===email).at(-1);assert.ok(message?.code);
 for(let i=0;i<6;i++)await p.getByLabel(`Dígito ${i+1} del código`,{exact:true}).fill(message.code[i]);
 await p.getByText('Validar',{exact:true}).click();await p.getByText('¡Registro completado! Tu correo quedó verificado. Ya puedes iniciar sesión.',{exact:true}).waitFor();
 await login(p,phone,password);await p.getByLabel('Crear un nuevo canal táctico',{exact:true}).waitFor();await p.getByLabel('Unirse a un canal con PIN o QR',{exact:true}).waitFor();
 // Pasar a una cuenta normal no conserva los controles administrativos.
 await p.getByText('Perfil',{exact:true}).click();await p.getByLabel('Cerrar sesión',{exact:true}).click();await login(p,'7710000953');
 await p.getByText('Únete a un canal con su PIN o QR.',{exact:true}).waitFor();assert.equal(await p.getByLabel('Crear un nuevo canal táctico',{exact:true}).count(),0);
 assert.deepEqual(errors,[]);
 console.log('OK UI real: usuario solo se une/sale, administrador crea, permisos actualizados sin reingresar, revocación cierra editor, registro con Usuario/Administrador, invitación+OTP reales de prueba, permisos nuevos y cambio de cuenta aislado.');
}catch(error){for(const context of browser.contexts())for(const page of context.pages())await page.screenshot({path:'/tmp/walkiet-admin-ui-failure-'+browser.contexts().indexOf(context)+'.png'}).catch(()=>{});throw error;}
finally{await db.query("INSERT IGNORE INTO account_administrators(user_id) VALUES('admin-a')");await browser.close();await db.end();}
