import express from 'express';
import request from 'supertest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { parseEnv } from '../../src/config/env';
const {scopedRpc,getUser}=vi.hoisted(()=>({scopedRpc:vi.fn(),getUser:vi.fn()}));
vi.mock('../../src/config/supabase',async(importOriginal)=>{
 const actual=await importOriginal<typeof import('../../src/config/supabase')>();
 return {...actual,createRequestScopedSupabaseClient:()=>({rpc:scopedRpc})};
});
import { createPortalSessionRouter } from '../../src/routes/portal-session.routes';
import { createPortalDataRouter } from '../../src/routes/portal-data.routes';

const gateway='gateway-test-key-32-characters-only';
const config=parseEnv({NODE_ENV:'test',SUPABASE_URL:'https://pavan.example.test',SUPABASE_PUBLISHABLE_KEY:'pk-test',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test'});
const id='test-user',email='test@example.test';
const credentials={access_token:'access',refresh_token:'refresh',expires_at:Math.floor(Date.now()/1000)+3600};
const current={...credentials,client_session_id:'session-id'};
const profile={id,email,name:'Test',active:true};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const portalApp=()=>{const a=express();a.use(express.json());a.use('/session',createPortalSessionRouter(config));a.use('/data',createPortalDataRouter(config,{auth:{getUser}} as unknown as SupabaseClient));return a;};
const post=(payload:object,session:object|null=null)=>request(portalApp()).post('/session').set('x-mp-gateway-key',gateway).send({payload,session});
const data=()=>request(portalApp()).post('/data?path='+encodeURIComponent('/rest/v1/rpc/photo_verify_portal_v3')).set('x-mp-gateway-key',gateway).set('x-mp-portal','admin').set('Authorization','Bearer access').send({p_portal:'admin'});
const original=process.env.PORTAL_GATEWAY_KEY;
let role='admin',mode='ok';
let fetchMock:ReturnType<typeof vi.fn>;
beforeEach(()=>{
 process.env.PORTAL_GATEWAY_KEY=gateway;role='admin';mode='ok';
 getUser.mockReset().mockResolvedValue({data:{user:{id}},error:null});
 scopedRpc.mockReset().mockResolvedValue({data:{role:'admin',profile},error:null,status:200});
 fetchMock=vi.fn(async(input:string)=>{
  const url=new URL(input);
  if(url.pathname.endsWith('/photo_ambassadors'))return json([{user_id:id,active:true,profile:{email,active:true}}]);
  if(url.pathname.endsWith('/token')){
   if(mode==='auth-offline')return json({},503);
   if(mode==='wrong-password')return json({msg:'Invalid login credentials'},400);
   return json(credentials);
  }
  if(url.pathname.endsWith('/photo_verify_portal_v3')){
   if(mode==='role-offline')return json({},503);
   if(mode==='role-rate')return json({},429);
   if(mode==='role-throw')throw Error('Connection reset');
   if(mode==='denied')return json({message:'Portal access denied'},403);
   return json({role,profile});
  }
  throw Error('Unexpected upstream request '+url.pathname);
 });
 vi.stubGlobal('fetch',fetchMock);
});
afterEach(()=>{vi.unstubAllGlobals();if(original===undefined)delete process.env.PORTAL_GATEWAY_KEY;else process.env.PORTAL_GATEWAY_KEY=original;});
describe('Portal login and recovery on unreliable networks',()=>{
 it('admin and manufacturer login use password and one role check, returning verified identity',async()=>{
  for(const portal of ['admin','manufacturer']){
   role=portal;fetchMock.mockClear();
   const r=await post({action:'login',portal,identifier:email,password:'valid-test-password'});
   expect(r.status).toBe(200);expect(r.body.body.verification).toEqual({role,profile});
   expect(fetchMock.mock.calls).toHaveLength(2);
  }
 });
 it('ambassador lookup uses the joined profile then password and one role check',async()=>{
  role='ambassador';const r=await post({action:'login',portal:role,identifier:'ambassador.test',password:'valid-test-password'});
  expect(r.status).toBe(200);expect(fetchMock.mock.calls).toHaveLength(3);
  expect(String(fetchMock.mock.calls[0]![0])).toContain('photo_ambassadors_user_id_fkey');
 });
 it('temporary login and role errors never request deletion of an existing cookie',async()=>{
  for(const m of ['auth-offline','role-offline','role-rate','role-throw','wrong-password','denied']){
   mode=m;const r=await post({action:'login',portal:'admin',identifier:email,password:'valid-test-password'},current);
   expect(r.status).toBe(m==='wrong-password'?401:m==='denied'?403:503);
   expect(r.body).not.toHaveProperty('session');
  }
 });
 it('temporary role verification error after refresh retains rotated credential, without verified identity',async()=>{
  mode='role-rate';const r=await post({action:'restore',portal:'admin'},{...current,expires_at:1});
  expect(r.status).toBe(503);expect(r.body.session).toEqual({...credentials,client_session_id:'session-id'});
  expect(r.body.body).not.toHaveProperty('verification');expect(r.body.body).not.toHaveProperty('access_token');
 });
 it('genuine rejected role on restore clears only requested session',async()=>{
  mode='denied';const r=await post({action:'restore',portal:'admin'},current);
  expect(r.status).toBe(403);expect(r.body.session).toBeNull();
 });
 it('data authentication timeout becomes 503, not a session rejection',async()=>{
  getUser.mockResolvedValue({data:{user:null},error:{status:0,message:'fetch failed'}});
  expect((await data()).status).toBe(503);
 });
 it('data role read failure and rate limit become 503, not access denial',async()=>{
  for(const status of [0,429,500]){
   scopedRpc.mockResolvedValue({data:null,error:{code:'',message:'temporarily unavailable'},status});
   expect((await data()).status).toBe(503);
  }
 });
 it('data rejects a genuinely invalid token and explicit role denial',async()=>{
  getUser.mockResolvedValueOnce({data:{user:null},error:{status:401,message:'bad token'}});
  expect((await data()).status).toBe(401);
  scopedRpc.mockResolvedValueOnce({data:null,error:{code:'42501'},status:403});
  expect((await data()).status).toBe(403);
 });
 it('verification RPC responds with the already-verified data instead of doing a third upstream call',async()=>{
  const r=await data();expect(r.status).toBe(200);expect(r.body).toEqual({role:'admin',profile});
  expect(getUser).toHaveBeenCalledTimes(1);expect(scopedRpc).toHaveBeenCalledTimes(1);expect(fetchMock).not.toHaveBeenCalled();
 });
});
