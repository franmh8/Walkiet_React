import {useCallback, useEffect, useMemo, useState} from 'react';
import type {createChatSyncApi} from '../../services/chatSyncApi';

type Attachment = {url?: string; error?: string};
type Message = {id: string; mediaPending?: boolean; mediaUrl?: string};
// Descarga como máximo dos adjuntos visibles; nunca bloquea el texto ni el sondeo.
export function useChatMedia(api: ReturnType<typeof createChatSyncApi> | null, threadId: string | undefined, messages: Message[], visibleIds: string[]) {
  const scope=useMemo(()=>({api,threadId,results:new Map<string,Attachment>(),running:new Set<string>(),disposed:false}),[api,threadId]);
  const [,redraw]=useState(0);
  useEffect(()=>{scope.disposed=false;return()=>{scope.disposed=true;};},[scope]);
  useEffect(()=>{
    if(!api||!threadId||scope.disposed)return;
    const candidates=messages.filter(m=>m.mediaPending&&!m.mediaUrl&&visibleIds.includes(m.id)&&!scope.results.has(m.id)&&!scope.running.has(m.id));
    for(const message of candidates.slice(0,Math.max(0,2-scope.running.size))){
      scope.running.add(message.id);
      void api.loadMessageMedia(threadId,message.id).then(result=>{
        if(scope.disposed)return;
        scope.results.set(message.id,result.mediaUrl?{url:result.mediaUrl}:{error:'El archivo ya no está disponible.'});
      }).catch(()=>{
        if(!scope.disposed)scope.results.set(message.id,{error:'No se pudo cargar el archivo.'});
      }).finally(()=>{scope.running.delete(message.id);if(!scope.disposed)redraw(n=>n+1);});
    }
  });
  const retry=useCallback((id:string)=>{scope.results.delete(id);redraw(n=>n+1);},[scope]);
  return {attachments:scope.results,retry};
}
