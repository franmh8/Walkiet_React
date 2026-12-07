import assert from 'node:assert/strict';
import {createChannelsApi} from '../src/services/channelsApi';
import {createRegistrationApi} from '../src/services/registrationApi';
const response=(value:object)=>new Response(JSON.stringify(value),{status:200});
const channel={id:'test',name:'Canal',pin:'1234',member_count:1,is_owner:true};
for(const permissions of[undefined,null,{manage_channels:'true'},{manage_channels:false}]){
 const api=createChannelsApi('https://example.test','a'.repeat(64),async()=>response({success:true,channels:[channel],permissions}));
 assert.equal((await api.directory()).canManageChannels,false,'No concede permiso por creador, ausencia de contrato ni valores ambiguos.');assert.equal((await api.list()).length,1);
}
const admin=createChannelsApi('https://example.test','a'.repeat(64),async()=>response({success:true,channels:[],permissions:{manage_channels:true}}));assert.equal((await admin.directory()).canManageChannels,true);
const previous=createRegistrationApi('https://example.test',async()=>response({success:true,challenge_id:'b'.repeat(64),resend_after:60}));
await previous.sendCode('user@example.test','7710000000');
await assert.rejects(()=>previous.sendCode('admin@example.test','7710000000',{account_type:'admin',invitation_code:'c'.repeat(64)}),/Actualiza los PHP/);
console.log('OK cliente: permiso confirmado explícitamente por servidor, compatibilidad de usuarios normales y rechazo de registro admin sobre PHP anterior.');
