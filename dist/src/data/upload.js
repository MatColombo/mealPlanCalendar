import { ingredientContract, ingredientIssues } from './ingredient-nutrition.js';
// Strict boundary for NEW plans only. A legacy migration needs its own path.
// Never derive database IDs, permissions or ownership from the document.
export const maxBytes = 1024 * 1024;

function check(condition, path) {
  if (!condition) throw new TypeError('Invalid diet at ' + path);
}
function text(value, path, max = 256) {
  check(typeof value === 'string' && value.trim().length && value.length <= max, path);
}
function date(value, path) {
  const ms = Date.parse(value);
  check(typeof value === 'string' && Number.isFinite(ms) &&
    new Date(ms).toISOString().slice(0,10) === value, path);
}
function array(value, path, min, max) {
  check(Array.isArray(value) && value.length >= min && value.length <= max, path);
}
function inspect(value, depth = 0) {
  check(depth <= 16, 'depth');
  if (typeof value === 'string') check(value.length <= 8192 && !value.includes('\0'), 'string');
  if (typeof value === 'number') check(Number.isFinite(value), 'number');
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      check(key.length <= 128 && !key.includes('\0') &&
        !['__proto__','constructor','prototype'].includes(key), 'key');
      inspect(child, depth + 1);
    }
  }
}

export function parseNewDiet(bytes) {
  check(bytes instanceof Uint8Array && bytes.byteLength <= maxBytes, 'size');
  const plan = JSON.parse(new TextDecoder('utf-8', { fatal:true }).decode(bytes));
  inspect(plan);
  check(plan?.format === 'meal-planner.diet' && plan.schemaVersion === 1 &&
    plan.baseServings === 1 && plan.nutritionContract === 'per-meal-v1', 'format');
  const checked=Object.hasOwn(plan,'ingredientNutritionContract');
  if(checked)check(plan.ingredientNutritionContract===ingredientContract,'ingredientNutritionContract');
  text(plan.planId, 'planId');
  text(plan.title, 'title');
  text(plan.language, 'language', 32);
  text(plan.createdAt, 'createdAt', 64);
  check(Number.isFinite(Date.parse(plan.createdAt)), 'createdAt');
  date(plan.suggestedStartDate, 'suggestedStartDate');
  array(plan.days, 'days', 1, 31);
  const ids = new Set();
  let last = '';
  for (const [d, day] of plan.days.entries()) {
    const path = 'days[' + d + ']';
    date(day?.date, path + '.date');
    check(day.date > last, path + '.date');
    last = day.date;
    array(day.meals, path + '.meals', 1, 20);
    for (const [m, meal] of day.meals.entries()) {
      const field = path + '.meals[' + m + ']';
      for (const key of ['mealId','type','title']) text(meal?.[key], field + '.' + key);
      check(!ids.has(meal.mealId), field + '.mealId');
      ids.add(meal.mealId);
      check(typeof meal.time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(meal.time), field + '.time');
      for (const key of ['kcal','proteinG','fatG','carbohydratesG']) {
        const value = meal.nutrition?.[key];
        check(Number.isFinite(value) && value >= 0 && value <= 1000000, field + '.nutrition.' + key);
      }
      if (meal.externalMeal !== undefined) text(meal.externalMeal?.kind, field + '.externalMeal.kind');
      array(meal.ingredients, field + '.ingredients', meal.externalMeal ? 0 : 1, 100);
      if(checked){
        const issues=ingredientIssues(meal);
        if(issues.length)throw new TypeError('Invalid diet at '+field+'.'+issues[0]);
      }
      for (const [i, ingredient] of meal.ingredients.entries()) {
        const row = field + '.ingredients[' + i + ']';
        for (const key of ['ingredientId','name','unit']) text(ingredient?.[key], row + '.' + key);
        check(Number.isFinite(ingredient.quantity) && ingredient.quantity > 0 &&
          ingredient.quantity <= 1000000, row + '.quantity');
      }
    }
  }
  return plan;
}

export async function readNewDiet(request) {
  check(request.body && Number(request.headers.get('content-length') ?? 0) <= maxBytes, 'size');
  const reader = request.body.getReader();
  const buffer = new Uint8Array(maxBytes);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > maxBytes) {
        await reader.cancel();
        throw new TypeError('Invalid diet at size');
      }
      buffer.set(value, length);
      length += value.length;
    }
  } finally { reader.releaseLock(); }
  return parseNewDiet(buffer.subarray(0,length));
}
