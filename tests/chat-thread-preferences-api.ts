import assert from 'node:assert/strict';
import {createChatSyncApi} from '../src/services/chatSyncApi';
const thread={id:'group',type:'group',name:'Grupo',muted:false};let supported=true,lie=false,fail=false,muted=false;
const writes:string[]=[];
const api=createChatSyncApi('https://synthetic.example.test','synthetic-token',async(_url,options)=>{
 const data=options?.body?JSON.parse(String(options.body)):null;
 if(!data)return Response.json({success:true,threads:[{...thread,muted}],features:supported?['threadPreferences','allThreadPreferences']:[]});
 writes.push(data.action);if(fail)return Response.json({success:false,message:'Sin conexión con la base de prueba'},{status:503});
 if(data.action==='thread_settings'){if(!lie)muted=data.muted;return Response.json({success:true,thread_id:lie?'other':data.thread_id,muted});}
 return Response.json({success:true,thread_id:lie?'other':data.thread_id,hidden:true});
});
await api.listThreads();assert.equal(api.isThreadMuted('group'),false);
await api.setThreadMuted('group',true);assert.equal(api.isThreadMuted('group'),true);
await api.listThreads();assert.equal(api.isThreadMuted('group'),true);
lie=true;await assert.rejects(api.setThreadMuted('group',false),/no confirmó/);assert.equal(api.isThreadMuted('group'),true);
await assert.rejects(api.removeChat('group'),/no confirmó/);
lie=false;fail=true;await assert.rejects(api.setThreadMuted('group',false),/base de prueba/);assert.equal(api.isThreadMuted('group'),true);
fail=false;await api.setThreadMuted('group',false);assert.equal(api.isThreadMuted('group'),false);await api.removeChat('group');
supported=false;await api.listThreads();const before=writes.length;await assert.rejects(api.setThreadMuted('group',true),/migración 013/);await assert.rejects(api.removeChat('group'),/migración 013/);assert.equal(writes.length,before);
// Una respuesta de sondeo previa a guardar no puede revertir el silencio confirmado.
let resolveRead:((value:Response)=>void)|undefined;
const racing=createChatSyncApi('https://synthetic.example.test','synthetic-token',async(_url,options)=>{
 if(options?.body){const data=JSON.parse(String(options.body));return Response.json({success:true,thread_id:data.thread_id,muted:data.muted});}
 return new Promise<Response>(resolve=>{resolveRead=resolve;});
});
let read=racing.listThreads();resolveRead!(Response.json({success:true,threads:[thread],features:['threadPreferences','allThreadPreferences']}));await read;
read=racing.listThreads();await racing.setThreadMuted('group',true);resolveRead!(Response.json({success:true,threads:[thread],features:['threadPreferences','allThreadPreferences']}));await read;
assert.equal(racing.isThreadMuted('group'),true);
const another=createChatSyncApi('https://synthetic.example.test','another-token',async()=>Response.json({success:true,threads:[thread],features:['threadPreferences','allThreadPreferences']}));await another.listThreads();assert.equal(another.isThreadMuted('group'),false);
const legacy=createChatSyncApi('https://synthetic.example.test','legacy-token',async()=>Response.json({success:true,threads:[thread],features:['threadPreferences']}));
await legacy.listThreads();await assert.rejects(legacy.setThreadMuted('group',true),/PHP/);
let allMuted=['hidden-direct'];
const hidden=createChatSyncApi('https://synthetic.example.test','hidden-token',async(url)=>Response.json(String(url).includes('action=inbox')
  ?{success:true,messages:[],mutedThreadIds:allMuted}
  :{success:true,threads:[],features:['threadPreferences','allThreadPreferences'],mutedThreadIds:allMuted}));
await hidden.listThreads();assert.equal(hidden.isThreadMuted('hidden-direct'),true,'El silencio se carga aunque el chat esté oculto de la lista.');
await hidden.inbox();assert.equal(hidden.isThreadMuted('hidden-direct'),true);
allMuted=[];await hidden.inbox();assert.equal(hidden.isThreadMuted('hidden-direct'),false,'El sondeo recibe cambios hechos desde otro dispositivo.');
console.log('OK API: confirmación exacta, sin éxitos locales ante errores, backend anterior claro, cuentas aisladas y sondeos tardíos sin revertir el silencio.');
