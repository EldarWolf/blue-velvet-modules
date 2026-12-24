export const provider='bv-sheets';
export const attributes={str:['S','Сила'],per:['P','Восприятие'],end:['E','Выносливость'],cha:['C','Харизма'],
  int:['I','Интеллект'],agi:['A','Ловкость'],luc:['L','Удача']};
const names={Unarmed:'Без оружия',Athletics:'Атлетика',Science:'Наука',Sneak:'Скрытность',Pilot:'Пилотирование',
  Survival:'Выживание',Lockpick:'Взлом',Throwing:'Метание','Small Guns':'Лёгкое оружие',Medicine:'Медицина',
  Repair:'Ремонт',Speech:'Красноречие',Explosives:'Взрывчатка','Energy Weapons':'Энергооружие',
  'Melee Weapons':'Холодное оружие','Big Guns':'Тяжёлое оружие',Barter:'Бартер'};
export const skillName=skill=>names[skill.name]||skill.localizedName||skill.name;

function actorFor({actor:uuid}){
  const actor=fromUuidSync(uuid);
  if(!actor?.isOwner||actor.pack||!['character','npc'].includes(actor.type))throw new Error('Проверь доступ к персонажу');
  return actor;
}
function itemFor(actor,id,type){
  const item=actor.items.get(id);
  if(!item||item.type!==type)throw new Error('Этой вещи или навыка уже нет у персонажа');
  return item;
}
export async function roll(params){
  const actor=actorFor(params);
  const {kind,id}=params;
  if(kind==='skill'){
    const skill=itemFor(actor,id,'skill'),attribute=actor.system.attributes[skill.system.defaultAttribute];
    if(!attribute)throw new Error('У навыка нет основной характеристики');
    await actor.blueVelvetSkill(skill.localizedName||skill.name,skill.system.value,attribute.value,skill.system.tag);
  }else{
    const weapon=itemFor(actor,id,'weapon');
    if(kind==='attack')await actor.blueVelvetAttack(weapon);
    else if(kind==='damage')await actor.blueVelvetDamage(weapon);
    else throw new Error('Неизвестный тип броска');
  }
  // Rolls and their chat messages belong to the system. Never copy a Roll or a
  // Foundry Document to service consumers and never spend ammunition here.
  return {kind,id};
}
export function trackLimit(actor,key){
  const s=actor.system;
  switch(key){
    case 'health.value':return s.health.max;
    case 'radiation':return Number.MAX_SAFE_INTEGER;
    case 'luckPoints':return s.attributes.luc.value;
    default:throw new Error('Недоступная шкала');
  }
}
async function adjust(params){
  const actor=actorFor(params);
  const {field,delta,before}=params;
  const max=trackLimit(actor,field);
  const current=field.split('.').reduce((value,k)=>value[k],actor.system);
  if(![-1,1].includes(delta)||current!==before||!Number.isInteger(current))throw new Error('Значение уже изменилось, проверь шкалу');
  const next=current+delta;
  if(next<0||delta>0&&next>max)throw new Error('Достигнута граница шкалы');
  await actor.update({['system.'+field]:next});
  return {field,value:next};
}
export const sheetService={id:provider,version:'0.2.0',access:'actorOwner',commands:{roll,adjust}};
