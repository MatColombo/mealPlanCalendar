import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseNewDiet, readNewDiet, maxBytes } from '../supabase/functions/_shared/diet.js';

const sample = JSON.parse(readFileSync(new URL('../examples/release-1.1/meal-plan-it.diet',import.meta.url)));
sample.nutritionContract = 'per-meal-v1';
sample.days = [sample.days[0]];
sample.days[0].meals = [sample.days[0].meals[0]];
const encode = value => new TextEncoder().encode(JSON.stringify(value));

test('cloud input accepts a complete meal and requires the marker and all macros', async () => {
  const request = new Request('https://example.invalid',{method:'POST', body:encode(sample)});
  assert.deepEqual(await readNewDiet(request),sample);
  assert.throws(()=>parseNewDiet(encode({...sample,nutritionContract:undefined})),/format/);
  for (const key of ['proteinG','fatG','carbohydratesG','kcal']) {
    const plan = structuredClone(sample);
    delete plan.days[0].meals[0].nutrition[key];
    assert.throws(()=>parseNewDiet(encode(plan)),new RegExp(key));
  }
});
test('cloud input rejects duplicate meals, invalid quantities and oversized streams', async () => {
  const plan = structuredClone(sample);
  plan.days[0].meals.push(plan.days[0].meals[0]);
  assert.throws(()=>parseNewDiet(encode(plan)),/mealId/);
  plan.days[0].meals.pop();
  plan.days[0].meals[0].ingredients[0].quantity = -1;
  assert.throws(()=>parseNewDiet(encode(plan)),/quantity/);
  const request = new Request('https://example.invalid',{method:'POST',body:new Uint8Array(maxBytes+1)});
  await assert.rejects(readNewDiet(request),/size/);
});
