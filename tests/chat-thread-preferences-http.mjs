import assert from 'node:assert/strict';
const base=process.env.THREAD_TEST_BACKEND;
if(base!=='http://127.0.0.1:8113')throw new Error('Usa solo la fixture contacts_test_thread_actions local.');
async function request(user,action,data){
 const response=await fetch(base+'/chat-sync.php'+(data===undefined?'?'+new URLSearchParams({action}):''),{
  method:data===undefined?'GET':'POST',headers:{...(user?{Authorization:'Bearer '+user.repeat(64)}:{}),'Content-Type':'text/plain'},
  ...(data===undefined?{}:{body:JSON.stringify({action,...data})}),
 });
 return {...await response.json(),httpStatus:response.status};
}
const list=async user=>(await request(user,'threads')).threads;
assert.equal((await request(null,'threads')).httpStatus,401);
let threads=await list('a');assert.equal(threads.length,4);assert.equal(threads.find(t=>t.id==='pref-group').muted,false);
assert.ok((await request('a','threads')).features.includes('threadPreferences'));
assert.ok((await request('a','threads')).features.includes('allThreadPreferences'));
assert.equal((await request('a','thread_settings',{thread_id:'pref-group',muted:'true'})).httpStatus,422);
assert.equal((await request('c','thread_settings',{thread_id:'pref-group',muted:true})).httpStatus,403);
assert.equal((await request('c','hide_thread',{thread_id:'pref-group'})).httpStatus,403);
assert.equal((await request('c','thread_settings',{thread_id:'pref-direct',muted:true})).httpStatus,403);
assert.equal((await request('c','hide_thread',{thread_id:'pref-direct'})).httpStatus,403);
assert.equal((await request('a','thread_settings',{thread_id:'pref-direct',muted:true})).httpStatus,200);
assert.equal((await list('a')).find(t=>t.id==='pref-direct').muted,true);assert.equal((await list('b')).find(t=>t.id==='pref-direct').muted,false);
assert.equal((await request('a','hide_thread',{thread_id:'pref-direct'})).httpStatus,200);
assert.equal((await list('a')).some(t=>t.id==='pref-direct'),false);assert.equal((await list('b')).some(t=>t.id==='pref-direct'),true);
assert.ok((await request('a','threads')).mutedThreadIds.includes('pref-direct'),'El silencio de chats ocultos se carga al reiniciar.');
assert.ok((await request('a','inbox')).mutedThreadIds.includes('pref-direct'),'La bandeja aplica el silencio antes de avisar mensajes nuevos.');
assert.equal((await request('b','inbox')).mutedThreadIds.includes('pref-direct'),false,'Las preferencias del otro participante son privadas.');
await request('b','send',{thread_id:'pref-direct',mediaType:'text',text:'El chat individual vuelve con un mensaje nuevo'});
assert.equal((await list('a')).find(t=>t.id==='pref-direct').muted,true,'El chat individual vuelve con su preferencia de silencio conservada.');
assert.equal((await request('a','delete_group',{thread_id:'pref-group'})).httpStatus,405,'La acción solicitada no borra el grupo para los demás.');
let saved=await request('a','thread_settings',{thread_id:'pref-group',muted:true,user_id:'pref-b'});assert.equal(saved.httpStatus,200);assert.equal(saved.muted,true);
assert.equal((await list('a')).find(t=>t.id==='pref-group').muted,true);assert.equal((await list('b')).find(t=>t.id==='pref-group').muted,false);
assert.equal((await list('a')).find(t=>t.id==='pref-empty').muted,false);
let push=await(await fetch(base+'/push-test.php')).json();assert.equal(push.some(p=>p.data.recipientUserId==='pref-a'),false,'El grupo silenciado no genera avisos push.');
await request('a','thread_settings',{thread_id:'pref-group',muted:false});
push=await(await fetch(base+'/push-test.php')).json();assert.equal(push.some(p=>p.data.recipientUserId==='pref-a'),true);
saved=await request('a','hide_thread',{thread_id:'pref-group'});assert.equal(saved.httpStatus,200);assert.equal(saved.hidden,true);
assert.equal((await list('a')).some(t=>t.id==='pref-group'),false);assert.equal((await list('a')).some(t=>t.id==='pref-group'),false,'No reaparece en el siguiente sondeo.');
assert.equal((await list('b')).some(t=>t.id==='pref-group'),true);assert.equal((await request('a','messages',{thread_id:'pref-group'})).httpStatus,405);
let response=await fetch(base+'/chat-sync.php?action=messages&thread_id=pref-group',{headers:{Authorization:'Bearer '+'a'.repeat(64)}});assert.equal(response.status,200,'Ocultar el chat conserva la membresía y su historial.');
let sent=await request('b','send',{thread_id:'pref-group',mediaType:'text',text:'Nuevo mensaje tras ocultar'});assert.equal(sent.httpStatus,201);
assert.equal((await list('a')).some(t=>t.id==='pref-group'),true,'Un mensaje nuevo vuelve a mostrar el chat.');
assert.equal((await request('a','delete',{thread_id:'pref-group',message_id:sent.id,scope:'me'})).httpStatus,200);
await request('a','hide_thread',{thread_id:'pref-group'});assert.equal((await list('a')).some(t=>t.id==='pref-group'),false,'Respeta el último mensaje visible de cada cuenta.');
await request('a','hide_thread',{thread_id:'pref-empty'});assert.equal((await list('a')).some(t=>t.id==='pref-empty'),false);
await request('b','send',{thread_id:'pref-empty',mediaType:'text',text:'Primer mensaje del grupo vacío'});assert.equal((await list('a')).some(t=>t.id==='pref-empty'),true);
const linked=(await list('a')).find(t=>t.name==='Canal de prueba');assert.ok(linked);
await request('a','hide_thread',{thread_id:linked.id});assert.equal((await list('a')).some(t=>t.id===linked.id),false);
assert.equal((await list('b')).some(t=>t.id===linked.id),true);assert.equal((await list('a')).some(t=>t.id===linked.id),false,'El enlace de canal no restaura un chat oculto.');
assert.equal((await list('b')).find(t=>t.id==='pref-group').participantCount,2);
console.log('OK PHP/MySQL: preferencias por cuenta, validación/autorización, push silenciado, chat oculto persistente, historial/membresía conservados y reaparición por mensaje nuevo.');
