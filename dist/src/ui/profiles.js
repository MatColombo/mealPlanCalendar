import { cloudUser, accountProfiles } from '../cloud.js';
import { escape } from './components.js';
import { cookingAmounts } from '../data/portions.js';

const groups = [
  ['Food & safety','Alimentazione e sicurezza',[
    ['diet','Eating style','Alimentazione'],
    ['allergies','Allergies and cross-contact precautions','Allergie e precauzioni per contaminazioni'],
    ['intolerances','Intolerances','Intolleranze'],
    ['exclude','Other foods to exclude','Altri alimenti da escludere']]],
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
  function list(){
    body.innerHTML=`<p>${t('Profiles stay on this device. Choose which ones to include in a request.','I profili restano su questo dispositivo. Scegli quali includere nella richiesta.')}</p>
      ${book.profiles.map((p,i)=>`<button class="profile-line" data-index="${i}"><strong>${escape(p.alias)}</strong> × ${escape(p.factor)} <span>${t('Edit','Modifica')} ›</span></button>`).join('')}
      <button class="button primary" id="new-profile" ${book.profiles.length>=32?'disabled':''}>+ ${t('Add person','Aggiungi persona')}</button>
      ${account?`<hr><p>${t('Optional private account copy. Save again after changes. Loading replaces this device’s profiles.','Copia privata facoltativa sul tuo account. Salva di nuovo dopo le modifiche. Caricare sostituisce i profili locali.')}</p>
      <button class="button secondary" id="push">${t('Save to account','Salva su account')}</button>
      <button class="button secondary" id="pull">${t('Load from account','Carica da account')}</button>`:''}`;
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
  function editor(i){
    const p=book.profiles[i]||{};
    status.textContent='';
    body.innerHTML=`<form>${personFields(t,p)}<small>${t('1 = a standard portion, 0.75 = three quarters. All preferences are optional.','1 = porzione standard, 0,75 = tre quarti. Le preferenze sono facoltative.')}</small>
      ${groups.map(([en,it,items],j)=>`<details ${j===0?'open':''}><summary>${t(en,it)}</summary>${items.map(([name,a,b])=>`<label>${t(a,b)}<textarea rows="2" name="${name}" maxlength="360">${escape(p[name])}</textarea></label>`).join('')}</details>`).join('')}
      <div class="sheet-actions"><button class="button primary">${t('Save profile','Salva profilo')}</button>
      <button type="button" class="button ghost" id="cancel">${t('Cancel','Annulla')}</button>
      ${p.alias?`<button type="button" class="button ghost" id="remove">${t('Remove','Elimina')}</button>`:''}</div></form>`;
    body.querySelector('#cancel').onclick=list;
    const commit=next=>{
      try{save({...book,profiles:next});list();status.textContent=t('Saved on this device.','Salvato su questo dispositivo.');}
      catch{status.textContent=t('Local storage unavailable.','Memoria locale non disponibile.');}
    };
    if(p.alias)body.querySelector('#remove').onclick=()=>{
      if(confirm(t('Delete this local profile?','Eliminare questo profilo locale?')))commit(book.profiles.filter((_,k)=>k!==i));
    };
    body.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      const data=new FormData(e.target);
      const person={alias:data.get('alias').trim(),factor:Number(data.get('factor'))};
      if(book.profiles.some((other,k)=>k!==i&&other.alias.toLowerCase()===person.alias.toLowerCase())){
        status.textContent=t('Use a distinct name.','Usa un nome diverso.');return;
      }
      for(const [name] of fields)if(data.get(name).trim())person[name]=data.get(name).trim();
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
  for(const p of meal.portions||[])add(p);
  if(!rows.children.length&&!profiles().length)add();
  form.querySelector('#add').onclick=()=>{add();rows.lastElementChild.querySelector('input').focus();};
  form.querySelector('select').onchange=e=>{
    if(e.target.value==='')return;
    add(profiles()[Number(e.target.value)]);e.target.value='';update();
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
