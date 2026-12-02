import {browserWebPushAvailable} from '../notifications/webPushRegistration';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {chatAlertIntent,createWebMessageAlerts} from '../notifications/webMessageAlerts';
import type {ChatMessageDto} from '../../services/chatSyncApi';
export function useRadioNotifications(server:string,token:string,userId:string,onOpen:(channelId:string)=>void,allowed=false,sounds=true,isChatMuted:(threadId:string)=>boolean=()=>false,onOpenChat:(threadId:string)=>void=()=>{}) {
  const available=browserWebPushAvailable();
  const [permission,setPermission]=useState<NotificationPermission>(available?Notification.permission:'default');
  const [registered,setRegistered]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
  const live=useRef({allowed,sounds,isChatMuted,onOpen,onOpenChat});live.current={allowed,sounds,isChatMuted,onOpen,onOpenChat};
  const enabling=useRef(false);
  const active=useRef(''),scope=JSON.stringify([server,userId,token]);active.current=scope;
  const radioAlerts=useRef(new Set<Notification>());
  const messages=useMemo(()=>available&&userId&&token?createWebMessageAlerts({server,userId,token},{
    allowed:()=>active.current===scope&&(live.current.allowed||enabling.current),
    sounds:()=>live.current.sounds,muted:id=>live.current.isChatMuted(id),open:id=>live.current.onOpenChat(id),
  }):null,[available,scope]);
  const enable=useCallback(async()=>{
    if(!available){setError('Este navegador no admite avisos. Usa HTTPS o la app instalada.');return false;}
    const version=active.current;setBusy(true);setError(null);
    try{const value=await Notification.requestPermission();if(active.current!==version)return false;setPermission(value);
      if(value!=='granted'){setError('Autoriza las notificaciones en los permisos del navegador.');return false;}
      enabling.current=true;await messages?.enablePush();if(active.current!==version)return false;setRegistered(true);return true;
    }catch(cause){if(active.current===version)setError(cause instanceof Error?cause.message:'No se pudieron activar los avisos web.');return false;}
    finally{if(active.current===version)setBusy(false);enabling.current=false;}
  },[available,messages]);
  const close=useCallback(()=>{messages?.close();for(const notification of radioAlerts.current)notification.close();radioAlerts.current.clear();},[messages]);
  const disable=useCallback(async()=>{close();setError(null);try{await messages?.disablePush();setRegistered(false);return true;}catch{setError('No se pudieron desactivar los avisos web.');return false;}},[close,messages]);
  useEffect(()=>{messages?.activate();setRegistered(false);setError(null);setBusy(false);return()=>{messages?.dispose();for(const notification of radioAlerts.current)notification.close();radioAlerts.current.clear();};},[messages]);
  useEffect(()=>{
    const check=()=>{if(available)setPermission(Notification.permission);if(!document.hidden&&document.hasFocus())close();};
    window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
    const receive=(event:MessageEvent)=>{
      if(event.data?.kind==='walkiet-message-arrived'&&messages?.isCurrent()&&chatAlertIntent({...event.data,kind:'walkiet-open-chat'},{server,userId})){window.dispatchEvent(new Event('walkiet-message-arrived'));return;}
      const intent=chatAlertIntent(event.data,{server,userId});if(messages?.isCurrent()&&intent){window.focus();live.current.onOpenChat(intent.threadId);}};
    navigator.serviceWorker?.addEventListener('message',receive);
    if(messages?.isCurrent()&&window.location.hash.startsWith('#walkiet-chat=')){
      try{const intent=chatAlertIntent(JSON.parse(decodeURIComponent(window.location.hash.slice('#walkiet-chat='.length))),{server,userId});
        if(intent){history.replaceState(null,'',window.location.pathname+window.location.search);live.current.onOpenChat(intent.threadId);}
      }catch{/* No abrir datos de un enlace inválido. */}
    }
    return()=>{window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);navigator.serviceWorker?.removeEventListener('message',receive);};
  },[available,messages,server,userId,close,allowed,permission]);
  useEffect(()=>{if(!allowed||permission!=='granted')close();},[allowed,permission,close]);
  useEffect(()=>{
    if(!messages||!allowed||permission!=='granted')return;
    let alive=true;void messages.enablePush().then(()=>{if(alive)setRegistered(true);}).catch(cause=>{if(alive)setError(cause instanceof Error?cause.message:'No se pudieron registrar los avisos web.');});
    return()=>{alive=false;};
  },[messages,allowed,permission]);
  const notifyMessages=useCallback((incoming:ChatMessageDto[])=>{void messages?.notify(incoming).catch(()=>{if(active.current===scope)setError('No se pudo mostrar un aviso de mensaje. Revisa los permisos del navegador.');});},[messages,scope]);
  const notify=useCallback((names:string[],channelId:string)=>{
    if(!available||!live.current.allowed||Notification.permission!=='granted'||!names.length||!document.hidden)return;
    try{const notification=new Notification('Actividad de radio',{body:`${names.join(', ')} está hablando en tu grupo`,tag:'walkiet-'+channelId,silent:!live.current.sounds});
      radioAlerts.current.add(notification);notification.onclick=()=>{if(active.current===scope){window.focus();live.current.onOpen(channelId);}notification.close();radioAlerts.current.delete(notification);};
      setTimeout(()=>{notification.close();radioAlerts.current.delete(notification);},8000);
    }catch{setError('No se pudo mostrar el aviso de radio.');}
  },[available,scope]);
  return {enabled:allowed&&registered&&permission==='granted',busy,available,unavailableReason:available?null:'Los avisos web requieren HTTPS y un navegador compatible con Web Push.',error,enable,disable,notify,notifyMessages};
}
export type RadioNotifications=ReturnType<typeof useRadioNotifications>;
