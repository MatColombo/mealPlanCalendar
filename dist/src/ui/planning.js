import { cloudName, householdName } from '../cloud.js';
import { addDays } from '../data/dates.js';
import { planningContext, planningPrompt } from '../data/planning.js';
import { repairInstructions, repairZip } from '../data/repair.js';
import { profiles, familyRows, sheet, editProfiles, profileReport } from './profiles.js';
import { escape } from './components.js';

export async function showPlanner(model,download,repair=false){
  const draft=model.importDraft;
  const {body,t,status}=repair ? sheet(model,'Repair with AI','Correggi con IA') :
    sheet(model,'Generate next diet','Genera prossimo piano');
  const macros=t('Every ingredient and meal needs calories, protein, carbohydrates and fat. The app checks that the totals agree.','Ogni ingrediente e pasto richiede calorie, proteine, carboidrati e grassi. L’app verifica i totali.');
  body.innerHTML=repair ? `<p>${escape(draft.fileName)}</p>
    <p>${t('The ZIP includes the original file, including private notes, and repair.md. Review both before sharing them with your AI. Import the corrected .diet here.','Lo ZIP include il file originale con eventuali note private e repair.md. Verifica entrambi prima di condividerli con la tua IA. Importa qui il .diet corretto.')}</p>
    <strong>${macros}</strong><p><button class="button primary" disabled id="plan-save">${t('Download repair ZIP','Scarica ZIP di correzione')}</button></p>` :
    `<form><div class="person-row"><label>${t('Start','Inizio')}<input type="date" name="start" value="${addDays(model.today,1)}" required></label>
    <label>${t('Days','Giorni')}<input name="days" type="number" min="1" max="14" value="7" required></label></div>
    <h3>${t('Who is eating?','Chi mangia?')}</h3>
    <div id="family-selection"></div><div id="participants"></div>
    <button type="button" class="button secondary" id="manage">${t('Profiles & preferences','Profili e preferenze')}</button>
    <p><label><input type="checkbox" name="recent"> ${t('Include planned meal titles from the last 14 days','Includi titoli dei pasti pianificati negli ultimi 14 giorni')}</label>
    <label><input type="checkbox" name="work"> ${t('Include workday types for these dates','Includi i turni per queste date')}</label></p>
    <label>${t('This week’s requests','Richieste della settimana')}<textarea maxlength="1500" rows="3" placeholder="${t('Guests, ingredients to use, changes of plan…','Ospiti, ingredienti da usare, cambi di programma…')}"></textarea></label>
    <p><strong>${macros}</strong></p><details><summary>${t('Review data to share','Verifica i dati da condividere')}</summary><pre></pre><button type="button" class="button secondary" id="report" hidden>${t('Download selected profiles (.md)','Scarica profili selezionati (.md)')}</button></details>
    <p>${t('The request includes selected preferences, a complete example and the file schema. Attach it to your AI chat for a finished .diet. Review the result before importing.','La richiesta include le preferenze selezionate, un esempio completo e lo schema del file. Allegala alla chat IA per ottenere il .diet. Verificalo prima di importarlo.')}</p>
    <div class="sheet-actions"><button type="button" class="button primary" id="plan-copy" disabled>${t('Copy prompt','Copia prompt')}</button>
    <button type="button" class="button secondary" id="plan-save" disabled>${t('Download .md','Scarica .md')}</button></div></form>`;
  const form=body.querySelector('form');
  let people=[], family=[], serial=0;
  const household=body.querySelector('#family-selection');
  function context(){
    const data=planningContext(model.state,model.today,form.elements.start.value,
      form.elements.days.valueAsNumber,form.elements.recent.checked,form.querySelector('textarea').value);
    data.people=[...form.querySelectorAll('[name=family]:checked')].map(n=>family[n.value].profile);
    data.people.push(...[...form.querySelectorAll('[name=profile]:checked')].map(n=>people[Number(n.value)]));
    if(form.elements.work.checked)data.workdays=Array.from({length:data.days},(_,i)=>{
      const date=addDays(data.start,i);
      return {date,type:model.state.calendar[date]?.workday?.class};
    }).filter(row=>row.type);
    return data;
  }
  function review(){
    const names=new Set([...form.querySelectorAll('[name=family]:checked')].map(n=>family[n.value].profile.alias.toLowerCase()));
    for(const input of form.querySelectorAll('[name=profile]')){
      input.disabled=names.has(people[input.value].alias.toLowerCase());
      if(input.disabled)input.checked=false;
    }
    const data=form.checkValidity()?context():null;
    const report=form.querySelector('#report');
    report.hidden=!data?.people.length;
    const summary=data?profileReport(data.people,t):'';
    report.onclick=()=>download(summary,'profiles.md','text/markdown;charset=utf-8');
    form.querySelector('pre').textContent=data?[summary,JSON.stringify({...data,people:undefined},null,2)].filter(Boolean).join('\n\n'):'';
  }
  async function loadFamily(){
    if(!cloudName)return;
    const request=++serial;
    const chosen=new Set([...form.querySelectorAll('[name=family]:checked')].map(n=>family[n.value].profile_id));
    family=[];
    household.innerHTML='<p>…</p>';
    review();
    try{
      const rows=await familyRows();
      if(request!==serial||!form.isConnected)return;
      family=rows;
      household.innerHTML=`<section class="family-book"><h3>${escape(householdName())}</h3>
        ${rows.length?`<button type="button" class="button secondary" id="whole-family">${t('Select whole household','Seleziona tutta la famiglia')} (${rows.length})</button>`:`<p>${t('No shared profiles yet. Create yours below.','Nessun profilo condiviso. Crea il tuo qui sotto.')}</p>`}
        ${rows.map(({profile:p,profile_id},i)=>`<label class="profile-line"><input type="checkbox" name="family" value="${i}" ${chosen.has(profile_id)?'checked':''}> ${escape(p.alias)} × ${escape(p.factor)}</label>`).join('')}
        <small>${t('Includes shared profiles for people without an account.','Include anche i profili condivisi di chi non ha un account.')}</small></section>`;
      const all=household.querySelector('#whole-family');
      if(all)all.onclick=()=>{
        for(const box of household.querySelectorAll('input'))box.checked=true;
        review();
      };
    }catch{
      if(request!==serial)return;
      household.textContent=t('Shared profiles unavailable. Reopen online to include your family.','Profili condivisi non disponibili. Riapri online per includere la famiglia.');
    }
    review();
  }
  function refresh(){
    const selected=new Set([...form.querySelectorAll('[name=profile]:checked')].map(n=>people[n.value].alias));
    people=profiles();
    form.querySelector('#participants').innerHTML=(cloudName&&people.length?'<h3>'+t('Private profiles','Profili privati')+'</h3>':'')+people.map((p,i)=>`<label class="profile-line"><input type="checkbox" name="profile" value="${i}" ${selected.has(p.alias)?'checked':''}> ${escape(p.alias)} × ${escape(p.factor)}</label>`).join('');
    review();
    loadFamily();
  }
  if(form){
    form.onsubmit=e=>e.preventDefault();
    form.oninput=review;
    form.querySelector('#manage').onclick=()=>editProfiles(model,refresh);
    refresh();
  }
  let schema;
  try {
    const response=await fetch(new URL('../data/generation.schema.json',import.meta.url));
    if(!response.ok)throw Error();
    schema=await response.json();
  } catch {
    status.textContent=t('Schema unavailable. Reopen when connected.','Schema non disponibile. Riapri con una connessione.');
    return;
  }
  const save=body.querySelector('#plan-save');
  save.disabled=false;
  if(repair){
    save.onclick=async()=>{
      try{
        const bytes=draft.originalFile?new Uint8Array(await draft.originalFile.arrayBuffer()):new TextEncoder().encode(JSON.stringify(draft.document));
        download(repairZip(bytes,repairInstructions(draft,schema)),'repair.zip','application/zip');
      }catch{status.textContent=t('Reopen the original file and retry.','Riapri il file originale e riprova.');}
    };
    return;
  }
  const prompt=()=>planningPrompt(context(),schema);
  save.onclick=()=>{if(form.reportValidity())download(prompt(),'dietrequest.md','text/markdown;charset=utf-8');};
  const copy=form.querySelector('#plan-copy');
  copy.disabled=false;
  copy.onclick=async()=>{
    if(!form.reportValidity())return;
    try{await navigator.clipboard.writeText(prompt());status.textContent=t('Copied','Copiato');}
    catch{status.textContent=t('Use Download instead.','Usa Scarica.');}
  };
}
