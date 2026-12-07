import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import {channelsDirectory,ChannelsRequestError} from '../src/services/channelsDirectory';
const socketPath=process.env.CONTACTS_TEST_SOCKET;if(!socketPath?.startsWith('/tmp/'))throw Error('Solo contacts_test_admin local.');
const pool=mysql.createPool({socketPath,user:'root',database:'contacts_test_admin'});
try{
 assert.equal((await channelsDirectory(pool,'GET',{}, {},'admin-a')).permissions?.manage_channels,true);
 assert.equal((await channelsDirectory(pool,'GET',{}, {},'admin-b')).permissions?.manage_channels,false);
 for(const action of['create','delete'])await assert.rejects(()=>channelsDirectory(pool,'POST',{action,name:'Falso admin',id:'missing',is_admin:true,role:'admin'}, {},'admin-b'),(e:unknown)=>e instanceof ChannelsRequestError&&e.status===403);
 const result=await channelsDirectory(pool,'POST',{action:'create',name:'Canal Node autorizado',pin:'9222'},{},'admin-a');
 const id=result.channel!.id;assert.ok(id);
 await channelsDirectory(pool,'POST',{action:'join',pin:'9222'},{},'admin-b');
 await channelsDirectory(pool,'POST',{action:'leave',id},{},'admin-b');
 await channelsDirectory(pool,'POST',{action:'delete',id},{},'admin-a');
 await pool.execute("DELETE FROM account_administrators WHERE user_id='admin-a'");
 await assert.rejects(()=>channelsDirectory(pool,'POST',{action:'create',name:'Revocado'}, {},'admin-a'),(e:unknown)=>e instanceof ChannelsRequestError&&e.status===403);
 await pool.execute("INSERT INTO account_administrators(user_id) VALUES('admin-a')");
 console.log('OK Node/MySQL: mismos permisos que PHP, sin confiar en puesto/cliente, creación admin, unión/salida normal y revocación inmediata.');
}finally{await pool.end();}
