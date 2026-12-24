// Shared by Foundry and the standalone editor. Deliberately exclude inventory,
// quantity, damage already taken, ammunition supply and installed parts.
export const scope='bv-editor-preview';
export const packId=scope+'.items';
export const provider='bv-catalog';
export const systemPaths={
  name:'name',cost:'system.cost',weight:'system.weight',rarity:'system.rarity',
  damage:'system.damage.rating',fireRate:'system.fireRate',ammoPerShot:'system.ammoPerShot',
  physical:'system.resistance.physical',energy:'system.resistance.energy',radiation:'system.resistance.radiation'
};
export const modelKeys=Object.freeze([...Object.keys(systemPaths),'width','height','stack','panelW','panelH','insideW','insideH',
  'deltaW','deltaH','breakAt','wear','service','repair','maintenance','keepSpace']);
export const itemKeys=Object.freeze([...modelKeys,'tags']);
export const read=(obj,path)=>path.split('.').reduce((value,k)=>value?.[k],obj);
export const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
export function valuesOf(data){
  const props=data.flags?.[scope]?.properties??{};
  const values={};
  for(const key of modelKeys){
    const value=Object.hasOwn(systemPaths,key)?read(data,systemPaths[key]):props[key];
    if(value!=null&&['number','string','boolean'].includes(typeof value))values[key]=value;
  }
  return values;
}
export function flagData(data){return data.flags?.[scope]}
export function assignment(data){
  const flags=flagData(data);
  return data.flags?.[provider]?.modelId??flags?.sources?.[0]?.source??null;
}
export function patchFor(key,value){
  if(!modelKeys.includes(key))throw new Error('Недопустимое поле модели');
  const field='flags.'+scope+'.properties.'+key;
  const patch={};
  if(Object.hasOwn(systemPaths,key))patch[systemPaths[key]]=value;
  if(key!=='name')patch[field]=value;
  if(key==='cost')patch['system.effCost']=value;
  return patch;
}
export function compareModel(local,remote,agreed={}){
  const changes=[];
  for(const key of modelKeys){
    if(!Object.hasOwn(local.origins,key)&&!Object.hasOwn(remote.values,key))continue;
    const editor=local.values[key]??null;
    const game=remote.values[key]??null;
    const base=(Object.hasOwn(agreed,key)?agreed[key]:remote.base[key])??null;
    const a=!same(editor,base),b=!same(game,base);
    if(!a&&!b)continue;
    const status=same(editor,game)?'equal':a&&b?'conflict':a?'editor':'game';
    changes.push({id:local.id,gameId:remote.gameId,edition:remote.edition,name:local.values.name,key,editor,game,base,status});
  }
  return changes;
}
export function instancePatch(target,model,keys){
  const changes=[];
  if(target.unique||target.protected)return changes;
  for(const key of new Set(keys)){
    if(!itemKeys.includes(key))throw new Error('Недопустимое поле экземпляра');
    const before=target.values[key]??null;
    const after=model.values[key]??null;
    if(same(before,after)||!Object.hasOwn(model.values,key))continue;
    changes.push({uuid:target.uuid,gameId:model.gameId,name:target.name,owner:target.owner,key,before,after});
  }
  return changes;
}
