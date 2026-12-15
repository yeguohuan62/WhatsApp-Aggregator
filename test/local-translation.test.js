const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTranslationInsertScript, translateSpanishToChinese, pythonExecutable } = require('../src/local-translation');

test('translation insertion uses textContent and locates only incoming message nodes', () => {
  const script = buildTranslationInsertScript('msg-1', '<img src=x onerror=alert(1)>');
  assert.match(script, /div\.message-in/);
  assert.match(script, /textContent/);
  assert.match(script, /zq-translation-result/);
  assert.doesNotMatch(script, /innerHTML/);
});

test('translation insertion safely JSON-encodes message ids and translation strings', () => {
  const script = buildTranslationInsertScript('id";alert(1);//', '你好\n测试');
  assert.match(script, /id\\\";alert/);
  assert.match(script, /\\n测试/);
});

test('local translator rejects invalid input without invoking an external service', async () => {
  await assert.rejects(
    translateSpanishToChinese({ text: '   ', userDataPath: '/nonexistent' }),
    /待翻译消息无效/
  );
});

test('python executable is only returned when the app-local venv exists', () => {
  assert.equal(pythonExecutable('/path/that/does/not/exist'), null);
});
