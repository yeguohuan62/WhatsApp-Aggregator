const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTranslationInsertScript, translateSpanishToChinese, pythonExecutable } = require('../src/local-translation');

test('translation insertion uses textContent and targets incoming message nodes', () => {
  const script = buildTranslationInsertScript('msg-1', '<img src=x onerror=alert(1)>');
  assert.ok(script.includes('div.message-in'));
  assert.match(script, /textContent/);
  assert.match(script, /zq-translation-result/);
  assert.doesNotMatch(script, /innerHTML/);
});

test('translation insertion JSON-encodes message ids and translation strings', () => {
  const script = buildTranslationInsertScript('id";alert(1);//', '你好\n测试');
  assert.ok(script.includes(JSON.stringify('id";alert(1);//')));
  assert.ok(script.includes(JSON.stringify('你好\n测试')));
});

test('local translator rejects invalid input before checking local model installation', async () => {
  await assert.rejects(translateSpanishToChinese({ text: '   ', userDataPath: '/missing' }), /待翻译消息无效/);
});

test('python executable is absent when app-local virtual environment is absent', () => {
  assert.equal(pythonExecutable('/definitely/missing/path'), null);
});
