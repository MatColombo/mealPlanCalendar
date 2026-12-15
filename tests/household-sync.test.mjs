import test from 'node:test';
import assert from 'node:assert/strict';
import {shared, reconcile, mergeChanges} from '../src/data/sync.js';
import {createAppState} from '../src/data/state.js';
import {addManualItem,setManualItemChecked} from '../src/shopping/list.js';
import {cookingAmounts,portionsFor} from '../src/data/portions.js';

const item = name=>({name,quantity:1,category:'other',unit:'unit'});
test('remote sync baseline stays independent of local shopping changes after reopening',()=>{
  const existing=addManualItem(createAppState(),item('tea'),{itemId:'tea'});
  const data=shared(existing);
  const loaded=structuredClone(reconcile(createAppState(),{version:1,data}).next);
  const edited=setManualItemChecked(loaded,'tea',true);
  assert.equal(edited.syncPoint.data.shopping.manualItems[0].checked,false);
  const remote=shared(addManualItem(existing,item('coffee'),{itemId:'coffee'}));
  const result=reconcile(edited,{version:2,data:remote});
  assert.equal(result.dirty,true);
  assert.equal(result.merged.shopping.manualItems.length,2);
  assert.equal(result.merged.shopping.manualItems[0].checked,true);
  assert.equal(result.merged.shopping.manualItems[1].checked,false);
});
test('offline edits cannot leak to a replacement shopping list',()=>{
  const base={shopping:{listId:'a',checked:{}}};
  const local={shopping:{listId:'a',checked:{coffee:true}}};
  const remote={shopping:{listId:'b',checked:{}}};
  assert.throws(()=>mergeChanges(base,local,remote),/conflict/);
});
test('shared projection omits device preferences, source filename and sync metadata',()=>{
  const s=createAppState();
  s.sourcePlans.a={fileName:'private',document:{preferences:{secret:'private'}}};
  s.syncPoint={private:true};
  assert.doesNotMatch(JSON.stringify(shared(s)),/private|settings|syncPoint/);
  assert.equal(s.sourcePlans.a.document.preferences.secret,'private');
});
test('portion totals respect overrides and do not mutate source values',()=>{
  const meal={ingredients:[{ingredientId:'rice',quantity:100},{ingredientId:'oil',quantity:10}],
    portions:[{alias:'A'},{alias:'B',factor:0.7,quantities:{oil:5}}]};
  assert.deepEqual(cookingAmounts(meal,2).map(i=>i.quantity),[170,15]);
  assert.equal(meal.ingredients[0].quantity,100);
  meal.portions[1].factor=-1;
  assert.throws(()=>portionsFor(meal));
});
