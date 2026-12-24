import { scope,packId,provider,assignment,flagData,valuesOf,patchFor,same,itemKeys,modelKeys,systemPaths } from './schema.mjs';

const requireThat=(value,reason)=>{if(!value)throw new Error(reason)};
function requirePack(){
  const pack=game.packs.get(packId);
  requireThat(game.user?.isGM&&pack?.metadata.type==='Item','Включи пробный сборник bv-editor-preview в этом мире');
  return pack;
}
function modelData(doc){
  const data=doc.toObject();
  const flags=flagData(data);
  requireThat(flags?.edition&&flags?.baseline,'Сборник без базы сравнения. Повтори экспорт из редактора.');
  return {gameId:doc.id,id:assignment(data),name:data.name,type:data.type,values:valuesOf(data),tags:flags.tags??[],
    base:flags.baseline,edition:flags.edition};
}
function roomKey(){
  return game.world.id+':'+game.system.id;
}
async function models(){
  const pack=requirePack();
  const docs=await pack.getDocuments();
  return {room:roomKey(),world:game.world.title,locked:pack.locked,models:docs.filter(doc=>flagData(doc)).map(modelData)};
}
function availableItems(){
  const all=new Map();
  function add(doc,owner){
    const id=assignment(doc);
    if(!id)return;
    const flags=doc.flags[provider]??{};
    all.set(doc.uuid,{doc,target:{
      uuid:doc.uuid,id,name:doc.name,owner,type:doc.type,values:{...valuesOf(doc.toObject()),tags:flagData(doc).tags??[]},
      protected:!!flags.protected,unique:!!(flags.unique||flagData(doc).unique),
      parent:flags.parent??null,assembly:flagData(doc).assembly??[]
    }});
  }
  for(const item of game.items)add(item,'Предметы мира');
  for(const actor of game.actors)for(const item of actor.items)add(item,actor.name);
  for(const scene of game.scenes)for(const token of scene.tokens){
    if(token.actorLink||!token.actor)continue;
    for(const item of token.actor.items)add(item,scene.name+' / '+token.name);
  }
  return all;
}
async function instances(){
  const info=await models();
  return {...info,items:[...availableItems().values()].map(v=>v.target)};
}
function validateValue(k,v){
  if(v===null&&!Object.hasOwn(systemPaths,k))return;
  if(k==='name')requireThat(typeof v==='string'&&v.trim().length>0&&v.length<=200,'Проверь название');
  else if(['wear','service','keepSpace'].includes(k))requireThat(typeof v==='boolean','Проверь флаг');
  else requireThat(Number.isFinite(v)&&(k==='weight'||Number.isInteger(v))&&v>=((k==='deltaW'||k==='deltaH')?-99:0),'Проверь значение поля');
}
function buildChanges(current,lines){
  const seen=new Set(),updates=new Map();
  requireThat(lines.length>0,'Нужен выбор полей');
  for(const line of lines){
    const {gameId,key,action,game:observed,editor:value,edition}=line;
    requireThat(modelKeys.includes(key)&&['push','pull','agree'].includes(action),'Недоступное действие');
    const doc=current.get(gameId);
    requireThat(doc&&doc.id===line.id&&doc.edition===edition,'Сменился сборник. Повтори сравнение.');
    requireThat(!seen.has(gameId+'#'+key),'Повторная правка поля');
    seen.add(gameId+'#'+key);
    requireThat(same(doc.values[key],observed),'В Foundry уже изменилось поле у '+doc.name+'. Повтори сравнение.');
    if(action!=='push')continue;
    validateValue(key,value);
    updates.set(gameId,{...(updates.get(gameId)??{_id:gameId}),...patchFor(key,value)});
  }
  return [...updates.values()];
}
async function applyModels({room,lines,unlock}){
  const pack=requirePack();
  requireThat(room===roomKey(),'Связь с другим миром');
  const current=new Map((await models()).models.map(doc=>[doc.gameId,doc]));
  const updates=buildChanges(current,lines);
  if(!updates.length)return {written:0};
  const wasLocked=pack.locked;
  requireThat(!wasLocked||unlock,'Сборник заблокирован. Разреши временную разблокировку.');
  try{
    if(wasLocked)await pack.configure({locked:false});
    const latest=new Map((await models()).models.map(doc=>[doc.gameId,doc]));
    const checked=buildChanges(latest,lines);
    requireThat(game.user.isGM&&!pack.locked,'Нет прав на обновление сборника');
    const written=await Item.implementation.updateDocuments(checked,{pack:packId});
    requireThat(written.length===updates.length,'Не все записи сохранены. Повтори сравнение.');
    const after=new Map(written.map(doc=>[doc.id,modelData(doc)]));
    for(const l of lines.filter(l=>l.action==='push')){
      requireThat(same(after.get(l.gameId)?.values[l.key],l.editor),'Система скорректировала значение. Повтори сравнение.');
    }
    return {written:written.length};
  }finally{if(wasLocked&&!pack.locked)await pack.configure({locked:true})}
}
async function changeProtection({uuid,before,value}){
  const entry=availableItems().get(uuid);
  requireThat(entry&&entry.target.protected===before&&typeof value==='boolean','Состояние защиты изменилось');
  await entry.doc.setFlag(provider,'protected',value);
  return {uuid,value};
}
function checkedItem({room,uuid,id,values,assembly}){
  const entry=availableItems().get(uuid);
  requireThat(room===roomKey()&&entry&&entry.target.id===id,'Вещь перемещена или связана с другой моделью');
  requireThat(same(entry.target.values,values)&&same(entry.target.assembly,assembly),'Поля вещи уже изменились. Прочитай экземпляры заново.');
  return entry;
}
async function detachItem(request){
  const {doc,target}=checkedItem(request);
  requireThat(!target.unique&&!target.protected,'Вещь уже отделена или защищена');
  const id='Local.'+crypto.randomUUID().replaceAll('-','').slice(0,16);
  await doc.update({['flags.'+provider+'.unique']:true,['flags.'+provider+'.modelId']:id,['flags.'+provider+'.parent']:target.id});
  requireThat(assignment(doc)===id,'Не удалось отделить вещь');
  return {id,uuid:doc.uuid};
}
function checkUnique(request){
  const {target}=checkedItem(request);
  requireThat(target.unique&&target.parent===request.parent,'Вещь уже не связана с этим оригиналом');
  return {id:target.id};
}
async function updateInstances({room,changes}){
  requireThat(room===roomKey()&&changes.length,'Требуется выбор вещей и полей этого мира');
  const modelsById=new Map((await models()).models.map(doc=>[doc.gameId,doc]));
  const items=availableItems(),patches=new Map();
  for(const change of changes){
    const {uuid,gameId,key,before,after}=change;
    requireThat(itemKeys.includes(key),'Поле находится вне модели');
    const model=modelsById.get(gameId),info=items.get(uuid);
    requireThat(model&&info&&model.id===info.target.id&&model.type===info.target.type,'Изменилось соответствие вещи');
    const {target,doc}=info;
    requireThat(!target.protected&&!target.unique,'Вещь защищена или отделена от модели');
    requireThat(same(target.values[key],before),'Экземпляр изменён после просмотра');
    requireThat(same(key==='tags'?model.tags:model.values[key],after),'Изменился сборник. Повтори сравнение.');
    if(!patches.has(uuid))patches.set(uuid,{doc,patch:{},selected:new Set()});
    const group=patches.get(uuid);
    requireThat(!group.selected.has(key),'Повторная правка экземпляра');
    group.selected.add(key);
    if(key==='tags'){
      group.patch['flags.'+scope+'.tags']=model.tags;
      const overrides=doc.getFlag(provider,'tagVisibility')??{};
      for(const tag of Object.keys(overrides))if(!model.tags.some(t=>t.id===tag))group.patch['flags.'+provider+'.tagVisibility.-='+tag]=null;
    }else {
      validateValue(key,after);Object.assign(group.patch,patchFor(key,after));
    }
  }
  let written=0;
  try{
    for(const [uuid,{doc,patch}] of patches){
      const live=await fromUuid(uuid);
      requireThat(game.user.isGM&&live===doc&&!live.getFlag(provider,'protected')&&!live.getFlag(provider,'unique')&&!flagData(live)?.unique,'Вещь перемещена или защищена');
      const current={...valuesOf(live.toObject()),tags:flagData(live).tags??[]};
      for(const change of changes.filter(c=>c.uuid===uuid)){
        requireThat(same(current[change.key],change.before),'Вещь изменилась во время применения');
      }
      await doc.update(patch);
      written++;
    }
    return {written};
  }catch(e){throw new Error(e.message+' Уже обработано вещей · '+written+'. Сравни ещё раз перед продолжением.')}
}
export const catalogService={id:provider,version:'0.2.0',queries:{models,instances,checkUnique},commands:{applyModels,updateInstances,changeProtection,detachItem}};
