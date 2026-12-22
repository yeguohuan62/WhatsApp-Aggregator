const test = require('node:test');
const assert = require('node:assert/strict');
const {translateHistory,parts} = require('../src/history');
test('more than 30 messages, cache across redraws, isolated by account',async()=>{
  let calls=0;
  const page={};
  const translate=async()=>({provider:'Google',text:String(++calls)});
  const run=(p,t)=>translateHistory(p,t,translate,()=>true);
  for(let i=0;i<85;i++) await run(page,'Hola '+i);
  assert.equal((await run(page,'Hola 0')).text,'1');
  assert.equal((await run({},'Hola 0')).text,'86');
});
test('long messages are split losslessly, cancelled and retried after failure',async()=>{
  const text='Hola 👋. '.repeat(1200);
  assert.equal(parts(text).join(''),text);
  const page={};
  assert.equal(await translateHistory(page,text,assert.fail,()=>false),null);
  await assert.rejects(translateHistory(page,text,async()=>{throw Error('offline')},()=>true));
  assert.equal((await translateHistory(page,text,async s=>({text:s,provider:'本地'}),()=>true)).text,text);
});
test('overlapping scans share an in-flight translation', async()=>{
  const page = {};
  let calls = 0;
  const route = async()=>({text:'谢谢',provider:String(++calls)});
  const run = ()=>translateHistory(page,'Gracias',route,()=>true);
  const [a,b] = await Promise.all([run(),run()]);
  assert.deepEqual(a,b);
  assert.equal(calls,1);
});
