import { t, formatNumber, formatAmount, formatTime, codeLabel } from './i18n.js';
import { icon, foodArt } from './icons.js';
import { personalNutrition, NUTRITION_METRICS, resolveMealNutrition, summarizeNutrition } from '../data/nutrition.js';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

/** All attribute values are escaped; these helpers only accept application-owned names. */
export function attributes(values = {}) {
  return Object.entries(values).filter(([, value]) => value !== undefined && value !== null && value !== false)
    .map(([name, value]) => value === true ? ` ${name}` : ` ${name}="${escape(value)}"`).join('');
}

export function button(label, { action, iconName, variant = 'secondary', attrs = {} } = {}) {
  return `<button type="button" class="button ${variant}"${attributes({ 'data-action': action, ...attrs })}>${iconName ? icon(iconName) : ''}<span>${escape(label)}</span></button>`;
}

export function iconButton(name, label, { action, attrs = {} } = {}) {
  return `<button type="button" class="icon-button"${attributes({ 'data-action': action, 'aria-label': label, title: label, ...attrs })}>${icon(name)}</button>`;
}

export function emptyState(language, { title = 'empty.title', body = 'empty.body', action = true, illustration = 'lunch' } = {}) {
  return `<section class="empty-state"><div class="empty-art">${foodArt(illustration)}</div><h2>${escape(t(language, title))}</h2><p>${escape(t(language, body))}</p>${action ? button(t(language, 'empty.action'), { action: 'navigate', iconName: 'upload', variant: 'primary', attrs: { 'data-view': 'import' } }) + button(language==='it'?'Genera prossimo piano':'Generate next diet',{action:'generate-plan',variant:'secondary',iconName:'sparkle'}) : ''}</section>`;
}

function familySummary(meals,language,compact){
  const {people,unassigned,mismatch}=personalNutrition(meals);
  const it=language==='it';
  const heading=compact?(it?'Nutrienti per persona':'Nutrition by person'):(it?'Totali del giorno per persona':'Daily totals by person');
  const missing=people.some(p=>Object.values(p.values).includes(null));
  const warnings=[
    unassigned && (it?'Sono inclusi solo i pasti assegnati a ciascuna persona.':'Only meals assigned to each person count.'),
    mismatch && (it?'I totali dichiarati non coincidono. Qui usiamo la somma degli ingredienti.':'Declared totals differ. These figures use the ingredient sums.'),
    missing && (it?'— Dati insufficienti per calcolare questa porzione.':'— Insufficient information to calculate this portion.'),
    people.some(p=>p.estimated) && (it?'≈ Stima dai totali del pasto per le porzioni proporzionali.':'≈ Scaled from meal totals for proportional portions.')
  ].filter(Boolean);
  return `<section class="day-summary family-nutrition${compact?' compact':''}" aria-label="${heading}">
    <h3>${icon('people')}${heading}</h3>
    ${people.map(({name,count,values,estimated})=>`<details class="person-nutrition" data-open-memory="nutrition-${compact?'meal':'day'}-${escape(name)}">
      <summary><strong>${escape(name)}</strong>${compact?'':`<small>${count} ${count===1?(it?'pasto':'meal'):(it?'pasti':'meals')}</small>`}
      <b data-metric="kcal">${values.kcal===null?'—':(estimated?'≈ ':'')+formatNumber(values.kcal,language)+' kcal'}</b></summary>
      <dl>${['proteinG','carbohydratesG','fatG'].map(key=>`<div><dt>${escape(t(language,'nutrition.'+key))}</dt><dd data-metric="${key}">${values[key]===null?'—':formatNumber(values[key],language)+' g'}</dd></div>`).join('')}</dl>
    </details>`).join('')}
    ${warnings.map(note=>`<p class="small muted">${note}</p>`).join('')}</section>`;
}

export function nutritionSummary(meals, language, { compact = false, referenceOnly=false, titleKey = 'today.personalSummary' } = {}) {
  if(!referenceOnly && meals.some(meal=>meal.portions?.length))return familySummary(meals,language,compact);
  const { metrics } = summarizeNutrition(meals);
  const metricKeys = NUTRITION_METRICS.filter((key, index) => index < 4 || metrics[key].partialValue !== null);
  return `<section class="day-summary${compact ? ' compact' : ''}" aria-label="${escape(t(language, titleKey))}"><div class="nutrition-heading"><h3>${escape(t(language, titleKey))}</h3><span class="badge">${icon('person')}${escape(t(language, 'today.person'))}</span></div><div class="nutrition-grid">${metricKeys.map(key => {
    const metric = metrics[key];
    return `<div class="nutrition-stat nutrition-stat--${key}${metric.complete ? '' : ' nutrition-incomplete'}"><span class="nutrition-label">${escape(t(language, 'nutrition.' + key))}</span><strong>${metricValue(metric, language)}<small>${key === 'kcal' ? 'kcal' : 'g'}</small></strong>${metric.value === null && metric.partialValue !== null ? `<small class="nutrition-partial-label">${escape(t(language, 'nutrition.partial'))}</small>` : ''}</div>`;
  }).join('')}</div><p class="summary-note visually-hidden">${escape(t(language, 'today.nutritionNotice'))}${metricKeys.some(key => !metrics[key].complete) ? ` <span>${escape(t(language, 'today.missingNutrition'))}</span>` : ''}</p></section>`;
}

function metricValue(metric, language) {
  const value = metric.value ?? metric.partialValue;
  if (value === null) return `<span aria-label="${escape(t(language, 'app.unknown'))}">—</span>`;
  return escape(formatNumber(value, language)) + (metric.complete ? '' : `<span title="${escape(t(language, 'nutrition.partialHint'))}" aria-label="${escape(t(language, 'nutrition.partial'))}">*</span>`);
}

export function mealMacros(meal, language) {
  const { metrics } = resolveMealNutrition(meal);
  return `<div class="meal-macros" aria-label="${escape(t(language, 'meal.nutrition'))}">${['proteinG', 'fatG', 'carbohydratesG'].map(key => `<span title="${escape(t(language, 'nutrition.' + key))}"><abbr aria-label="${escape(t(language, 'nutrition.' + key))}">${escape(t(language, 'compact.' + key))}:</abbr> <strong>${metricValue(metrics[key], language)}<small>g</small></strong></span>`).join('')}</div>`;
}

export function peopleControl(item, language, { compact = false } = {}) {
  const { entry, meal, cookingServings } = item;
  const id = compact ? 'card-servings-' + entry.entryId : 'meal-servings';
  return `<div class="field meal-people-control${compact ? ' people-compact' : ''}" data-entry-id="${escape(entry.entryId)}"><label for="${escape(id)}">${icon('people')}<span${compact ? ' class="visually-hidden"' : ''}>${escape(t(language, compact ? 'meal.quickPeople' : 'meal.people'))}</span></label><div class="serving-control">${iconButton('minus', t(language, 'meal.lessFor', { title: meal.title }), { action: 'change-servings', attrs: { 'data-entry-id': entry.entryId, 'data-delta': -1, disabled: cookingServings <= 1, id: id + '-less' } })}<input id="${escape(id)}" type="number" inputmode="decimal" min="1" step="any" data-control="meal-servings" data-entry-id="${escape(entry.entryId)}" value="${escape(cookingServings)}" aria-label="${escape(t(language, 'meal.peopleFor', { title: meal.title }))}" required>${iconButton('plus', t(language, 'meal.moreFor', { title: meal.title }), { action: 'change-servings', attrs: { 'data-entry-id': entry.entryId, 'data-delta': 1, id: id + '-more' } })}</div>${!compact ? `<small>${escape(t(language, 'meal.peopleHint'))}</small>` : ''}<span class="visually-hidden" data-people-status data-entry-id="${escape(entry.entryId)}" role="status" aria-live="polite"></span></div>`;
}

export function mealCard(item, language, { expanded = false } = {}) {
  const { meal, entry, source, time, cookingServings } = item;
  const knownType = ['breakfast', 'lunch', 'dinner', 'snack'].includes(meal.type) ? meal.type : 'other';
  const planLanguage = source.document.language;
  const hidden = entry.hidden === true;
  const energy = resolveMealNutrition(meal).metrics.kcal;
  const ingredients = (meal.ingredients || []).slice(0, 3).map(ingredient => escape(ingredient.name)).join(' · ');
  const prep = typeof meal.prepMinutes === 'number' ? `<span class="card-prep" title="${escape(t(language, 'meal.preparation'))}">${icon('clock')}${escape(formatNumber(meal.prepMinutes, language))}<small>min</small></span>` : '';
  if (hidden) {
    return `<article class="meal-card meal-card--${knownType} compact-meal meal-card--hidden" data-meal-entry="${escape(entry.entryId)}"><div class="meal-side"><div class="meal-art">${foodArt(knownType)}</div></div><div class="meal-card-main"><div class="meal-card-meta"><span class="meal-type">${icon(({breakfast:'coffee',lunch:'sun',snack:'apple',dinner:'moon'})[knownType]||'bowl')}${escape(codeLabel('mealTypes', meal.type, language))}</span><time datetime="${escape(time)}">${escape(formatTime(time, language))}</time><span class="badge">${icon('eyeOff')}${escape(t(language, 'meal.hidden'))}</span></div><h3><button type="button" class="meal-title-button" data-action="open-meal" data-entry-id="${escape(entry.entryId)}"><span lang="${escape(planLanguage)}">${escape(meal.title)}</span></button></h3><p class="muted small">${escape(t(language, 'meal.hiddenHint'))}</p><div class="meal-card-actions">${iconButton('eye', t(language, 'meal.restore'), { action: 'toggle-meal-hidden', attrs: { 'data-entry-id': entry.entryId, 'data-hidden': 'false' } })}</div></div></article>`;
  }
  const inlineDetails = expanded ? `<div class="meal-inline-detail"><h4>${escape(t(language, 'meal.ingredients'))} <small>${icon('people')}${escape(formatNumber(cookingServings, language))}</small></h4>${ingredientList((meal.ingredients || []).map(row => ({ ...row, quantity: row.quantity * cookingServings })), language, { planLanguage })}${meal.instructions?.length ? `<h4>${escape(t(language, 'meal.preparation'))}</h4><ol class="instructions" lang="${escape(planLanguage)}">${meal.instructions.map(step => `<li>${escape(step)}</li>`).join('')}</ol>` : ''}${meal.notes ? `<p class="small" lang="${escape(planLanguage)}">${escape(meal.notes)}</p>` : ''}</div>` : '';
  return `<article class="meal-card meal-card--${knownType} compact-meal${expanded ? ' meal-expanded' : ''}" data-meal-entry="${escape(entry.entryId)}"><div class="meal-side"><div class="meal-art">${foodArt(knownType)}</div>${Array.isArray(meal.portions)&&meal.portions.length ? `<span class="badge">${icon('people')} ${meal.portions.length}</span>` : peopleControl(item, language, { compact: true })}${prep}</div><div class="meal-card-main"><div class="meal-card-meta"><span class="meal-type">${icon(({breakfast:'coffee',lunch:'sun',snack:'apple',dinner:'moon'})[knownType]||'bowl')}${escape(codeLabel('mealTypes', meal.type, language))}</span><time datetime="${escape(time)}">${escape(formatTime(time, language))}</time></div><h3><button type="button" class="meal-title-button" id="meal-${escape(entry.entryId)}" data-action="open-meal" data-entry-id="${escape(entry.entryId)}" aria-label="${escape(t(language, 'today.openMeal', { title: meal.title }))}"><span lang="${escape(planLanguage)}">${escape(meal.title)}</span></button></h3><span class="card-energy"><strong>${metricValue(energy, language)}</strong> kcal <small>${meal.portions?.length?(language==='it'?'porzione base':'base portion'):escape(t(language, 'today.person'))}</small></span>${mealMacros(meal, language)}${item.householdNote ? `<p class="note-preview">${escape(item.householdNote)}</p>` : ''}${!expanded ? `<p class="ingredient-preview" lang="${escape(planLanguage)}">${ingredients}${meal.ingredients?.length > 3 ? ' · · ·' : ''}</p>` : ''}${externalMealInfo(meal, language)}${meal.preparation?.role === 'leftover' ? `<span class="badge">${escape(t(language, 'meal.leftover'))}</span>` : ''}<div class="meal-card-actions">${iconButton('eyeOff', t(language, 'meal.hide'), { action: 'toggle-meal-hidden', attrs: { 'data-entry-id': entry.entryId, 'data-hidden': 'true' } })}${iconButton('swap', t(language, 'meal.swap'), { action: 'open-meal-swap', attrs: { 'data-entry-id': entry.entryId } })}</div></div>${inlineDetails}</article>`;
}

export function externalMealInfo(meal, language) {
  if (!meal.externalMeal) return '';
  const range = meal.externalMeal.kcalRange;
  const limits = range ? [range.min, range.max].map(value => typeof value === 'number' && Number.isFinite(value) ? formatNumber(value, language) : '—').join(' – ') : '';
  return `<p class="external-meal-note badge">${icon('work')}${escape(codeLabel('externalMealTypes', meal.externalMeal.kind, language))}${limits ? ` · ${escape(t(language, 'meal.externalRange', { range: limits }))}` : ''}</p>`;
}

export function ingredientList(ingredients, language, { baseIngredients = [], showBase = false, planLanguage = language } = {}) {
  return `<ul class="ingredient-list">${ingredients.map((ingredient, index) => {
    const nutrition = (baseIngredients[index] || ingredient).nutrition;
    const keys = NUTRITION_METRICS.filter(key => typeof nutrition?.[key] === 'number' && Number.isFinite(nutrition[key]));
    return `<li><div><strong lang="${escape(planLanguage)}">${escape(ingredient.name)}</strong>${ingredient.basis ? `<span class="basis">${escape(codeLabel('basis', ingredient.basis, language))}</span>` : ''}${showBase && baseIngredients[index] ? `<small>${escape(t(language, 'meal.baseAmount', { amount: formatAmount(baseIngredients[index].quantity, baseIngredients[index].unit, language) }))}</small>` : ''}${keys.length ? `<small class="ingredient-nutrition">${escape(t(language, 'today.person'))} · ${keys.map(key => escape(t(language, 'nutrition.' + key) + ' ' + formatNumber(nutrition[key], language) + ' ' + (key === 'kcal' ? 'kcal' : 'g'))).join(' · ')}</small>` : ''}</div><span class="quantity">${escape(formatAmount(ingredient.quantity, ingredient.unit, language))}</span></li>`;
  }).join('')}</ul>`;
}

export function journalHeading(language,view){
  const symbol=({shopping:'basket',recipes:'book',settings:'settings',import:'upload',export:'download',today:'sun'})[view];
  return `<section class="page-intro compact-intro journal-heading">
    ${icon(symbol,'journal-icon')}<div><h1 id="page-title" tabindex="-1">${escape(t(language,'nav.'+view))}</h1>
    <p class="eyebrow">${escape(t(language,view+'.eyebrow'))}</p></div>
    <span class="journal-art" aria-hidden="true"></span></section>`;
}
