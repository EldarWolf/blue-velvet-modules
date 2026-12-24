// Local Foundry adapter. Publication of a service is explicit. No network
// requests, socket handlers, automatic transfers or elevated remote calls.
export function createCore(currentUser,actorFor=()=>null){
  const registry=new Map(),queues=new Map(),listeners=new Map(),completed=new Map();
  function requireGM(){
    const user=currentUser();
    if(!user?.isGM)throw new Error('Доступ только для мастера');
    return user;
  }
  function service(id){
    const value=registry.get(id);
    if(!value)throw new Error('Служба недоступна · '+id);
    return value;
  }
  function authorize(id,params){
    if(service(id).access==='gm')return requireGM();
    const user=currentUser(),actor=actorFor(params?.actor);
    if(!user||!actor||actor.pack||actor.documentName!=='Actor'||!actor.testUserPermission(user,'OWNER'))
      throw new Error('Этой командой может воспользоваться только владелец персонажа или мастер');
    return user;
  }
  function register({id,version,access='gm',queries={},commands={}}){
    if(!id||!version||registry.has(id)||!['gm','actorOwner'].includes(access))throw new Error('Неверная или повторная регистрация службы');
    registry.set(id,{id,version,access,queries:new Map(Object.entries(queries)),commands:new Map(Object.entries(commands))});
  }
  async function query(id,action,params={}){
    const user=authorize(id,params);
    const fn=service(id).queries.get(action);
    if(!fn)throw new Error('Нет такого запроса · '+action);
    const out=await fn(structuredClone(params),user);
    if(authorize(id,params).id!==user.id)throw new Error('Сменился пользователь');
    return structuredClone(out);
  }
  function command(id,action,requestId,params={}){
    const user=authorize(id,params);
    const fn=service(id).commands.get(action);
    if(!fn||!requestId||typeof requestId!=='string')throw new Error('Недопустимая команда');
    const key=[user.id,id,action,requestId].join('|');
    const args=structuredClone(params);
    const stamp=JSON.stringify(args);
    const old=completed.get(key);
    if(old){
      if(old.stamp!==stamp)throw new Error('Номер операции уже занят');
      return old.result.then(value=>structuredClone(value));
    }
    const queue=service(id).access==='actorOwner'?id+'|'+args.actor:id;
    const result=(queues.get(queue)??Promise.resolve()).then(async()=>{
      if(authorize(id,args).id!==user.id)throw new Error('Сменился пользователь');
      const response=structuredClone(await fn(args,user,requestId));
      for(const listener of listeners.get(id)??[]){
        try{listener({id,action,requestId})}catch(e){console.warn('Blue Velvet · ошибка обновления интерфейса',e)}
      }
      return response;
    });
    const tail=result.catch(()=>{completed.delete(key)});
    queues.set(queue,tail);
    completed.set(key,{stamp,result});
    tail.then(()=>{
      if(queues.get(queue)!==tail)return;
      queues.delete(queue);
      while(completed.size>100)completed.delete(completed.keys().next().value);
    });
    return result.then(value=>structuredClone(value));
  }
  function onChange(id,fn){
    requireGM();service(id);
    if(!listeners.has(id))listeners.set(id,new Set());
    listeners.get(id).add(fn);
    return ()=>listeners.get(id)?.delete(fn);
  }
  const status=()=>[...registry.values()].map(({id,version,access,queries,commands})=>({id,version,access,queries:[...queries.keys()],commands:[...commands.keys()]}));
  return Object.freeze({version:'0.2.0',register,query,command,onChange,status});
}
if(globalThis.Hooks)Hooks.once('init',()=>{
  game.modules.get('bv-core').api=createCore(()=>game.user,id=>typeof id==='string'?fromUuidSync(id):null);
});
