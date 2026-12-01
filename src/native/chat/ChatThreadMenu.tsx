import React,{useEffect,useRef,useState} from 'react';
import {Text} from 'react-native';
import type {Conversation} from '../NativeApp';
import {DialogAction,TacticalDialog} from '../components/TacticalDialog';
import {useAppTheme} from '../profile/AppTheme';

export function ChatThreadMenu({conversation,scope,onClose,onAction,confirmDelete = false}:{
  conversation:Conversation|null;scope:string;onClose:()=>void;confirmDelete?:boolean;
  onAction:(conversation:Conversation,action:'mute'|'hide',muted?:boolean)=>Promise<void>;
}) {
  const {palette}=useAppTheme();
  const [confirmation,setConfirmation]=useState<'hide'|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
  const running=useRef(false),active=useRef('');active.current=JSON.stringify([scope,conversation?.id,confirmDelete]);
  useEffect(()=>{setConfirmation(confirmDelete?'hide':null);setBusy(false);setError(null);running.current=false;},[scope,conversation?.id,confirmDelete]);
  if(!conversation)return null;
  const execute=async(action:'mute'|'hide')=>{
    if(running.current)return;const version=active.current;running.current=true;setBusy(true);setError(null);
    try{await onAction(conversation,action,!conversation.muted);if(active.current===version)onClose();}
    catch(cause){if(active.current===version)setError(cause instanceof Error?cause.message:'No se pudo aplicar el cambio.');}
    finally{if(active.current===version){running.current=false;setBusy(false);}}
  };
  return <TacticalDialog visible title={confirmation?'Eliminar chat de mi lista':conversation.name}
    tone={confirmation?'danger':'info'} busy={busy} onClose={()=>{if(!busy)onClose();}}
    description={confirmation?`Se quitará de tu lista y volverá si llegan mensajes nuevos.${conversation.type==='group'?' Seguirás en el grupo.':''}`:undefined}>
    {error&&<Text accessibilityRole="alert" style={{color:palette.danger}}>{error}</Text>}
    {confirmation?<DialogAction label="Eliminar chat" accessibilityLabel="Confirmar eliminación del chat" danger busy={busy} busyLabel="Eliminando…" onPress={()=>{void execute(confirmation);}}/>:<>
      <DialogAction label={conversation.muted?'Activar avisos':conversation.type==='group'?'Silenciar grupo':'Silenciar chat'} busy={busy} onPress={()=>{void execute('mute');}}/>
      <DialogAction label="Eliminar chat" secondary disabled={busy} onPress={()=>{setConfirmation('hide');setError(null);}}/>
    </>}
    <DialogAction label="Cancelar" secondary disabled={busy} onPress={()=>{if(confirmation&&!confirmDelete){setConfirmation(null);setError(null);}else onClose();}}/>
  </TacticalDialog>;
}
