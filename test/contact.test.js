const test = require('node:test');
const assert = require('node:assert/strict');
const {details,readContact,parseManualPhone} = require('../src/contact');
test('Argentina number maps to local time, hidden ID stays private',()=>{
  const info = details({number:'+5491112345678'});
  assert.equal(info.region,'阿根廷');
  assert.equal(info.zone,'America/Argentina/Buenos_Aires');
  const hidden = details({contact:'123456789@lid'});
  assert.equal(hidden.number,'');
  assert.equal(hidden.zone,'');
  assert.equal(hidden.id,'');
});
test('does not read phone numbers from internal chat identifiers',()=>{
  const vm = require('node:vm');
  const main = {querySelector:()=>({querySelector:s=>s.startsWith('span')?{textContent:'Delfina'}:null}),
    querySelectorAll:()=>[{dataset:{id:'false_5491112345678@c.us_A1'}}]};
  const info = vm.runInNewContext('('+readContact.toString()+')()', {document:{querySelectorAll:()=>[],querySelector:s=>s==='#main'?main:null}});
  assert.equal(info.number,'');
});
test('does not read group participant identifiers or message DOM',()=>{
  const row = {dataset:{id:'false_120000000@g.us_ABC_5491112345678@c.us'},querySelector:()=>null};
  const main = {querySelector:()=>({querySelector:()=>null}),querySelectorAll:()=>[row]};
  const ctx = {window:{},document:{querySelectorAll:()=>[],querySelector:s=>s==='#main'?main:null}};
  const run = ()=>require('node:vm').runInNewContext('('+readContact.toString()+')()',ctx);
  assert.equal(run().number,'');
});
test('reads number only from visible contact information panel text',()=>{
  const panel={innerText:'Teléfono\n+54 9 11 1234-5678',getClientRects:()=>[{}],closest:()=>null};
  const header={querySelector:s=>s.startsWith('span')?{textContent:'Contacto'}:null};
  const main={querySelector:()=>header};
  const ctx={innerHeight:700,document:{querySelector:s=>s==='#main'?main:null,querySelectorAll:s=>s==='#main'?[]:[panel]}};
  const info=require('node:vm').runInNewContext('('+readContact.toString()+')(false)',ctx);
  assert.equal(info.number,'+5491112345678');
});
test('manual phone entry parses country, region and timezone',()=>{
  const parsed=parseManualPhone('+54 9 11 1234-5678');
  assert.equal(parsed.region,'阿根廷');
  assert.equal(parsed.zone,'America/Argentina/Buenos_Aires');
  assert.equal(parsed.number,'+5491112345678');
});
