import { parseNewDiet } from '../_shared/diet.js';
import { validateAppState } from '../../../src/data/validation.js';
import { createAppState } from '../../../src/data/state.js';

const url = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const headers = {
  'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control':'no-store'
};
const reply = (data: unknown, status=200) => Response.json(data,{headers,status});
async function rpc(actor:string,cmd:string,args:unknown) {
  const res = await fetch(url+'/rest/v1/rpc/planner_command',{method:'POST',
    headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({actor,cmd,args})});
  if (!res.ok) throw Error('database');
  return res.json();
}
async function bounded(req:Request, limit=3000000) {
  const reader=req.body?.getReader();
  if (!reader) throw Error();
  const buffer=new Uint8Array(limit);
  let length=0;
  while (true) {
    const {value,done}=await reader.read();
    if (done) break;
    if (value.length+length>buffer.length) { await reader.cancel(); throw Error(); }
    buffer.set(value,length); length+=value.length;
  }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,length)));
}
function safe(obj:any, depth=0) {
  if (depth>24) throw Error();
  if (obj && typeof obj==='object') for(const [k,v] of Object.entries(obj)){
    if (['__proto__','prototype','constructor'].includes(k)) throw Error();
    safe(v,depth+1);
  }
}
function verify(data:any, previous:any, actor:string, alias:string) {
  safe(data);
  if (!data || Object.keys(data).some(k=>!['calendar','sourcePlans','imports','shopping','lastImportUndo','responses'].includes(k))) throw Error();
  if(!data.responses || typeof data.responses!=='object' || Array.isArray(data.responses)) throw Error();
  if (!Array.isArray(data.shopping.archives??[]) || (data.shopping.archives?.length??0)>3) throw Error();
  if (Object.keys(data.sourcePlans).length>100 || Object.keys(data.calendar).length>2000) throw Error();
  for (const source of Object.values<any>(data.sourcePlans)) {
    if (source.document.preferences != null) throw Error();
    parseNewDiet(new TextEncoder().encode(JSON.stringify(source.document)));
    for (const day of source.document.days) for (const meal of day.meals) {
      if (meal.instructions!=null && (!Array.isArray(meal.instructions) || meal.instructions.some((x:any)=>typeof x!=='string'))) throw Error();
    }
  }
  validateAppState({...createAppState(),...data});
  for (const archive of data.shopping.archives??[]) {
    if (!Array.isArray(archive?.rows)||!Array.isArray(archive?.manualItems)) throw Error();
  }
  if (data.shopping.baseline!==undefined) {
    if(!Array.isArray(data.shopping.baseline)) throw Error();
    for(const row of data.shopping.baseline) if(!row || typeof row.name!=='string' || typeof row.unit!=='string' ||
      typeof row.key!=='string' || !Number.isFinite(row.quantity) || row.quantity<0) throw Error();
  }
  const old=previous?.responses??{}, next=data.responses??{};
  for (const id of new Set([...Object.keys(old),...Object.keys(next)])) {
    if (next[id] && (typeof next[id]!=='object' || Array.isArray(next[id]))) throw Error();
    for (const uid of new Set([...Object.keys(old[id]??{}),...Object.keys(next[id]??{})])) {
      const row=next[id]?.[uid], prior=old[id]?.[uid];
      if (uid===actor && row && row.alias!==alias) throw Error();
      if (uid!==actor && (row?.note!==prior?.note || row?.status!==prior?.status || row?.alias!==prior?.alias)) throw Error();
      if (Object.hasOwn(next[id]??{},uid) && (!row || typeof row.note!=='string' || row.note.length>256 || typeof row.alias!=='string' || row.alias.length>60 ||
        !['planned','eaten','skipping'].includes(row.status))) throw Error();
    }
  }
}
Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response(null,{headers});
  if(req.method!=='POST') return reply({error:'method'},405);
  if(new URL(req.url).pathname.endsWith('/register')){
    try{
      const {username,password,alias,code}=await bounded(req,2048);
      if(typeof username!=='string'|| !/^[a-z0-9][a-z0-9_-]{2,31}$/.test(username)||
        typeof password!=='string'|| password.length<12 || new TextEncoder().encode(password).length>72 ||
        typeof alias!=='string'|| !alias.trim()||alias.length>60||typeof code!=='string'||!/^[a-f0-9]{48}$/.test(code))
        return reply({error:'registration'},400);
      const admin={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
      const valid=await fetch(url+'/rest/v1/rpc/registration_ticket',{method:'POST',headers:admin,body:JSON.stringify({code})});
      const ticket=await valid.json();
      if(!valid.ok || typeof ticket!=='string')return reply({error:'invite'},403);
      // A non-deliverable identifier is used only as Supabase Auth's internal login ID.
      const created=await fetch(url+'/auth/v1/admin/users',{method:'POST',headers:admin,
        body:JSON.stringify({email:username+'@account.mealplanner.invalid',email_confirm:true,password,
          user_metadata:{planner_ticket:ticket,alias}})});
      if(!created.ok)return reply({error:'registration'},400);
      return reply({ok:true});
    }catch{return reply({error:'registration'},400)}
  }
  const authorization=req.headers.get('authorization')??'';
  if(!authorization.startsWith('Bearer ')) return reply({error:'auth'},401);
  const auth=await fetch(url+'/auth/v1/user',{headers:{authorization,apikey:key}});
  if(!auth.ok) return reply({error:'auth'},401);
  const user=await auth.json();
  if(!user.id || !user.email_confirmed_at || user.is_anonymous) return reply({error:'auth'},403);
  try {
    const {cmd,...args}=await bounded(req);
    if(!['join','memberships','invite','revoke','read','save'].includes(cmd)) return reply({error:'command'},400);
    if(cmd==='save'){
      const current=await rpc(user.id,'read',{household:args.household});
      if(current?.error) return reply(current);
      if(!['owner','member'].includes(current?.role)) return reply({error:'denied'},403);
      if(args.version!==current.version) return reply({error:'conflict'},409);
      const membership=await rpc(user.id,'memberships',{});
      const alias=membership.groups?.find((g:any)=>g.id===args.household)?.alias;
      if(!alias) return reply({error:'denied'},403);
      verify(args.data,current.data,user.id,alias);
    }
    if (cmd==='save' && new TextEncoder().encode(JSON.stringify(args.data)).length>2800000) return reply({error:'size'},413);
    const result=await rpc(user.id,cmd,args);
    return reply(result);
  } catch(e) {
    return e instanceof Error && e.message==='database' ? reply({error:'database'},503) : reply({error:'invalid'},422);
  }
});
