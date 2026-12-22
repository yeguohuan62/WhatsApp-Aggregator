const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
test('automatic translation and customer details replace manual toggle',()=>{
  const html = fs.readFileSync(require.resolve('../src/index.html'),'utf8');
  const js = fs.readFileSync(require.resolve('../src/renderer.js'),'utf8');
  assert.doesNotMatch(html,/translationToggle/);
  assert.doesNotMatch(js,/translationEnabledForUi/);
  assert.match(js,/waApp.scanIncoming/);
  for (const id of ['clientNote','clientTime','clientPhone','clientRegion']) assert.ok(html.includes(id));
});
