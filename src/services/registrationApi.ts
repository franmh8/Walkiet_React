import type {User} from '../types';

export type RegistrationAccess = {account_type?:'user'|'admin';invitation_code?:string};
export type RegistrationData = {name: string; phone_number: string; correo: string; password: string; challenge_id: string; code: string}&RegistrationAccess;
export class RegistrationApiError extends Error {
  constructor(message: string, public status: number, public retryAfter = 0) { super(message); }
}
export function createRegistrationApi(server: string, fetcher: typeof fetch = fetch) {
  const base=server.trim().replace(/\/+$/, '');
  const endpoint=base+(/alwaysdata\.net|\.php(?:$|\/)/i.test(base)?'/registration.php':'/api/registration');
  async function request(action: string, data: object) {
    const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),30000);
    try {
      const res=await fetcher(endpoint,{method:'POST',credentials:'omit',signal:controller.signal,headers:{'Content-Type':'text/plain;charset=UTF-8',Accept:'application/json'},body:JSON.stringify({action,...data})});
      const value=await res.json().catch(()=>null);
      if (!res.ok || value?.success!==true) throw new RegistrationApiError(value?.message || 'No se pudo completar el registro.',res.status,Number(res.headers.get('Retry-After'))||0);
      return value;
    } catch (error) {
      if (error instanceof RegistrationApiError) throw error;
      throw new Error('No se pudo contactar al servicio. Revisa tu conexión e intenta nuevamente.');
    } finally { clearTimeout(timer); }
  }
  return {
    sendCode: async (email: string, phone_number: string, access:RegistrationAccess={}): Promise<{challenge_id: string; resend_after: number}> => {
      const value=await request('request',{email:email.trim().toLowerCase(),phone_number,...access});
      if(access.account_type==='admin'&&value.account_type!=='admin')throw new RegistrationApiError('Actualiza los PHP de registro y la migración 016 antes de registrar administradores.',503);
      if (typeof value.challenge_id!=='string' || !/^[a-f0-9]{64}$/.test(value.challenge_id)) throw new Error('El servidor no confirmó el envío del correo.');
      return {challenge_id:value.challenge_id,resend_after:Number(value.resend_after)||60};
    },
    complete: async (data: RegistrationData): Promise<User> => {
      const value=await request('complete',{...data,correo:data.correo.trim().toLowerCase()});
      if(data.account_type==='admin'&&value.account_type!=='admin')throw new RegistrationApiError('El servidor no confirmó los permisos de administrador. Contacta al responsable del sistema.',503);
      if (!value.user?.id) throw new Error('El servidor no confirmó la creación de tu cuenta.');
      return value.user;
    },
  };
}
