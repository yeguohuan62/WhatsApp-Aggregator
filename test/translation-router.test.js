const test = require('node:test');
const assert = require('node:assert/strict');
const {normalize,createRouter,google} = require('../src/translation-router');
test('normalize voseo once without changing financial symbols, addresses or ambiguous terms',()=>{
  assert.equal(normalize('Podés el finde? SNDK La Plata verde https://site/q tb'), 'puedes el fin de semana? SNDK La Plata verde https://site/q también');
});
test('send only text with fixed options and join Google segments',async()=>{
  const route = createRouter(()=>assert.fail(), async (url,options)=>{
    const u = new URL(url);
    assert.equal(u.origin,'https://translate.googleapis.com');
    assert.deepEqual(Object.fromEntries(u.searchParams),{client:'gtx',sl:'es',tl:'zh-CN',dt:'t',q:'Hola & gracias'});
    assert.equal(options.credentials,'omit');
    return {ok:true,json:async()=>[[['你好'],['，谢谢']]]};
  });
  assert.deepEqual(await route('Hola & gracias'),{provider:'Google',text:'你好，谢谢'});
});
test('rate limiting pauses network retries and uses local translation',async()=>{
  let calls=0;
  const route = createRouter(async()=> '中文',async()=>{calls++;return {ok:false,status:429}});
  assert.equal((await route('hola')).provider,'本地');
  assert.equal((await route('gracias')).provider,'本地');
  assert.equal(calls,1);
});
test('timeouts, untranslated and malformed output all use local engine',async()=>{
  for(const request of [async()=>{throw new DOMException('Timeout','TimeoutError')},async()=>({ok:true,json:async()=>null}), async()=>({ok:true,json:async()=>[[['hola']]]})]){
    assert.deepEqual(await createRouter(async()=> '你好',request)('hola'),{provider:'本地',text:'你好'});
  }
});
