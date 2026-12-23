const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTranslationInsertScript, translateSpanishToChinese, pythonExecutable } = require('../src/local-translation');

test('translation insertion uses textContent and targets incoming message nodes', () => {
  const script = buildTranslationInsertScript('msg-1', '<img src=x onerror=alert(1)>');
  assert.ok(script.includes('div.message-in'));
  assert.match(script, /textContent/);
  assert.match(script, /zq-translation-result/);
  assert.match(script, /zq-translation-label/);
  assert.match(script, /zq-translation-text/);
  assert.match(script, /zqDirection/);
  assert.match(script, /message\.appendChild\(panel\)/);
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

test('offline translation follows the installed Spanish-English-Chinese model chain', () => {
  const fs = require('node:fs');
  const worker = fs.readFileSync(require.resolve('../src/local-translation-worker.py'), 'utf8');
  assert.match(worker, /translate\(text, "es", "en"\)/);
  assert.match(worker, /translate\(english, "en", "zh"\)/);
  assert.doesNotMatch(worker, /translate\(text, "es", "zh"\)/);
});

test('Windows setup bootstraps its own Python 3.11 runtime without requiring system Python', () => {
  const fs = require('node:fs');
  const script = fs.readFileSync(require.resolve('../src/setup-local-translation.ps1'), 'utf8');
  assert.match(script, /python-3\.11\.9-amd64\.exe/);
  assert.match(script, /python\.org\/ftp\/python\/3\.11\.9/);
  assert.match(script, /InstallAllUsers=0/);
  assert.match(script, /Include_pip=1/);
  assert.doesNotMatch(script, /Get-Command py -ErrorAction SilentlyContinue/);
});

test('PowerShell delegates model installation to a standalone Python file', () => {
  const fs = require('node:fs');
  const ps = fs.readFileSync(require.resolve('../src/setup-local-translation.ps1'), 'utf8');
  const py = fs.readFileSync(require.resolve('../src/install-translation-models.py'), 'utf8');
  assert.match(ps, /install-translation-models\.py/);
  assert.match(ps, /& \$Python \$ModelSetup/);
  assert.doesNotMatch(ps, /\$Setup = @'/);
  assert.match(py, /update_package_index/);
  assert.match(py, /\("es", "en"\)/);
  assert.match(py, /\("en", "zh"\)/);
});

test('main process copies the standalone model installer next to the PowerShell script', () => {
  const fs = require('node:fs');
  const main = fs.readFileSync(require.resolve('../src/main.js'), 'utf8');
  assert.match(main, /install-translation-models\.py/);
  assert.match(main, /fs\.copyFileSync\(modelSetupSource, modelSetupTarget\)/);
});

test('translation fallback CSS is injected into account views after main-frame navigation', () => {
  const fs = require('node:fs');
  const main = fs.readFileSync(require.resolve('../src/main.js'), 'utf8');
  assert.match(main, /TRANSLATION_FALLBACK_CSS/);
  assert.match(main, /contents\.insertCSS\(TRANSLATION_FALLBACK_CSS, \{ cssOrigin: 'user' \}\)/);
  assert.match(main, /did-start-navigation/);
  assert.match(main, /did-finish-load/);
  assert.match(main, /__zqTranslationCssInjected/);
  assert.match(main, /__zqTranslationCssPending/);
  assert.match(main, /contextIsolation: true/);
  assert.match(main, /nodeIntegration: false/);
  assert.match(main, /sandbox: true/);
});
