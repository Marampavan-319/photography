import {Router,type Request as ExpressRequest,type Response as ExpressResponse} from 'express';
import {timingSafeEqual,createHash} from 'node:crypto';
import {rateLimit} from 'express-rate-limit';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {EnvConfig} from '../config/env';
import {createRequestScopedSupabaseClient} from '../config/supabase';
import {asyncHandler} from '../utils/asyncHandler';
import * as ambassadors from '../services/pavan-staff/ambassadors';
import * as customers from '../services/pavan-staff/customers';
import * as accountStatus from '../services/pavan-staff/account-status';
import * as manufacturers from '../services/pavan-staff/manufacturers';
type PortalRequest=Omit<Request,"json"> & {json():Promise<any>};
const handlers:Record<string,Partial<Record<string,(request:PortalRequest)=>Promise<Response>>>>={ambassadors:{GET:ambassadors.GET,POST:ambassadors.POST,PATCH:ambassadors.PATCH},customers:{GET:customers.GET},'account-status':{PATCH:accountStatus.PATCH},manufacturers:{GET:manufacturers.GET,POST:manufacturers.POST}};
function gateway(req:ExpressRequest){const a=process.env.PORTAL_GATEWAY_KEY,b=req.get('x-mp-gateway-key');if(!a||a.length<32||!b)return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export function createPavanStaffRouter(config:EnvConfig,supabaseClient:SupabaseClient|null){const router=Router();
router.use((req,res,next)=>{if(!gateway(req)){res.status(403).json({error:"Gateway access required."});return;}next();});
router.use(rateLimit({windowMs:60000,limit:120,standardHeaders:"draft-7",legacyHeaders:false,keyGenerator:req=>createHash("sha256").update(req.get("authorization")||"anonymous-staff").digest("hex")}));
router.all('/:resource',asyncHandler(async(req:ExpressRequest,res:ExpressResponse)=>{
 if(!gateway(req)){res.status(403).json({error:'Gateway access required.'});return;}
 const resource=String(req.params.resource);const fn=Object.hasOwn(handlers,resource)?handlers[resource]?.[req.method]:undefined;if(!fn){res.status(404).json({error:'Staff API not found.'});return;}
 const token=req.get('authorization');const bearer=token?.match(/^Bearer (.+)$/)?.[1];if(!bearer){res.status(401).json({error:'Sign in required.'});return;}
 if(!supabaseClient){res.status(503).json({error:'Authentication unavailable.'});return;}
 const user=await supabaseClient.auth.getUser(bearer);if(user.error||!user.data.user){res.status(401).json({error:'Invalid session.'});return;}
 const scoped=createRequestScopedSupabaseClient(config,bearer);const checked=await scoped?.rpc('photo_verify_portal_v3',{p_portal:'admin'});
 if(checked?.error||checked?.data?.role!=='admin'||!checked.data.profile?.active||checked.data.profile.id!==user.data.user.id){res.status(403).json({error:'Active Admin access required.'});return;}
 const request=new Request('http://localhost/internal-staff/'+resource,{method:req.method,headers:{Authorization:token,'Content-Type':'application/json'},body:req.method==='GET'?undefined:JSON.stringify(req.body)}) as PortalRequest;
 const result=await fn(request);res.status(result.status).set('Cache-Control','private, no-store').set('Content-Type','application/json').send(Buffer.from(await result.arrayBuffer()));
}));return router;}