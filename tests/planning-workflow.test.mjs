import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { createDemoState } from '../src/data/demo.js';
import { getDayEntries, getShoppingItems } from '../src/data/session.js';
import { exportCalendarDiet } from '../src/data/export.js';
import { validateAppState } from '../src/data/validation.js';
import { repairZip, repairInstructions } from '../src/data/repair.js';
import { cleanProfile, profileReport } from '../src/ui/profiles.js';
import { shared } from '../src/data/sync.js';

const day='2026-12-16';
function example(){
  const doc=JSON.parse(readFileSync(new URL('../examples/release-1.1/meal-plan-it.diet',import.meta.url)));
  doc.days=[doc.days[0]];
  doc.days[0].meals=[doc.days[0].meals[0]];
  return createDemoState(doc,{startDate:day});
}

test('occurrence portions feed shopping and export without altering source or sharing profiles',()=>{
  const state=example();
  const {entry,meal}=getDayEntries(state,day)[0];
  const [a,b]=meal.ingredients;
  state.shopping.mode='advanced';
  entry.portionOverrides=[{alias:'A',factor:0.5,quantities:{[a.ingredientId]:42,[b.ingredientId]:0}},
    {alias:'B',factor:1,quantities:{[b.ingredientId]:0}}];
  state.profiles=[{alias:'A',allergies:'private'}];
  assert.ok(!JSON.stringify(shared(state)).includes('private'));
  const validated=validateAppState(state);
  assert.equal(meal.portions,undefined);
  assert.equal(getShoppingItems(validated).find(x=>x.name===a.name).quantity,42+a.quantity);
  assert.ok(!getShoppingItems(validated).some(x=>x.name===b.name));
  assert.deepEqual(exportCalendarDiet(validated,{sourceId:entry.sourceId}).days[0].meals[0].portions,entry.portionOverrides);
  entry.portionOverrides=[];
  assert.equal(getDayEntries(state,day)[0].meal.portions,undefined);
});

test('reject invalid portion overrides before saving a household state',()=>{
  const state=example();
  const {entry}=getDayEntries(state,day)[0];
  for(const rows of [{},[{alias:'A',factor:-2}],[{alias:'A'},{alias:'A'}],[{alias:'A',quantities:{unknown:1}}]]){
    entry.portionOverrides=rows;
    assert.throws(()=>validateAppState(state));
  }
});

test('repair ZIP stores exact original bytes and UTF-8 repair contract with valid checksums',async()=>{
  const original=Buffer.from([239,187,191,255,0,10,123]);
  const instructions=repairInstructions({document:null},{title:'caffè'});
  const data=Buffer.from(await repairZip(original,instructions).arrayBuffer());
  let offset=0;
  for(const [name,bytes] of [['original.diet',original],['repair.md',Buffer.from(instructions)]]){
    assert.equal(data.readUInt32LE(offset),0x04034b50);
    assert.equal(data.readUInt32LE(offset+14),crc32(bytes));
    assert.equal(data.readUInt32LE(offset+18),bytes.length);
    offset+=30;
    assert.equal(data.subarray(offset,offset+name.length).toString(),name);
    offset+=name.length;
    assert.deepEqual(data.subarray(offset,offset+bytes.length),bytes);
    offset+=bytes.length;
  }
  assert.equal(data.readUInt32LE(offset),0x02014b50);
  assert.equal(data.readUInt32LE(data.length-22),0x06054b50);
  assert.equal(data.readUInt32LE(data.length-6),offset);
  assert.match(instructions,/proteinG, carbohydratesG and fatG/);
});

test('person report includes entered preferences and omits empty sections',()=>{
  const report=profileReport([{alias:'Alex',factor:0.75,allergies:'Sesame',work:'Packed lunch'}],en=>en);
  assert.match(report,/Alex × 0.75/);
  assert.match(report,/Sesame/);
  assert.match(report,/Packed lunch/);
  assert.doesNotMatch(report,/undefined|Kitchen equipment/);
});

test('family profiles allow only intended planning fields into the generation request',()=>{
  const data=cleanProfile({alias:'Sam',factor:0.75,allergies:'Sesame',notes:'A'.repeat(500),
    revision:'private',user_id:'private',profile_id:'private',managed:true,preferences:{sensitive:true},likes:['invalid']});
  assert.deepEqual(data,{alias:'Sam',factor:0.75,allergies:'Sesame',notes:'A'.repeat(360)});
});

test('household nutrition preferences retain numeric limits and per-person macro instructions',()=>{
  const sam=cleanProfile({alias:'Sam',factor:1,maxKcal:2250,macroRequests:'Extra protein at breakfast'});
  const jo=cleanProfile({alias:'Jo',factor:0.8,maxKcal:-1});
  assert.equal(sam.maxKcal,2250);
  assert.equal(sam.macroRequests,'Extra protein at breakfast');
  assert.equal(Object.hasOwn(jo,'maxKcal'),false);
  assert.match(profileReport([sam],en=>en),/Maximum kcal per day — 2250/);
  assert.doesNotMatch(profileReport([jo],en=>en),/2250|protein/);
});
