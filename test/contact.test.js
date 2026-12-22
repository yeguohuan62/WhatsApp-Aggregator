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
  const main = {querySelector:()=>({querySelector:()=>({textContent:'Delfina'})}),
    querySelectorAll:()=>[{dataset:{id:'false_5491112345678@c.us_A1'}}]};
  const info = vm.runInNewContext('('+readContact.toString()+')()', {document:{querySelector:s=>s==='#main'?main:null}});
  assert.equal(info.number,'+5491112345678');
});
