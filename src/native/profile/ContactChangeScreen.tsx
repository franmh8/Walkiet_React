import React,{useEffect,useMemo,useRef,useState} from 'react';
import {KeyboardAvoidingView,Platform,ScrollView,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {createSecurityApi} from '../../services/securityApi';
import {DialogAction} from '../components/TacticalDialog';
import {useAppTheme} from './AppTheme';
import {ProfileIcon} from './ProfileIcon';
import {createProfileStyles} from './profileStyles';
import {VerificationCodeInput} from './VerificationCodeInput';

export function ContactChangeScreen({mode,server,token,registeredEmail,onBack,onComplete}:{
  mode:'email'|'phone';server:string;token:string;registeredEmail:string|null;
  onBack:()=>void;onComplete:()=>Promise<void>;
}) {
  const {palette:p}=useAppTheme(),s=useMemo(()=>createProfileStyles(p),[p]);
  const api=useMemo(()=>createSecurityApi(server,token),[server,token]);
  const [draft,setDraft]=useState(''),[challenge,setChallenge]=useState(''),[code,setCode]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null),[cooldown,setCooldown]=useState(0);
  const alive=useRef(true),pending=useRef(false);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{if(cooldown>0){const id=setTimeout(()=>setCooldown(value=>Math.max(0,value-1)),1000);return()=>clearTimeout(id);}},[cooldown]);
  const email=mode==='email',value=email?draft.trim().toLowerCase():draft.replace(/[\s()+-]/g,'');
  const valid=email?/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value):/^\d{10}$/.test(value);
  const perform=async(work:()=>Promise<void>)=>{
    if(pending.current)return;pending.current=true;setBusy(true);setError(null);
    try{await work();}catch(cause){if(alive.current)setError(cause instanceof Error?cause.message:'No se pudo actualizar.');}
    finally{pending.current=false;if(alive.current)setBusy(false);}
  };
  const send=()=>perform(async()=>{
    const response=await(email?api.emailRequest(value):api.phoneRequest(value));
    if(alive.current){setChallenge(response.challenge_id);setCode('');setCooldown(response.resend_after||60);}
  });
  const verify=()=>perform(async()=>{
    await(email?api.emailVerify(challenge,code):api.phoneVerify(challenge,code));
    if(alive.current)await onComplete();
  });
  return <KeyboardAvoidingView style={s.screen} behavior={Platform.OS==='ios'?'padding':undefined}>
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled"><View style={s.content}>
      <View style={s.header}><TouchableOpacity accessibilityRole="button" accessibilityLabel="Volver a editar perfil" disabled={busy} style={s.back} onPress={onBack}><ProfileIcon name="arrow-left" size={20} color={p.text}/></TouchableOpacity><Text style={s.heading}>{email?'Correo electrónico':'Número de teléfono'}</Text></View>
      <View style={[s.card,s.settingsCard]}>
        {!challenge?<>
          <Text style={s.label}>{email?'Nuevo correo':'Nuevo teléfono'}</Text>
          <TextInput accessibilityLabel={email?'Nuevo correo':'Nuevo teléfono'} value={draft} onChangeText={setDraft} editable={!busy} style={s.input}
            autoCapitalize="none" autoCorrect={false} keyboardType={email?'email-address':'phone-pad'} maxLength={email?120:20} placeholderTextColor={p.muted} placeholder={email?'nombre@correo.com':'10 dígitos'}/>
          <Text style={s.description}>{email?'El código llegará al nuevo correo.':registeredEmail?'El código llegará a tu correo registrado.':'Primero registra y verifica un correo.'}</Text>
          <DialogAction label="Continuar" accessibilityLabel="Enviar código de verificación" busy={busy} disabled={!valid||!email&&!registeredEmail} onPress={()=>{void send();}}/>
        </>:<>
          <Text style={s.rowTitle}>Verifica el cambio</Text>
          <Text style={s.description}>{email?`Escribe el código enviado a ${value}.`:'Escribe el código enviado a tu correo registrado.'}</Text>
          <VerificationCodeInput key={challenge} disabled={busy} invalid={!!error} onChange={next=>{setCode(next);setError(null);}}/>
          <Text style={s.codeHint}>Caduca en 3 minutos · Máximo 5 intentos</Text>
          <TouchableOpacity accessibilityRole="link" accessibilityLabel="Reenviar código" disabled={busy||cooldown>0} style={s.resendLink} onPress={()=>{void send();}}><Text style={[s.resendLabel,{color:cooldown>0?p.muted:p.accent}]}>{cooldown>0?`Reenviar en ${cooldown}s`:'Reenviar código'}</Text></TouchableOpacity>
          <DialogAction label="Validar" accessibilityLabel="Verificar código" busy={busy} disabled={code.length!==6} onPress={()=>{void verify();}}/>
        </>}
        {error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      </View>
    </View></ScrollView>
  </KeyboardAvoidingView>;
}
