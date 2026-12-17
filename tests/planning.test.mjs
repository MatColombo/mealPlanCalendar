import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleDiet, nutritionIssues, planningContext, planningPrompt, requiredMetrics } from '../src/data/planning.js';
import schema from '../src/data/generation.schema.json' with { type: 'json' };
import { createAppState } from '../src/data/state.js';
import { readDietDocument } from '../src/data/diet.js';

const nutrition = { kcal: 90, proteinG: 1, fatG: 0, carbohydratesG: 21.5 };
const plan = value => ({ format:'meal-planner.diet', schemaVersion:1,
  days:[{meals:[{title:'Snack', nutrition:value}]}] });

test('generation contract requires explicit per-person macros even for snacks', () => {
  assert.deepEqual(nutritionIssues(plan(nutrition)), []);
  assert.ok(schema.required.includes('nutritionContract'));
  assert.ok(schema.$defs.meal.required.includes('nutrition'));
  assert.deepEqual(schema.$defs.meal.properties.nutrition.required, requiredMetrics);
  for (const key of requiredMetrics) {
    for (const invalid of [undefined, null, '1', -1, Infinity, NaN]) {
      const issues = nutritionIssues(plan({...nutrition,[key]:invalid}));
      assert.equal(issues.length, 1);
      assert.ok(issues[0].includes('Snack') && issues[0].includes(key));
    }
  }
});

test('legacy plans remain readable and missing nutrients are reported', () => {
  const legacy = readDietDocument(JSON.stringify(plan(undefined)));
  assert.equal(nutritionIssues(legacy).length, 1);
  assert.equal(legacy.days[0].meals[0].nutrition, undefined);
});

test('planning package exports only explicit context and spans month boundaries', () => {
  const state = createAppState();
  state.sourcePlans.secret = { document:{ notes:'PRIVATE' } };
  const ctx = planningContext(state, '2026-12-29','2026-12-30',7,false,' pizza ');
  assert.equal(ctx.end, '2027-01-05');
  const prompt = planningPrompt(ctx,schema);
  assert.ok(!prompt.includes('PRIVATE'));
  assert.ok(prompt.includes('pizza'));
  assert.ok(prompt.includes('ESSENTIAL'));
  assert.throws(()=>planningContext(state, '2026-12-29','2026-12-30',15,true,''));
});

test('standalone request contains a readable example, exact schema and individual nutrition constraints',async()=>{
  const {parseNewDiet}=await import('../src/data/upload.js');
  const {readablePlan}=await import('../src/data/session.js');
  const ctx={start:'2026-12-17',end:'2026-12-18',days:2,language:'it',people:[
    {alias:'A',maxKcal:2200,macroRequests:'more protein at breakfast ~~~'},{alias:'B',factor:0.75}]};
  const prompt=planningPrompt(ctx,schema);
  const blocks=[...prompt.matchAll(/~~~json\n([\s\S]*?)\n~~~/g)].map(m=>JSON.parse(m[1]));
  assert.deepEqual(blocks,[ctx,exampleDiet,schema]);
  assert.deepEqual(readablePlan(parseNewDiet(new TextEncoder().encode(JSON.stringify(blocks[1])))),exampleDiet);
  assert.match(prompt,/without a menu approval step/);
  assert.match(prompt,/daily upper limit/);
  assert.doesNotMatch(prompt,/After approval|Discuss a short proposed menu first/);
});
