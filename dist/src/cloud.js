import { icon } from './ui/icons.js';
import { shared, reconcile } from './data/sync.js';
import { escape } from './ui/components.js';

const url='https://hxlkvjxmoirvlcokvmys.supabase.co';
const apikey='sb_publishable_UCTWoV3rc5_zfva-cTMwKA_ZZ_Ka6Pa';
const key='mealplanner.session.v1:'+ (typeof location==='undefined'?'':location.pathname);
function load(){
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
let session=load();
const identity=session?.user;
const household=session?.group?.id;
export const cloudName=household && identity ? 'mealplanner:'+identity+':'+household : undefined;
let status=cloudName?'…':'', running=false, again=false, socket, heartbeat, retry, refresh;
let app, conflict=false;
export const viewer=()=>session?.group?.role==='viewer';
export const cloudUser=()=>session?.user;
export const cloudAlias=()=>session?.group?.alias;
const lang=()=>app?.state().settings.uiLanguage==='it';
const tr=(en,it)=>lang()?it:en;

function persist(next){
  session=next;
  if(next) localStorage.setItem(key,JSON.stringify(next)); else localStorage.removeItem(key);
}
async function request(path,body,token){
  const res=await fetch(url+path,{method:'POST',headers:{apikey,'Content-Type':'application/json',
    ...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  const data=res.status===204?{}:await res.json();
  if(!res.ok || data.error) throw Error(data.error_description||data.msg||data.error||'auth');
  return data;
}
function credentials(result){
  return {user:result.user.id,token:result.access_token,refresh:result.refresh_token,expires:Date.now()+result.expires_in*1000};
}
async function access(){
  if(!session) throw Error('auth');
  if(session.expires<Date.now()+90000){
    refresh??=navigator.locks.request(key, async()=>{
      const latest=load();
      if(latest?.user!==session.user) throw Error('auth');
      if(latest.expires>Date.now()+90000){session=latest;return}
      const updated=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:latest.refresh});
      if(load()?.user!==latest.user) throw Error('auth');
      persist({...latest,...credentials(updated)});
      socket?.close();
    }).finally(()=>{refresh=null});
    await refresh;
  }
  return session.token;
}
async function api(cmd,fields={}){
  return request('/functions/v1/planner',{cmd,household,...fields},await access());
}
function syncDescription(language){
  const pair=({
    '✓':['Synced','Sincronizzato'], 'Offline':['Offline','Offline'],
    'Login':['Sign in again','Accedi di nuovo'], '!':['Sync error','Errore di sincronizzazione']
  })[status] || ['Syncing','Sincronizzazione in corso'];
  return pair[language==='it'?1:0];
}
function mark(value){
  status=value;
  const node=document.querySelector('[data-sync]');
  if(node){
    node.dataset.sync=value;
    node.title=node.getAttribute('aria-label')+' · '+syncDescription(document.documentElement.lang);
    node.querySelector('[data-sync-label]').textContent=syncDescription(document.documentElement.lang);
  }
  const note=document.querySelector('[data-sync-note]');
  if(note)note.textContent=syncDescription(document.documentElement.lang);
}
export function syncBadge(language){
  const label=language==='it'?'Famiglia e accesso':'Family & access';
  const detail=cloudName?syncDescription(language):'';
  return `<button type="button" class="household-shortcut" data-action="household" aria-haspopup="dialog"
    aria-label="${label}" aria-describedby="household-sync-label" title="${label}${detail?' · '+detail:''}" data-sync="${escape(status)}">
    ${icon('household')}<span class="visually-hidden" id="household-sync-label" data-sync-label>${detail}</span></button>`;
}
export function queueSync(){
  if(!cloudName||!app||conflict)return;
  mark('↻');
  if(running){again=true;return}
  clearTimeout(retry);
  retry=setTimeout(sync,180);
}
async function sync(){
  if(running||!cloudName||conflict)return;
  if(!navigator.onLine){mark('Offline');return}
  running=true;
  try{
    if(app.busy()){clearTimeout(retry);retry=setTimeout(queueSync,2500);return}
    const initial=app.state();
    const known=initial.syncPoint?.version??0;
    let remote=await api('read',{known});
    if(remote.role!==session.group.role){persist({...session,group:{...session.group,role:remote.role}});location.reload();return}
    if(remote.unchanged)remote={version:known,data:initial.syncPoint?.data};
    const current=app.state();
    if(initial.syncPoint!==current.syncPoint && initial.syncPoint?.version!==current.syncPoint?.version){again=true;return}
    if(app.busy()){setTimeout(queueSync,2500);return}
    const {next,dirty,changed,merged}=reconcile(current,remote);
    if(dirty){
      if(viewer()) throw Error('denied');
      let saved;
      try{saved=await api('save',{version:remote.version,data:merged})}
      catch(e){if(e.message==='conflict'){again=true;return}throw e}
      next.syncPoint={version:saved.version,data:structuredClone(merged)};
    }
    if(changed||dirty){
      if(app.busy()||app.state()!==current){again=true;return}
      await app.apply(next,changed);
    }
    app.problem=null;
    mark('✓');
  }catch(e){
    if(e.message==='conflict')conflict=true;
    if(e.message==='denied'){persist({...session,group:null});location.reload();return}
    mark(e.message==='auth'?'Login':!navigator.onLine?'Offline':'!');
    if(app)app.problem=e.message;
  }finally{
    running=false;
    if(again){again=false;queueSync()}
  }
}
async function connect(){
  if(!cloudName||!navigator.onLine||socket)return;
  try{
    const token=await access();
    if(socket)return;
    const ws=new WebSocket(url.replace('https:','wss:')+'/realtime/v1/websocket?apikey='+apikey+'&vsn=1.0.0');
    socket=ws;
    let ref=0;
    const send=(topic,event,payload)=>ws.send(JSON.stringify({topic,event,payload,ref:String(++ref)}));
    ws.onopen=()=>{
      send('realtime:planner:'+household,'phx_join',{access_token:token,config:{broadcast:{self:false},presence:{key:''},
        postgres_changes:[{event:'UPDATE',schema:'public',table:'planner_versions',filter:'household_id=eq.'+household}]}});
      heartbeat=setInterval(()=>{if(ws.readyState===1) send('phoenix','heartbeat',{})},25000);
      queueSync();
    };
    ws.onmessage=e=>{
      const msg=JSON.parse(e.data);
      if(msg.event==='postgres_changes'||msg.event==='system'&&msg.payload.status==='ok')queueSync();
      if(msg.event==='phx_error'||msg.payload?.status==='error')ws.close();
    };
    ws.onclose=()=>{clearInterval(heartbeat);socket=null;setTimeout(connect,5000)};
  }catch{mark('!')}
}
export function startCloud(callbacks){
  app=callbacks;
  window.addEventListener('storage',e=>{
    if(e.key!==key)return;
    const latest=load();
    if(latest?.user!==identity||latest?.group?.id!==household)location.reload();
    else session=latest;
  });
  if(!cloudName)return;
  queueSync();void connect();
  window.addEventListener('online',()=>{queueSync();void connect()});
  window.addEventListener('offline',()=>mark('Offline'));
  window.addEventListener('focus',queueSync);
  setInterval(()=>{if(!document.hidden){queueSync();void connect()}},90000);
}
export function householdPanel(){
  const dialog=document.createElement('dialog');
  dialog.className='plan-sheet household-panel';
  dialog.innerHTML=`<form method="dialog"><button class="button ghost" style="float:right">× ${tr('Close','Chiudi')}</button></form>
    <h2>${tr('Family & access','Famiglia e accesso')}</h2>
    ${cloudName?`<p class="badge" role="status" data-sync-note>${syncDescription(document.documentElement.lang)}</p>`:''}
    <div id="account"></div><p role="status"></p>`;
  const box=dialog.querySelector('#account'),out=dialog.querySelector('[role=status]:not([data-sync-note])');
  const button=(action,label)=>'<button type="button" class="button secondary" data-do="'+action+'">'+escape(label)+'</button>';
  const fields=`<label>${tr('Invitation code','Codice invito')}<input name="code" autocomplete="off" maxlength="48"></label>
    <label>${tr('Display name','Nome visibile')}<input name="alias" maxlength="60"></label>`;
  const input=name=>box.querySelector('[name="'+name+'"]').value.trim();
  function switchTo(group){
    persist({...session,group});
    history.replaceState(null,'',location.pathname);location.reload();
  }
  async function draw(){
    if(!session){
      box.innerHTML=`<p>${tr('Your local calendar stays on this device. Shared calendars have a separate offline copy.','Il calendario locale resta sul dispositivo. I calendari condivisi hanno una copia offline separata.')}</p>
        <label>${tr('Username','Nome utente')}<input type="text" name="username" autocapitalize="none" spellcheck="false" autocomplete="username"></label>
        <label>Password<input type="password" name="password" autocomplete="current-password"></label>
        ${button('login',tr('Sign in','Accedi'))}
        <details><summary>${tr('First time? Register with an invitation','Prima volta? Registrati con invito')}</summary>
          ${fields}<p>${tr('Username 3–32 letters, digits, _ or -. Use at least 12 password characters. Save your password. Email recovery is unavailable.', 'Nome utente di 3–32 lettere, numeri, _ o -. Usa una password di almeno 12 caratteri e conservala. Recupero via email non disponibile.')}</p>
          ${button('signup',tr('Create account','Crea account'))}</details>`;
      return;
    }
    const group=session.group;
    box.innerHTML=`${group?`<strong>${escape(group.name)} · ${escape(group.alias)} (${escape(group.role)})</strong>
      <p>${tr('Changes to meals and shopping are shared. Your local calendar stays separate.','Pasti e spesa sono condivisi. Il calendario locale resta separato.')}</p>
      ${button('sync',tr('Sync now','Sincronizza'))}${button('local',tr('Local calendar','Calendario locale'))}` : ''}
      ${button('logout',tr('Sign out','Esci'))}
      <div id="groups"></div>
      <details ${group?'':'open'}><summary>${tr('Join a household','Entra in famiglia')}</summary>
        ${fields}${button('join',tr('Join','Entra'))}</details>
      ${group?.role==='owner'?`<h3>${tr('Single-use invitation · 72 hours','Invito monouso · 72 ore')}</h3>
        ${button('member',tr('Invite editor','Invita membro'))}${button('viewer',tr('Invite viewer','Invita lettore'))}
        ${button('revoke',tr('Revoke unused codes','Revoca codici non usati'))}
        <input hidden readonly aria-label="Code" id="invitation">` : ''}
      ${conflict?`<p>${tr('Conflicting changes. Export a backup before loading the household version.','Modifiche in conflitto. Esporta un backup prima di caricare la versione condivisa.')}</p>
        ${button('resolve',tr('Save local backup and load shared','Salva backup locale e carica condiviso'))}` : ''}`;
    if(app.problem)out.textContent=String(app.problem);
    const {groups}=await api('memberships');
    const others=groups.filter(g=>g.id!==household);
    box.querySelector('#groups').innerHTML=others.map((g,i)=>button('group'+i,g.name+' · '+g.alias)).join('');
    for(const [i,g] of others.entries())box.querySelector('[data-do="group'+i+'"]').onclick=()=>switchTo(g);
  }
  dialog.onclick=async e=>{
    const action=e.target.dataset.do;
    if(!action||action.startsWith('group'))return;
    e.target.disabled=true;out.textContent='…';
    try{
      if(action==='local')return switchTo(null);
      if(action==='logout'){
        const token=session.token;
        persist(null);
        void fetch(url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey,Authorization:'Bearer '+token},keepalive:true}).catch(()=>{});
        location.reload();return;
      }
      if(action==='sync'){queueSync();dialog.close();return}
      if(action==='resolve'){
        await app.resolve(await api('read')); conflict=false;app.problem=null;dialog.close();queueSync();return;
      }
      if(action==='login'||action==='signup'){
        const username=input('username').toLowerCase(),password=box.querySelector('[name=password]').value;
        const email=username+'@account.mealplanner.invalid';
        if(action==='signup'){
          await request('/functions/v1/planner/register',{username,password,code:input('code'),alias:input('alias')});
        }
        const result=await request('/auth/v1/token?grant_type=password',{email,password});
        persist(credentials(result));
        const {groups}=await api('memberships');
        if(groups.length===1)return switchTo(groups[0]);
        await draw();out.textContent='';return;
      }
      if(action==='join'){
        const joined=await api('join',{code:input('code'),alias:input('alias')});
        const {groups}=await api('memberships');
        return switchTo(groups.find(g=>g.id===joined.household));
      }
      if(action==='revoke'){
        await api('revoke');box.querySelector('#invitation').hidden=true;
        out.textContent=tr('Unused invitations revoked.','Inviti inutilizzati revocati.');return;
      }
      const {code}=await api('invite',{role:action});
      const field=box.querySelector('#invitation');
      field.hidden=false;field.value=code;field.select();
      out.textContent=tr('Copy and share privately.','Copia e condividi in privato.');
    }catch(error){
      const messages={
        registration:tr('Check your name, username and password. The username may already be taken.','Verifica nome, nome utente e password. Il nome utente potrebbe essere occupato.'),
        invite:tr('Code invalid, expired or already used.','Codice non valido, scaduto o già usato.'),
        auth:tr('Please sign in again.','Accedi di nuovo.')
      };
      out.textContent=messages[error.message]??error.message;
    }finally{e.target.disabled=false}
  };
  document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
  draw().catch(e=>{out.textContent=e.message});
}

export async function accountProfiles(profiles, revision) {
  const write = profiles !== undefined;
  const filter = revision ? '&revision=eq.' + encodeURIComponent(revision) : '';
  const response = await fetch(url+'/rest/v1/planning_profiles?select=profiles,revision'+filter,{
    method: write ? (revision ? 'PATCH' : 'POST') : 'GET',
    headers:{apikey,Authorization:'Bearer '+await access(),'Content-Type':'application/json',Prefer:'return=representation'},
    body:write ? JSON.stringify(revision ? {profiles,revision:crypto.randomUUID()} : {profiles}) : undefined,
    signal:AbortSignal.timeout(15000)
  });
  if (!response.ok) throw Error(response.status===409?'conflict':'connection');
  const [row]=await response.json();
  if (write && !row) throw Error('conflict');
  return row;
}

export const householdName=()=>session?.group?.name;
export async function familyProfiles(method='GET', profile, target, managed=false) {
  if(!cloudName || household!==session?.group?.id || identity!==cloudUser()) throw Error('auth');
  const query=new URLSearchParams({select:'profile_id,user_id,managed,profile,revision',household_id:'eq.'+household});
  if(method==='PATCH'||method==='DELETE'){
    if(!target?.profile_id||!target.revision||(!target.managed&&target.user_id!==identity))throw Error('conflict');
    query.set('profile_id','eq.'+target.profile_id);
    query.set('managed','eq.'+Boolean(target.managed));
    if(!target.managed)query.set('user_id','eq.'+identity);
    query.set('revision','eq.'+target.revision);
  }
  const response=await fetch(url+'/rest/v1/family_profiles?'+query,{
    method,cache:'no-store',signal:AbortSignal.timeout(12000),
    headers:{apikey,Authorization:'Bearer '+await access(),'Content-Type':'application/json',Prefer:'return=representation'},
    body:method==='POST'?JSON.stringify({household_id:household,profile,managed}):
      method==='PATCH'?JSON.stringify({profile,revision:crypto.randomUUID()}):undefined
  });
  if(!response.ok) throw Error(response.status===409?'conflict':'connection');
  const rows=await response.json();
  if(method!=='GET'&&!rows.length)throw Error('conflict');
  return rows;
}
