const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const scan = require('../src/visible-incoming');
const {buildTranslationInsertScript} = require('../src/local-translation');
test('existing visible incoming chat without data-id gets a translation, never outgoing or recycled text', () => {
  const source = {innerText:'Bueno. Luego veo. Estoy en la calle ahora.'};
  const body = {};
  let panel;
  const row = {
    dataset:{}, closest: () => null,
    querySelector: selector => selector === '.message-in' ? null : selector.startsWith(':scope') ? panel : source,
    getBoundingClientRect: () => ({width:250, top:20, bottom:80}),
    appendChild: child => { panel = child; }
  };
  const sent = {...row, dataset:{}, closest: selector => selector.includes('message-out') ? {} : null};
  const ctx = vm.createContext({crypto:require('node:crypto'), innerHeight:600, document:{
    querySelectorAll: () => [row, sent],
    createElement: () => ({style:{},append(){},querySelector:()=>body})
  }});
  const read = () => vm.runInContext('('+scan.toString()+')()',ctx);
  const item = read();
  assert.equal(item.text, source.innerText);
  assert.equal(sent.dataset.zqToken, undefined);
  const script = buildTranslationInsertScript(item.messageId,'好，我等会儿看。我现在在外面。',item.text);
  source.innerText = 'Otra cosa';
  assert.equal(vm.runInContext(script,ctx),false);
  source.innerText = item.text;
  assert.equal(vm.runInContext(script,ctx),true);
  assert.match(body.textContent,/外面/);
  assert.equal(read(),null);
});
