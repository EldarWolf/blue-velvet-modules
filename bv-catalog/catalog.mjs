import { catalogService } from './service.mjs';
import { provider } from './schema.mjs';

const channel='bv-catalog-1';
let windowElement;
function openCatalog(){
  if(!game.user?.isGM)throw new Error('Доступ только для мастера');
  if(windowElement?.open)return windowElement.focus();
  const dialog=document.createElement('dialog');
  windowElement=dialog;
  dialog.className='bv-editor-window';
  dialog.setAttribute('aria-label','Blue Velvet');
  dialog.innerHTML='<header><b>BLUE VELVET</b><span>Редактор предметов</span><button type="button" aria-label="Закрыть редактор" data-close>Закрыть</button></header>'+
    '<section><h2>Подключить локальный каталог</h2>'+
    '<p>Открой «Запустить редактор.cmd» на этом компьютере. В редакторе нажми «Foundry» и создай ссылку для адреса</p>'+
    '<code></code><p>Вставь сюда одноразовую ссылку из своего редактора. После подключения ты сам выберешь, что сравнивать и переносить.</p>'+
    '<label>Ссылка Blue Velvet<input type="url" autocomplete="off" spellcheck="false" placeholder="http://127.0.0.1:4717/embed/…" /></label>'+
    '<p role="alert"></p><button type="button" data-connect>Открыть редактор</button></section>';
  dialog.querySelector('code').textContent=location.origin;
  const field=dialog.querySelector('input'),error=dialog.querySelector('[role=alert]');
  const frame=document.createElement('iframe');
  frame.title='Каталог Blue Velvet';
  frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-downloads');
  frame.referrerPolicy='no-referrer';
  let origin;
  const pending=new Set();
  async function receive(event){
    const msg=event.data;
    if(!origin||event.origin!==origin||event.source!==frame.contentWindow||msg?.channel!==channel||
      msg.type!=='request'||typeof msg.id!=='string'||!game.user?.isGM)return;
    const {id,action,params}=msg;
    const respond=payload=>frame.contentWindow?.postMessage({channel,type:'response',id,...payload},origin);
    if(pending.has(id))return;
    pending.add(id);
    try{
      const api=game.modules.get('bv-core').api;
      let value;
      if(['models','instances','checkUnique'].includes(action))value=await api.query(provider,action,params);
      else if(['applyModels','updateInstances','changeProtection','detachItem'].includes(action))value=await api.command(provider,action,id,params);
      else throw new Error('Команда недоступна');
      respond({value});
    }catch(e){respond({error:e.message})}
    finally{pending.delete(id)}
  }
  function connect(){
    let link;
    try{
      link=new URL(field.value.trim());
      if(link.protocol!=='http:'||link.hostname!=='127.0.0.1'||!link.port||link.username||link.password||
        !/^\/embed\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(link.pathname)||link.search||link.hash)throw new Error();
    }catch{
      error.textContent='Нужна одноразовая ссылка локального редактора. Проверь адрес и порт.';field.focus();return;
    }
    origin=link.origin;
    window.addEventListener('message',receive);
    dialog.querySelector('section').remove();
    dialog.classList.add('bv-linked');
    frame.src=link.href;
    dialog.append(frame);
  }
  function close(){
    if(pending.size){
      ui.notifications.warn('Подожди завершения операции Blue Velvet');return;
    }
    dialog.close();
  }
  dialog.querySelector('[data-close]').onclick=close;
  dialog.querySelector('[data-connect]').onclick=connect;
  field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();connect()}});
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
  dialog.addEventListener('close',()=>{
    window.removeEventListener('message',receive);
    dialog.remove();windowElement=null;
  },{once:true});
  document.body.append(dialog);
  dialog.showModal();
  field.focus();
}
Hooks.once('setup',()=>{
  const api=game.modules.get('bv-core')?.api;
  if(!api)throw new Error('Для Blue Velvet нужен активный bv-core');
  api.register(catalogService);
  game.modules.get(provider).api=Object.freeze({open:openCatalog});
});
function addButton(app,element){
  if(!game.user?.isGM)return;
  const root=element instanceof HTMLElement?element:element?.[0];
  if(!root||root.querySelector('[data-bv-open]'))return;
  const header=root.querySelector('.directory-header, .header-actions, .directory-list')??root;
  const button=document.createElement('button');
  button.type='button';
  button.dataset.bvOpen='catalog';
  button.title='Редактор предметов Blue Velvet';
  button.innerHTML='<i class="fa-solid fa-book-open"></i> Blue Velvet';
  button.onclick=e=>{e.preventDefault();e.stopPropagation();openCatalog()};
  if(header.matches('.directory-list'))header.before(button);
  else header.prepend(button);
}
Hooks.on('renderCompendiumDirectory',addButton);
Hooks.once('ready',()=>{
  if(ui.compendium?.element)addButton(ui.compendium,ui.compendium.element);
});
