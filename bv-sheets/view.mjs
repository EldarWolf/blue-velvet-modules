import { attributes,skillName,trackLimit } from './service.mjs';

const scope='bv-editor-preview';
const ranges={close:'Близкая',medium:'Средняя',long:'Дальняя',extreme:'Предельная'};
const zones={head:'Голова',torso:'Торс',armL:'Левая рука',armR:'Правая рука',legL:'Левая нога',legR:'Правая нога'};
const names={weapon:'Оружие',ammo:'Боеприпасы',weapon_mod:'Детали оружия',apparel:'Экипировка',apparel_mod:'Детали экипировки',consumable:'Расходники',
  miscellany:'Разное',books_and_magz:'Книги и журналы',robot_armor:'Броня робота',robot_mod:'Модули робота',power_armor:'Силовая броня'};
const num=(n,def=0)=>Number.isFinite(Number(n))?Number(n):def;
const show=n=>num(n).toLocaleString('ru-RU',{maximumFractionDigits:3});
export function rollAvailable(actor){
  return !!actor&&!actor.pack&&actor.isOwner&&['character','npc'].includes(actor.type)&&typeof actor.blueVelvetAttack==='function';
}
function ammoLabel(actor,item){
  const ammo=item.system.ammo;
  if(!actor)return ammo||'';
  if(!ammo)return item.system.consumedOnUse?'В запасе · '+item.system.quantity:'';
  const stock=item.shotsAvailable??0;
  if(actor.type==='npc')return ammo+' · условный запас';
  const automatic=game.settings.get(game.system.id,'automaticAmmunitionCalculation');
  return ammo+' · '+stock+(automatic?' шт.':' · вручную');
}
function gun(item,actor){
  const s=item.system;
  const rawDamage=num(s.damage?.rating);
  const damage=actor?num(item.currentWeaponDamage):rawDamage;
  const broken=!!item.isWeaponBroken;
  const disabled=broken||!rollAvailable(actor);
  return {id:item.id,name:item.name,img:item.img,damage:Math.max(0,damage),rawDamage,broken,disabled,
    range:ranges[s.range]??s.range,tear:num(s.tear),rate:num(s.fireRate),ammo:ammoLabel(actor,item),
    automatic:actor?.type==='character'&&game.settings.get(game.system.id,'automaticAmmunitionCalculation'),
    ammoPerShot:num(s.ammoPerShot),cost:show(s.cost),weight:show(s.weight),
    protected:item.flags['bv-catalog']?.protected,unique:item.flags['bv-catalog']?.unique||item.flags[scope]?.unique};
}
function skillData(item,actor){
  const key=item.system.defaultAttribute;
  const value=num(item.system.value),special=num(actor.system.attributes[key]?.value);
  return {id:item.id,name:skillName(item),attribute:attributes[key]?.[0],tag:item.system.tag,value,target:special+value,
    tooltip:skillName(item)+' · '+(attributes[key]?.[1]??key)+' '+special+' + навык '+value+(item.system.tag?' · основной навык':'')};
}
function track(actor,field,name,raw,icon){
  const value=num(raw),max=trackLimit(actor,field);
  return {value,field,name,icon,max:field==='health.value'?max:null,less:value>0,more:value<max};
}
export function actorView(actor,tab){
  const s=actor.system,npc=actor.type==='npc';
  const weapons=[],skills=[],inventory=[],perks=[];
  for(const item of actor.items){
    if(item.type==='skill'){skills.push(skillData(item,actor));continue}
    if(item.type==='weapon')weapons.push(gun(item,actor));
    if(item.type==='weapon'||names[item.type])inventory.push({id:item.id,name:item.name,img:item.img,kind:names[item.type],
      qty:item.system.quantity??1,weight:show(item.system.weight),equipped:!!item.system.equipped});
    else perks.push({id:item.id,name:item.localizedName||item.name,img:item.img});
  }
  skills.sort((a,b)=>a.name.localeCompare(b.name,'ru'));
  const load=num(s.carryWeight.total),limit=num(s.carryWeight.value);
  const health=num(s.health.value),maximum=num(s.health.max);
  const points=game.settings.get(game.system.id,'partyAP');
  const role=npc?'NPC':'Персонаж';
  return {npc,name:actor.name,role,level:s.level.value,art:actor.img&&!actor.img.endsWith('mystery-man.svg')?actor.img:null,
    initials:actor.name.trim().slice(0,1).toUpperCase(),skills,weapons,inventory,perks,
    groupAP:points,main:tab==='main',gear:tab==='gear',abilities:tab==='abilities',
    tracks:[track(actor,'health.value','Здоровье',health,'heart-pulse'),track(actor,'radiation','Радиация',s.radiation,'radiation'),
      track(actor,'luckPoints','Удача',s.luckPoints,'clover')],
    healthPercent:maximum>0?Math.max(0,Math.min(100,100*health/maximum)):0,
    defense:s.defense.value,initiative:s.initiative.value,load:show(load),capacity:show(limit),overload:load>limit,
    caps:show(s.currency?.caps),canRoll:rollAvailable(actor),
    zones:Object.entries(zones).map(([key,name])=>{
      const part=s.body_parts?.[key],dr=part?.resistance;
      return {name,physical:dr?.physical??'—',energy:dr?.energy??'—',rad:dr?.radiation??'—',hits:part?.injuryOpenCount??0};
    }),
    special:Object.entries(attributes).map(([key,[code,name]])=>({name,code,value:s.attributes[key]?.value??'—'}))};
}
function layerView(name,properties,layout){
  const transform=layout?.transform??{},mask=transform.mask;
  return {name,img:properties?.layerImage,dx:num(properties?.deltaW),dy:num(properties?.deltaH),
    order:num(transform.order,1),x:num(transform.x),y:num(transform.y),scale:num(transform.scale,100)/100,
    angle:num(transform.angle),pivotX:num(transform.pivotX,50),pivotY:num(transform.pivotY,50),
    mask:mask?{x:num(mask.x)*8,y:num(mask.y)*5,w:num(mask.w)*8,h:num(mask.h)*5}:null};
}
export async function weaponView(item){
  const flags=item.flags[scope]??{},props=flags.properties??{};
  const links=Array.isArray(flags.assembly)?[...new Set(flags.assembly)]:[];
  const parts=await Promise.all(links.map(async uuid=>{
    if(typeof uuid!=='string'||!/^Compendium\.bv-editor-preview\.items\.Item\.[a-zA-Z0-9]{16}$/.test(uuid))return null;
    const layout=flags.layout?.find(l=>l.part===uuid);
    const cached=flags.renderParts?.find(l=>l.uuid===uuid);
    if(cached)return layerView(cached.name,cached,layout);
    if(!game.user.isGM)return null;
    const doc=await fromUuid(uuid).catch(()=>null);
    if(!doc||doc.type!=='weapon_mod'||!doc.visible)return null;
    return layerView(doc.name,doc.flags[scope]?.properties,layout);
  }));
  const present=parts.filter(Boolean);
  const layers=present.filter(p=>p.img).sort((a,b)=>a.order-b.order);
  const masks=layers.map(part=>part.mask).filter(Boolean);
  const dims=(k,d)=>Math.max(1,num(props[k])+present.reduce((sum,p)=>sum+p[d],0));
  const size=props.width&&props.height?dims('width','dx')+' × '+dims('height','dy'):null;
  const mods=Object.values(item.system.mods??{}).filter(m=>m?.type==='weapon_mod'&&m.system?.attached).map(m=>m.name);
  return {...gun(item,item.actor),owner:item.actor?.name,layers,masks,maskId:'bv-mask-'+foundry.utils.randomID(),
    installed:[...new Set([...mods,...present.map(p=>p.name)])],missing:links.length-present.length,
    art:props.baseImage||item.img,size,canRoll:rollAvailable(item.actor),npc:item.actor?.type==='npc',hasActor:!!item.actor};
}
