import {alertContext,clearAlertContext} from './webAlertStore';
import type {WebAlertContext} from './webAlertStore';
export const WEB_PUSH_LOCK='walkiet-web-push-registration';
const trim=(value:string)=>value.replace(/\/+$/,'');
export const browserWebPushAvailable=()=>typeof window!=='undefined'&&window.isSecureContext&&'Notification' in window&&'PushManager' in window&&'serviceWorker' in navigator;
export function registrationLock<T>(work:()=>Promise<T>):Promise<T>{return navigator.locks?navigator.locks.request(WEB_PUSH_LOCK,work):work();}
export async function notificationWorker():Promise<ServiceWorkerRegistration>{
  const registration=await navigator.serviceWorker.register(new URL('./walkiet-notifications-sw.js',document.baseURI),{scope:new URL('./',document.baseURI).pathname,updateViaCache:'none'});
  if(registration.active)return registration;
  return new Promise((resolve,reject)=>{
    const worker=registration.installing||registration.waiting;
    const finish=()=>{if(registration.active){clearTimeout(timer);worker?.removeEventListener('statechange',finish);resolve(registration);}};
    const timer=setTimeout(()=>{worker?.removeEventListener('statechange',finish);reject(new Error('No se pudo iniciar el servicio de notificaciones. Recarga Walkiet.'));},10000);
    worker?.addEventListener('statechange',finish);finish();
  });
}
export function createWebPushRegistration(server:string,userId:string,token:string,current:()=>boolean){
  let owned:PushSubscription|null=null,authScope='',context:WebAlertContext|undefined;
  let pending:Promise<void>|null=null;
  const valid=()=>{
    if(!current())return false;
    try{const user=JSON.parse(localStorage.getItem('c5i_native_user')||'null');return user?.id===userId&&user?.authToken===token;}catch{return false;}
  };
  const request=async(action:string,data:object={})=>{
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    try{const response=await fetch(trim(server)+'/chat-web-push.php',{method:'POST',credentials:'omit',signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'text/plain;charset=UTF-8',Accept:'application/json'},body:JSON.stringify({action,...data})});
      const value=await response.json().catch(()=>null);if(!response.ok||value?.success!==true)throw new Error(value?.message||'No se pudo registrar este navegador.');return value;
    }finally{clearTimeout(timer);}
  };
  const identity=async()=>{
    if(!authScope){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));authScope=JSON.stringify([trim(server),userId,Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')]);}
    return authScope;
  };
  return {
    get context(){return context;},
    isCurrent:valid,
    enable(){
      if(pending)return pending;
      pending=registrationLock(async()=>{
        if(!valid())return;
        const key=await identity(),config=await request('config');
        if(!valid())return;
        if(typeof config.publicKey!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(config.publicKey))throw new Error('El servidor no confirmó las claves de los avisos web.');
        const worker=await notificationWorker();let subscription=await worker.pushManager.getSubscription();const previous=await alertContext();
        const bytes=Uint8Array.from(atob(config.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
        const oldKey=subscription?.options.applicationServerKey;
        if(subscription&&(previous?.authScope!==key||oldKey&&new Uint8Array(oldKey).some((v,i)=>v!==bytes[i]))){await subscription.unsubscribe();subscription=null;}
        if(!valid())return;
        subscription=subscription||await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});owned=subscription;
        const response=await request('register',{server:trim(server),subscription:subscription.toJSON()});
        if(!valid()){await request('unregister',{subscription:subscription.toJSON()}).catch(()=>{});return;}
        if(typeof response.bindingId!=='string'||!/^[a-f0-9]{32}$/.test(response.bindingId))throw new Error('El servidor no confirmó la suscripción web.');
        context={key:'active',authScope:key,scope:JSON.stringify([trim(server),userId]),bindingId:response.bindingId,server:trim(server),userId};
        await alertContext(context);
      }).finally(()=>{pending=null;});return pending;
    },
    async disable(){
      await pending?.catch(()=>{});
      await registrationLock(async()=>{
        const key=await identity(),active=await alertContext();
        let failure:unknown;
        if(owned)try{await request('unregister',{subscription:owned.toJSON()});}catch(cause){failure=cause;}
        if(active?.authScope===key){await clearAlertContext(key);const worker=await navigator.serviceWorker.getRegistration(new URL('./',document.baseURI));
          const subscription=await worker?.pushManager.getSubscription();if(subscription)await subscription.unsubscribe();
          for(const notification of await worker?.getNotifications()||[])notification.close();
        }
        owned=null;context=undefined;
        if(failure)throw failure;
      });
    },
  };
}
