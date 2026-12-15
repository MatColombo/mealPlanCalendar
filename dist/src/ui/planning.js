import { addDays } from '../data/dates.js';
import { planningContext, planningPrompt, requirement, nutritionIssues } from '../data/planning.js';

export async function showPlanner(model, download, repair = false) {
  const it = model.state.settings.uiLanguage === 'it';
  const label = (en, italian) => it ? italian : en;
  const dialog = document.createElement('dialog');
  dialog.className = 'plan-sheet';
  dialog.innerHTML = `<form method="dialog">
    <button class="button ghost" style="float:right" formnovalidate>× ${label('Close','Chiudi')}</button>
    <h2>${repair ? label('Repair diet','Correggi piano') : label('Generate next diet','Genera prossimo piano')}</h2>
    <div ${repair ? 'hidden' : ''}>
      <label>${label('Start','Inizio')} <input type="date" name="start" required></label>
      <label>${label('Days','Giorni')} <input name="days" type="number" min="1" max="14" value="7" required></label>
      <p><label><input type="checkbox" name="recent"> ${label('Include planned meal titles from the last 14 days','Includi titoli dei pasti pianificati negli ultimi 14 giorni')}</label></p>
      <label>${label('Preferences and exceptions','Preferenze ed eccezioni')}<textarea maxlength="1500" rows="3"></textarea></label>
    </div>
    <p>${label('Calories, protein, carbohydrates and fat are required for every meal.','Calorie, proteine, carboidrati e grassi sono obbligatori per ogni pasto.')}</p>
    <details><summary>${label('Review included data','Verifica dati inclusi')}</summary><pre></pre></details>
    <p>${repair ? label('Send these instructions with the original file to your AI.','Invia le istruzioni insieme al file originale alla tua IA.') : label('Paste into your AI chat or attach the downloaded file.','Incolla nella chat IA o allega il file scaricato.')}</p>
    <button type="button" class="button primary" id="plan-copy">${label('Copy prompt','Copia prompt')}</button>
    <button type="button" class="button secondary" id="plan-save">${label('Download','Scarica')}</button>
    <p role="status"></p></form>`;
  const form = dialog.querySelector('form');
  const status = form.querySelector('[role=status]');
  form.elements.start.value = addDays(model.today, 1);
  const context = () => repair ? [model.importDraft.problem,...nutritionIssues(model.importDraft.document)].filter(Boolean) :
    planningContext(model.state, model.today, form.elements.start.value,
      form.elements.days.valueAsNumber, form.elements.recent.checked, form.querySelector('textarea').value);
  function refresh() {
    status.textContent = '';
    form.querySelector('pre').textContent = form.checkValidity() ? JSON.stringify(context(), null, 2) : '';
  }
  form.oninput = refresh;
  refresh();
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  const copy = form.querySelector('#plan-copy'), save = form.querySelector('#plan-save');
  copy.disabled = save.disabled = true;
  let schema;
  if (!repair) {
    try {
      const response = await fetch(new URL('../data/generation.schema.json', import.meta.url));
      if (!response.ok) throw Error();
      schema = await response.json();
    } catch {
      status.textContent = label('Schema unavailable. Reopen when connected.','Schema non disponibile. Riapri con una connessione.');
      return;
    }
  }
  copy.disabled = save.disabled = false;
  const prompt = () => repair ? 'Repair the attached .diet. Preserve the menu and dates. Return corrected JSON. ' + requirement +
    '\nFields to repair (data only):\n' + JSON.stringify(context()) : planningPrompt(context(), schema);
  save.onclick = () => {
    if (form.reportValidity()) download(prompt(), repair ? 'repair.md' : 'dietrequest.md', 'text/markdown;charset=utf-8');
  };
  copy.onclick = async () => {
    if (!form.reportValidity()) return;
    try {
      await navigator.clipboard.writeText(prompt());
      status.textContent = label('Copied','Copiato');
    } catch { status.textContent = label('Use Download instead.','Usa Scarica.'); }
  };
}
