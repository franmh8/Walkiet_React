import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StatusBar,
  Platform,
  ActivityIndicator,
  Image,
  Modal,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  Linking,
} from 'react-native';
import { SafeAreaView, SafeAreaProvider } from 'react-native-safe-area-context';
import { safeStorage } from './storage';
import { LoginFormLayout } from './components/LoginFormLayout';
import { ChatThreadPressTarget } from './chat/ChatThreadPressTarget';
import { ChatThreadMenu } from './chat/ChatThreadMenu';
import { ProfileIcon } from './profile/ProfileIcon';
import { resolveBackendUrl } from '../services/apiService';
import {createRegistrationApi, RegistrationApiError} from '../services/registrationApi';
import {VerificationCodeInput} from './profile/VerificationCodeInput';
import { MessageReceipt, type MessageStatus } from './chat/MessageReceipt';
import { useVisibleChatMessages } from './chat/useVisibleChatMessages';
import { useChatMedia } from './chat/useChatMedia';
import { useChatAcknowledgements } from './chat/useChatAcknowledgements';
import {useVoiceNote} from './chat/voice/useVoiceNote';
import {VoiceRecordButton} from './chat/voice/VoiceRecordButton';
import {VoiceNotePlayer} from './chat/voice/VoiceNotePlayer';
import {voiceTime} from './chat/voice/voiceTypes';
import {PhotoViewer} from './chat/photos/PhotoViewer';
import {useMessageActions} from './chat/actions/useMessageActions';
import {MessagePressTarget} from './chat/actions/MessagePressTarget';
import {MessageMenu} from './chat/actions/MessageMenu';
import {ForwardMessageDialog} from './chat/actions/ForwardMessageDialog';
import {ReplyQuote} from './chat/actions/ReplyQuote';
import {mediaLabel} from './chat/actions/messageTypes';
import {LocationMessageCard} from './chat/location/LocationMessageCard';
import {useChatPhotoGallery} from './chat/photos/useChatPhotoGallery';
import type {ChatPhoto} from './chat/photos/photoTypes';
import { useChatController } from './chat/ChatController';
import { ChatDateSeparator } from './chat/ChatDateSeparator';
import { chatDay } from './chat/chatDates';
import { useChatScroll } from './chat/useChatScroll';
import { ChatAttachmentsMenu } from './chat/ChatAttachmentsMenu';
import {UnknownSenderBanner} from './chat/UnknownSenderBanner';
import {chatContactLabel} from './chat/chatContactLabel';
/* WALKIET_CHAT_MODULAR_V1 */

/* WALKIET_CHAT_SYNC_V1 */
import { logoutContactSession, type DirectoryContact as ContactOfficer } from '../services/contactsApi';
import { ContactsScreen, type ContactsScreenHandle } from './contacts/ContactsScreen';
import { useContactsDirectory } from './contacts/useContactsDirectory';
import { PeerAvatar } from './profile/PeerAvatar';
import { usePeerPresence } from './profile/usePeerPresence';
import { presenceLabel } from '../services/presence';
import { usePeerAvatars } from './profile/usePeerAvatars';
import { useNativeFeedback } from './components/NativeFeedback';
import c5iLogoImg from '../../assets/c5i-logo.png';
import {
  UserIcon,
  LockIcon,
  EyeIcon,
  KeyIcon,
  UserPlusIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  PhoneIcon,
  MailIcon,
  ArrowLeftIcon,
  RotateCwIcon,
  MicIcon,
  UsersIcon,
  MessageSquareIcon,
  BookOpenIcon,
  XIcon,
  PlusIcon,
  SearchIcon,
  CameraIcon,
  EditIcon,
  SendIcon,
  PaperclipIcon,
  ImageIcon,
  MapPinIcon,
  FileTextIcon,
} from './icons';
import type { Channel } from '../services/channelsApi';
import { GroupsScreen } from './groups/GroupsScreen';
import { useChannelSelection } from './groups/useChannelSelection';
import { useChannelsDirectory } from './groups/useChannelsDirectory';
import { ChannelMembersModal } from './groups/ChannelMembersModal';
import { soundEngine } from '../services/soundEngine';
import { PttScreen } from './ptt/PttScreen';
import { useLiveRadio } from './ptt/useLiveRadio';
import { useRadioNotifications } from './ptt/useRadioNotifications';
import { useChatPushNotifications } from './chat/useChatPushNotifications';
import { ProfileScreen } from './profile/ProfileScreen';
import { SecurityCodeModal } from './profile/SecurityCodeModal';
import { useAccountProfile } from './profile/useAccountProfile';
import { AppThemeProvider, useAppTheme, useThemeStyles } from './profile/AppTheme';
import type { AccountUser } from '../services/accountApi';

// Tamaño moderado: el servidor de chat actual recibe el adjunto dentro de JSON.
// Para archivos grandes conviene implementar un endpoint de subida binaria.
const MAX_CHAT_ATTACHMENT_BYTES = 3 * 1024 * 1024;

// Decodificador Base64 independiente de APIs del navegador (compatible con Hermes).
function decodeAttachmentBase64(base64: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes: number[] = [];
  let accumulator = 0;
  let bits = 0;
  for (const char of base64.replace(/\s/g, '')) {
    if (char === '=') break;
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error('El documento tiene una codificación inválida.');
    accumulator = (accumulator << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((accumulator >> bits) & 255);
      accumulator &= (1 << bits) - 1;
    }
  }
  return Uint8Array.from(bytes);
}

function extensionMime(name: string): string {
  const ext = (name.split('.').pop() || '').toLowerCase();
  const types: Record<string, string> = {
    pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv',
    doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    zip: 'application/zip', rar: 'application/vnd.rar', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  };
  return types[ext] || 'application/octet-stream';
}


// En algunos proveedores de Android, el selector devuelve nombres como
// "msf:1000126325" en vez del nombre real. Conservar el MIME y una extension
// valida permite que Android encuentre aplicaciones compatibles para abrirlo.
const DOCUMENT_EXT_BY_MIME: Record<string, string> = {
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/vnd.ms-powerpoint': '.ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'application/zip': '.zip',
  'application/vnd.rar': '.rar',
  'image/png': '.png',
  'image/jpeg': '.jpg',
};

function determineDocumentMime(name: string | undefined, url: string, hint?: string): string {
  const cleanHint = String(hint || '').split(';')[0].toLowerCase().trim();
  if (cleanHint && cleanHint !== 'application/octet-stream') return cleanHint;
  const declared = /^data:([^;,]+)[;,]/i.exec(url)?.[1]?.toLowerCase();
  if (declared && declared !== 'application/octet-stream') return declared;
  const nameMime = extensionMime(String(name || ''));
  if (nameMime !== 'application/octet-stream') return nameMime;
  // Reconocimiento basico de firmas cuando Android entrega un ID "msf:".
  const encoded = /^data:[^,]*;base64,([\s\S]*)$/i.exec(url)?.[1] || '';
  if (encoded.startsWith('JVBERi0')) return 'application/pdf'; // %PDF-
  if (encoded.startsWith('UEsDB')) return 'application/zip'; // ZIP/Office sin tipo explicito
  if (encoded.startsWith('iVBORw0')) return 'image/png';
  if (encoded.startsWith('/9j/')) return 'image/jpeg';
  return 'application/octet-stream';
}

function documentNameWithExtension(name: string | undefined, mime: string): string {
  const original = String(name || '').trim();
  const isProviderId = !original || /^(msf:|content:|document:)/i.test(original);
  const cleaned = original.replace(/[^a-zA-Z0-9._ -]/g, '_').replace(/^\.+/, '').slice(0, 100);
  const base = isProviderId ? `documento_${Date.now()}` : (cleaned || `documento_${Date.now()}`);
  const ext = DOCUMENT_EXT_BY_MIME[mime] || '.bin';
  // Si ya posee una extension (ej. original.pdf), conservarla.
  return /\.[a-zA-Z0-9]{1,8}$/.test(base) ? base : `${base}${ext}`;
}

// Tipos para React Native
interface User {
  id: string;
  name: string;
  badge: string;
  role: string;
  unit: string;
  phone_number?: string;
  callsign?: string;
  email?: string;
  loginIdentifier?: string;
  authToken?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderCallsign?: string;
  text: string;
  timestamp: string;
  sentAt?: string | null;
  isSelf: boolean;
  status: MessageStatus;
  clientId?: string;
  mediaType?: 'text' | 'image' | 'voice' | 'location' | 'document';
  mediaUrl?: string;
  mediaPending?: boolean;
  fileName?: string;
  reply?: import('./chat/actions/messageTypes').ReplyPreview | null;
  editedAt?: string | null;
  deleted?: boolean;
  forwarded?: boolean;
  locationCoords?: { latitude: number; longitude: number; address?: string };
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  name: string;
  callsign?: string;
  unit?: string;
  targetUserId?: string;
  peer?: import('../services/chatSyncApi').ChatPeerInfo;
  participantCount?: number;
  lastMessage: string;
  lastMessageTime: string;
  lastMessageStatus?: MessageStatus;
  hasMessages?: boolean;
  unreadCount: number;
  muted?: boolean;
  messages: ChatMessage[];
}

// Helper con timeout para peticiones en red móvil/wifi
async function fetchWithTimeout(url: string, options: any = {}, timeoutMs = 3500) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, credentials: 'omit', signal: controller.signal });
    clearTimeout(id);
    return response;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

function NativeAppScreen() {
  const styles = useThemeStyles(baseStyles);
  const { palette, dark, setMode } = useAppTheme();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [identifierError, setIdentifierError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [inlineWarning, setInlineWarning] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Modals de Registro y Recuperación de Contraseña
  type RegisterStep = 'form' | 'email_verification' | 'success';
  const [registerVisible, setRegisterVisible] = useState(false);
  const [registerStep, setRegisterStep] = useState<RegisterStep>('form');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regAccountType,setRegAccountType]=useState<'user'|'admin'>('user');
  const [regInvitation,setRegInvitation]=useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regShowPassword, setRegShowPassword] = useState(false);
  const [regShowConfirmPassword, setRegShowConfirmPassword] = useState(false);
  const [regGeneralError, setRegGeneralError] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);

  // Verificación de correo del registro
  const [regChallenge, setRegChallenge] = useState('');
  const [regCode, setRegCode] = useState('');
  const [regResendTimer, setRegResendTimer] = useState(0);
  const registrationPending=useRef(false);
  const registrationGeneration=useRef(0);
  const registrationSuccessTimer=useRef<ReturnType<typeof setTimeout>|null>(null);

  useEffect(() => {
    if (regResendTimer > 0) {
      const timer = setTimeout(() => setRegResendTimer((prev) => prev - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [regResendTimer]);

  const [recoverVisible, setRecoverVisible] = useState(false);

  const [currentTab, setCurrentTab] = useState<'PTT' | 'Grupos' | 'Chat' | 'Contactos' | 'Perfil'>('PTT');
  const [threadMenu,setThreadMenu]=useState<Conversation|null>(null);
  const [swipedChatId,setSwipedChatId]=useState<string|null>(null);
  const [confirmChatDelete,setConfirmChatDelete]=useState(false);

  const [serverUrl, setServerUrl] = useState('https://walkiet.alwaysdata.net');
  useEffect(()=>{
    ++registrationGeneration.current; registrationPending.current=false; setIsRegistering(false);
    return ()=>{++registrationGeneration.current; if(registrationSuccessTimer.current)clearTimeout(registrationSuccessTimer.current);};
  },[registerVisible,serverUrl]);
  const updateProfileUser = useCallback((profile: AccountUser) => {
    setCurrentUser(previous => {
      if (!previous || previous.id !== profile.id) return previous;
      const next = { ...previous, name: profile.name, unit: profile.unit, role: profile.role || previous.role,
        phone_number: profile.phone_number, email: profile.correo || undefined, callsign: profile.callsign, badge: profile.callsign || previous.badge };
      void safeStorage.setItem('c5i_native_user', JSON.stringify(next));
      return next;
    });
  }, []);
  const account = useAccountProfile(serverUrl, currentUser?.id || '', currentUser?.authToken || '', updateProfileUser, () => { setInlineWarning('Tu sesión venció. Vuelve a iniciar sesión.'); void handleLogout(); });
  useEffect(() => { if (account.loaded) setMode(account.settings.theme); }, [account.loaded, account.settings.theme, setMode]);
  useEffect(() => { soundEngine.setMessageSounds(account.loaded && account.settings.messageSounds); soundEngine.setRogerBeep(account.loaded && account.settings.rogerBeep); }, [account.loaded, account.settings.messageSounds, account.settings.rogerBeep]);

  const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);

  // History & Messages
  const [messageInput, setMessageInput] = useState('');

  // Chat & Messaging State (WhatsApp-style C5i)
  const [isAttachMenuOpen, setIsAttachMenuOpen] = useState(false);
  const [isLiveCameraModalOpen, setIsLiveCameraModalOpen] = useState(false);
  const [liveCameraStream, setLiveCameraStream] = useState<any>(null);
  const liveCameraVideoRef = useRef<any>(null);

  useEffect(() => {
    if (isLiveCameraModalOpen && liveCameraStream && liveCameraVideoRef.current) {
      try {
        liveCameraVideoRef.current.srcObject = liveCameraStream;
        liveCameraVideoRef.current.play?.().catch?.((e: any) => console.warn('Error reproduciendo video:', e));
      } catch (e) {
        console.warn('Error asignando srcObject a cámara:', e);
      }
    }
  }, [isLiveCameraModalOpen, liveCameraStream]);

  const handleCaptureLivePhoto = () => {
    if (liveCameraVideoRef.current) {
      try {
        const video = liveCameraVideoRef.current;
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth || 1280;
        canvas.height = video.videoHeight || 720;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          sendMediaMessage('image', '', dataUrl, 'evidencia_camara.jpg', undefined, account.loaded&&account.settings.autoSavePhotos);
        }
      } catch (e: any) {
        showNativeAlert('Error al capturar foto', e.message || 'No se pudo procesar la imagen.');
      }
    }
    handleCloseLiveCamera();
  };

  const handleCloseLiveCamera = () => {
    if (liveCameraStream) {
      try {
        liveCameraStream.getTracks?.().forEach((track: any) => track.stop());
      } catch {}
      setLiveCameraStream(null);
    }
    setIsLiveCameraModalOpen(false);
  };

  // Modals for Chat & Contacts

  // Modal: Crear Grupo de Conversación

  const { showNativeAlert, showTacticalToast, feedback } = useNativeFeedback();
  const [viewedPhoto, setViewedPhoto] = useState<ChatPhoto|null>(null);
  const [isSenderContactModalOpen, setIsSenderContactModalOpen] = useState(false);
  const photoGallery=useChatPhotoGallery(serverUrl,currentUser?.id||'',account.loaded,account.settings.autoSavePhotos,message=>showNativeAlert('Guardar fotos',message));
  useEffect(()=>{setViewedPhoto(null);},[serverUrl,currentUser?.id,currentUser?.authToken]);
  const {
    conversations, setConversations, activeConversation, setActiveConversation,
    chatSearchQuery, setChatSearchQuery, selectedChatFilter, setSelectedChatFilter,
    chatDraftMessage, setChatDraftMessage,
    isNewChatModalOpen, setIsNewChatModalOpen,
    isCreateGroupChatModalOpen, setIsCreateGroupChatModalOpen,
    newGroupName, setNewGroupName,
    selectedGroupMembers, setSelectedGroupMembers,
    createGroupError, setCreateGroupError,
    chatApi, refreshChats, retryPending, chatSyncError, filteredConversations, historyLoading, historyError, retryHistory,
    totalChatCount, groupsChatCount, directChatCount,
    handleStartDirectChat, handleCreateGroupChatSubmit, handleContactUpdated, changeChatThread,
    sendMediaMessage: sendRawMediaMessage, cancelPending, changeMessage, forwardMessage, toggleGroupMemberSelection,
  } = useChatController({
    serverUrl, currentUser, onPhotoCaptured: photoGallery.captured,
    showAlert: showNativeAlert,
    playMessageSound: () => soundEngine.playIncomingChirp(),
  });
  // Notificaciones de mensajes recibidas fuera de la app (APK/IPA propia).
  const [pendingPushThreadId,setPendingPushThreadId] = useState<string|null>(null);
  useEffect(()=>setPendingPushThreadId(null),[serverUrl,currentUser?.id,currentUser?.authToken]);
  const openPushConversation = useCallback((threadId: string) => {
    setPendingPushThreadId(threadId);
    setCurrentTab('Chat');
  }, []);
  const chatPush = useChatPushNotifications(
    serverUrl, currentUser?.id || '', currentUser?.authToken || '', openPushConversation,
  );
  useEffect(() => {
    const id = pendingPushThreadId;
    if (!id) return;
    const conversation = conversations.find(item => item.id === id);
    if (!conversation) return;
    setPendingPushThreadId(null);
    setActiveConversation(conversation);
  }, [conversations, pendingPushThreadId, setActiveConversation]);
  const actions=useMessageActions({scope:JSON.stringify([serverUrl,currentUser?.id,currentUser?.authToken,activeConversation?.id]),
    conversation:activeConversation,userId:currentUser?.id||'',api:chatApi,draft:chatDraftMessage,setDraft:setChatDraftMessage,
    send:(text,context)=>sendRawMediaMessage('text',text,undefined,undefined,undefined,false,context),
    change:changeMessage,cancel:cancelPending,forward:forwardMessage,alert:showNativeAlert,toast:showTacticalToast});
  const sendMediaMessage:typeof sendRawMediaMessage=async(type,text,url,fileName,coords,saveImage=false,context={})=>{
    const reply=actions.reply;
    const saved=await sendRawMediaMessage(type,text,url,fileName,coords,saveImage,reply?{replyToId:reply.id,reply,...context}:context);
    if(saved)actions.afterSend(reply?.id);
    return saved;
  };
  const totalUnreadCount = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
  useEffect(()=>{setThreadMenu(null);setSwipedChatId(null);},[serverUrl,currentUser?.id,currentUser?.authToken,currentTab,activeConversation?.id]);
  useEffect(()=>{
    if(threadMenu&&!conversations.some(item=>item.id===threadMenu.id))setThreadMenu(null);
    if(swipedChatId&&!conversations.some(item=>item.id===swipedChatId))setSwipedChatId(null);
  },[threadMenu,swipedChatId,conversations]);
  const chatScroll = useChatScroll(activeConversation?.id, activeConversation?.messages || []);
  const chatVisible=useVisibleChatMessages(activeConversation?.id,currentTab==='Chat'&&!!activeConversation&&!isNewChatModalOpen&&!isCreateGroupChatModalOpen&&!isLiveCameraModalOpen&&!viewedPhoto&&!actions.menuOpen&&!actions.forwarding&&!isSenderContactModalOpen);
  const incomingVisible=chatVisible.ids.filter(id=>activeConversation?.messages.some(message=>message.id===id&&!message.isSelf));
  const chatMedia=useChatMedia(chatApi,activeConversation?.id,activeConversation?.messages||[],chatVisible.ids);

  const contactsDirectory = useContactsDirectory(serverUrl, currentUser ? { userId: currentUser.id, token: currentUser.authToken || '' } : null);
  const channelsDirectory = useChannelsDirectory(serverUrl, currentUser?.id || '', currentUser?.authToken || '');
  const { channels, refresh: refreshChannels } = channelsDirectory;
  const channelSelection = useChannelSelection(serverUrl, currentUser, channelsDirectory);
  const { selectedChannel, choose: chooseAndRememberChannel } = channelSelection;
  // Sintonizar cambia la radio; los chats de los canales anteriores permanecen.
  useEffect(() => { refreshChats(); }, [selectedChannel?.id, channelsDirectory.scope, refreshChats]);
  const officersList = contactsDirectory.contacts;
  const channelMemberContacts = useMemo(() => new Map(
    officersList.filter(contact => contact.registered_user_id)
      .map(contact => [contact.registered_user_id!, contact])
  ), [officersList]);
  const channelMemberNames = useMemo(() => Object.fromEntries(
    [...channelMemberContacts].map(([id, contact]) => [id, contact.name])
  ), [channelMemberContacts]);
  const contactsScreenRef = useRef<ContactsScreenHandle>(null);
  const avatarIds = [
    ...conversations.filter(conversation => conversation.type === 'direct').map(conversation => conversation.targetUserId || ''),
    ...(activeConversation?.type === 'direct' ? [activeConversation.targetUserId || ''] : []),
    ...(currentTab === 'Contactos' || isNewChatModalOpen ? officersList.map(officer => officer.registered_user_id || '') : []),
  ];
  const peerAvatars = usePeerAvatars(serverUrl, currentUser?.authToken || '', avatarIds,
    !!currentUser && (currentTab === 'Chat' || currentTab === 'Contactos'));


  const presence = usePeerPresence(serverUrl, currentUser?.authToken || '', avatarIds);
  const isPeerOnline = (id?: string) => !!id && !!presence.peers[id]?.online && (presence.peers[id]?.onlineUntil || 0) > presence.now;

  // Circuit breaker para endpoints PHP en Alwaysdata (evita spam de 404 en consola si aún no se han subido los archivos)
  const isChatPhpAvailableRef = useRef<boolean | null>(null);
  const lastChatProbeTimeRef = useRef<number>(0);

  // Las ondas del PTT se muestran como aros estáticos para evitar fallos
  // al detener Animated.loop en la versión web de React Native.

  // Carga inicial de preferencias guardadas en dispositivo
  useEffect(() => {
    (async () => {
      try {
        const [savedUser, savedUrl] = await Promise.all([
          safeStorage.getItem('c5i_native_user'), safeStorage.getItem('c5i_native_server_url'),
        ]);
        if (savedUrl) {
          const resolvedUrl = resolveBackendUrl(savedUrl);
          setServerUrl(resolvedUrl);
          if (resolvedUrl !== savedUrl) await safeStorage.setItem('c5i_native_server_url', resolvedUrl);
        }
        if (savedUser) setCurrentUser(JSON.parse(savedUser));
      } catch (e) {
        console.log('Error reading storage', e);
      }
    })();
  }, []);

  useEffect(() => { setIsMembersModalOpen(false); }, [channelsDirectory.scope]);

  // En navegador web, enviar text/plain evita preflights OPTIONS innecesarios
  const getSafePostHeaders = () => ({
    'Content-Type': Platform.OS === 'web' ? 'text/plain;charset=UTF-8' : 'application/json',
  });

  // Conversaciones y mensajes: useChatController (src/native/chat).

  const radio = useLiveRadio(serverUrl, currentUser?.id || '', currentUser?.authToken || '', selectedChannel);
  const voiceEnabled=currentTab==='Chat'&&!!activeConversation&&!isAttachMenuOpen&&!isLiveCameraModalOpen&&!isNewChatModalOpen&&!isCreateGroupChatModalOpen&&!viewedPhoto&&!actions.menuOpen&&!actions.forwarding&&!actions.editing&&!actions.busy&&!isSenderContactModalOpen;
  const voice=useVoiceNote(JSON.stringify([serverUrl,currentUser?.id,currentUser?.authToken,activeConversation?.id]),voiceEnabled,
    clip=>sendMediaMessage('voice',`Nota de voz (${voiceTime(Math.max(1,Math.floor(clip.durationMs/1000)))})`,clip.dataUrl,clip.fileName),
    ()=>radio.disconnect(),message=>showNativeAlert('Nota de voz',message));

  useEffect(() => { soundEngine.setRadioActive(radio.state !== 'off'); }, [radio.state]);
  const notificationSession = useRef('');
  notificationSession.current = JSON.stringify([serverUrl, currentUser?.id, currentUser?.authToken]);
  const notifications = useRadioNotifications(serverUrl, currentUser?.authToken || '', currentUser?.id || '', async channelId => {
    const scope = notificationSession.current;
    try {
      const list = await channelsDirectory.api.list();
      if (notificationSession.current !== scope) return;
      const matching = list.find(channel => channel.id === channelId);
      if (!matching) { showTacticalToast('Ya no perteneces al grupo de este aviso.', 'info'); return; }
      chooseAndRememberChannel(matching); setCurrentTab('PTT');
    } catch { showTacticalToast('No se pudo consultar el grupo. Abre Grupos y vuelve a intentar.', 'warning'); }
  }, account.settings.backgroundNotifications, account.settings.messageSounds, id => chatApi?.isThreadMuted(id)===true,openPushConversation);
  useChatAcknowledgements(chatApi,activeConversation?.id,incomingVisible,account.loaded&&account.settings.readReceipts,photoGallery.receive,
    messages => {
      if(account.loaded&&account.settings.messageSounds&&(Platform.OS!=='web'||!document.hidden&&document.hasFocus())&&messages.some(message=>message.sender_id!==currentUser?.id&&!message.deleted&&(!message.thread_id||!chatApi?.isThreadMuted(message.thread_id))))soundEngine.playIncomingChirp();
      if(Platform.OS==='web'&&account.loaded)notifications.notifyMessages(messages);
    },Platform.OS==='web'&&account.loaded&&notifications.enabled);
  const incomingRadio = useRef(false);
  useEffect(() => {
    const speaking = radio.speakers.length > 0;
    if (speaking && !incomingRadio.current && selectedChannel) { soundEngine.playIncomingChirp(); notifications.notify(radio.speakers, selectedChannel.id); }
    incomingRadio.current = speaking;
  }, [radio.speakers, selectedChannel?.id, notifications.notify]);

  const handleLogin = async () => {
    setIdentifierError(null);
    setPasswordError(null);
    setInlineWarning(null);
    setSuccessMessage(null);

    const cleanIdentifier = identifier.trim();
    const cleanPassword = password.trim();

    // 1. Validar campos vacíos
    if (!cleanIdentifier && !cleanPassword) {
      setIdentifierError('Campo requerido');
      setPasswordError('Campo requerido');
      setInlineWarning('Por favor ingresa tu teléfono o correo y tu contraseña.');
      return;
    }

    if (!cleanIdentifier) {
      setIdentifierError('Campo requerido');
      setInlineWarning('Por favor ingresa tu teléfono celular o correo institucional.');
      return;
    }

    if (!cleanPassword) {
      setPasswordError('Campo requerido');
      setInlineWarning('Por favor ingresa tu contraseña de acceso.');
      return;
    }

    // 2. Validar formato previo si no cumple longitud básica
    if (cleanIdentifier.length < 3) {
      setIdentifierError('Formato inválido');
      setInlineWarning('El formato del teléfono o correo no es válido (10 dígitos o correo).');
      return;
    }

    setIsSubmitting(true);
    try {
      // Intentar autenticación remota en base de datos MySQL
      let remoteUser: User | null = null;
      let loginErrorMsg: string | null = null;

      if (serverUrl) {
        try {
          const cleanUrl = serverUrl.replace(/\/+$/, '');
          const headers = getSafePostHeaders();
          const payload = JSON.stringify({ identificador: cleanIdentifier, password: cleanPassword });

          // 1. Endpoint directo PHP en Alwaysdata (evita preflight en web)
          let res = await fetchWithTimeout(`${cleanUrl}/login.php`, {
            method: 'POST',
            headers,
            body: payload,
          }, 4500).catch(() => null);

          if (!res || res.status === 404) {
            res = await fetchWithTimeout(`${cleanUrl}/auth/login.php`, {
              method: 'POST',
              headers,
              body: payload,
            }, 4500).catch(() => null);
          }

          if (!res || res.status === 404) {
            res = await fetchWithTimeout(`${cleanUrl}/api/auth/login`, {
              method: 'POST',
              headers,
              body: payload,
            }, 4500).catch(() => null);
          }

          const rawText = res ? await res.text().catch(() => '') : '';
          let data: any = null;
          try {
            data = JSON.parse(rawText);
          } catch {}

          if (res && res.ok && data && data.success && data.user && typeof data.token === 'string') {
            remoteUser = {
              id: String(data.user.id || data.user.phone_number || cleanIdentifier),
              name: data.user.name,
              badge: data.user.callsign || data.user.badge || 'OF-' + cleanIdentifier.slice(-3),
              role: data.user.role || 'Elemento Táctico',
              unit: data.user.unit || 'Sector Operativo Hidalgo',
              phone_number: data.user.phone_number || cleanIdentifier,
              callsign: data.user.callsign,
              email: data.user.correo || (cleanIdentifier.includes('@') ? cleanIdentifier : undefined),
              loginIdentifier: cleanIdentifier,
              authToken: data.token,
            };
          } else if (res?.ok && data?.success && data?.user && !data?.token) {
            loginErrorMsg = 'El servidor necesita actualizarse para iniciar una sesión privada. Contacta al administrador.';
          } else if (data && (data.message || data.code)) {
            const errorCode = data?.code || '';
            const msg = data?.message || '';

            if (
              errorCode === 'USER_NOT_FOUND' ||
              msg.toLowerCase().includes('no se encuentra registrado') ||
              msg.toLowerCase().includes('no encontrado') ||
              msg.toLowerCase().includes('inexistente')
            ) {
              setIdentifierError('Usuario no registrado');
              setInlineWarning(`El usuario «${cleanIdentifier}» no se encuentra registrado en el sistema C5i.`);
              return;
            }

            if (
              errorCode === 'INVALID_PASSWORD' ||
              msg.toLowerCase().includes('contraseña incorrecta') ||
              msg.toLowerCase().includes('contraseña errónea')
            ) {
              setPasswordError('Contraseña incorrecta');
              setInlineWarning('Contraseña incorrecta. Verifica tu contraseña o solicítala nuevamente.');
              setPassword('');
              return;
            }

            loginErrorMsg = msg || 'Credenciales inválidas en el sistema C5i.';
          } else if (rawText.includes('aes.js') || rawText.includes('__test') || rawText.includes('openresty')) {
            loginErrorMsg = 'El servidor anterior devolvió un bloqueo. Asegúrate de tener https://walkiet.alwaysdata.net en Ajustes ⚙️';
          } else if (res && !res.ok) {
            loginErrorMsg = `El servidor respondió con código HTTP ${res.status}.`;
          } else {
            loginErrorMsg = 'No fue posible contactar a walkiet.alwaysdata.net. Verifica tu conexión de red o WiFi.';
          }
        } catch (e: any) {
          loginErrorMsg = e.message || 'Error de conexión con la base de datos C5i.';
        }
      }

      if (!remoteUser) {
        setInlineWarning(loginErrorMsg || 'No se pudo iniciar sesión. Verifica la conexión con el servidor MySQL.');
        return;
      }

      setCurrentTab('PTT');
      setCurrentUser(remoteUser);
      try {
        await safeStorage.setItem('c5i_native_user', JSON.stringify(remoteUser));
      } catch {}
    } catch {
      setInlineWarning('Error de conexión al servidor de autenticación.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openRegisterModal = () => {
    setRegAccountType('user');setRegInvitation('');
    setRegisterStep('form');
    setRegName('');
    setRegPhone('');
    setRegEmail('');
    setRegPassword('');
    setRegConfirmPassword('');
    setRegShowPassword(false);
    setRegShowConfirmPassword(false);
    setRegGeneralError(null);
    setRegChallenge('');
    setRegCode('');
    setRegResendTimer(0);
    setIsRegistering(false);
    setRegisterVisible(true);
  };

  const handleRegisterFormSubmit = async () => {
    setRegGeneralError(null);
    const cleanName = regName.trim();
    if (!cleanName) {
      setRegGeneralError('El nombre completo es obligatorio.');
      return;
    }
    if (/\d/.test(cleanName)) {
      setRegGeneralError('El nombre no debe contener números.');
      return;
    }
    if (cleanName.length < 3) {
      setRegGeneralError('El nombre debe tener al menos 3 caracteres.');
      return;
    }

    const cleanPhone = regPhone.replace(/\D/g, '').trim();
    if (!cleanPhone) {
      setRegGeneralError('El número de teléfono es obligatorio.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setRegGeneralError('El teléfono debe contener exactamente 10 dígitos.');
      return;
    }

    const cleanEmail = regEmail.trim();
    if (!cleanEmail) {
      setRegGeneralError('El correo electrónico es obligatorio.');
      return;
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(cleanEmail)) {
      setRegGeneralError('Ingresa un correo institucional con formato válido.');
      return;
    }

    if (!regPassword || regPassword.length < 6) {
      setRegGeneralError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setRegGeneralError('Las contraseñas no coinciden.');
      return;
    }

    if(regAccountType==='admin'&&!/^[a-f0-9]{64}$/i.test(regInvitation.trim())){
      setRegGeneralError('Pega el código de invitación que recibiste para este correo.');return;
    }
    await sendRegistrationCode();
  };

  const runRegistration = async (operation:()=>Promise<void>) => {
    if (registrationPending.current) return;
    registrationPending.current=true; setIsRegistering(true); setRegGeneralError(null);
    const version=registrationGeneration.current;
    try { await operation(); }
    catch (error) {
      if (version===registrationGeneration.current) {
        setRegGeneralError(error instanceof Error ? error.message : 'No se pudo completar el registro.');
        if (error instanceof RegistrationApiError && error.retryAfter) setRegResendTimer(error.retryAfter);
      }
    } finally {
      if (version===registrationGeneration.current) {registrationPending.current=false;setIsRegistering(false);}
    }
  };

  const sendRegistrationCode = () => runRegistration(async()=>{
    const version=registrationGeneration.current;
    const result=await createRegistrationApi(serverUrl).sendCode(regEmail,regPhone.replace(/\D/g,''),{account_type:regAccountType,...(regAccountType==='admin'?{invitation_code:regInvitation.trim()}:{})});
    if (version!==registrationGeneration.current) return;
    setRegChallenge(result.challenge_id); setRegCode(''); setRegResendTimer(result.resend_after); setRegisterStep('email_verification');
  });

  const handleResendRegisterEmail = () => { if (regResendTimer===0) void sendRegistrationCode(); };

  const handleVerifyRegisterEmail = () => {
    if (!regChallenge || regCode.length!==6) return;
    void runRegistration(async()=>{
      const version=registrationGeneration.current;
      const cleanPhone=regPhone.replace(/\D/g,'');
      await createRegistrationApi(serverUrl).complete({name:regName.trim(),phone_number:cleanPhone,correo:regEmail,password:regPassword,challenge_id:regChallenge,code:regCode,account_type:regAccountType,...(regAccountType==='admin'?{invitation_code:regInvitation.trim()}:{})});
      if (version!==registrationGeneration.current) return;
      setRegCode(''); setRegChallenge(''); setRegisterStep('success');
      registrationSuccessTimer.current=setTimeout(()=>{
        setIdentifier(cleanPhone); setPassword('');
        setSuccessMessage('¡Registro completado! Tu correo quedó verificado. Ya puedes iniciar sesión.');
        setRegisterVisible(false); setRegPassword(''); setRegConfirmPassword('');setRegInvitation('');
      },1300);
    });
  };

  const openRecoveryModal = () => setRecoverVisible(true);

  const handleLogout = async (forgetAccount = false) => {
    await chatPush.unregister();
    void logoutContactSession(serverUrl, currentUser?.authToken).catch(() => {});
    setConversations([]);
    setActiveConversation(null);
    setSelectedGroupMembers([]);
    setIsNewChatModalOpen(false);
    setIsCreateGroupChatModalOpen(false);
    void radio.disconnect();
    soundEngine.stopAllAudio();
    setPassword(''); setShowPassword(false);
    if (forgetAccount) { try { await channelSelection.forget(); } catch {} }
    else { try { await channelSelection.remember(); } catch {} }
    // La selección persiste por cuenta/servidor y se valida en el próximo login.
    setIsMembersModalOpen(false);
    setCurrentTab('PTT');
    setCurrentUser(null);
    try {
      await safeStorage.removeItem('c5i_native_user');
    } catch {}
  };

  // Filtros y contadores: useChatController.

  const filteredOfficers = officersList;

  // Creación y cambios de chats: useChatController.

  const openContactRegistration = () => {
    setIsNewChatModalOpen(false);
    contactsScreenRef.current?.openCreate();
  };

  // Envío de mensajes: useChatController.

  // Fotos: selector web en navegador y biblioteca del teléfono en Android/iOS.
  const handlePickPhoto = async () => {
    setIsAttachMenuOpen(false);
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = (e: any) => {
        const file = e.target?.files?.[0];
        if (!file) return;
        if (file.size > MAX_CHAT_ATTACHMENT_BYTES) {
          showNativeAlert('Aviso', 'Elige una foto de hasta 3 MB.');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          sendMediaMessage('image', '', reader.result as string, file.name);
        };
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }
    try {
      const ImagePicker = await import('expo-image-picker');
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.55,
        base64: true,
      });
      if (result.canceled || !result.assets?.length) return;
      const photo = result.assets[0];
      if (!photo.base64) throw new Error('No se pudieron leer los datos de la foto.');
      if (Math.ceil(photo.base64.length * 0.75) > MAX_CHAT_ATTACHMENT_BYTES) {
        showNativeAlert('Foto demasiado grande', 'Elige una foto de hasta 3 MB.');
        return;
      }
      const fileName = `foto_${Date.now()}.jpg`; // Base64 del selector es JPEG, incluso si el original era HEIC.
      // Base64 genera una URL transportable; file:// solamente sirve en el dispositivo de origen.
      sendMediaMessage('image', '', `data:image/jpeg;base64,${photo.base64}`, fileName);
    } catch (error: any) {
      showNativeAlert('No se pudo abrir Fotos', error?.message || 'Revisa los permisos de tus fotos.');
    }
  };

  // Cámara: el selector nativo de Expo hace la captura y devuelve su imagen.
  const handleOpenCamera = async () => {
    setIsAttachMenuOpen(false);
    if (Platform.OS !== 'web') {
      try {
        const ImagePicker = await import('expo-image-picker');
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          showNativeAlert('Permiso de cámara', 'Autoriza el acceso a la cámara en los ajustes de tu dispositivo.');
          return;
        }
        const result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.55,
          base64: true,
          allowsEditing: false,
        });
        if (result.canceled || !result.assets?.length) return;
        const picture = result.assets[0];
        if (!picture.base64) throw new Error('No se pudo leer la foto capturada.');
        if (Math.ceil(picture.base64.length * 0.75) > MAX_CHAT_ATTACHMENT_BYTES) {
          showNativeAlert('Foto demasiado grande', 'Intenta capturar una imagen más pequeña.');
          return;
        }
        const fileName = `camara_${Date.now()}.jpg`;
        sendMediaMessage('image', '', `data:image/jpeg;base64,${picture.base64}`, fileName, undefined, account.loaded&&account.settings.autoSavePhotos);
      } catch (error: any) {
        showNativeAlert('Error de cámara', error?.message || 'No se pudo abrir la cámara.');
      }
      return;
    }
    // Conservar la cámara en vivo de la versión web.
    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
          });
          setLiveCameraStream(stream);
          setIsLiveCameraModalOpen(true);
          return;
        } catch (error: any) {
          if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
            showNativeAlert('Aviso', 'Permite el acceso a la cámara en el navegador.');
            return;
          }
        }
      }
      if (typeof document !== 'undefined') {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.capture = 'environment';
        input.onchange = (e: any) => {
          const file = e.target?.files?.[0];
          if (!file) return;
          if (file.size > MAX_CHAT_ATTACHMENT_BYTES) {
            showNativeAlert('Aviso', 'Elige una imagen de hasta 3 MB.');
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            sendMediaMessage('image', '', reader.result as string, file.name, undefined, account.loaded&&account.settings.autoSavePhotos);
          };
          reader.readAsDataURL(file);
        };
        input.click();
      }
    } catch (error: any) {
      console.warn('Error de cámara web:', error);
    }
  };

  // Ubicación: Expo Location en móvil. Sólo comparte al confirmar expresamente.
  const handleShareLocation = async () => {
    setIsAttachMenuOpen(false);
    if (Platform.OS !== 'web') {
      try {
        const Location = await import('expo-location');
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) {
          showNativeAlert('Permiso de ubicación', 'Autoriza la ubicación mientras usas la app.');
          return;
        }
        const cachedPosition = await Location.getLastKnownPositionAsync({
  maxAge: 15000,
  requiredAccuracy: 100,
});

const position =
  cachedPosition ??
  await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const coords = {
          latitude: lat,
          longitude: lng,
          address: `Precisión aproximada: ±${Math.round(position.coords.accuracy || 0)} m`,
        };
        showNativeAlert('Compartir ubicación', '¿Quieres enviar tu ubicación actual a esta conversación?', [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Enviar ubicación',
            onPress: () => sendMediaMessage(
              'location',
              'Ubicación compartida',
              `https://www.google.com/maps?q=${lat},${lng}`,
              undefined,
              coords
            ),
          },
        ]);
      } catch (error: any) {
        showNativeAlert('No se pudo obtener la ubicación', error?.message || 'Comprueba que el GPS esté activo.');
      }
      return;
    }
    // Web: geolocalización estándar del navegador.
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showNativeAlert('Aviso', 'Geolocalización no disponible en este navegador.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy || 10);
        let addressLabel = `Precisión GPS: ±${accuracy} metros`;
        try {
          const controller = new AbortController();
          const tid = setTimeout(() => controller.abort(), 2500);
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`,
            { signal: controller.signal }
          ).catch(() => null);
          clearTimeout(tid);
          if (geoRes && geoRes.ok) {
            const geoData = await geoRes.json().catch(() => null);
            if (geoData?.display_name) addressLabel = geoData.display_name.split(',').slice(0, 3).join(', ');
          }
        } catch {}
        sendMediaMessage('location', 'Ubicación compartida',
          `https://www.google.com/maps?q=${lat},${lng}`, undefined,
          { latitude: lat, longitude: lng, address: addressLabel });
      },
      (error) => showNativeAlert('Aviso', error.message || 'No se pudo obtener tu ubicación.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };



  // Documentos: el selector de expo-file-system devuelve un archivo con acceso
  // de lectura en Android/iOS. Evitamos copiar las rutas de DocumentPicker, pues
  // la segunda copia desde su caché puede fallar con IOException/READ permission.
  const handlePickDocument = async () => {
    setIsAttachMenuOpen(false);

    // En web conservamos el selector de archivos del navegador.
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar';
      input.onchange = (e: any) => {
        const file = e.target?.files?.[0];
        if (!file) return;
        if (file.size > MAX_CHAT_ATTACHMENT_BYTES) {
          showNativeAlert('Aviso', 'Elige un documento de hasta 3 MB.');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const sizeKb = (file.size / 1024).toFixed(1);
          sendMediaMessage('document', `📄 ${file.name} (${sizeKb} KB)`, reader.result as string, file.name);
        };
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }

    try {
      const { File } = await import('expo-file-system');
      let file: InstanceType<typeof File>;
      let pickedName: string;
      let reportedSize: number;

      if (Platform.OS === 'ios') {
        // iOS: el selector estable de documentos copia el archivo al caché
        // privado de Expo Go y entrega una ruta legible para File.base64().
        const DocumentPicker = await import('expo-document-picker');
        const result = await DocumentPicker.getDocumentAsync({
          type: '*/*',
          multiple: false,
          copyToCacheDirectory: true,
        });
        if (result.canceled || !result.assets?.length) return;
        const asset = result.assets[0];
        file = new File(asset.uri);
        pickedName = asset.name || `documento_${Date.now()}`;
        reportedSize = asset.size ?? file.size ?? 0;
      } else {
        // Android: conservar el selector que ya funciona sin permisos extra.
        const result = await File.pickFileAsync({ mimeTypes: '*/*', multipleFiles: false });
        if (result.canceled || !result.result) return;
        file = result.result;
        pickedName = file.name || `documento_${Date.now()}`;
        reportedSize = file.size || 0;
      }
      if (reportedSize > MAX_CHAT_ATTACHMENT_BYTES) {
        showNativeAlert('Documento demasiado grande', 'Elige un documento de hasta 3 MB.');
        return;
      }

      const content = await file.base64();
      if (!content) throw new Error('El documento está vacío o no se pudo leer.');
      const actualBytes = Math.floor((content.length * 3) / 4) -
        (content.endsWith('==') ? 2 : content.endsWith('=') ? 1 : 0);
      if (actualBytes > MAX_CHAT_ATTACHMENT_BYTES) {
        showNativeAlert('Documento demasiado grande', 'Elige un documento de hasta 3 MB.');
        return;
      }
      const mime = determineDocumentMime(pickedName,
        `data:application/octet-stream;base64,${content}`, file.type);
      const fileName = documentNameWithExtension(pickedName, mime);
      sendMediaMessage('document', `📄 ${fileName} (${(actualBytes / 1024).toFixed(1)} KB)`,
        `data:${mime};base64,${content}`, fileName);
    } catch (error: any) {
      console.warn('[Walkiet] Error leyendo documento:', error);
      showNativeAlert('No se pudo adjuntar el documento',
        error?.message || 'Intenta seleccionar un archivo local desde Descargas.');
    }
  };

  // Abrir documentos locales/recibidos. Android identifica el visor por MIME.
  // Si no hay un visor directo, ofrecer el selector del sistema como alternativa.
  const handleOpenChatDocument = async (message: ChatMessage) => {
    if (!message.mediaUrl) {
      showNativeAlert('Documento no disponible', 'Este mensaje no contiene un archivo descargable.');
      return;
    }
    if (Platform.OS === 'web') {
      const link = document.createElement('a');
      link.href = message.mediaUrl;
      const mime = determineDocumentMime(message.fileName, message.mediaUrl);
      link.download = documentNameWithExtension(message.fileName, mime);
      link.click();
      return;
    }

    try {
      const { File, Paths } = await import('expo-file-system');
      const mediaUrl = message.mediaUrl;
      const mime = determineDocumentMime(message.fileName, mediaUrl);
      const safeName = documentNameWithExtension(message.fileName, mime);
      let file: InstanceType<typeof File>;

      if (mediaUrl.startsWith('data:')) {
        const match = /^data:([^;,]+)?;base64,([\s\S]*)$/i.exec(mediaUrl);
        if (!match) throw new Error('El formato del documento recibido no es compatible.');
        file = new File(Paths.cache, `${Date.now()}_${safeName}`);
        await file.write(decodeAttachmentBase64(match[2]));
      } else if (/^https?:\/\//i.test(mediaUrl)) {
        file = new File(Paths.cache, `${Date.now()}_${safeName}`);
        await File.downloadFileAsync(mediaUrl, file);
      } else if (mediaUrl.startsWith('file:') || mediaUrl.startsWith('content:')) {
        file = new File(mediaUrl);
      } else {
        throw new Error('La dirección de este documento no es compatible.');
      }

      // Es especialmente importante pasar mimeType en Android: proveedores
      // externos pueden devolver nombres "msf:" sin extension .pdf/.docx.
      let previewAvailable = false;
      try {
        previewAvailable = await file.canPreview({ mimeType: mime });
      } catch (previewError) {
        console.warn('[Walkiet] No se pudo consultar el visor de documentos:', previewError);
      }
      if (previewAvailable) {
        try {
          await file.preview({ title: safeName, mimeType: mime });
          return;
        } catch (previewError) {
          console.warn('[Walkiet] Fallo el visor directo; intentando Abrir con:', previewError);
        }
      }

      // En Android e iOS la hoja de compartir permite elegir Drive,
      // Acrobat, Word u otra aplicacion ya instalada que acepte el documento.
      const Sharing = await import('expo-sharing');
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType: mime,
          dialogTitle: 'Abrir documento con...',
        });
        return;
      }

      showNativeAlert('Visor no disponible',
        'No se encontró una aplicación compatible para abrir este documento en el teléfono.');
    } catch (error: any) {
      console.warn('[Walkiet] Error abriendo documento:', error);
      showNativeAlert('No se pudo abrir el documento',
        error?.message || 'Prueba abrir el documento desde otra aplicación.');
    }
  };

  // Mantener los cuatro botones originales (Fotos, Cámara, Ubicación, Documento).
  // En iOS se espera al cierre completo del Modal antes de abrir un selector
  // del sistema. Android y web siguen llamando a la acción sin demora.
  const pendingIOSAttachmentRef = useRef<null | { label: string; run: () => Promise<void> }>(null);

  const chooseChatAttachment = (label: string, run: () => Promise<void>) => {
    console.log(`[Walkiet-adjuntos] Botón pulsado: ${label} (${Platform.OS})`);
    if (Platform.OS === 'ios') {
      pendingIOSAttachmentRef.current = { label, run };
      setIsAttachMenuOpen(false);
      return;
    }
    // En web el selector necesita ejecutarse durante el gesto original.
    void run().catch((error: any) => {
      console.warn(`[Walkiet-adjuntos] Error en ${label}:`, error);
      showNativeAlert('No se pudo abrir el adjunto', String(error?.message || error));
    });
  };

  const onIOSChatAttachmentDismiss = () => {
    const chosen = pendingIOSAttachmentRef.current;
    pendingIOSAttachmentRef.current = null;
    if (!chosen) return;
    console.log(`[Walkiet-iOS] Menú cerrado. Abriendo ${chosen.label}`);
    // onDismiss confirma que iOS terminó de cerrar el controlador anterior.
    // El intervalo breve deja concluir la animación antes del selector nativo.
    setTimeout(() => {
      void chosen.run().catch((error: any) => {
        console.warn(`[Walkiet-iOS] Error abriendo ${chosen.label}:`, error);
        showNativeAlert('No se pudo abrir el adjunto', String(error?.message || error));
      });
    }, 180);
  };

  const renderChatAttachMenu = () => (
    <ChatAttachmentsMenu
      styles={styles}
      onClose={() => setIsAttachMenuOpen(false)}
      onChoose={(option) => {
        if (option === 'Fotos') chooseChatAttachment('Fotos', handlePickPhoto);
        else if (option === 'Cámara') chooseChatAttachment('Cámara', handleOpenCamera);
        else if (option === 'Ubicación') chooseChatAttachment('Ubicación', handleShareLocation);
        else if (option === 'Documento') chooseChatAttachment('Documento', handlePickDocument);
      }}
    />
  );

  if (!currentUser) {
    return (
      <SafeAreaView style={styles.loginContainer}>
        <StatusBar barStyle={dark ? "light-content" : "dark-content"} />
        <LoginFormLayout contentContainerStyle={styles.loginScrollContent}>
            <View testID="login-card" style={styles.loginCard}>
              {/* C5i Emblem Logo */}
              <Image
                source={typeof c5iLogoImg === 'string' ? { uri: c5iLogoImg } : c5iLogoImg}
                style={styles.loginLogo}
                resizeMode="contain"
              />
              <Text style={styles.loginTitle}>C5i Walkiet</Text>
              <Text style={styles.loginSubtitle}>Sistema de Radiocomunicación Táctica</Text>

              {/* Feedback Success Message */}
              {successMessage ? (
                <View style={styles.successBanner}>
                  <View style={styles.bannerIconBox}>
                    <CheckCircleIcon size={16} color="#059669" strokeWidth={1.7} />
                  </View>
                  <Text style={styles.successText}>{successMessage}</Text>
                </View>
              ) : null}

              {/* Inline Warning Banner */}
              {inlineWarning ? (
                <View style={styles.inlineWarningBox}>
                  <View style={styles.bannerIconBox}>
                    <AlertTriangleIcon size={16} color={palette.danger} strokeWidth={1.6} />
                  </View>
                  <Text style={styles.inlineWarningText}>{inlineWarning}</Text>
                </View>
              ) : null}

              {/* Field: Teléfono o Correo */}
              <View style={styles.inputGroup}>
                <View style={styles.inputLabelRow}>
                  <Text style={styles.inputLabel}>Teléfono o Correo</Text>
                  {identifierError ? (
                    <Text style={styles.inputErrorLabel}>{identifierError}</Text>
                  ) : null}
                </View>
                <View style={[styles.inputBox, !!identifierError && styles.inputBoxError]}>
                  <View style={styles.inputLeadingIconBox}>
                    <UserIcon
                      size={18}
                      color={identifierError ? '#f43f5e' : '#94a3b8'}
                      strokeWidth={1.6}
                    />
                  </View>
                  <TextInput
                    style={styles.inputInner}
                    value={identifier}
                    onChangeText={(val) => {
                      setIdentifier(val);
                      if (identifierError) setIdentifierError(null);
                      if (inlineWarning) setInlineWarning(null);
                    }}
                    placeholder="Ingresa tu teléfono o correo"
                    placeholderTextColor="#94a3b8"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
              </View>

              {/* Field: Contraseña */}
              <View style={styles.inputGroup}>
                <View style={styles.inputLabelRow}>
                  <Text style={styles.inputLabel}>Contraseña</Text>
                  {passwordError ? (
                    <Text style={styles.inputErrorLabel}>{passwordError}</Text>
                  ) : null}
                </View>
                <View style={[styles.inputBox, !!passwordError && styles.inputBoxError]}>
                  <View style={styles.inputLeadingIconBox}>
                    <LockIcon
                      size={18}
                      color={passwordError ? '#f43f5e' : '#94a3b8'}
                      strokeWidth={1.6}
                    />
                  </View>
                  <TextInput
                    style={styles.inputInner}
                    value={password}
                    onChangeText={(val) => {
                      setPassword(val);
                      if (passwordError) setPasswordError(null);
                      if (inlineWarning) setInlineWarning(null);
                    }}
                    placeholder="Ingresa tu contraseña"
                    placeholderTextColor="#94a3b8"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword(!showPassword)}
                    style={styles.eyeBtn}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    activeOpacity={0.7}
                  >
                    <EyeIcon
                      size={18}
                      color="#94a3b8"
                      off={showPassword}
                      strokeWidth={1.6}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Submit Button in Burgundy */}
              <TouchableOpacity
                style={styles.loginBtn}
                onPress={handleLogin}
                activeOpacity={0.88}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.loginBtnText}>Iniciar Sesión</Text>
                )}
              </TouchableOpacity>

              {/* Separator */}
              <View style={styles.footerSeparator} />

              {/* Footer Actions: Recuperar acceso & Registrarse */}
              <View style={styles.footerActionsRow}>
                <TouchableOpacity
                  style={styles.footerActionBtn}
                  onPress={openRecoveryModal}
                  activeOpacity={0.7}
                >
                  <KeyIcon size={16} color={palette.muted} strokeWidth={1.6} />
                  <Text style={styles.footerActionText}>Recuperar acceso</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.footerActionBtn}
                  onPress={openRegisterModal}
                  activeOpacity={0.7}
                >
                  <UserPlusIcon size={16} color={palette.accent} strokeWidth={1.6} />
                  <Text style={styles.registerActionText}>Registrarse</Text>
                </TouchableOpacity>
              </View>
            </View>
        </LoginFormLayout>

        {/* Modal: Registro (Diseño idéntico a Imagen 1 y código proporcionado) */}
        <Modal
          visible={registerVisible}
          animationType="fade"
          transparent
          onRequestClose={() => {if(!isRegistering)setRegisterVisible(false);}}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalOverlay}
          >
            <ScrollView
              style={{ alignSelf: 'stretch' }}
              contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 16 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.recoveryCard}>
              {/* Header with icon badge, title and close button */}
              <View style={styles.recoveryHeader}>
                <View style={styles.recoveryHeaderLeft}>
                  <View style={styles.recoveryKeyBadge}>
                    {registerStep === 'email_verification' ? (
                      <MailIcon size={20} color={palette.accent} strokeWidth={1.8} />
                    ) : (
                      <UserPlusIcon size={20} color={palette.accent} strokeWidth={1.8} />
                    )}
                  </View>
                  <Text style={styles.recoveryTitle}>
                    {registerStep === 'email_verification'
                      ? 'Verificar correo'
                      : registerStep === 'success'
                      ? '¡Registro completado!'
                      : 'Registro'}
                  </Text>
                </View>
                <TouchableOpacity
                  disabled={isRegistering} onPress={() => setRegisterVisible(false)}
                  style={styles.modalCloseBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <XIcon size={18} color={palette.muted} strokeWidth={2} />
                </TouchableOpacity>
              </View>

              {/* Error banner */}
              {regGeneralError ? (
                <View style={styles.recoveryErrorBanner}>
                  <AlertTriangleIcon size={15} color={palette.danger} strokeWidth={1.6} />
                  <Text style={styles.recoveryErrorText}>{regGeneralError}</Text>
                </View>
              ) : null}

              {/* STEP 1: FORMULARIO PRINCIPAL */}
              {registerStep === 'form' && (
                <View>
                  <View style={styles.recoveryInputGroup}>
                    <Text style={styles.recoveryInputLabel}>Tipo de cuenta</Text>
                    <View accessibilityRole="radiogroup" accessibilityLabel="Tipo de cuenta" style={{flexDirection:'row',gap:10}}>
                      {(['user','admin'] as const).map(type=><TouchableOpacity key={type} accessibilityRole="radio" aria-checked={regAccountType===type} accessibilityState={{checked:regAccountType===type}} accessibilityLabel={type==='admin'?'Administrador':'Usuario'} disabled={isRegistering}
                        onPress={()=>{setRegAccountType(type);setRegInvitation('');setRegGeneralError(null);}}
                        style={{flex:1,padding:12,borderRadius:12,borderWidth:1,borderColor:regAccountType===type?palette.accent:palette.border,backgroundColor:regAccountType===type?palette.input:palette.card}}>
                        <Text style={{color:regAccountType===type?palette.accent:palette.text,fontWeight:'700',textAlign:'center'}}>{type==='admin'?'Administrador':'Usuario'}</Text>
                      </TouchableOpacity>)}
                    </View>
                  </View>
                  {regAccountType==='admin'&&<View style={styles.recoveryInputGroup}>
                    <Text style={styles.recoveryInputLabel}>Invitación de administrador</Text>
                    <Text style={{color:palette.muted,fontSize:12,marginBottom:8}}>Debe estar vinculada a tu correo.</Text>
                    <View style={styles.recoveryInputBox}><TextInput accessibilityLabel="Código de invitación de administrador" editable={!isRegistering} style={styles.recoveryInput}
                      value={regInvitation} onChangeText={value=>{setRegInvitation(value);setRegGeneralError(null);}} placeholder="Pega tu código de invitación" placeholderTextColor="#94a3b8" autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={64}/></View>
                  </View>}
                  {/* Campo 1: Nombre Completo */}
                  <View style={styles.recoveryInputGroup}>
                    <Text style={styles.recoveryInputLabel}>Nombre completo</Text>
                    <View
                      style={[
                        styles.recoveryInputBox,
                        regName.trim().length > 0 && styles.recoveryInputBoxActive,
                      ]}
                    >
                      <View style={styles.recoveryInputIconBox}>
                        <UserIcon size={16} color="#94a3b8" />
                      </View>
                      <TextInput editable={!isRegistering}
                        style={styles.recoveryInput}
                        value={regName}
                        onChangeText={(val) => {
                          setRegName(val);
                          if (regGeneralError) setRegGeneralError(null);
                        }}
                        placeholder="Roberto Morales"
                        placeholderTextColor="#94a3b8"
                        autoCapitalize="words"
                      />
                    </View>
                  </View>

                  {/* Campo 2: Teléfono Celular */}
                  <View style={styles.recoveryInputGroup}>
                    <Text style={styles.recoveryInputLabel}>Teléfono (10 dígitos)</Text>
                    <View
                      style={[
                        styles.recoveryInputBox,
                        regPhone.trim().length > 0 && styles.recoveryInputBoxActive,
                      ]}
                    >
                      <View style={styles.recoveryInputIconBox}>
                        <PhoneIcon size={16} color="#94a3b8" />
                      </View>
                      <TextInput editable={!isRegistering}
                        style={styles.recoveryInput}
                        value={regPhone}
                        onChangeText={(val) => {
                          const digits = val.replace(/\D/g, '').slice(0, 10);
                          setRegPhone(digits);
                          if (regGeneralError) setRegGeneralError(null);
                        }}
                        placeholder="7712345678"
                        placeholderTextColor="#94a3b8"
                        keyboardType="phone-pad"
                        maxLength={10}
                      />
                    </View>
                  </View>

                  {/* Campo 3: Correo institucional */}
                  <View style={styles.recoveryInputGroup}>
                    <Text style={styles.recoveryInputLabel}>Correo electrónico</Text>
                    <View
                      style={[
                        styles.recoveryInputBox,
                        regEmail.trim().length > 0 && styles.recoveryInputBoxActive,
                      ]}
                    >
                      <View style={styles.recoveryInputIconBox}>
                        <MailIcon size={16} color="#94a3b8" />
                      </View>
                      <TextInput editable={!isRegistering}
                        style={styles.recoveryInput}
                        value={regEmail}
                        onChangeText={(val) => {
                          setRegEmail(val);
                          if (regGeneralError) setRegGeneralError(null);
                        }}
                        placeholder="usuario@dominio.com"
                        placeholderTextColor="#94a3b8"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                    </View>
                  </View>

                  {/* Campos 4 y 5: Contraseña y Confirmar (2 columnas) */}
                  <View style={styles.twoColRow}>
                    <View style={styles.colHalf}>
                      <Text style={styles.recoveryInputLabel}>Contraseña</Text>
                      <View
                        style={[
                          styles.recoveryInputBox,
                          regPassword.length > 0 && styles.recoveryInputBoxActive,
                        ]}
                      >
                        <View style={styles.recoveryInputIconBox}>
                          <LockIcon size={15} color="#94a3b8" />
                        </View>
                        <TextInput editable={!isRegistering}
                          style={styles.recoveryInput}
                          value={regPassword}
                          onChangeText={(val) => {
                            setRegPassword(val);
                            if (regGeneralError) setRegGeneralError(null);
                          }}
                          placeholder="Contraseña"
                          placeholderTextColor="#94a3b8"
                          secureTextEntry={!regShowPassword}
                          autoCapitalize="none"
                        />
                        <TouchableOpacity
                          onPress={() => setRegShowPassword((prev) => !prev)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <EyeIcon size={15} color={regShowPassword ? '#8a1a36' : '#94a3b8'} />
                        </TouchableOpacity>
                      </View>
                    </View>

                    <View style={styles.colHalf}>
                      <Text style={styles.recoveryInputLabel}>Confirmar</Text>
                      <View
                        style={[
                          styles.recoveryInputBox,
                          regConfirmPassword.length > 0 && styles.recoveryInputBoxActive,
                        ]}
                      >
                        <View style={styles.recoveryInputIconBox}>
                          <LockIcon size={15} color="#94a3b8" />
                        </View>
                        <TextInput editable={!isRegistering}
                          style={styles.recoveryInput}
                          value={regConfirmPassword}
                          onChangeText={(val) => {
                            setRegConfirmPassword(val);
                            if (regGeneralError) setRegGeneralError(null);
                          }}
                          placeholder="Repite"
                          placeholderTextColor="#94a3b8"
                          secureTextEntry={!regShowConfirmPassword}
                          autoCapitalize="none"
                        />
                        <TouchableOpacity
                          onPress={() => setRegShowConfirmPassword((prev) => !prev)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <EyeIcon size={15} color={regShowConfirmPassword ? '#8a1a36' : '#94a3b8'} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>

                  {/* Checklist de requisitos de seguridad */}
                  <View style={styles.checklistContainer}>
                    <View style={styles.checkItem}>
                      <View style={[styles.checkDot, regPassword.length >= 6 && styles.checkDotValid]} />
                      <Text style={[styles.checkItemText, regPassword.length >= 6 && styles.checkItemTextValid]}>
                        Mínimo 6 caracteres
                      </Text>
                    </View>
                    <View style={styles.checkItem}>
                      <View
                        style={[
                          styles.checkDot,
                          regConfirmPassword.length > 0 &&
                            regPassword === regConfirmPassword &&
                            styles.checkDotValid,
                        ]}
                      />
                      <Text
                        style={[
                          styles.checkItemText,
                          regConfirmPassword.length > 0 &&
                            regPassword === regConfirmPassword &&
                            styles.checkItemTextValid,
                        ]}
                      >
                        Las contraseñas coinciden
                      </Text>
                    </View>
                  </View>

                  {/* Botones de acción: Cancelar y Continuar */}
                  <View style={styles.recoveryButtonsRow}>
                    <TouchableOpacity
                      style={styles.recoveryCancelBtn}
                      disabled={isRegistering} onPress={() => setRegisterVisible(false)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.recoveryCancelText}>Cancelar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.recoverySubmitBtn,
                        (!regName.trim() ||
                          regPhone.length !== 10 ||
                          !regEmail.trim() ||
                          regPassword.length < 6 ||
                          regPassword !== regConfirmPassword ||
                          isRegistering) &&
                          styles.recoverySubmitBtnDisabled,
                      ]}
                      onPress={handleRegisterFormSubmit}
                      disabled={
                        !regName.trim() ||
                        regPhone.length !== 10 ||
                        !regEmail.trim() ||
                        regPassword.length < 6 ||
                        regPassword !== regConfirmPassword ||
                        isRegistering
                      }
                      activeOpacity={0.88}
                    >
                      {isRegistering ? (
                        <ActivityIndicator color="#ffffff" size="small" />
                      ) : (
                        <Text style={styles.recoverySubmitText}>Continuar</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* STEP 2: VERIFICACIÓN DE CORREO */}
              {registerStep === 'email_verification' && (
                <View>
                  <View style={styles.recoveryStepNavRow}>
                    <TouchableOpacity
                      style={styles.recoveryBackBtn}
                      disabled={isRegistering} onPress={() => {setRegisterStep('form');setRegGeneralError(null);}}
                      activeOpacity={0.7}
                    >
                      <ArrowLeftIcon size={14} color={palette.muted} />
                      <Text style={styles.recoveryBackText}>Volver</Text>
                    </TouchableOpacity>

                  </View>

                  <Text style={styles.recoveryTokenTitle}>
                    Ingresa el código enviado a {regEmail.trim()}
                  </Text>

                  <VerificationCodeInput key={regChallenge} disabled={isRegistering} invalid={!!regGeneralError}
                    onChange={value=>{setRegCode(value);setRegGeneralError(null);}} />
                  <Text style={{fontSize:11,color:palette.muted,textAlign:'center',marginTop:10}}>
                    Caduca en 3 minutos · Revisa también spam
                  </Text>

                  <View style={styles.resendRow}>
                    <TouchableOpacity
                      style={styles.resendBtn}
                      onPress={handleResendRegisterEmail}
                      disabled={regResendTimer > 0 || isRegistering}
                    >
                      <RotateCwIcon size={13} color={regResendTimer > 0 ? palette.muted : palette.accent} />
                      <Text
                        style={[
                          styles.resendText,
                          {color:palette.accent},
                          regResendTimer > 0 && styles.resendTextDisabled,
                        ]}
                      >
                        {regResendTimer > 0
                          ? `Reenviar en ${regResendTimer}s`
                          : 'Reenviar correo'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Botones de acción: Cancelar y Validar */}
                  <View style={styles.recoveryButtonsRow}>
                    <TouchableOpacity
                      style={styles.recoveryCancelBtn}
                      disabled={isRegistering} onPress={() => setRegisterVisible(false)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.recoveryCancelText}>Cancelar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.recoverySubmitBtn,
                        (regCode.length !== 6 || isRegistering) &&
                          styles.recoverySubmitBtnDisabled,
                      ]}
                      onPress={handleVerifyRegisterEmail}
                      disabled={regCode.length !== 6 || isRegistering}
                      activeOpacity={0.88}
                    >
                      {isRegistering ? (
                        <ActivityIndicator color="#ffffff" size="small" />
                      ) : (
                        <Text style={styles.recoverySubmitText}>Validar</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* STEP 3: REGISTRO COMPLETADO */}
              {registerStep === 'success' && (
                <View style={styles.successContainer}>
                  <View style={styles.successBadgeLarge}>
                    <CheckCircleIcon size={28} color="#059669" />
                  </View>
                  <Text style={styles.successTitleText}>¡Registro completado!</Text>
                  <Text style={styles.successSubText}>
                    Correo verificado. Redirigiendo al inicio de sesión...
                  </Text>
                </View>
              )}
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </Modal>

        <SecurityCodeModal visible={recoverVisible} mode="recovery" server={serverUrl}
          onClose={() => setRecoverVisible(false)}
          onComplete={() => { setPassword(''); setSuccessMessage('Contraseña actualizada. Inicia sesión con tu nueva contraseña.'); }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={styles.cleanContainer}
      edges={currentTab === 'Chat' && activeConversation ? ['top', 'right', 'bottom', 'left'] : ['top', 'right', 'left']}
    >
      <PhotoViewer photo={viewedPhoto} close={()=>setViewedPhoto(null)} save={photoGallery.saveManually}/>
      <StatusBar barStyle={dark ? "light-content" : "dark-content"} />

      {/* Main Tab Content */}
      
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.cleanMainContent}
      >

        {currentTab === 'PTT' && (
          <PttScreen channel={selectedChannel} radio={radio} pttMode={account.settings.pttMode} notifications={{ ...notifications, enable: async () => {
            const enabled = await notifications.enable();
            if (enabled) { try { await account.saveSettings({ backgroundNotifications: true }); } catch { await notifications.disable(); return false; } }
            return enabled;
          } }}
            groupsLoading={channelSelection.restoring} groupsError={channelSelection.error}
            hasGroups={channels.length > 0} onRetryGroups={() => { void refreshChannels(); }}
            onGroups={() => setCurrentTab('Grupos')} onMembers={() => setIsMembersModalOpen(true)} />
        )}

        {currentTab === 'Grupos' && (
          <GroupsScreen key={channelsDirectory.scope} directory={channelsDirectory}
            selectedChannel={selectedChannel} onTune={chooseAndRememberChannel}
            onOpenPtt={() => setCurrentTab('PTT')} />
        )}

        {currentTab === 'Chat' && (
          <View style={styles.chatTabContainer}>
            {activeConversation ? (
              // VISTA DE CONVERSACIÓN ACTIVA (ESTILO WHATSAPP TÁCTICO)
              

     <View style={styles.chatActiveView}>

                {/* Header de conversación activa idéntico a Imagen 1 */}
                <View style={styles.chatActiveHeader}>
                  <TouchableOpacity
                    style={styles.chatActiveBackBtn}
                    accessibilityLabel="Volver a los chats"
                    onPress={() => {
                      setActiveConversation(null);
                      setIsAttachMenuOpen(false);
                    }}
                    activeOpacity={0.7}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <ArrowLeftIcon size={22} color={palette.text} strokeWidth={2.4} />
                  </TouchableOpacity>

                  <PeerAvatar uri={activeConversation.type === 'direct' ? peerAvatars[activeConversation.targetUserId || ''] : null}
                    name={activeConversation.name} style={styles.chatActiveAvatarBox}>
                    <Text style={styles.chatActiveAvatarText}>
                      {activeConversation.type === 'group'
                        ? 'G'
                        : (activeConversation.name.charAt(0) || 'K').toLowerCase()}
                    </Text>
                  </PeerAvatar>

                  <View style={styles.chatActiveInfo}>
                    <Text style={styles.chatActiveTitle} numberOfLines={1}>
                      {chatContactLabel(activeConversation)}
                    </Text>
                    <Text style={styles.chatActiveSubtitle} numberOfLines={2}>
                      {activeConversation.type === 'group' ? 'Conversación de grupo' : presenceLabel(presence.peers[activeConversation.targetUserId || ''], presence.now)}
                    </Text>
                  </View>


                </View>

                {/* Hilo de mensajes o Estado Vacío Limpio (Imagen 1) */}
                <ScrollView
                  ref={chatScroll.ref}
                  testID="chat-message-scroll"
                  onScroll={event=>{chatScroll.onScroll(event);chatVisible.onScroll(event);}} scrollEventThrottle={32}
                  onContentSizeChange={chatScroll.onSize} onLayout={event=>{chatScroll.onSize();chatVisible.onLayout(event);}}
                  style={styles.chatMessagesScroll}
                  contentContainerStyle={[
                    styles.chatMessagesScrollContent,
                    activeConversation.messages.length === 0 && styles.chatMessagesScrollEmptyCenter,
                  ]}
                  showsVerticalScrollIndicator={false}
                >
                  {activeConversation.type==='direct'&&activeConversation.peer?.hasIncoming&&!activeConversation.peer.isContact&&
                    <UnknownSenderBanner key={JSON.stringify([serverUrl,currentUser.id,currentUser.authToken,activeConversation.id])}
                      peer={activeConversation.peer} callsign={activeConversation.callsign} unit={activeConversation.unit}
                      avatar={peerAvatars[activeConversation.targetUserId||'']} createContact={contactsDirectory.create}
                      onDialogChange={setIsSenderContactModalOpen}
                      onSaved={contact=>{handleContactUpdated(contact);showTacticalToast('Contacto guardado en tu agenda.','success');}}/>}
                  {historyError&&activeConversation.messages.length>0&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Reintentar historial" onPress={retryHistory}><Text style={{color:palette.accent,padding:12}}>{historyError} Reintentar</Text></TouchableOpacity>}
                  {activeConversation.messages.length === 0 && (historyLoading||historyError) ? (
                    <View style={styles.chatActiveEmptyWrap}>
                      {historyLoading?<><ActivityIndicator color={palette.accent}/><Text style={styles.chatActiveEmptyTitle}>Cargando mensajes…</Text></>:<><Text style={styles.chatActiveEmptyTitle}>No se pudo cargar el historial</Text><Text style={styles.chatActiveEmptySubtitle}>{historyError}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Reintentar historial" onPress={retryHistory}><Text style={{color:palette.accent,padding:16,fontWeight:'700'}}>Reintentar</Text></TouchableOpacity></>}
                    </View>
                  ) : activeConversation.messages.length === 0 ? (
                    // Estado vacío limpio exacto a Imagen 1
                    <View style={styles.chatActiveEmptyWrap}>
                      <View style={styles.chatActiveEmptyIconBox}>
                        <MessageSquareIcon size={32} color="#94a3b8" strokeWidth={1.8} />
                      </View>
                      <Text style={styles.chatActiveEmptyTitle}>
                        Sin mensajes en esta conversación
                      </Text>
                      <Text style={styles.chatActiveEmptySubtitle}>
                        Escribe un mensaje de texto o presiona el botón de micrófono para enviar la primera nota de voz.
                      </Text>
                    </View>
                  ) : (
                    <>
                      <View style={styles.chatSecurityBanner}>
                        <LockIcon size={12} color={palette.muted} strokeWidth={2} />
                        <Text style={styles.chatSecurityText}>
                          Cifrado de extremo a extremo táctico C5i activo
                        </Text>
                      </View>

                      {activeConversation.messages.map((message, index) => {
                        const attachment=chatMedia.attachments.get(message.id);
                        const msg={...message,mediaUrl:message.mediaUrl||(!message.deleted?attachment?.url:undefined)};
                        const isSelf = msg.isSelf;
                        return (
                          <React.Fragment key={msg.id}>
                          {(index === 0 || chatDay(msg.sentAt) !== chatDay(activeConversation.messages[index - 1].sentAt)) && <ChatDateSeparator sentAt={msg.sentAt} />}
                          <View
                            testID={`chat-message-${msg.id}`}
                            onLayout={event=>chatVisible.onMessageLayout(msg.id,event)}
                            style={[
                              styles.chatBubbleRow,
                              isSelf ? styles.chatBubbleRowSelf : styles.chatBubbleRowOther,
                            ]}
                          >
                            <MessagePressTarget disabled={actions.busy} onOpen={point=>actions.open(msg,point)}
                              style={[
                                styles.chatBubble,
                                isSelf ? styles.chatBubbleSelf : styles.chatBubbleOther,
                                msg.mediaType === 'image' && {padding: 4, overflow: 'hidden'},
                                msg.mediaType === 'location' && {width: 264, padding: 6, borderRadius: 18},
                                msg.mediaType === 'voice' && {width: '82%', maxWidth: 340, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 8},
                              ]}
                            >
                              {!isSelf && activeConversation.type === 'group' && (
                                <Text style={styles.chatBubbleSender}>
                                  {msg.senderCallsign || msg.senderName}
                                </Text>
                              )}

                              {msg.forwarded&&!msg.deleted&&<Text style={{fontSize:11,color:isSelf?'#ffd9e2':'#64748b',fontStyle:'italic',marginBottom:5}}>↪ Reenviado</Text>}
                              {msg.reply&&!msg.deleted&&<ReplyQuote reply={msg.reply} name={actions.quoteName(msg.reply.authorId,msg.reply.authorName)} isSelf={isSelf}/>}
                              {/* Renderizado multimedia dinámico */}
                              {msg.deleted ? <Text style={[styles.chatBubbleText,isSelf?styles.chatBubbleTextSelf:styles.chatBubbleTextOther,{fontStyle:'italic',opacity:0.8}]}>Mensaje eliminado</Text> : (msg.mediaPending||msg.forwarded)&&!msg.mediaUrl&&msg.mediaType!=='text' ? <TouchableOpacity disabled={!attachment?.error} accessibilityRole="button" accessibilityLabel={attachment?.error?'Reintentar archivo':undefined} onPress={()=>chatMedia.retry(msg.id)} style={msg.mediaType==='image'?{width:240,height:180,justifyContent:'center',padding:12}:undefined}><Text style={[styles.chatBubbleText,isSelf?styles.chatBubbleTextSelf:styles.chatBubbleTextOther]}>{mediaLabel(msg.mediaType)} · {attachment?.error?'Reintentar descarga':'Cargando…'}</Text>{!!msg.text&&<Text style={[styles.chatBubbleText,isSelf?styles.chatBubbleTextSelf:styles.chatBubbleTextOther]}>{msg.text}</Text>}</TouchableOpacity> : msg.mediaType === 'image' && msg.mediaUrl ? (
                                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Abrir imagen" activeOpacity={0.9}
                                  onPress={()=>{if(Date.now()>=actions.suppressPress.current)setViewedPhoto({id:msg.id,dataUrl:msg.mediaUrl!});}} style={styles.chatBubbleMediaImageWrap}>
                                  <Image source={{uri:msg.mediaUrl}} style={styles.chatBubbleMediaImage} resizeMode="cover" accessibilityLabel="Foto del chat"/>
                                </TouchableOpacity>
                              ) : msg.mediaType === 'location' ? (
                                <LocationMessageCard mediaUrl={msg.mediaUrl} text={msg.text} isSelf={isSelf}
                                  visible={chatVisible.ids.includes(msg.id)} onOpen={url=>{if(Date.now()>=actions.suppressPress.current)void Linking.openURL(url).catch(()=>showNativeAlert('No se pudo abrir el mapa','Inténtalo de nuevo o copia el enlace desde las opciones del mensaje.'));}}/>
                              ) : msg.mediaType === 'document' ? (
                                <TouchableOpacity
                                  style={styles.chatBubbleDocBox}
                                  activeOpacity={0.8}
                                  onPress={() => { if(Date.now()>=actions.suppressPress.current)void handleOpenChatDocument(msg); }}
                                >
                                  <FileTextIcon size={20} color={isSelf ? '#bae6fd' : '#0284c7'} />
                                  <Text
                                    style={[
                                      styles.chatBubbleText,
                                      styles.chatBubbleDocText,
                                      isSelf ? styles.chatBubbleTextSelf : styles.chatBubbleTextOther,
                                    ]}
                                  >
                                    {msg.text}
                                  </Text>
                                </TouchableOpacity>
                              ) : msg.mediaType === 'voice' ? (
                                <VoiceNotePlayer dataUrl={msg.mediaUrl} label={msg.text||'Nota de voz'} isSelf={isSelf}
                                  visible={chatVisible.ids.includes(msg.id)} name={isSelf ? currentUser?.name || 'Tú' : activeConversation.type === 'direct' ? activeConversation.name : msg.senderName}
                                  avatarUri={isSelf ? account.user?.avatar_url : peerAvatars[msg.senderId]}
                                  enabled={voiceEnabled&&voice.state.phase==='idle'} beforePlay={radio.disconnect}/>
                              ) : (
                                <Text
                                  style={[
                                    styles.chatBubbleText,
                                    isSelf ? styles.chatBubbleTextSelf : styles.chatBubbleTextOther,
                                  ]}
                                >
                                  {msg.text}
                                </Text>
                              )}

                              <View style={[styles.chatBubbleMetaRow,msg.mediaType==='image'&&{position:'absolute',bottom:8,right:8,backgroundColor:'#0009',borderRadius:10,paddingHorizontal:6,paddingVertical:2}] }>
                                {!!msg.editedAt&&!msg.deleted&&<Text style={[styles.chatBubbleTime,isSelf?styles.chatBubbleTimeSelf:styles.chatBubbleTimeOther,{fontSize:10}]}>Editado</Text>}
                                <TouchableOpacity accessibilityLabel="Opciones del mensaje" onPress={event=>actions.open(msg,{x:event.nativeEvent.pageX,y:event.nativeEvent.pageY})}><Text
                                  style={[
                                    styles.chatBubbleTime,
                                    isSelf ? styles.chatBubbleTimeSelf : styles.chatBubbleTimeOther,
                                    msg.mediaType==='image'&&{color:'#fff'},
                                  ]}
                                >
                                  {msg.timestamp}
                                </Text></TouchableOpacity>
                                {isSelf && (
                                  <TouchableOpacity style={styles.chatBubbleCheckWrap} disabled={msg.status!=='failed'} onPress={()=>{if(msg.clientId)void retryPending(msg.clientId).catch(()=>showNativeAlert('No se pudo reintentar','Revisa el almacenamiento del dispositivo.'));}}>
                                    <MessageReceipt status={msg.status}/>
                                  </TouchableOpacity>
                                )}
                              </View>
                            </MessagePressTarget>
                          </View>
                          </React.Fragment>
                        );
                      })}
                    </>
                  )}
                </ScrollView>
                {chatScroll.unread > 0 && <TouchableOpacity accessibilityLabel="Ir a los mensajes más recientes" onPress={() => chatScroll.toEnd()} style={{ alignSelf: 'center', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 8, margin: 6, backgroundColor: palette.input }}><Text style={{ color: palette.accent, fontSize: 13, fontWeight: '600' }}>↓ Mensajes nuevos ({chatScroll.unread})</Text></TouchableOpacity>}

                {/* Mismo menú de cuatro botones en todas las plataformas.
                    iOS lo presenta en un Modal para que las pulsaciones no queden
                    interceptadas por otras capas de la pantalla del chat. */}
                {Platform.OS === 'ios' ? (
                  <Modal
                    visible={isAttachMenuOpen}
                    transparent
                    presentationStyle="overFullScreen"
                    animationType="fade"
                    onDismiss={onIOSChatAttachmentDismiss}
                    onRequestClose={() => {
                      pendingIOSAttachmentRef.current = null;
                      setIsAttachMenuOpen(false);
                    }}
                  >
                    <View style={{ flex: 1 }} pointerEvents="box-none">
                      {renderChatAttachMenu()}
                    </View>
                  </Modal>
                ) : isAttachMenuOpen ? renderChatAttachMenu() : null}

                {/* Barra de entrada dinámica idéntica a Imagen 1 */}
                             
<KeyboardAvoidingView
  behavior={Platform.OS === 'ios' ? 'padding' : undefined}
  keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
>


                  <View style={styles.chatInputBarWrapper}>
                    {(actions.reply||actions.editing)&&<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingTop:8,gap:12}}>
                      <View style={{flex:1}}>{actions.editing?<><Text style={{color:palette.accent,fontSize:12,fontWeight:'700'}}>Editar mensaje</Text><Text numberOfLines={1} style={{color:palette.muted,fontSize:12,marginTop:3}}>{actions.editing.text}</Text></>:actions.reply&&<ReplyQuote reply={actions.reply} name={actions.replyName}/>}</View>
                      <TouchableOpacity accessibilityLabel={actions.editing?'Cancelar edición':'Cancelar respuesta'} onPress={actions.editing?actions.cancelEdit:actions.clearReply} style={{padding:10}}><Text style={{color:palette.muted,fontSize:22}}>×</Text></TouchableOpacity>
                    </View>}
                    {voice.state.phase !== 'idle' && <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:14,paddingBottom:6,gap:10}}>
                      <Text accessibilityLiveRegion="polite" testID="voice-recording-status" style={{fontSize:12,color:voice.state.phase==='recording'?palette.accent:palette.muted,flex:1}}>
                        {voice.state.phase==='recording'?`● Grabando ${voiceTime(voice.state.durationMs/1000)} · Suelta para enviar`:voice.state.phase==='preparing'?'Preparando micrófono…':voice.state.phase==='processing'?'Guardando audio…':voice.state.phase==='retry'?'Audio pendiente de guardar':''}
                      </Text>
                      {(voice.state.phase==='preparing'||voice.state.phase==='recording'||voice.state.phase==='retry')&&<TouchableOpacity accessibilityLabel="Cancelar nota de voz" onPress={voice.cancel}><Text style={{color:palette.accent,fontSize:12,fontWeight:'700'}}>Cancelar</Text></TouchableOpacity>}
                      {voice.state.phase==='retry'&&<TouchableOpacity accessibilityLabel="Reintentar envío de audio" onPress={voice.retry}><Text style={{color:palette.accent,fontSize:12,fontWeight:'700'}}>Reintentar</Text></TouchableOpacity>}
                    </View>}
                    <View style={styles.chatInputBar}>
                      {/* Botón Clip para desplegar el menú de adjuntos */}
                      <TouchableOpacity
                        style={[
                          styles.chatAttachBtn,
                          isAttachMenuOpen && styles.chatAttachBtnActive,
                        ]}
                        activeOpacity={0.7}
                        onPress={() => {
                          console.log(`[Walkiet-adjuntos] Clip pulsado (${Platform.OS})`);
                          setIsAttachMenuOpen((prev) => !prev);
                        }}
                        disabled={!!actions.editing||actions.busy}
                        accessibilityLabel="Adjuntar archivo o evidencia"
                      >
                        <PaperclipIcon
                          size={20}
                          color={isAttachMenuOpen ? palette.accent : palette.muted}
                          strokeWidth={2}
                        />
                      </TouchableOpacity>

                      {/* Campo de texto limpio "Escribe un mensaje de radio..." */}
                      <TextInput
                        style={styles.chatTextInput}
                        value={actions.editing?actions.editText:chatDraftMessage}
                        editable={voice.state.phase==='idle'&&!actions.busy}
                        onChangeText={actions.editing?actions.setEditText:setChatDraftMessage}
                        accessibilityLabel={actions.editing?'Editar texto del mensaje':'Escribe un mensaje de radio...'}
                        placeholder="Escribe un mensaje de radio..."
                        placeholderTextColor="#94a3b8"
                        multiline
                      />

                      {/* Botón dinámico: micrófono si está vacío, avión si hay texto */}
                      {actions.editing||chatDraftMessage.trim() ? (
                        <TouchableOpacity
                          style={[styles.chatDynamicBtn, styles.chatSendBtnActive]}
                          onPress={()=>void actions.send()}
                          disabled={actions.busy||!(actions.editing?actions.editText:chatDraftMessage).trim()}
                          activeOpacity={0.8}
                          accessibilityLabel={actions.editing?'Guardar cambios':'Enviar mensaje'}
                        >
                          <SendIcon size={18} color="#ffffff" />
                        </TouchableOpacity>
                      ) : (
                        <VoiceRecordButton style={[styles.chatDynamicBtn,styles.chatMicBtn,voice.state.phase==='recording'&&{backgroundColor:palette.accent}]}
                          disabled={actions.busy||voice.state.phase==='processing'||voice.state.phase==='retry'} recording={voice.state.phase==='recording'||voice.state.phase==='preparing'}
                          start={voice.start} finish={voice.finish} cancel={voice.cancel}>
                          <MicIcon size={20} color={voice.state.phase==='recording'?'#ffffff':palette.accent} strokeWidth={2.2}/>
                        </VoiceRecordButton>
                      )}
                    </View>
                  </View>

                </KeyboardAvoidingView>
              </View>
            ) : (

              // LISTA DE CHATS (EXACTA A CAPTURA 1)
              <View style={styles.chatListView}>
                {/* Encabezado de chat con acceso a nueva conversación */}
                <View style={styles.chatTopHeader}>
                  <View style={styles.chatTopHeaderLeft}>
                    <View style={styles.chatHeaderIconBadge}>
                      <MessageSquareIcon size={20} color={palette.accent} strokeWidth={2.2} />
                    </View>
                    <Text style={styles.chatTopHeaderTitle}>Chat</Text>
                  </View>

                  <View style={styles.chatTopHeaderRight}>
                    {/* Botón Nuevo / Componer con icono de lápiz/editar */}
                    <TouchableOpacity
                      style={styles.chatComposeBtn}
                      onPress={() => setIsNewChatModalOpen(true)}
                      activeOpacity={0.75}
                      accessibilityLabel="Nueva conversación"
                    >
                      <EditIcon size={18} color={palette.text} strokeWidth={2} />
                    </TouchableOpacity>
                  </View>
                </View>

                {chatSyncError && (
                  <Text style={{ color: '#be123c', paddingHorizontal: 16, paddingVertical: 8, fontSize: 12 }}>
                    {chatSyncError}
                  </Text>
                )}
                {/* Barra de búsqueda idéntica a Captura 1: "Buscar chats o mensajes..." */}
                <View style={styles.chatSearchContainer}>
                  <View style={styles.chatSearchInputBox}>
                    <SearchIcon size={16} color="#94a3b8" strokeWidth={2} />
                    <TextInput
                      style={styles.chatSearchInput}
                      value={chatSearchQuery}
                      onChangeText={setChatSearchQuery}
                      placeholder="Buscar chats o mensajes..."
                      placeholderTextColor="#94a3b8"
                    />
                    {Boolean(chatSearchQuery) && (
                      <TouchableOpacity onPress={() => setChatSearchQuery('')}>
                        <XIcon size={14} color="#94a3b8" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Filtros de Categoría tipo Pill idénticos a Captura 1: Todos (N), Grupos (N), Directos (N) */}
                <View style={styles.chatFilterPillsRow}>
                  <TouchableOpacity
                    style={[
                      styles.chatFilterPill,
                      selectedChatFilter === 'Todos' && styles.chatFilterPillActive,
                    ]}
                    onPress={() => setSelectedChatFilter('Todos')}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.chatFilterPillText,
                        selectedChatFilter === 'Todos' && styles.chatFilterPillTextActive,
                      ]}
                    >
                      Todos ({totalChatCount})
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.chatFilterPill,
                      selectedChatFilter === 'Grupos' && styles.chatFilterPillActive,
                    ]}
                    onPress={() => setSelectedChatFilter('Grupos')}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.chatFilterPillText,
                        selectedChatFilter === 'Grupos' && styles.chatFilterPillTextActive,
                      ]}
                    >
                      Grupos ({groupsChatCount})
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.chatFilterPill,
                      selectedChatFilter === 'Directos' && styles.chatFilterPillActive,
                    ]}
                    onPress={() => setSelectedChatFilter('Directos')}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.chatFilterPillText,
                        selectedChatFilter === 'Directos' && styles.chatFilterPillTextActive,
                      ]}
                    >
                      Directos ({directChatCount})
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Contenido: Si no hay chats -> Empty state de Captura 1; si hay -> lista de conversaciones */}
                {filteredConversations.length === 0 ? (
                  <View style={styles.chatEmptyStateBox}>
                    <View style={styles.chatEmptyIconBadge}>
                      <MessageSquareIcon size={32} color="#94a3b8" strokeWidth={1.8} />
                    </View>
                    <Text style={styles.chatEmptyTitle}>Sin conversaciones todavía</Text>
                    <Text style={styles.chatEmptySubtitle}>
                      Crea un grupo para comenzar a chatear.
                    </Text>
                    <TouchableOpacity
                      style={styles.chatEmptyStartBtn}
                      onPress={() => setIsNewChatModalOpen(true)}
                      activeOpacity={0.85}
                    >
                      <PlusIcon size={16} color="#ffffff" strokeWidth={2.2} />
                      <Text style={styles.chatEmptyStartBtnText}>Iniciar Conversación</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <ScrollView
                    style={styles.chatConversationsScroll}
                    contentContainerStyle={{ paddingBottom: 30 }}
                    showsVerticalScrollIndicator={false}
                    onScrollBeginDrag={()=>setSwipedChatId(null)}
                  >
                    {filteredConversations.map((conv) => (
                      <ChatThreadPressTarget
                        key={conv.id}
                        style={styles.chatConvCard}
                        id={conv.id} name={chatContactLabel(conv)} muted={conv.muted===true} revealed={swipedChatId===conv.id}
                        onReveal={open=>setSwipedChatId(open?conv.id:null)}
                        onBegin={()=>setSwipedChatId(old=>old!==conv.id?null:old)}
                        onOpen={() => setActiveConversation(conv)}
                        onOptions={()=>{setSwipedChatId(null);setConfirmChatDelete(false);setThreadMenu(conv);}}
                        onDelete={()=>{setSwipedChatId(null);setConfirmChatDelete(true);setThreadMenu(conv);}}
                        onMute={async()=>{await changeChatThread(conv,'mute',!conv.muted);setSwipedChatId(null);}}
                        onError={message=>{setSwipedChatId(null);showNativeAlert('No se pudo cambiar el silencio',message);}}
                      >
                        <View style={styles.chatConvAvatarWrap}>
                          <PeerAvatar uri={conv.type === 'direct' ? peerAvatars[conv.targetUserId || ''] : null} name={conv.name}
                            style={[
                              styles.chatConvAvatar,
                              conv.type === 'group' && { backgroundColor: palette.input },
                            ]}
                          >
                            {conv.type === 'group' ? (
                              <UsersIcon size={20} color={palette.accent} strokeWidth={2} />
                            ) : (
                              <Text style={styles.chatConvAvatarText}>
                                {(conv.callsign?.slice(0, 2) || conv.name.slice(0, 2)).toUpperCase()}
                              </Text>
                            )}
                          </PeerAvatar>
                          {conv.type === 'direct' && isPeerOnline(conv.targetUserId) && <View testID="peer-online-dot" accessibilityLabel="Contacto en línea" style={styles.chatConvOnlineDot} />}
                        </View>

                        <View style={styles.chatConvContent}>
                          <View style={styles.chatConvHeaderRow}>
                            <Text style={styles.chatConvName} numberOfLines={1}>
                              {chatContactLabel(conv)}
                            </Text>
                            <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
                              {conv.muted&&<View accessibilityLabel={conv.type==='group'?'Grupo silenciado':'Chat silenciado'}><ProfileIcon name="bell-off" size={13} color={palette.muted}/></View>}
                              <Text style={styles.chatConvTime}>{conv.lastMessageTime}</Text>
                            </View>
                          </View>

                          <View style={styles.chatConvMsgRow}>
                            {conv.lastMessageStatus && <View style={styles.chatConvCheckWrap}>
                              <MessageReceipt status={conv.lastMessageStatus} compact/>
                            </View>}
                            <Text style={styles.chatConvLastMsg} numberOfLines={1}>
                              {conv.lastMessage}
                            </Text>
                            {conv.unreadCount > 0 && (
                              <View style={styles.chatConvUnreadBadge}>
                                <Text style={styles.chatConvUnreadText}>{conv.unreadCount}</Text>
                              </View>
                            )}
                          </View>
                        </View>
                      </ChatThreadPressTarget>
                    ))}
                  </ScrollView>
                )}
              </View>
            )}
          </View>
        )}

        <ContactsScreen ref={contactsScreenRef} visible={currentTab === 'Contactos'} serverUrl={serverUrl}
          directory={contactsDirectory} avatars={peerAvatars} onStartChat={async contact => { if (await handleStartDirectChat(contact)) setCurrentTab('Chat'); }}
          onContactUpdated={handleContactUpdated} />

        {currentTab === 'Perfil' && currentUser && (
          <ProfileScreen user={currentUser} account={account} notifications={notifications} serverUrl={serverUrl}
            onLogout={() => handleLogout()}
            onDeleted={async () => { await handleLogout(true); }}
            onServerChange={async url => { await handleLogout(); setServerUrl(url); await safeStorage.setItem('c5i_native_server_url', url); }} />
        )}
      </KeyboardAvoidingView>

      {/* 5-Tab Bottom Navigation Bar (Oculto cuando se está dentro de un chat activo, estilo WhatsApp) */}
      {!(currentTab === 'Chat' && activeConversation) && (
        <SafeAreaView edges={['bottom']} style={styles.cleanNavBar} testID="bottom-navigation">
          <TouchableOpacity
            style={styles.cleanNavItem}
            onPress={() => setCurrentTab('PTT')}
            activeOpacity={0.7}
          >
            <MicIcon
              size={22}
              color={currentTab === 'PTT' ? palette.accent : palette.muted}
              strokeWidth={currentTab === 'PTT' ? 2.4 : 1.8}
            />
            <Text style={[styles.cleanNavLabel, currentTab === 'PTT' && styles.cleanNavLabelActive]}>
              PTT
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cleanNavItem}
            onPress={() => setCurrentTab('Grupos')}
            activeOpacity={0.7}
          >
            <UsersIcon
              size={22}
              color={currentTab === 'Grupos' ? palette.accent : palette.muted}
              strokeWidth={currentTab === 'Grupos' ? 2.4 : 1.8}
            />
            <Text style={[styles.cleanNavLabel, currentTab === 'Grupos' && styles.cleanNavLabelActive]}>
              Grupos
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cleanNavItem}
            onPress={() => setCurrentTab('Chat')}
            activeOpacity={0.7}
          >
            <View style={{ position: 'relative' }}>
              <MessageSquareIcon
                size={22}
                color={currentTab === 'Chat' ? palette.accent : palette.muted}
                strokeWidth={currentTab === 'Chat' ? 2.4 : 1.8}
              />
              {totalUnreadCount > 0 && (
                <View style={{ position: 'absolute', right: -10, top: -8, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#E11D48', paddingHorizontal: 3, justifyContent: 'center', alignItems: 'center' }}>
                  <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>{totalUnreadCount > 99 ? '99+' : totalUnreadCount}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.cleanNavLabel, currentTab === 'Chat' && styles.cleanNavLabelActive]}>
              Chat
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cleanNavItem}
            onPress={() => setCurrentTab('Contactos')}
            activeOpacity={0.7}
          >
            <BookOpenIcon
              size={22}
              color={currentTab === 'Contactos' ? palette.accent : palette.muted}
              strokeWidth={currentTab === 'Contactos' ? 2.4 : 1.8}
            />
            <Text style={[styles.cleanNavLabel, currentTab === 'Contactos' && styles.cleanNavLabelActive]}>
              Contactos
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cleanNavItem}
            onPress={() => setCurrentTab('Perfil')}
            activeOpacity={0.7}
          >
            <UserIcon
              size={22}
              color={currentTab === 'Perfil' ? palette.accent : palette.muted}
              strokeWidth={currentTab === 'Perfil' ? 2.4 : 1.8}
            />
            <Text style={[styles.cleanNavLabel, currentTab === 'Perfil' && styles.cleanNavLabelActive]}>
              Perfil
            </Text>
          </TouchableOpacity>
        </SafeAreaView>
      )}

      <ChannelMembersModal key={channelsDirectory.scope} visible={isMembersModalOpen}
        channel={selectedChannel} userId={currentUser.id} api={channelsDirectory.api}
        memberNames={channelMemberNames}
        onMessage={async member => {
          const savedContact = channelMemberContacts.get(member.id);
          const opened = await handleStartDirectChat(savedContact || {
            registered_user_id: member.id, name: member.name,
            callsign: member.callsign, unit: member.unit,
          });
          if (opened) { setIsMembersModalOpen(false); setCurrentTab('Chat'); }
          return opened;
        }}
        onClose={() => setIsMembersModalOpen(false)} />

      {/* 6. MODAL: NUEVA CONVERSACIÓN (IDÉNTICO A CAPTURA 2) */}
      <Modal
        visible={isNewChatModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => {
          setIsNewChatModalOpen(false);
          contactsDirectory.setQuery('');
        }}
      >
        <View style={styles.chatModalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => {
              setIsNewChatModalOpen(false);
              contactsDirectory.setQuery('');
            }}
          />
          <View style={styles.chatModalCard}>
              {/* Header: ícono chat en cuadro redondeado, título "Nueva Conversación", subtítulo "Selecciona un contacto para chatear", botón cerrar */}
              <View style={styles.chatModalHeader}>
                <View style={styles.chatModalHeaderLeft}>
                  <View style={styles.chatModalIconBox}>
                    <MessageSquareIcon size={18} color={palette.accent} strokeWidth={2.2} />
                  </View>
                  <View>
                    <Text style={styles.chatModalTitle}>Nueva Conversación</Text>
                    <Text style={styles.chatModalSubtitle}>
                      Selecciona un contacto para chatear
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.chatModalCloseBtn}
                  onPress={() => {
                    setIsNewChatModalOpen(false);
                    contactsDirectory.setQuery('');
                  }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <XIcon size={18} color={palette.muted} strokeWidth={2} />
                </TouchableOpacity>
              </View>

              {/* Botones de acción: "+ Registrar Nuevo Contacto" (color vino idéntico a Captura 2) y "+ Crear Grupo" */}
              <View style={styles.chatModalActionsRow}>
                <TouchableOpacity
                  style={styles.chatModalRegisterBtn}
                  onPress={openContactRegistration}
                  activeOpacity={0.85}
                >
                  <UserPlusIcon size={18} color="#ffffff" strokeWidth={2.2} />
                  <Text style={styles.chatModalRegisterBtnText}>+ Registrar Nuevo Contacto</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.chatModalCreateGroupBtn}
                  onPress={() => setIsCreateGroupChatModalOpen(true)}
                  activeOpacity={0.8}
                >
                  <UsersIcon size={16} color={palette.accent} strokeWidth={2.2} />
                  <Text style={styles.chatModalCreateGroupBtnText}>+ Crear Grupo de Conversación</Text>
                </TouchableOpacity>
              </View>

              {/* Barra de búsqueda idéntica a Captura 2: "Buscar por nombre, indicativo o teléfono..." */}
              <View style={styles.chatModalSearchBox}>
                <SearchIcon size={16} color="#94a3b8" strokeWidth={2} />
                <TextInput
                  style={styles.chatModalSearchInput}
                  value={contactsDirectory.query}
                  onChangeText={contactsDirectory.setQuery}
                  placeholder="Buscar por nombre, indicativo o teléfono..."
                  placeholderTextColor="#94a3b8"
                />
                {Boolean(contactsDirectory.query) && (
                  <TouchableOpacity onPress={() => contactsDirectory.setQuery('')}>
                    <XIcon size={14} color="#94a3b8" />
                  </TouchableOpacity>
                )}
              </View>

              {/* Contenido: Si no hay contactos filtrados -> Empty state exacto a Captura 2; si hay -> lista de oficiales */}
              {filteredOfficers.length === 0 ? (
                <View style={styles.chatModalEmptyBox}>
                  <View style={styles.chatModalEmptyUserIcon}>
                    <UserIcon size={32} color="#94a3b8" strokeWidth={1.8} />
                  </View>
                  <Text style={styles.chatModalEmptyTitle}>Sin contactos registrados</Text>
                  <Text style={styles.chatModalEmptySubtitle}>
                    Agrega a tu primer oficial o contacto para iniciar una conversación encriptada.
                  </Text>
                  <TouchableOpacity
                    style={styles.chatModalEmptyAddBtn}
                    onPress={openContactRegistration}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.chatModalEmptyAddBtnText}>+ Agregar Contacto</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <ScrollView
                  style={styles.chatModalOfficersScroll}
                  contentContainerStyle={{ paddingBottom: 15 }}
                  showsVerticalScrollIndicator={false}
                >
                  {filteredOfficers.map((officer) => (
                    <TouchableOpacity
                      key={officer.id}
                      style={styles.chatOfficerCard}
                      onPress={() => handleStartDirectChat(officer)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.chatOfficerAvatarWrap}>
                        <PeerAvatar uri={peerAvatars[officer.registered_user_id || '']} name={officer.name} style={styles.chatOfficerAvatar}>
                          <Text style={styles.chatOfficerAvatarText}>
                            {officer.callsign.slice(0, 2).toUpperCase()}
                          </Text>
                        </PeerAvatar>
                        {isPeerOnline(officer.registered_user_id || undefined) && (
                          <View style={styles.chatOfficerOnlineDot} />
                        )}
                      </View>

                      <View style={styles.chatOfficerInfo}>
                        <View style={styles.chatOfficerNameRow}>
                          <Text style={styles.chatOfficerName} numberOfLines={1}>
                            {officer.name}
                          </Text>
                          <View style={styles.chatOfficerCallsignPill}>
                            <Text style={styles.chatOfficerCallsignText}>
                              {officer.callsign}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.chatOfficerUnit} numberOfLines={1}>
                          {officer.unit}
                          {officer.phone_number ? ` • Tel: ${officer.phone_number}` : ''}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                  {contactsDirectory.hasMore && <TouchableOpacity onPress={() => contactsDirectory.loadMore()} disabled={contactsDirectory.loading}>
                    <Text style={{ padding: 16, color: '#6b1d2f' }}>Cargar más contactos</Text>
                  </TouchableOpacity>}
                </ScrollView>
              )}
            </View>
          </View>
      </Modal>

      {/* 8. MODAL: CREAR GRUPO DE CONVERSACIÓN */}
      <Modal
        visible={isCreateGroupChatModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => {
          setIsCreateGroupChatModalOpen(false);
          setCreateGroupError(null);
        }}
      >
        <View style={styles.chatModalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => {
              setIsCreateGroupChatModalOpen(false);
              setCreateGroupError(null);
            }}
          />
          <View style={styles.chatModalCard}>
              <View style={styles.chatModalHeader}>
                <View style={styles.chatModalHeaderLeft}>
                  <View style={[styles.chatModalIconBox, { backgroundColor: '#8a1a36' }]}>
                    <UsersIcon size={18} color="#ffffff" strokeWidth={2.2} />
                  </View>
                  <View>
                    <Text style={styles.chatModalTitle}>Crear Grupo de Conversación</Text>
                    <Text style={styles.chatModalSubtitle}>
                      Sala encriptada para múltiples oficiales C5i
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.chatModalCloseBtn}
                  onPress={() => {
                    setIsCreateGroupChatModalOpen(false);
                    setCreateGroupError(null);
                  }}
                >
                  <XIcon size={18} color={palette.muted} strokeWidth={2} />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={{ maxHeight: 380 }}
                contentContainerStyle={{ padding: 18, gap: 14 }}
                keyboardShouldPersistTaps="handled"
              >
                {createGroupError && (
                  <View style={styles.recoveryErrorBanner}>
                    <AlertTriangleIcon size={15} color={palette.danger} strokeWidth={1.8} />
                    <Text style={styles.recoveryErrorText}>{createGroupError}</Text>
                  </View>
                )}

                <View style={styles.recoveryInputGroup}>
                  <Text style={styles.recoveryInputLabel}>Nombre del Grupo Táctico</Text>
                  <View style={styles.recoveryInputBox}>
                    <TextInput
                      style={styles.recoveryInput}
                      value={newGroupName}
                      onChangeText={setNewGroupName}
                      placeholder="Ej. OPERATIVO NOCTURNO C5I"
                      placeholderTextColor="#94a3b8"
                      autoCapitalize="characters"
                    />
                  </View>
                </View>

                <View style={styles.recoveryInputGroup}>
                  <Text style={styles.recoveryInputLabel}>
                    Seleccionar Miembros ({selectedGroupMembers.length} seleccionados)
                  </Text>
                  <Text style={styles.canalesPinSub}>
                    Marca los oficiales que participarán en el grupo cifrado
                  </Text>

                  <TextInput value={contactsDirectory.query} onChangeText={contactsDirectory.setQuery}
                    placeholder="Buscar miembros por nombre o teléfono..." style={styles.recoveryInput} />
                  <View style={{ gap: 8, marginTop: 8 }}>
                    {officersList.filter(off => off.registered_user_id).map((off) => {
                      const isChecked = selectedGroupMembers.includes(off.registered_user_id!);
                      return (
                        <TouchableOpacity
                          key={off.id}
                          style={[
                            styles.chatGroupMemberItem,
                            isChecked && styles.chatGroupMemberItemChecked,
                          ]}
                          onPress={() => toggleGroupMemberSelection(off.registered_user_id!)}
                          activeOpacity={0.7}
                        >
                          <View
                            style={[
                              styles.chatGroupCheckbox,
                              isChecked && styles.chatGroupCheckboxChecked,
                            ]}
                          >
                            {isChecked && <CheckCircleIcon size={14} color="#ffffff" strokeWidth={2.5} />}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.chatGroupMemberName}>{off.name}</Text>
                            <Text style={styles.chatGroupMemberMeta}>
                              [{off.callsign}] • {off.unit}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  {contactsDirectory.hasMore && <TouchableOpacity onPress={() => contactsDirectory.loadMore()} disabled={contactsDirectory.loading}>
                    <Text style={{ padding: 16, color: '#6b1d2f' }}>Cargar más contactos</Text>
                  </TouchableOpacity>}
                </View>
              </ScrollView>

              <View style={styles.chatModalFormFooter}>
                <TouchableOpacity
                  style={styles.chatModalCancelBtn}
                  onPress={() => {
                    setIsCreateGroupChatModalOpen(false);
                    setCreateGroupError(null);
                  }}
                >
                  <Text style={styles.chatModalCancelBtnText}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.chatModalSubmitFormBtn}
                  onPress={handleCreateGroupChatSubmit}
                  activeOpacity={0.85}
                >
                  <Text style={styles.chatModalSubmitFormBtnText}>Crear Grupo Cifrado</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
      </Modal>

      {feedback}

      {/* 9. MODAL: CÁMARA TÁCTICA EN VIVO C5I (CAPTURA REAL SIN SIMULACIÓN) */}
      <Modal
        visible={isLiveCameraModalOpen}
        animationType="slide"
        transparent
        onRequestClose={handleCloseLiveCamera}
      >
        <View style={styles.liveCamModalBackdrop}>
          <View style={styles.liveCamCard}>
            {/* Header */}
            <View style={styles.liveCamHeader}>
              <View style={styles.liveCamHeaderLeft}>
                <View style={styles.liveCamIconBox}>
                  <CameraIcon size={18} color="#ffffff" strokeWidth={2.2} />
                </View>
                <View>
                  <Text style={styles.liveCamTitle}>Cámara Táctica C5i</Text>
                  <Text style={styles.liveCamSubtitle}>
                    Captura en tiempo real para evidencia táctica
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.liveCamCloseBtn}
                onPress={handleCloseLiveCamera}
                activeOpacity={0.7}
              >
                <XIcon size={18} color="#94a3b8" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            {/* Viewfinder con Video Real */}
            <View style={styles.liveCamViewfinder}>
              {Platform.OS === 'web' && (
                <video
                  ref={liveCameraVideoRef}
                  autoPlay
                  playsInline
                  muted
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    backgroundColor: '#000000',
                  }}
                />
              )}
              {/* Retícula táctica de captura */}
              <View style={[styles.canalesScannerCorner, styles.cornerTL]} />
              <View style={[styles.canalesScannerCorner, styles.cornerTR]} />
              <View style={[styles.canalesScannerCorner, styles.cornerBL]} />
              <View style={[styles.canalesScannerCorner, styles.cornerBR]} />

              <View style={styles.liveCamBadge}>
                <View style={styles.liveCamDot} />
                <Text style={styles.liveCamBadgeText}>EN VIVO • HD</Text>
              </View>
            </View>

            {/* Controles de Disparo */}
            <View style={styles.liveCamControlsRow}>
              <TouchableOpacity
                style={styles.liveCamCancelBtn}
                onPress={handleCloseLiveCamera}
                activeOpacity={0.75}
              >
                <Text style={styles.liveCamCancelBtnText}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.liveCamCaptureBtn}
                accessibilityRole="button"
                accessibilityLabel="Capturar foto"
                onPress={handleCaptureLivePhoto}
                activeOpacity={0.85}
              >
                <View style={styles.liveCamCaptureInnerCircle} />
              </TouchableOpacity>

              <View style={{ width: 60 }} />
            </View>
          </View>
        </View>
      </Modal>
      <ChatThreadMenu conversation={threadMenu?(conversations.find(item=>item.id===threadMenu.id)||null):null}
        confirmDelete={confirmChatDelete}
        scope={JSON.stringify([serverUrl,currentUser?.id,currentUser?.authToken])} onClose={()=>setThreadMenu(null)}
        onAction={async(conversation,action,muted)=>{await changeChatThread(conversation,action,muted);setThreadMenu(null);}}/>
      <ForwardMessageDialog visible={!!actions.forwarding} busy={actions.busy} conversations={conversations} contacts={officersList} userId={currentUser?.id||''}
        close={actions.closeForward} choose={actions.chooseForward} search={contactsDirectory.setQuery} more={contactsDirectory.loadMore} hasMore={contactsDirectory.hasMore}/>
      <MessageMenu message={actions.menuMessage} point={actions.menuPoint} close={actions.closeMenu} choose={actions.choose}/>
    </SafeAreaView>
  );
}

// El proveedor permite que Android/iOS respeten la barra de estado y la navegación inferior.
export default function NativeApp() {
  return (
    <AppThemeProvider><SafeAreaProvider style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <NativeAppScreen />
    </SafeAreaProvider></AppThemeProvider>
  );
}

const baseStyles = StyleSheet.create({
  cleanContainer: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  cleanMainContent: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  cleanNavBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  cleanNavItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cleanNavLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748b',
    marginTop: 3,
  },
  cleanNavLabelActive: {
    color: '#8a1a36',
    fontWeight: '800',
  },
  cleanScrollSection: {
    flex: 1,
    padding: 16,
  },
  cleanSectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  cleanSectionSub: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 16,
  },
  cleanCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 12,
    shadowColor: '#64748b',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  cleanCardSelected: {
    borderColor: '#8a1a36',
    borderWidth: 1.5,
    backgroundColor: '#fff1f2',
  },
  cleanCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  cleanCardTitleSelected: {
    color: '#8a1a36',
  },
  cleanCardMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
  },
  cleanCardBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
    alignSelf: 'flex-start',
    marginTop: 8,
  },
  cleanCardBadgeActive: {
    color: '#ffffff',
    backgroundColor: '#8a1a36',
  },
  cleanOnlineIndicator: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#10b981',
    alignSelf: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: '#070b13',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0c1220',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  headerLeft: {
    flex: 1,
  },
  headerTitle: {
    color: '#38bdf8',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1,
  },
  headerSubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '700',
  },
  mainContent: {
    flex: 1,
  },
  pttContainer: {
    flex: 1,
    padding: 16,
    justifyContent: 'space-between',
  },
  radioDisplay: {
    backgroundColor: '#0c1322',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  displayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  freqLabel: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
  },
  metricItem: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
  },
  txAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#991b1b',
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 10,
  },
  txLiveDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#f87171',
    marginRight: 8,
  },
  txText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 0.5,
  },
  standbyAlert: {
    alignItems: 'center',
    backgroundColor: '#111827',
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 10,
  },
  standbyText: {
    color: '#10b981',
    fontWeight: '700',
    fontSize: 11,
    letterSpacing: 0.5,
  },
  pttButtonWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
  },
  pttButton: {
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 12,
    borderWidth: 4,
    borderColor: '#334155',
  },
  pttButtonActive: {
    backgroundColor: '#ef4444',
    borderColor: '#fca5a5',
    transform: [{ scale: 0.96 }],
  },
  pttInnerCircle: {
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#475569',
  },
  pttInnerCircleActive: {
    backgroundColor: '#b91c1c',
    borderColor: '#fecaca',
  },
  pttMicIcon: {
    fontSize: 34,
    marginBottom: 4,
  },
  pttMainText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  pttSubText: {
    color: '#94a3b8',
    fontSize: 10,
    marginTop: 3,
  },
  quickActions: {
    gap: 8,
  },
  quickRogerBtn: {
    backgroundColor: '#1e293b',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  quickRogerText: {
    color: '#38bdf8',
    fontWeight: '700',
    fontSize: 12,
  },
  scrollSection: {
    flex: 1,
    padding: 16,
  },
  sectionTitle: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  sectionSubtitle: {
    color: '#64748b',
    fontSize: 12,
    marginBottom: 16,
  },
  messagesContainer: {
    flex: 1,
    padding: 16,
  },
  transmissionsList: {
    flex: 1,
  },
  transmissionItem: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#38bdf8',
  },
  transHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  transBadge: {
    color: '#38bdf8',
    fontWeight: '700',
    fontSize: 12,
  },
  transTime: {
    color: '#64748b',
    fontSize: 11,
  },
  transChannel: {
    color: '#94a3b8',
    fontSize: 11,
    marginBottom: 4,
  },
  transVoice: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '600',
  },
  transText: {
    color: '#f8fafc',
    fontSize: 13,
  },
  messageInputRow: {
    flexDirection: 'row',
    marginTop: 10,
    gap: 8,
  },
  msgInput: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#f8fafc',
    fontSize: 13,
  },
  sendMsgBtn: {
    backgroundColor: '#0284c7',
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 10,
  },
  sendMsgText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 12,
  },
  settingsCard: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 16,
  },
  settingsHeader: {
    color: '#38bdf8',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  settingsSub: {
    color: '#94a3b8',
    fontSize: 11,
    marginBottom: 12,
  },
  serverInput: {
    backgroundColor: '#070b13',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#f8fafc',
    fontSize: 13,
    marginBottom: 10,
  },
  testBtn: {
    backgroundColor: '#0369a1',
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 4,
  },
  testBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  settingRow: {
    color: '#e2e8f0',
    fontSize: 13,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  logoutBtn: {
    backgroundColor: '#ef4444',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 16,
  },
  logoutBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },
  navBar: {
    flexDirection: 'row',
    backgroundColor: '#0c1220',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingVertical: 8,
    paddingBottom: Platform.OS === 'ios' ? 22 : 8,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
  },
  navItemActive: {
    opacity: 1,
  },
  navIcon: {
    fontSize: 18,
    marginBottom: 2,
  },
  navLabel: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  navLabelActive: {
    color: '#38bdf8',
  },
  loginContainer: {
    flex: 1,
    backgroundColor: '#f1f5f9',
  },
  loginScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
  },
  loginCard: {
    backgroundColor: '#ffffff',
    borderRadius: 28,
    paddingHorizontal: 24,
    paddingVertical: 28,
    width: '100%',
    maxWidth: 380,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  loginLogo: {
    width: 130,
    height: 100,
    alignSelf: 'center',
    marginBottom: 6,
  },
  loginTitle: {
    color: '#0f172a',
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  loginSubtitle: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  inlineWarningBox: {
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  inlineWarningIcon: {
    fontSize: 14,
    marginRight: 8,
  },
  inlineWarningText: {
    color: '#be123c',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
    lineHeight: 16,
  },
  successBanner: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  successIcon: {
    fontSize: 14,
    color: '#059669',
    fontWeight: '900',
    marginRight: 8,
  },
  successText: {
    color: '#065f46',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
    lineHeight: 16,
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  inputLabel: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
  },
  inputErrorLabel: {
    color: '#e11d48',
    fontSize: 11,
    fontWeight: '600',
  },
  inputBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 48,
  },
  inputBoxError: {
    borderColor: '#f43f5e',
    backgroundColor: '#fff1f2',
  },
  bannerIconBox: {
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputLeadingIconBox: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  inputInner: {
    flex: 1,
    color: '#0f172a',
    fontSize: 14,
    height: '100%',
  },
  eyeBtn: {
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginBtn: {
    backgroundColor: '#691c32',
    borderRadius: 14,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: '#691c32',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  loginBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  footerSeparator: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginVertical: 18,
  },
  footerActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerActionIcon: {
    fontSize: 13,
  },
  footerActionText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
  },
  registerActionIcon: {
    fontSize: 13,
    color: '#691c32',
  },
  registerActionText: {
    color: '#691c32',
    fontSize: 12,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 22,
    width: '100%',
    maxWidth: 360,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalCloseIcon: {
    fontSize: 16,
    color: '#64748b',
    fontWeight: '700',
  },
  modalSub: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 16,
    lineHeight: 16,
  },
  modalInputGroup: {
    marginBottom: 12,
  },
  modalInputLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 4,
  },
  modalInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0f172a',
  },
  modalButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  modalCancelText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600',
  },
  modalSubmitBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#691c32',
    alignItems: 'center',
  },
  modalSubmitText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  // Estilos dedicados para Recuperar Contraseña (Image 1 / ForgotPasswordModal)
  recoveryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingVertical: 24,
    width: '100%',
    maxWidth: 360,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 25,
    elevation: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  recoveryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  recoveryHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  recoveryKeyBadge: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(105, 28, 50, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(105, 28, 50, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recoveryTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.2,
  },
  recoveryErrorBanner: {
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  recoveryErrorText: {
    color: '#be123c',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  recoveryInputGroup: {
    marginBottom: 14,
  },
  recoveryInputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  recoveryInputBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 46,
  },
  recoveryInputBoxActive: {
    borderColor: '#8a1a36',
  },
  recoveryInputIconBox: {
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recoveryInput: {
    flex: 1,
    fontSize: 14,
    color: '#0f172a',
    height: '100%',
  },
  recoveryButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  recoveryCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recoveryCancelText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700',
  },
  recoverySubmitBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#691c32',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#691c32',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  recoverySubmitBtnDisabled: {
    backgroundColor: '#cca4af',
    shadowOpacity: 0,
    elevation: 0,
  },
  recoverySubmitText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  recoverySubmitBtnFull: {
    width: '100%',
    height: 44,
    borderRadius: 12,
    backgroundColor: '#691c32',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    shadowColor: '#691c32',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  recoveryStepNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  recoveryBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  recoveryBackText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
  },
  recoveryCodeBadge: {
    color: '#0284c7',
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontWeight: '700',
  },
  recoveryTokenTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    textAlign: 'center',
    marginBottom: 12,
  },
  tokenBoxesRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginVertical: 4,
  },
  tokenBox: {
    width: 44,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tokenBoxFilled: {
    borderColor: '#0284c7',
    backgroundColor: '#f0f9ff',
  },
  tokenBoxActive: {
    borderColor: '#8a1a36',
  },
  tokenDigitText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  hiddenInput: {
    position: 'absolute',
    opacity: 0,
    width: 1,
    height: 1,
  },
  resendRow: {
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  resendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 6,
  },
  resendText: {
    color: '#0284c7',
    fontSize: 12,
    fontWeight: '600',
  },
  resendTextDisabled: {
    color: '#94a3b8',
  },
  checklistContainer: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    marginBottom: 4,
    gap: 6,
  },
  checkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#cbd5e1',
  },
  checkDotValid: {
    backgroundColor: '#059669',
  },
  checkItemText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
  },
  checkItemTextValid: {
    color: '#059669',
    fontWeight: '600',
  },
  successContainer: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  successBadgeLarge: {
    width: 52,
    height: 52,
    borderRadius: 20,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  successTitleText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4,
  },
  successSubText: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 12,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 4,
  },
  colHalf: {
    flex: 1,
  },
  canalesPinSub: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginTop: -8,
    marginBottom: 4,
  },
  canalesScannerCorner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#e11d48',
  },
  cornerTL: {
    top: 14,
    left: 14,
    borderTopWidth: 3,
    borderLeftWidth: 3,
  },
  cornerTR: {
    top: 14,
    right: 14,
    borderTopWidth: 3,
    borderRightWidth: 3,
  },
  cornerBL: {
    bottom: 14,
    left: 14,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
  },
  cornerBR: {
    bottom: 14,
    right: 14,
    borderBottomWidth: 3,
    borderRightWidth: 3,
  },

  // ----------------------------------------------------
  // ESTILOS TÁCTICOS C5i PARA CHAT (WHATSAPP-STYLE)
  // ----------------------------------------------------
  chatTabContainer: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  chatListView: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  chatTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  chatTopHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  chatHeaderIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#fdf2f4',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fce7ea',
  },
  chatTopHeaderTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.5,
  },
  chatTopHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  chatComposeBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
    borderColor: '#e2e8f0',
  },
  chatSearchContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: '#f8fafc',
  },
  chatSearchInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  chatSearchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0f172a',
    paddingVertical: 0,
  },
  chatFilterPillsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  chatFilterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
  },
  chatFilterPillActive: {
    backgroundColor: '#691c32',
  },
  chatFilterPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  chatFilterPillTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  chatEmptyStateBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 60,
  },
  chatEmptyIconBadge: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  chatEmptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 6,
    textAlign: 'center',
  },
  chatEmptySubtitle: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 20,
  },
  chatEmptyStartBtn: {
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#691c32',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  chatEmptyStartBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  chatConversationsScroll: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  chatConvCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  chatConvAvatarWrap: {
    position: 'relative',
    marginRight: 12,
  },
  chatConvAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#691c32',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatConvAvatarText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  chatConvOnlineDot: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#10b981',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  chatConvContent: {
    flex: 1,
  },
  chatConvHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  chatConvName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
    flex: 1,
    marginRight: 8,
  },
  chatConvTime: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '500',
  },
  chatConvMsgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  chatConvCheckWrap: {
    marginRight: 2,
  },
  chatConvLastMsg: {
    fontSize: 13,
    color: '#64748b',
    flex: 1,
  },
  chatConvUnreadBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  chatConvUnreadText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },

  // Vista activa de conversación
  chatActiveView: {
    flex: 1,
    backgroundColor: '#f8fafc',
    position: 'relative',
  },
  chatActiveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    gap: 10,
  },
  chatActiveBackBtn: {
    padding: 4,
    borderRadius: 8,
  },
  chatActiveAvatarBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatActiveAvatarText: {
    color: '#0f172a',
    fontWeight: '700',
    fontSize: 16,
  },
  chatActiveInfo: {
    flex: 1,
  },
  chatActiveTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  chatActiveSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 1,
  },
  chatMessagesScroll: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  chatMessagesScrollContent: {
    padding: 14,
    paddingBottom: 20,
  },
  chatMessagesScrollEmptyCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatActiveEmptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 40,
  },
  chatActiveEmptyIconBox: {
    width: 68,
    height: 68,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  chatActiveEmptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 6,
    textAlign: 'center',
  },
  chatActiveEmptySubtitle: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 290,
  },
  chatSecurityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 12,
    alignSelf: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxWidth: '92%',
  },
  chatSecurityText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
    textAlign: 'center',
  },
  chatBubbleRow: {
    flexDirection: 'row',
    marginBottom: 10,
    width: '100%',
  },
  chatBubbleRowSelf: {
    justifyContent: 'flex-end',
  },
  chatBubbleRowOther: {
    justifyContent: 'flex-start',
  },
  chatBubble: {
    maxWidth: '82%',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 9,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  chatBubbleSelf: {
    backgroundColor: '#691c32',
    borderBottomRightRadius: 4,
  },
  chatBubbleOther: {
    backgroundColor: '#ffffff',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chatBubbleSender: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8a1a36',
    marginBottom: 3,
  },
  chatBubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  chatBubbleTextSelf: {
    color: '#ffffff',
  },
  chatBubbleTextOther: {
    color: '#0f172a',
  },
  chatBubbleMediaImageWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 0,
    maxWidth: 240,
  },
  chatBubbleMediaImage: {
    width: 240,
    height: 160,
    borderRadius: 10,
  },
  chatBubbleMediaCaption: {
    marginTop: 4,
  },
  chatBubbleDocBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  chatBubbleDocText: {
    fontSize: 13,
    fontWeight: '600',
  },
  chatBubbleVoiceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  chatBubbleVoiceText: {
    fontSize: 13,
    fontWeight: '600',
  },
  chatBubbleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 4,
  },
  chatBubbleTime: {
    fontSize: 10,
  },
  chatBubbleTimeSelf: {
    color: '#fecdd3',
  },
  chatBubbleTimeOther: {
    color: '#94a3b8',
  },
  chatBubbleCheckWrap: {
    marginLeft: 2,
  },

  // Menú de Adjuntos Táctico Tipo WhatsApp (Imagen 3)
  chatAttachMenuOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
    paddingHorizontal: 14,
    paddingBottom: 72,
    zIndex: 999,
  },
  chatAttachMenuOverlayIos: {
    paddingBottom: 36,
  },
  liveCamModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  liveCamCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#0f172a',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#334155',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 12,
  },
  liveCamHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  liveCamHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  liveCamIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#8a1a36',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveCamTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#ffffff',
  },
  liveCamSubtitle: {
    fontSize: 11,
    color: '#94a3b8',
  },
  liveCamCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveCamViewfinder: {
    width: '100%',
    height: 340,
    backgroundColor: '#000000',
    position: 'relative',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveCamBadge: {
    position: 'absolute',
    top: 14,
    left: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  liveCamDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
  },
  liveCamBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  liveCamControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 18,
    backgroundColor: '#0f172a',
  },
  liveCamCancelBtn: {
    width: 60,
  },
  liveCamCancelBtnText: {
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '600',
  },
  liveCamCaptureBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 4,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  liveCamCaptureInnerCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#e11d48',
  },
  chatAttachMenuCard: {
    backgroundColor: '#18222d',
    borderRadius: 22,
    paddingVertical: 20,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#334155',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  chatAttachMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  chatAttachMenuItem: {
    alignItems: 'center',
    gap: 8,
  },
  chatAttachIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  chatAttachMenuLabel: {
    fontSize: 12,
    color: '#e2e8f0',
    fontWeight: '600',
  },

  // Barra de Entrada Dinámica (Imagen 1)
  chatInputBarWrapper: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  chatInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chatAttachBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chatAttachBtnActive: {
    backgroundColor: '#fdf2f4',
    borderColor: '#fce7ea',
  },
  chatTextInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 21,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0f172a',
  },
  chatDynamicBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatMicBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#fce7ea',
    shadowColor: '#8a1a36',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  chatSendBtnActive: {
    backgroundColor: '#691c32',
    shadowColor: '#691c32',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },

  // Modales de Chat y Contactos (Captura 2)
  chatModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  chatModalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  chatModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  chatModalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  chatModalIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#fdf2f4',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fce7ea',
  },
  chatModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  chatModalSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 1,
  },
  chatModalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatModalActionsRow: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 8,
  },
  chatModalRegisterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#691c32',
    height: 46,
    borderRadius: 14,
    shadowColor: '#691c32',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  chatModalRegisterBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  chatModalCreateGroupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#fdf2f4',
    borderWidth: 1,
    borderColor: '#fce7ea',
    height: 40,
    borderRadius: 12,
  },
  chatModalCreateGroupBtnText: {
    color: '#8a1a36',
    fontSize: 13,
    fontWeight: '700',
  },
  chatModalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    marginHorizontal: 18,
    marginVertical: 8,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  chatModalSearchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0f172a',
    paddingVertical: 0,
  },
  chatModalEmptyBox: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 24,
  },
  chatModalEmptyUserIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  chatModalEmptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 6,
    textAlign: 'center',
  },
  chatModalEmptySubtitle: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 18,
  },
  chatModalEmptyAddBtn: {
    backgroundColor: '#691c32',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  chatModalEmptyAddBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  chatModalOfficersScroll: {
    maxHeight: 320,
    paddingHorizontal: 18,
  },
  chatOfficerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  chatOfficerAvatarWrap: {
    position: 'relative',
    marginRight: 12,
  },
  chatOfficerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chatOfficerAvatarText: {
    color: '#8a1a36',
    fontWeight: '800',
    fontSize: 13,
  },
  chatOfficerOnlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#10b981',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  chatOfficerInfo: {
    flex: 1,
  },
  chatOfficerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  chatOfficerName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    flex: 1,
    marginRight: 6,
  },
  chatOfficerCallsignPill: {
    backgroundColor: '#fdf2f4',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#fce7ea',
  },
  chatOfficerCallsignText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#8a1a36',
  },
  chatOfficerUnit: {
    fontSize: 12,
    color: '#64748b',
  },
  chatModalFormFooter: {
    flexDirection: 'row',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    gap: 10,
  },
  chatModalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatModalCancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
  },
  chatModalSubmitFormBtn: {
    flex: 1.5,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#691c32',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatModalSubmitFormBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  chatGroupMemberItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  chatGroupMemberItemChecked: {
    backgroundColor: '#fdf2f4',
    borderColor: '#fce7ea',
  },
  chatGroupCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#94a3b8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  chatGroupCheckboxChecked: {
    backgroundColor: '#691c32',
    borderColor: '#691c32',
  },
  chatGroupMemberName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  chatGroupMemberMeta: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
});

