import { canonicalJson } from './imports.js';
import { createAppState } from './state.js';
import { validateAppState } from './validation.js';

const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const object=x=>x!==null && typeof x==='object' && !Array.isArray(x);
export function shared(state=createAppState()) {
  const {calendar,sourcePlans,imports,shopping,lastImportUndo=null,responses={}}=state;
  const data=structuredClone({calendar,sourcePlans,imports,shopping,lastImportUndo,responses});
  for (const source of Object.values(data.sourcePlans)) {
    delete source.document.preferences;
    delete source.fileName;
  }
  for(const entry of data.imports) delete entry.fileName;
  return data;
}

export function mergeChanges(base,local,remote,path='') {
  if(same(base,local)) return remote;
  if(same(base,remote) || same(local,remote)) return local;
  if(path==='/shopping/modifiedAt') return local>remote?local:remote;
  if(path==='/shopping' && (base.listId!==local.listId || base.listId!==remote.listId)) throw Error('conflict');
  if(path==='/shopping/manualItems') {
    const byId=rows=>Object.fromEntries(rows.map(row=>[row.itemId,row]));
    return Object.values(mergeChanges(byId(base),byId(local),byId(remote),path+'/items'));
  }
  if(object(local)&&object(remote)&&(object(base)||base===undefined)){
    const pairs=[];
    for(const key of new Set([...Object.keys(local),...Object.keys(remote)])){
      const own=x=>x && Object.hasOwn(x,key)?x[key]:undefined;
      const value=mergeChanges(own(base),own(local),own(remote),path+'/'+key);
      if(value!==undefined) pairs.push([key,value]);
    }
    return Object.fromEntries(pairs);
  }
  throw Error('conflict');
}

export function reconcile(state, remote) {
  const base=state.syncPoint?.data??shared();
  const local=shared(state);
  const server=remote.data??shared();
  const merged=mergeChanges(base,local,server);
  const dirty=!same(merged,server);
  if(!dirty && !state.syncPoint && !remote.version)return {next:state,dirty:false,changed:false,merged};
  const changed=!same(merged,local) || remote.version!==(state.syncPoint?.version??0);
  const next=validateAppState({...state,...merged,syncPoint:{version:remote.version,data:structuredClone(server)}});
  return {next,dirty,changed,merged};
}
