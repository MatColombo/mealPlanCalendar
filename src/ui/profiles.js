import { cloudUser, accountProfiles, cloudName, cloudAlias, householdName, familyProfiles } from '../cloud.js';
import { escape } from './components.js';
import { cookingAmounts } from '../data/portions.js';

const groups = [
  ['Food & safety','Alimentazione e sicurezza',[
    ['diet','Eating style','Alimentazione'],
    ['allergies','Allergies and cross-contact precautions','Allergie e precauzioni per contaminazioni'],
    ['intolerances','Intolerances','Intolleranze'],
    ['exclude','Other foods to exclude','Altri alimenti da escludere']]],
  ['Nutrition preferences','Preferenze nutrizionali',[
    ['maxKcal','Maximum kcal per day','Kcal massime al giorno'],
    ['macroRequests','Macronutrient requests per day or meal','Richieste di macronutrienti per giorno o pasto']]],
  ['Taste & variety','Gusti e varietà',[
    ['likes','Favourite dishes and ingredients','Piatti e ingredienti preferiti'],
    ['dislikes','Dislikes and textures to avoid','Gusti e consistenze da evitare'],
    ['cuisines','Cuisines and flavours','Cucine e sapori'],
    ['variety','Repetition and variety','Ripetizioni e varietà']]],
  ['Weekly routine','Routine settimanale',[
    ['meals','Usual meals and snacks','Pasti e spuntini abituali'],
    ['shared','Shared meals and days at home','Pasti condivisi e giorni a casa'],
    ['work','Workdays, packed lunches and canteen','Lavoro, pranzi al sacco e mensa'],
    ['away','Meals away from home','Pasti fuori casa']]],
  ['In the kitchen','In cucina',[
    ['prep','Cooking time and skills','Tempo e abilità in cucina'],
    ['equipment','Kitchen equipment','Attrezzatura'],
    ['budget','Budget and shopping preferences','Budget e preferenze di spesa'],
    ['staples','Pantry staples and seasonal produce','Dispensa e prodotti di stagione'],
    ['leftovers','Batch cooking and leftovers','Preparazioni in anticipo e avanzi'],
    ['notes','Other needs','Altre esigenze']]]
];
const fields=groups.flatMap(g=>g[2]);
const key=()=> 'mealplanner.profiles.v1:'+(cloudUser()||'device');
function readBook(){
  try {return JSON.parse(localStorage.getItem(key())) || {profiles:[]};}
  catch {return {profiles:[]};}
}
export const profiles=()=>readBook().profiles;
export function sheet(model,en,it){
  const t=(a,b)=>model.state.settings.uiLanguage==='it'?b:a;
  const dialog=document.createElement('dialog');
  dialog.className='plan-sheet';
  dialog.setAttribute('aria-label',t(en,it));
  dialog.innerHTML=`<button type="button" class="button ghost sheet-close">${t('Close','Chiudi')} ×</button>
    <h2>${t(en,it)}</h2><div class="sheet-content"></div><p role="status"></p>`;
  document.body.append(dialog);
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove());
  dialog.showModal();
  return {dialog,t,body:dialog.querySelector('.sheet-content'),status:dialog.querySelector('[role=status]')};
}
function personFields(t,p){
  return `<div class="person-row"><label>${t('Name or alias','Nome o alias')}<input name="alias" maxlength="60" required pattern=".*\\S.*" value="${escape(p.alias)}"></label>
    <label>${t('Portion ×','Porzione ×')}<input type="number" name="factor" required min="0.001" max="20" step="any" value="${escape(p.factor??1)}"></label></div>`;
}
export function profileReport(people,t){
  return people.map(p=>[
    '## '+p.alias+' × '+p.factor,
    ...groups.flatMap(([en,it,items])=>{
      const lines=items.filter(([key])=>p[key]).map(([key,a,b])=>'- '+t(a,b)+' — '+p[key]);
      return lines.length?['### '+t(en,it),...lines]:[];
    })
  ].join('\n')).join('\n\n');
}
// Never pass membership IDs or unrecognised database fields into a prompt.
export function cleanProfile(profile){
  const person={alias:profile.alias,factor:profile.factor};
  for(const [name] of fields){
    if(name==='maxKcal'){
      if(Number.isSafeInteger(profile.maxKcal)&&profile.maxKcal>0)person.maxKcal=profile.maxKcal;
    }else if(typeof profile[name]==='string')person[name]=profile[name].slice(0,360);
  }
  return person;
}
export async function familyRows(){
  if(!cloudName)return [];
  const rows=await familyProfiles();
  return rows.map(row=>({...row,profile:cleanProfile(row.profile)}))
    .sort((a,b)=>a.profile.alias.localeCompare(b.profile.alias));
}
export function editProfiles(model,changed=()=>{}){
  const {dialog,t,body,status}=sheet(model,'Profiles & preferences','Profili e preferenze');
  const account=cloudUser(), storageKey=key();
  let book=readBook();
  function save(next){
    if(account!==cloudUser()) throw Error();
    localStorage.setItem(storageKey,JSON.stringify(next));
    book=next;
    changed();
  }
  async function familyList(slot){
    try{
      const rows=await familyRows();
      if(!slot.isConnected)return;
      const mine=rows.find(row=>!row.managed&&row.user_id===account);
      slot.innerHTML=`<h3>${escape(householdName())}</h3>
        <p>${t('Everyone here can use shared profiles in a diet request. Everyone can manage profiles without an account. Only you can edit your personal profile.','Tutti possono usare i profili condivisi per generare il piano. Tutti possono gestire i profili senza account. Solo tu puoi modificare il tuo profilo personale.')}</p>
        ${rows.map(({profile,managed},index)=>`<details><summary>${escape(profile.alias)} × ${escape(profile.factor)}${managed?' · '+t('No account','Senza account'):''}</summary>
          ${managed?`<button class="button secondary" data-managed="${index}">${t('Edit profile','Modifica profilo')}</button>`:''}<pre>${escape(profileReport([profile],t))}</pre></details>`).join('')}
        <button class="button primary" id="my-family">${mine?t('Edit my household profile','Modifica il mio profilo familiare'):t('Create my household profile','Crea il mio profilo familiare')}</button>
        <button class="button secondary" id="add-managed">+ ${t('Add someone without an account','Aggiungi persona senza account')}</button>
        ${book.profiles.length?`<label>${t('Copy a private profile to my own','Copia un profilo privato nel mio')}<select id="copy-private"><option value="">—</option>${book.profiles.map((p,i)=>`<option value="${i}">${escape(p.alias)}</option>`).join('')}</select></label>`:''}`;
      slot.querySelector('#my-family').onclick=()=>editor(-1,mine?.profile||{alias:cloudAlias()},mine);
      slot.querySelector('#add-managed').onclick=()=>editor(-1,{},null,true);
      for(const button of slot.querySelectorAll('[data-managed]')){
        const row=rows[Number(button.dataset.managed)];
        button.onclick=()=>editor(-1,row.profile,row,true);
      }
      const copy=slot.querySelector('#copy-private');
      if(copy)copy.onchange=()=>{if(copy.value!=='')editor(-1,book.profiles[Number(copy.value)],mine);};
    }catch{slot.textContent=t('Household profiles unavailable. Reopen when online.','Profili familiari non disponibili. Riapri quando sei online.');}
  }
  async function publish(person,target,managed){
    const remove=!person;
    if(remove&&!confirm(managed?t('Remove this shared profile?','Rimuovere questo profilo condiviso?')+' '+target.profile.alias:t('Stop sharing your profile with this household?','Smettere di condividere il profilo con questa famiglia?')))return;
    body.inert=true;
    status.textContent='…';
    try{
      await familyProfiles(remove?'DELETE':target?'PATCH':'POST',person,target,managed);
      list();changed();
      status.textContent=remove?t('Sharing stopped.','Condivisione interrotta.'):t('Shared with your household.','Condiviso con la famiglia.');
    }catch(e){
      status.textContent=e.message==='conflict'?t('Name already used or profile changed. Choose another name or reopen to refresh.','Nome già usato o profilo modificato. Cambia nome o riapri per aggiornare.'):t('Could not save online. Try again.','Salvataggio online non riuscito. Riprova.');
    }finally{body.inert=false;}
  }
  function list(){
    body.innerHTML=`${cloudName?`<section class="family-book">…</section><h3>${t('Private profiles','Profili privati')}</h3>`:''}<p>${t('Profiles stay on this device. Choose which ones to include in a request.','I profili restano su questo dispositivo. Scegli quali includere nella richiesta.')}</p>
      ${book.profiles.map((p,i)=>`<button class="profile-line" data-index="${i}"><strong>${escape(p.alias)}</strong> × ${escape(p.factor)} <span>${t('Edit','Modifica')} ›</span></button>`).join('')}
      <button class="button primary" id="new-profile" ${book.profiles.length>=32?'disabled':''}>+ ${t('Add person','Aggiungi persona')}</button>
      ${account?`<hr><p>${t('Optional private account copy. Save again after changes. Loading replaces this device’s profiles.','Copia privata facoltativa sul tuo account. Salva di nuovo dopo le modifiche. Caricare sostituisce i profili locali.')}</p>
      <button class="button secondary" id="push">${t('Save to account','Salva su account')}</button>
      <button class="button secondary" id="pull">${t('Load from account','Carica da account')}</button>`:''}`;
    if(cloudName)familyList(body.querySelector('.family-book'));
    body.querySelectorAll('[data-index]').forEach(b=>b.onclick=()=>editor(Number(b.dataset.index)));
    body.querySelector('#new-profile').onclick=()=>editor(book.profiles.length);
    if(account) for(const id of ['push','pull']) body.querySelector('#'+id).onclick=async()=>{
      const push=id==='push';
      if(!push && book.profiles.length && !confirm(t('Replace local profiles?','Sostituire i profili locali?')))return;
      body.inert=true;
      status.textContent='…';
      try{
        const row=await accountProfiles(push?book.profiles:undefined,push?book.revision:undefined);
        if(!row){status.textContent=t('No account copy yet.','Nessuna copia sul tuo account.');return;}
        save(row);
        list();
        status.textContent=t('Account copy up to date.','Copia su account aggiornata.');
      }catch(e){status.textContent=e.message==='conflict'?t('Account copy changed. Load it before saving.','Copia modificata. Caricala prima di salvare.'):t('Could not sync. Check your connection.','Sincronizzazione non riuscita. Controlla la connessione.');}
      finally{body.inert=false;}
    };
  }
  function editor(i,shared,target,managed=false){
    const p=shared||book.profiles[i]||{};
    status.textContent='';
    body.innerHTML=`<form>${managed?`<h3>${t('Person without an account','Persona senza account')}</h3>
      <p>${t('Everyone in the household can edit or remove this profile. Use a nickname and include only details needed for meal planning.','Tutta la famiglia può modificare o eliminare questo profilo. Usa un soprannome e indica solo ciò che serve per pianificare i pasti.')}</p>
      ${!target&&book.profiles.length?`<label>${t('Start from a private copy','Parti da una copia privata')}<select id="managed-copy"><option value="">—</option>${book.profiles.map((person,index)=>`<option value="${index}">${escape(person.alias)}</option>`).join('')}</select></label>`:''}`:''}${shared?`<p class="family-book"><strong>${escape(householdName())}</strong> · ${t('All fields, including allergies and notes, will be visible to household members and can be sent to an AI by them.','Tutti i campi, incluse allergie e note, saranno visibili alla famiglia e potranno essere inviati a una IA dai membri.')}</p>`:''}${personFields(t,p)}<small>${t('1 = a standard portion, 0.75 = three quarters. All preferences are optional.','1 = porzione standard, 0,75 = tre quarti. Le preferenze sono facoltative.')}</small>
      ${groups.map(([en,it,items],j)=>`<details ${j===0?'open':''}><summary>${t(en,it)}</summary>${items.map(([name,a,b])=>name==='maxKcal'?
        `<small>${t('Optional planning preferences for this person only. Leave blank for no limit.','Preferenze facoltative per questa persona. Lascia vuoto per non impostare limiti.')}</small><label>${t(a,b)}<input name="maxKcal" type="number" min="1" max="1000000" step="1" inputmode="numeric" value="${escape(p.maxKcal)}"></label>`:
        `<label>${t(a,b)}<textarea rows="2" name="${name}" maxlength="360" ${name==='macroRequests'?'placeholder="'+t('For example, more protein at breakfast or a daily balance in grams or %.','Ad esempio, più proteine a colazione o una ripartizione giornaliera in grammi o %.')+'"':''}>${escape(p[name])}</textarea></label>`).join('')}</details>`).join('')}
      <div class="sheet-actions"><button class="button primary">${shared?t('Share with household','Condividi con la famiglia'):t('Save profile','Salva profilo')}</button>
      <button type="button" class="button ghost" id="cancel">${t('Cancel','Annulla')}</button>
      ${(shared?target:p.alias)?`<button type="button" class="button ghost" id="remove">${shared&&!managed?t('Stop sharing','Interrompi condivisione'):t('Remove','Elimina')}</button>`:''}</div></form>`;
    const source=body.querySelector('#managed-copy');
    if(source)source.onchange=()=>{
      const copy=source.value===''?{}:book.profiles[Number(source.value)];
      for(const name of ['alias','factor',...fields.map(([name])=>name)]){
        source.form.elements.namedItem(name).value=copy[name]??(name==='factor'?1:'');
      }
    };
    body.querySelector('#cancel').onclick=list;
    const commit=next=>{
      try{save({...book,profiles:next});list();status.textContent=t('Saved on this device.','Salvato su questo dispositivo.');}
      catch{status.textContent=t('Local storage unavailable.','Memoria locale non disponibile.');}
    };
    if(shared?target:p.alias)body.querySelector('#remove').onclick=()=>{
      if(shared)return publish(null,target,managed);
      if(confirm(t('Delete this local profile?','Eliminare questo profilo locale?')))commit(book.profiles.filter((_,k)=>k!==i));
    };
    body.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      const data=new FormData(e.target);
      const person={alias:data.get('alias').trim(),factor:Number(data.get('factor'))};
      if(!shared&&book.profiles.some((other,k)=>k!==i&&other.alias.toLowerCase()===person.alias.toLowerCase())){
        status.textContent=t('Use a distinct name.','Usa un nome diverso.');return;
      }
      for(const [name] of fields)if(data.get(name).trim())person[name]=name==='maxKcal'?Number(data.get(name)):data.get(name).trim();
      if(shared)return publish(person,target,managed);
      const next=[...book.profiles];next[i]=person;commit(next);
    };
    dialog.scrollTop=0;
    body.querySelector('input').focus();
  }
  if(book.profiles.length||account)list();else editor(0);
}

export function editPortions(model,item,commit){
  const {dialog,t,body,status}=sheet(model,'Separate portions','Porzioni separate');
  const {meal,cookingServings}=item;
  const choices=profiles();
  body.innerHTML=`<p>${escape(meal.title)}</p><p>${t('Only this meal changes. Names and amounts are shared. Shopping uses advanced quantities.','Solo per questo pasto. Nomi e quantità sono condivisi. La spesa usa le quantità avanzate.')}</p>
    <form><div id="people"></div><button type="button" class="button secondary" id="add">+ ${t('Person','Persona')}</button>
    <select aria-label="${t('Use profile','Usa profilo')}" ${profiles().length?'':'hidden'}><option value="">${t('Add from profiles','Aggiungi dai profili')}</option>
    ${profiles().map((p,i)=>`<option value="${i}">${escape(p.alias)} × ${escape(p.factor)}</option>`).join('')}</select>
    <h3>${t('Total to prepare','Totale da preparare')}</h3><output></output>
    <div class="sheet-actions"><button class="button primary">${t('Apply portions','Applica porzioni')}</button>
    <button class="button ghost" type="button" id="equal">${t('Equal portions','Porzioni uguali')}</button>
    <button class="button ghost" type="button" id="reset">${t('Restore original','Ripristina originale')}</button></div></form>`;
  const form=body.querySelector('form'), rows=form.querySelector('#people');
  function values(){
    return [...rows.children].map(el=>{
      const alias=el.querySelector('[name=alias]').value.trim();
      const factor=el.querySelector('[name=factor]').valueAsNumber;
      const quantities=Object.fromEntries([...el.querySelectorAll('[data-ingredient]')].filter(n=>n.value!=='').map(n=>[n.dataset.ingredient,n.valueAsNumber]));
      return {alias,factor,quantities};
    });
  }
  function update(){
    status.textContent='';
    const output=form.querySelector('output');
    output.textContent='';
    try{
      const portions=values();
      if(!portions.length) return;
      const amounts=cookingAmounts({...meal,portions},cookingServings);
      output.textContent=amounts.map(x=>x.name+' '+Number(x.quantity.toFixed(3))+' '+x.unit).join(' · ');
      return portions;
    }catch{status.textContent=t('Check names and amounts. Each name must be unique.','Verifica nomi e quantità. Usa nomi distinti.');}
  }
  function add(p={}){
    if(rows.children.length>=32)return;
    const el=document.createElement('fieldset');
    el.innerHTML=personFields(t,p)+`<button type="button" class="remove-person">${t('Remove','Elimina')}</button>
      <details><summary>${t('Adjust ingredients','Modifica ingredienti')}</summary><small>${t('Blank scales automatically. Enter 0 to omit.','Lascia vuoto per calcolare in automatico. Inserisci 0 per escludere.')}</small>
      ${meal.ingredients.map(x=>`<label>${escape(x.name)} (${escape(x.unit)}) <input type="number" step="any" min="0" max="20000000" data-ingredient="${escape(x.ingredientId)}" value="${escape(p.quantities?.[x.ingredientId])}"></label>`).join('')}</details>`;
    el.querySelector('button').onclick=()=>{el.remove();update();};
    rows.append(el);
  }
  if(cloudName)familyRows().then(rows=>{
    if(!rows.length||!dialog.open)return;
    const select=form.querySelector('select');
    select.hidden=false;
    const group=document.createElement('optgroup');
    group.label=householdName();
    for(const {profile:{alias,factor}} of rows)group.append(new Option(alias+' × '+factor,String(choices.push({alias,factor})-1)));
    select.append(group);
  }).catch(()=>{});
  for(const p of meal.portions||[])add(p);
  if(!rows.children.length&&!profiles().length)add();
  form.querySelector('#add').onclick=()=>{add();rows.lastElementChild.querySelector('input').focus();};
  form.querySelector('select').onchange=e=>{
    if(e.target.value==='')return;
    if(rows.children.length===1&&!rows.querySelector('[name=alias]').value&&!meal.portions?.length)rows.replaceChildren();
    add(choices[Number(e.target.value)]);e.target.value='';update();
  };
  form.oninput=update;
  async function apply(data){
    form.inert=true;
    try{await commit(data);dialog.close();}
    catch{form.inert=false;status.textContent=t('Could not save portions.','Salvataggio non riuscito.');}
  }
  form.onsubmit=e=>{e.preventDefault();const data=update();if(data)apply(data);else if(!rows.children.length)status.textContent=t('Add a person first.','Aggiungi una persona.');};
  form.querySelector('#equal').onclick=()=>apply([]);
  form.querySelector('#reset').onclick=()=>apply(null);
  if(meal.portions?.length)update();
}
