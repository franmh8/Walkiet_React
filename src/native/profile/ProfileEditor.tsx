import React,{useMemo,useState} from 'react';
import {ActivityIndicator,Image,KeyboardAvoidingView,Platform,ScrollView,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {DialogAction,TacticalDialog} from '../components/TacticalDialog';
import {ContactChangeScreen} from './ContactChangeScreen';
import {useAppTheme} from './AppTheme';
import {ProfileIcon} from './ProfileIcon';
import {createProfileStyles} from './profileStyles';
import {pickAvatar} from './pickAvatar';
import {useAutosaveName} from './useAutosaveName';
import type {AccountProfile} from './useAccountProfile';

export function ProfileEditor({account,server,token,onBack}:{account:AccountProfile;server:string;token:string;onBack:()=>void}) {
  const {palette:p}=useAppTheme(),s=useMemo(()=>createProfileStyles(p),[p]);
  const name=useAutosaveName(account),[contact,setContact]=useState<'email'|'phone'|null>(null);
  const [photo,setPhoto]=useState(false),[picking,setPicking]=useState(false),[error,setError]=useState<string|null>(null);
  const busy=account.busy||picking,initial=(account.user?.name||'').trim().split(/\s+/).slice(0,2).map(part=>part[0]||'').join('').toUpperCase();
  const navigate=async(next:()=>void)=>{if(await name.flush()){account.clearError();setError(null);next();}};
  const choose=async(source:'camera'|'library'|'remove')=>{
    setPhoto(false);setPicking(true);setError(null);
    try{if(source==='remove')await account.avatar(null);else{const image=await pickAvatar(source);if(image)await account.avatar(image);}}
    catch(cause){setError(cause instanceof Error?cause.message:'No se pudo guardar la foto.');}
    finally{setPicking(false);}
  };
  if(contact)return <ContactChangeScreen key={JSON.stringify([server,token,contact])} mode={contact} server={server} token={token} registeredEmail={account.user?.correo||null}
    onBack={()=>setContact(null)} onComplete={async()=>{await account.refresh();setContact(null);}}/>;
  return <KeyboardAvoidingView style={s.screen} behavior={Platform.OS==='ios'?'padding':undefined}>
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled"><View style={s.content}>
      <View style={s.header}><TouchableOpacity accessibilityRole="button" accessibilityLabel="Volver a mi perfil" disabled={busy} style={s.back} onPress={()=>{void navigate(onBack);}}><ProfileIcon name="arrow-left" size={20} color={p.text}/></TouchableOpacity><Text style={s.heading}>Editar perfil</Text></View>
      <View style={s.hero}>
        <View style={s.avatar}>{account.user?.avatar_url?<Image accessibilityLabel="Foto de perfil" source={{uri:account.user.avatar_url}} style={s.avatarImage}/>:<Text style={s.initials}>{initial}</Text>}</View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cambiar foto de perfil" disabled={busy} style={s.editPhoto} onPress={()=>{void navigate(()=>setPhoto(true));}}>{picking?<ActivityIndicator color={p.accent}/>:<Text style={s.editPhotoText}>Editar foto</Text>}</TouchableOpacity>
      </View>
      <View style={s.card}>
        <View style={[s.row,s.divider]}><Text style={s.label}>Nombre</Text><TextInput accessibilityLabel="Nombre" value={name.draft} onChangeText={name.change} onBlur={()=>{void name.flush();}} maxLength={120} autoCapitalize="words" style={s.inlineInput} placeholder="Tu nombre" placeholderTextColor={p.muted}/></View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Editar Número de teléfono" disabled={busy} style={[s.row,s.divider]} onPress={()=>{void navigate(()=>setContact('phone'));}}><Text style={[s.label,{flexShrink:1}]}>Número de teléfono</Text><Text style={s.value} numberOfLines={1}>{account.user?.phone_number||'Sin registrar'}</Text><ProfileIcon name="chevron-right" size={20} color={p.muted}/></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Editar Correo institucional" disabled={busy} style={s.row} onPress={()=>{void navigate(()=>setContact('email'));}}><Text style={s.label}>Correo</Text><Text style={s.value} numberOfLines={1}>{account.user?.correo||'Sin registrar'}</Text><ProfileIcon name="chevron-right" size={20} color={p.muted}/></TouchableOpacity>
      </View>
      <Text accessibilityLiveRegion="polite" style={s.notice}>{name.state==='saving'?'Guardando…':name.state==='saved'?'Guardado':name.state==='error'?'':'El nombre y la foto se guardan automáticamente.'}</Text>
      {(name.error||error||account.error)&&<Text accessibilityRole="alert" style={s.error}>{name.error||error||account.error}</Text>}
      {name.state==='error'&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Reintentar guardar nombre" style={s.action} onPress={()=>{void name.flush();}}><Text style={s.actionText}>Reintentar</Text></TouchableOpacity>}
    </View></ScrollView>
    <TacticalDialog visible={photo} title="Foto de perfil" busy={busy} onClose={()=>setPhoto(false)}>
      <DialogAction label="Elegir de mis fotos" onPress={()=>{void choose('library');}}/>
      {Platform.OS!=='web'&&<DialogAction label="Tomar una foto" secondary onPress={()=>{void choose('camera');}}/>}
      {!!account.user?.avatar_url&&<DialogAction label="Quitar foto" danger onPress={()=>{void choose('remove');}}/>}
      <DialogAction label="Cancelar" secondary onPress={()=>setPhoto(false)}/>
    </TacticalDialog>
  </KeyboardAvoidingView>;
}
