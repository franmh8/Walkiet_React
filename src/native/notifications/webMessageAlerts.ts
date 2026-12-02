import {claimAlertMessages} from './webAlertStore';
import {createWebPushRegistration,notificationWorker} from './webPushRegistration';
import type {ChatMessageDto} from '../../services/chatSyncApi';

export const WEB_CHAT_OPEN='walkiet-open-chat';
type Identity={server:string;userId:string};
type Intent=Identity&{kind:typeof WEB_CHAT_OPEN;threadId:string};
const normalize=(server:string)=>typeof server==='string'?server.trim().replace(/\/+$/,''):'';
export const webAlertScope=({server,userId}:Identity)=>JSON.stringify([normalize(server),userId]);
export function chatAlertIntent(data:unknown,identity:Identity):Intent|null {
  if(!data||typeof data!=='object')return null;
  const value=data as Intent;
  return value.kind===WEB_CHAT_OPEN&&value.userId===identity.userId&&normalize(value.server||'')===normalize(identity.server)&&
    typeof value.threadId==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(value.threadId)?value:null;
}
export function createWebMessageAlerts(identity:Identity&{token:string},options:{
  allowed:()=>boolean;sounds:()=>boolean;muted:(threadId:string)=>boolean;open:(threadId:string)=>void;
}) {
  const scope=webAlertScope(identity),owned=new Set<Notification>();
  let disposed=false,lifecycle=0;
  const push=createWebPushRegistration(identity.server,identity.userId,identity.token,()=>!disposed&&options.allowed());
  let worker:Promise<ServiceWorkerRegistration|null>|null=null;
  const eligible=()=>!disposed&&push.context&&push.isCurrent()&&options.allowed()&&Notification.permission==='granted';
  const background=()=>document.hidden||!document.hasFocus();
  const registration=()=>{
    if(!worker)worker='serviceWorker' in navigator?notificationWorker().catch(()=>null):Promise.resolve(null);
    return worker;
  };
  const close=()=>{
    for(const notification of owned)notification.close();owned.clear();
    const existing=worker||('serviceWorker' in navigator?navigator.serviceWorker.getRegistration(new URL('./',document.baseURI)):null);
    if(existing)void existing.then(async value=>{if(!value)return;for(const notification of await value.getNotifications())if(webAlertScope(notification.data||{})===scope)notification.close();}).catch(()=>{});
  };
  return {
    activate:()=>{disposed=false;++lifecycle;},
    enablePush:()=>push.enable(),disablePush:()=>push.disable(),
    isCurrent:()=>push.isCurrent(),
    close,dispose:()=>{disposed=true;const version=++lifecycle;close();queueMicrotask(()=>{if(disposed&&version===lifecycle)void push.disable().catch(()=>{});});},
    async notify(messages:ChatMessageDto[]) {
      if(!eligible()||!background())return;
      const candidates=[...new Map(messages.filter(message=>message.thread_id&&message.sender_id!==identity.userId&&!message.deleted&&!options.muted(message.thread_id)).map(message=>[message.id,message])).values()];
      if(!candidates.length)return;
      const fresh=await claimAlertMessages(scope,candidates);
      const groups=new Map<string,ChatMessageDto[]>();
      for(const message of fresh)if(message.thread_id)groups.set(message.thread_id,[...(groups.get(message.thread_id)||[]),message]);
      const registered=await registration();
      for(const [threadId,items] of groups){
        if(!eligible()||!background()||options.muted(threadId))continue;
        const data:Intent&{bindingId?:string}={kind:WEB_CHAT_OPEN,server:normalize(identity.server),userId:identity.userId,threadId,bindingId:push.context?.bindingId};
        const settings:NotificationOptions={body:items.length>1?`Tienes ${items.length} mensajes nuevos.`:'Tienes un mensaje nuevo.',
          tag:'walkiet-chat-'+scope+'-'+threadId,icon:new URL('./assets/favicon.png',document.baseURI).href,silent:!options.sounds(),data};
        if(registered?.active){await registered.showNotification('C5i Walkiet',settings);}
        else{const notification=new Notification('C5i Walkiet',settings);owned.add(notification);
          notification.onclick=()=>{if(eligible()){window.focus();options.open(threadId);}notification.close();owned.delete(notification);};
          notification.onclose=()=>owned.delete(notification);
        }
      }
    },
  };
}
