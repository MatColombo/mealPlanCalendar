import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppState } from '../src/data/state.js';
import { addManualItem, renewList, isStale, setManualItemChecked } from '../src/shopping/list.js';
import { createBackup, readBackup } from '../src/data/backup.js';

test('archives preserve checks, carry only pending extras, and retain the three newest snapshots', () => {
  let state = createAppState();
  for (const id of ['coffee','soap']) {
    state = addManualItem(state,{name:id,quantity:1,unit:'unit',category:'other'},{itemId:id});
  }
  state = setManualItemChecked(state,'coffee',true);
  const range = {startDate:'2026-12-15',endDate:'2026-12-21'};
  state = renewList(state, range);
  assert.deepEqual(state.shopping.manualItems.map(i=>i.name),['soap']);
  assert.equal(state.shopping.archives[0].checkedCount,1);
  for (let i=1;i<=4;i++) state=renewList(state,range,true,{now:'2026-12-1'+i+'T00:00:00Z'});
  assert.deepEqual(state.shopping.archives.map(a=>a.archivedAt.slice(8,10)),['14','13','12']);
  assert.equal(isStale(state.shopping,Date.parse('2026-12-14T08:00:00Z')),false);
  assert.equal(isStale(state.shopping,Date.parse('2026-12-14T08:00:01Z')),true);
  const backup = createBackup(state);
  assert.deepEqual(readBackup(JSON.stringify(backup)).shopping.archives,state.shopping.archives);
});
