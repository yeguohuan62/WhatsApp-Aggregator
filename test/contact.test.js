const test = require('node:test');
const assert = require('node:assert/strict');
const {details,readContact} = require('../src/contact');
test('Argentina number maps to local time, hidden ID stays private',()=>{
  const info = details({number:'+5491112345678'});
  assert.equal(info.region,'阿根廷');
  assert.equal(info.zone,'America/Argentina/Buenos_Aires');
  const hidden = details({contact:'123456789@lid'});
  assert.equal(hidden.number,'');
  assert.equal(hidden.zone,'');
  assert.equal(hidden.id,'123456789@lid');
});
test('direct chat header uses phone JID even for named contacts',()=>{
  const vm = require('node:vm');
  const main = {querySelector:()=>({querySelector:s=>s.startsWith('span')?{textContent:'Delfina'}:null}),
    querySelectorAll:()=>[{dataset:{id:'false_5491112345678@c.us_A1'}}]};
  const info = vm.runInNewContext('('+readContact.toString()+')()', {document:{querySelectorAll:()=>[],querySelector:s=>s==='#main'?main:null}});
  assert.equal(info.number,'+5491112345678');
});
test('group never uses the group ID as phone and allows selecting a sender',()=>{
  const row = {dataset:{id:'false_120000000@g.us_ABC_5491112345678@c.us'},querySelector:()=>null};
  const main = {querySelector:()=>({querySelector:()=>null}),querySelectorAll:()=>[row]};
  const ctx = {window:{},document:{querySelectorAll:()=>[],querySelector:s=>s==='#main'?main:null,addEventListener:(_,fn)=>{ctx.select=fn;}}};
  const run = ()=>require('node:vm').runInNewContext('('+readContact.toString()+')()',ctx);
  assert.equal(run().number,'');
  ctx.select({target:{closest:()=>row}});
  assert.equal(run().number,'+5491112345678');
});
test('private LID chat reads number from incoming sender metadata without searching unrelated chats',()=>{
  const sender = {getAttribute:()=> '[17:04, 22/12/2026] +54 9 11 1234-5678: '};
  const main = {querySelector:()=>({querySelector:s=>s.startsWith('span')?{textContent:'Contacto'}:null,querySelectorAll:()=>[]}),
    querySelectorAll:s=>s==='[data-id]'?[{dataset:{id:'false_123456789@lid_x'}}]:[sender]};
  const ctx={document:{querySelector:s=>s==='#main'?main:null}};
  const info=require('node:vm').runInNewContext('('+readContact.toString()+')(false)',ctx);
  assert.equal(info.number,'+5491112345678');
});
