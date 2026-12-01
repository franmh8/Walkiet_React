import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Image, ScrollView, TouchableOpacity, ActivityIndicator, TextInput } from 'react-native';
import { ProfileIcon as Feather } from './ProfileIcon';
import { useAppTheme } from './AppTheme';
import { createProfileStyles } from './profileStyles';
import { SettingsScreen } from './SettingsScreen';
import { ProfileEditor } from './ProfileEditor';
import { DialogAction, TacticalDialog } from '../components/TacticalDialog';
import type { AccountProfile } from './useAccountProfile';
import type { RadioNotifications } from '../ptt/useRadioNotifications';
interface CachedUser { authToken?: string; id: string; name: string; role: string; unit: string; phone_number?: string; email?: string; callsign?: string; badge?: string; }
export function ProfileScreen({ account, user, notifications, serverUrl, onLogout, onDeleted, onServerChange }: {
  account: AccountProfile; user: CachedUser; notifications: RadioNotifications; serverUrl: string;
  onLogout: () => Promise<void>; onDeleted: () => Promise<void>; onServerChange: (url: string) => Promise<void>;
}) {
  const { palette: p } = useAppTheme(); const s = useMemo(() => createProfileStyles(p), [p]);
  useEffect(() => { void account.refresh(); }, [account.refresh]);
  const [settings, setSettings] = useState(false), [details,setDetails]=useState(false);
  const [deleting, setDeleting] = useState(false); const [password, setPassword] = useState(''); const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string|null>(null);
  const value=account.user,name=value?.name||user.name;
  const initial=name.trim().split(/\s+/).slice(0,2).map(part=>part[0]||'').join('').toUpperCase();
  const disabled=account.busy||account.loading||!account.loaded;
  const closeDelete = () => { if (!account.busy) { setDeleting(false); setPassword(''); setConfirmation(''); setError(null); } };
  const remove = async () => { setError(null); try { await account.deleteAccount(password); setPassword(''); setDeleting(false); await onDeleted(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo eliminar la cuenta.'); } };
  if (settings) return <SettingsScreen account={account} notifications={notifications} serverUrl={serverUrl} onServerChange={onServerChange} onBack={() => setSettings(false)} />;
  if(details)return <ProfileEditor key={JSON.stringify([serverUrl,user.id,user.authToken])} account={account} server={serverUrl} token={user.authToken||''} onBack={()=>setDetails(false)}/>;
  return <View style={s.screen}><ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled"><View style={s.content}>
    <View style={s.header}><Text style={s.heading}>Mi perfil</Text><TouchableOpacity accessibilityLabel="Actualizar perfil" style={s.back} disabled={account.loading || account.busy} onPress={() => { void account.refresh(); }}><Feather name="refresh-cw" size={19} color={p.muted} /></TouchableOpacity></View>
    <View style={s.hero}>
      <View style={s.avatar}>{value?.avatar_url?<Image source={{uri:value.avatar_url}} accessibilityLabel="Foto de perfil" style={s.avatarImage}/>:<Text style={s.initials}>{initial}</Text>}</View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Editar datos del perfil" disabled={disabled} style={s.identity} onPress={()=>{account.clearError();setDetails(true);}}>
        <Text style={[s.name,{flexShrink:1}]} numberOfLines={2}>{name}</Text><Feather name="chevron-down" size={23} color={p.text}/>
      </TouchableOpacity>
      {(value?.callsign||user.callsign||user.badge)&&<Text style={s.callsign}>{value?.callsign||user.callsign||user.badge}</Text>}
    </View>
    {account.loading&&<ActivityIndicator accessibilityLabel="Cargando perfil" color={p.accent}/>}
    {(error||account.error)&&!deleting&&<Text accessibilityRole="alert" style={s.error}>{error||account.error}</Text>}
    <TouchableOpacity accessibilityLabel="Configuración y ajustes" style={[s.card, s.row, { paddingVertical: 22 }]} onPress={() => { account.clearError(); setSettings(true); }}><View style={s.iconBox}><Feather name="settings" size={23} color={p.accent} /></View><View style={s.rowBody}><Text style={s.rowTitle}>Ajustes</Text><Text style={s.description} numberOfLines={1}>Tema y preferencias</Text></View><Text style={s.chevron}>›</Text></TouchableOpacity>
    <TouchableOpacity accessibilityLabel="Cerrar sesión" style={s.action} disabled={account.busy} onPress={() => { void onLogout(); }}><Feather name="log-out" size={19} color={p.muted} /><Text style={s.actionText}>Cerrar sesión</Text></TouchableOpacity>
    <TouchableOpacity accessibilityLabel="Eliminar cuenta" style={[s.action, s.delete]} disabled={disabled} onPress={() => { setError(null); account.clearError(); setDeleting(true); }}><Feather name="trash-2" size={19} color={p.danger} /><Text style={[s.actionText, s.deleteText]}>Eliminar cuenta</Text></TouchableOpacity>
  </View></ScrollView>
    <TacticalDialog visible={deleting} title="Eliminar tu cuenta" tone="danger"
      icon={<Feather name="trash-2" size={30} color={p.danger}/>} onClose={closeDelete} busy={account.busy} showClose closeLabel="Cerrar eliminación de cuenta">
      {deleting && <>
        <Text style={s.description}>Se eliminarán tu cuenta, agenda privada, foto, preferencias y sesiones. La BD también puede eliminar tus mensajes vinculados a la cuenta. Saldrás de los grupos de otras personas. Primero debes eliminar los grupos que administras.</Text>
        <Text style={s.description}>Confirma tu contraseña y escribe ELIMINAR. Esta acción es permanente.</Text>
        <TextInput accessibilityLabel="Contraseña para eliminar cuenta" placeholder="Contraseña actual" placeholderTextColor={p.muted}
          style={s.input} secureTextEntry value={password} onChangeText={setPassword} editable={!account.busy} autoCapitalize="none" />
        <TextInput accessibilityLabel="Confirmación ELIMINAR" placeholder="ELIMINAR" placeholderTextColor={p.muted} style={s.input}
          value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" editable={!account.busy} />
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        <DialogAction label="Eliminar mi cuenta" accessibilityLabel="Confirmar eliminación de mi cuenta" danger busy={account.busy}
          busyLabel="Eliminando…" disabled={!password || confirmation !== 'ELIMINAR'} onPress={() => { void remove(); }} />
        <DialogAction label="Cancelar" secondary disabled={account.busy} onPress={closeDelete} />
      </>}
    </TacticalDialog>

  </View>;
}
