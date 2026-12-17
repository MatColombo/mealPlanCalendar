import test from 'node:test';
import assert from 'node:assert/strict';
import { personalNutrition } from '../src/data/nutrition.js';
import { nutritionSummary } from '../src/ui/components.js';
import { nutritionIssues, exampleDiet, requiredMetrics } from '../src/data/planning.js';
import { parseNewDiet } from '../src/data/upload.js';
import schema from '../src/data/generation.schema.json' with {type:'json'};

const meal=()=>structuredClone(exampleDiet.days[0].meals[0]);
const encode=plan=>new TextEncoder().encode(JSON.stringify(plan));

test('ingredient scaling applies absolute overrides exactly once and keeps real zero values',()=>{
  const snack=meal();
  snack.portions.push({alias:'C',factor:1.2,quantities:{apple:0,'plain-yogurt':0}});
  const {people}=personalNutrition([snack]);
  assert.equal(people[0].values.kcal,128);
  assert.ok(Math.abs(people[1].values.kcal-(52*0.9+76*0.8))<1e-8);
  assert.ok(Math.abs(people[1].values.proteinG-3.79)<1e-8);
  assert.deepEqual(Object.values(people[2].values),[0,0,0,0]);
  assert.equal(people[2].estimated,false);
});
test('daily totals group by exact alias and include only meals assigned to that person',()=>{
  const a=meal(),b=meal(),c=meal();
  b.portions=[{alias:'B',factor:1}];
  delete c.portions;
  const {people,unassigned}=personalNutrition([a,b,c]);
  assert.equal(unassigned,1);
  assert.deepEqual(people.map(p=>p.count),[1,2]);
  assert.equal(people[0].values.kcal,128);
  assert.ok(Math.abs(people[1].values.kcal-235.6)<1e-8);
});
test('legacy proportional portions can use meal estimates but overrides do not fabricate missing metrics',()=>{
  const snack=meal();
  snack.portions[0].factor=1.5;
  delete snack.ingredients[0].nutrition.kcal;
  const {people}=personalNutrition([snack]);
  assert.equal(people[0].values.kcal,192);
  assert.ok(people[0].estimated);
  assert.equal(people[1].values.kcal,null);
  assert.ok(people[1].values.proteinG>0);
  assert.equal(personalNutrition([meal(),snack]).people[1].values.kcal,null);
  const old=structuredClone(exampleDiet);
  delete old.ingredientNutritionContract;
  old.days[0].meals=[snack];
  assert.deepEqual(nutritionIssues(old),[]);
  assert.doesNotThrow(()=>parseNewDiet(encode(old)));
});
test('generation, preview and server require exact-quantity nutrients and verify sums',()=>{
  assert.ok(schema.required.includes('ingredientNutritionContract'));
  assert.ok(schema.$defs.ingredient.required.includes('nutrition'));
  assert.deepEqual(schema.$defs.ingredient.properties.nutrition.required,requiredMetrics);
  assert.deepEqual(nutritionIssues(exampleDiet),[]);
  assert.doesNotThrow(()=>parseNewDiet(encode(exampleDiet)));
  for(const key of requiredMetrics){
    for(const bad of [null,undefined,-1,'0']){
      const plan=structuredClone(exampleDiet);
      plan.days[0].meals[0].ingredients[1].nutrition[key]=bad;
      assert.ok(nutritionIssues(plan)[0].includes('ingredients[1].nutrition.'+key));
      assert.throws(()=>parseNewDiet(encode(plan)),/ingredients/);
    }
    const plan=structuredClone(exampleDiet);
    plan.days[0].meals[0].nutrition[key]+=5;
    assert.ok(nutritionIssues(plan)[0].includes('nutrition.'+key));
    assert.throws(()=>parseNewDiet(encode(plan)),/nutrition/);
    const {people,mismatch}=personalNutrition(plan.days[0].meals);
    assert.ok(mismatch);
    assert.equal(people[0].values.kcal,128);
  }
});
test('person rows escape names and preserve standard summaries for unnamed meals',()=>{
  const snack=meal();
  snack.portions[0].alias='<img src=x>';
  const html=nutritionSummary([snack],'en');
  assert.match(html,/&lt;img src=x&gt;/);
  assert.doesNotMatch(html,/<img|Your personal summary/);
  assert.match(html,/Daily totals by person/);
  delete snack.portions;
  assert.match(nutritionSummary([snack],'it'),/nutrition-grid/);
});
