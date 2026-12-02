// El worker comparte este esquema; solo se guardan IDs y una vinculación de sesión.
export const ALERT_DB='walkiet_message_alerts_v1';
export type WebAlertContext={key:'active';scope:string;authScope:string;bindingId:string;server:string;userId:string};
export function alertDatabase():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{
  const request=indexedDB.open(ALERT_DB,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('shown')){const store=db.createObjectStore('shown',{keyPath:'key'});store.createIndex('time','time');}if(!db.objectStoreNames.contains('context'))db.createObjectStore('context',{keyPath:'key'});};
  request.onerror=()=>reject(new Error('No se pudo acceder al almacenamiento de avisos.'));
  request.onblocked=()=>reject(new Error('Cierra otras pestañas de Walkiet y vuelve a intentar.'));
  request.onsuccess=()=>resolve(request.result);
});}
export async function alertContext(next?:WebAlertContext):Promise<WebAlertContext|undefined>{
  const db=await alertDatabase();return new Promise((resolve,reject)=>{
    const transaction=db.transaction('context',next?'readwrite':'readonly'),store=transaction.objectStore('context');let value:WebAlertContext|undefined;
    if(next){store.put(next);value=next;}else store.get('active').onsuccess=event=>{value=(event.target as IDBRequest).result;};
    transaction.oncomplete=()=>{db.close();resolve(value);};transaction.onerror=transaction.onabort=()=>{db.close();reject(new Error('No se pudo actualizar la vinculación de avisos.'));};
  });
}
export async function clearAlertContext(authScope:string){
  const db=await alertDatabase();return new Promise<void>((resolve,reject)=>{
    const transaction=db.transaction('context','readwrite'),store=transaction.objectStore('context');
    store.get('active').onsuccess=event=>{if((event.target as IDBRequest).result?.authScope===authScope)store.delete('active');};
    transaction.oncomplete=()=>{db.close();resolve();};transaction.onerror=transaction.onabort=()=>{db.close();reject(new Error('No se pudo desvincular los avisos.'));};
  });
}
export async function claimAlertMessages<T extends {id:string}>(scope:string,messages:T[]):Promise<T[]>{
  const db=await alertDatabase();return new Promise((resolve,reject)=>{
    const transaction=db.transaction('shown','readwrite'),store=transaction.objectStore('shown'),fresh:T[]=[];const now=Date.now();
    store.index('time').openCursor(IDBKeyRange.upperBound(now-86400000)).onsuccess=event=>{const cursor=(event.target as IDBRequest<IDBCursorWithValue|null>).result;if(cursor){cursor.delete();cursor.continue();}};
    for(const message of [...new Map(messages.map(item=>[item.id,item])).values()]){const key=JSON.stringify([scope,message.id]);store.get(key).onsuccess=event=>{if(!(event.target as IDBRequest).result){store.put({key,time:now});fresh.push(message);}};}
    transaction.oncomplete=()=>{db.close();resolve(fresh);};transaction.onerror=transaction.onabort=()=>{db.close();reject(new Error('No se pudo guardar el control de avisos.'));};
  });
}
