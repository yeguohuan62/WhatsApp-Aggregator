const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../src/style.css'), 'utf8');
const renderer = fs.readFileSync(path.join(__dirname, '../src/renderer.js'), 'utf8');

test('right utility rail exposes Argentina Spanish to Chinese translation controls', () => {
  assert.match(html, /id="translationTitle">阿根廷语翻译/);
  assert.match(html, /西班牙语 → 中文/);
  assert.match(html, /id="translationToggle"/);
  assert.match(html, /你发送的消息不会翻译/);
});

test('translation preference is accessible, persistent, and defaults to enabled', () => {
  assert.match(html, /role="switch"/);
  assert.match(renderer, /wa-argentina-translation-enabled/);
  assert.match(renderer, /let enabled = true/);
  assert.match(renderer, /localStorage\.setItem\(KEY, String\(enabled\)\)/);
});

test('translation card follows the existing dark and light theme design', () => {
  assert.match(css, /\.translation-card\s*\{/);
  assert.match(css, /html\[data-theme="light"\] \.translation-card/);
});
