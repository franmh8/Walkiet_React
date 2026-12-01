import {useEffect,useRef,useState} from 'react';
import type {AccountProfile} from './useAccountProfile';

export function useAutosaveName(account:AccountProfile) {
  const initial=account.user?.name || '';
  const [draft,setDraft]=useState(initial),[state,setState]=useState<'idle'|'saving'|'saved'|'error'>('idle');
  const [error,setError]=useState<string|null>(null);
  const current=useRef(account);current.current=account;
  const text=useRef(initial),saved=useRef(initial),mounted=useRef(true);
  const pending=useRef<Promise<boolean>|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const flush=async():Promise<boolean>=>{
    if(timer.current)clearTimeout(timer.current);
    if(pending.current){if(!await pending.current)return false;return flush();}
    const name=text.current.trim();
    if(name===saved.current)return true;
    if(!name){if(mounted.current){setError('Escribe tu nombre.');setState('error');}return false;}
    if(mounted.current){setState('saving');setError(null);}
    const work=(async()=>{
      try{
        const result=await current.current.update({name});
        if(result.user.name!==name)throw new Error('El servidor no guardó el nombre. Vuelve a intentarlo.');
        saved.current=result.user.name;
        if(mounted.current){setState(text.current.trim()===saved.current?'saved':'idle');}
        return true;
      }catch(cause){if(mounted.current){setState('error');setError(cause instanceof Error?cause.message:'No se pudo guardar el nombre.');}return false;}
      finally{pending.current=null;}
    })();
    pending.current=work;
    const success=await work;
    if(success&&text.current.trim()!==saved.current){if(mounted.current)timer.current=setTimeout(()=>{void flush();},800);else return flush();}
    return success;
  };
  useEffect(()=>{
    mounted.current=true;
    return()=>{mounted.current=false;if(timer.current)clearTimeout(timer.current);void flush();};
  },[]);
  const change=(value:string)=>{
    text.current=value;setDraft(value);setError(null);setState('idle');
    if(timer.current)clearTimeout(timer.current);
    timer.current=setTimeout(()=>{void flush();},800);
  };
  return {draft,change,flush,state,error};
}
