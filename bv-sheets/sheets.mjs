import { provider,sheetService } from './service.mjs';
import { actorView,weaponView,rollAvailable } from './view.mjs';
const { HandlebarsApplicationMixin }=foundry.applications.api;
const { ActorSheetV2,ItemSheetV2 }=foundry.applications.sheets;
const standard=new Map();
const active=new Set();

function kindOf(document){
  return document.documentName==='Item'&&document.type==='weapon'?'weapon':
    document.documentName==='Actor'&&['npc','character'].includes(document.type)?document.type:null;
}
function canSee(doc){
  return doc&&doc.visible&&(doc.isOwner||doc.testUserPermission(game.user,'OBSERVER'));
}
function openStock(document){
  if(!canSee(document))throw new Error('Нет доступа к листу');
  const Original=standard.get(kindOf(document));
  if(!Original)throw new Error('Штатный лист не зарегистрирован');
  const cached=Object.values(document.apps).find(app=>app instanceof Original);
  const sheet=cached??(document.sheet instanceof Original?document.sheet:new Original(document));
  sheet.render(true);
}
async function openBV(document){
  if(!canSee(document))throw new Error('Недостаточно прав на просмотр');
  const Name=variants[kindOf(document)];
  if(!Name)throw new Error('Пока доступны персонажи, NPC и оружие');
  const existing=Object.values(document.apps).find(app=>app instanceof Name);
  const sheet=existing??(document.sheet instanceof Name?document.sheet:new Name({document}));
  await sheet.render({force:true});
  sheet.bringToFront();
  return sheet;
}
async function send(sheet,element,action,params){
  if(!rollAvailable(sheet.actor))throw new Error('Для этого действия нужен владелец и форк Blue Velvet');
  if(sheet.processing)return;
  sheet.processing=true;
  element.disabled=true;
  try{
    await game.modules.get('bv-core').api.command(provider,action,crypto.randomUUID(),{...params,actor:sheet.actor.uuid});
  }finally{
    sheet.processing=false;
    if(element.isConnected)element.disabled=false;
  }
}
function command(callback){
  return async function(event,element){
    event.preventDefault();
    try{await callback(this,element)}
    catch(error){ui.notifications.error(error.message)}
  };
}
const actions={
  bvStock:command(sheet=>openStock(sheet.document)),
  bvRoll:command((sheet,el)=>send(sheet,el,'roll',{kind:el.dataset.kind,id:el.dataset.id??sheet.document.id})),
  bvAdjust:command((sheet,el)=>send(sheet,el,'adjust',{field:el.dataset.field,delta:Number(el.dataset.delta),before:Number(el.dataset.before)})),
  bvOpen:command(async(sheet,el)=>{
    const doc=sheet.actor.items.get(el.dataset.id);
    if(!doc||!canSee(doc))throw new Error('Вещь недоступна');
    if(doc.type==='weapon')await openBV(doc);
    else doc.sheet.render(true);
  }),
  bvSection:command(async(sheet,el)=>{
    sheet.section=el.dataset.section;
    await sheet.render();
  })
};
const common={actions,viewPermission:CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
  position:{width:840,height:740},window:{icon:'fa-solid fa-id-card',resizable:true},
  form:{closeOnSubmit:false,submitOnChange:false}};
function responsive(Base){
  return class extends Base {
    section='main';
    processing=false;
    async _onRender(context,options){
      await super._onRender(context,options);
      active.add(this);
      if(!this.isEditable){
        for(const el of this.element.querySelectorAll('[data-action="bvSection"],[data-action="bvStock"],[data-action="bvOpen"]'))el.disabled=false;
      }
      const controls=this.element.querySelectorAll('.bv-card button:not(:disabled)');
      if(options.isFirstRender||options.force)controls[0]?.focus({preventScroll:true});
    }
    _onClose(options){
      active.delete(this);
      return super._onClose(options);
    }
    async _prepareContext(options){
      const ctx=await super._prepareContext(options);
      if(!canSee(this.document))throw new Error('Нет доступа к документу');
      ctx.bv=this.document.documentName==='Actor'?actorView(this.document,this.section):await weaponView(this.document);
      return ctx;
    }
  };
}
class VelvetCharacter extends responsive(HandlebarsApplicationMixin(ActorSheetV2)){
  static DEFAULT_OPTIONS={...common,classes:['bv-view','bv-character']};
  static PARTS={card:{template:'modules/bv-sheets/actor.hbs',scrollable:['.bv-scroller']}};
}
class VelvetNpc extends VelvetCharacter {
  static DEFAULT_OPTIONS={classes:['bv-npc'],position:{width:522,height:590}};
}
class VelvetWeapon extends responsive(HandlebarsApplicationMixin(ItemSheetV2)){
  static DEFAULT_OPTIONS={...common,classes:['bv-view','bv-weapon'],position:{width:540,height:660},window:{icon:'fa-solid fa-crosshairs',resizable:true}};
  static PARTS={card:{template:'modules/bv-sheets/weapon.hbs',scrollable:['.bv-scroller']}};
}
const variants={character:VelvetCharacter,npc:VelvetNpc,weapon:VelvetWeapon};
function addShortcut(sheet,buttons){
  const doc=sheet.document??sheet.object;
  if(!doc||!kindOf(doc)||!canSee(doc)||buttons.some(b=>b.class==='bv-view-sheet'))return;
  buttons.unshift({label:'Blue Velvet',class:'bv-view-sheet',icon:'fas fa-id-card',
    onclick:()=>openBV(doc).catch(e=>ui.notifications.error(e.message))});
}
Hooks.once('init',()=>{
  const {DocumentSheetConfig}=foundry.applications.apps;
  for(const [type,cls] of Object.entries(variants)){
    const documentClass=type==='weapon'?CONFIG.Item.documentClass:CONFIG.Actor.documentClass;
    const label={character:'Персонаж',npc:'Компактный NPC',weapon:'Оружие'}[type];
    DocumentSheetConfig.registerSheet(documentClass,provider,cls,{types:[type],label:'Blue Velvet · '+label,makeDefault:false});
  }
});
Hooks.once('setup',()=>{
  const core=game.modules.get('bv-core')?.api;
  if(!core)throw new Error('Для листов Blue Velvet нужен активный bv-core');
  core.register(sheetService);
  game.modules.get(provider).api=Object.freeze({open:openBV});
});
Hooks.once('ready',()=>{
  for(const type of Object.keys(variants)){
    const document=type==='weapon'?CONFIG.Item:CONFIG.Actor;
    const stock=Object.entries(document.sheetClasses[type]??{}).find(([key])=>key.startsWith(game.system.id+'.'));
    if(stock)standard.set(type,stock[1].cls);
  }
  if(!CONFIG.Actor.documentClass.prototype.blueVelvetAttack&&game.user.isGM)
    ui.notifications.warn('В этой версии Fallout нет общего обработчика атаки. Для бросков установи тестовую сборку Blue Velvet.');
});
Hooks.on('getActorSheetHeaderButtons',addShortcut);
Hooks.on('getItemSheetHeaderButtons',addShortcut);
Hooks.on('updateSetting',setting=>{
  if(['partyAP','automaticAmmunitionCalculation','applyWearAndTearToWeaponDamage'].some(k=>setting.key===game.system.id+'.'+k))
    for(const sheet of active)if(sheet.rendered)sheet.render();
});
// Ammunition is a sibling document. Foundry renders the actor automatically,
// but a weapon's own open sheet also needs the new quantity.
function refreshGuns(item){
  if(!item.actor||item.type!=='ammo')return;
  for(const sheet of active)if(sheet.rendered&&sheet instanceof VelvetWeapon&&sheet.actor===item.actor)sheet.render();
}
for(const name of ['createItem','updateItem','deleteItem'])Hooks.on(name,refreshGuns);
