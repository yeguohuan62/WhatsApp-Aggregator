const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '../src/style.css'), 'utf8');
const renderer = fs.readFileSync(path.join(__dirname, '../src/renderer.js'), 'utf8');
const main = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));

test('rounded application frame uses the shared macOS corner-radius tokens', () => {
  assert.match(css, /--radius-window:18px/);
  assert.match(css, /--radius-panel:14px/);
  assert.match(css, /--radius-card:12px/);
  assert.match(css, /--radius-control:10px/);
  assert.match(css, /\.shell\s*\{[^}]*border-radius:var\(--radius-window\)/s);
  assert.match(css, /\.shell\s*\{[^}]*overflow:hidden/s);
});

test('right utility panel has a persistent accessible collapse control', () => {
  assert.match(html, /id="toggleUtilityRail"/);
  assert.match(html, /class="utility-sidebar"/);
  assert.match(renderer, /wa-utility-rail-collapsed/);
  assert.match(renderer, /localStorage\.setItem\(COLLAPSE_KEY, String\(utilityCollapsed\)\)/);
  assert.match(renderer, /aria-expanded/);
  assert.match(css, /\.shell\.utility-collapsed \.utility-sidebar\s*\{\s*display:none/s);
});

test('native WhatsApp view bounds begin below the titlebar and follow the workspace', () => {
  assert.match(main, /y: 36/);
  assert.match(main, /ui:set-content-bounds/);
  assert.match(renderer, /contentEl\.getBoundingClientRect\(\)/);
  assert.match(main, /rightRail = managerLayoutWidths\.right === 0 \? 28/);
  assert.match(main, /height: Math\.max\(0, height - 36\)/);
});

test('independent proxy panel is collapsible, in utility sidebar and not in account dialog', () => {
  const rail = html.slice(html.indexOf('<aside class="utility-sidebar"'),html.indexOf('</aside>'));
  assert.match(rail, /<details id="accountProxyPanel" class="account-proxy-panel">/);
  assert.match(rail, /<summary>[\s\S]*独立代理/);
  assert.match(rail, /id="proxyTest"/);
  assert.match(rail, /id="proxyPassword" type="password"/);
  assert.doesNotMatch(html.slice(html.indexOf('<dialog id="accountDialog"'),html.indexOf('</dialog>')), /accountProxy|独立代理/);
  assert.match(renderer, /accounts\.find\(item => item\.id === activeId\)/);
  assert.match(main, /ipcMain\.handle\('proxy:save',[\s\S]*?assertTrustedManager\(event\)/);
  assert.match(main, /ipcMain\.handle\('proxy:test',[\s\S]*?assertTrustedManager\(event\)/);
});

test('glass phase 2 exposes GPU and accessibility fallbacks without touching the workspace surface', () => {
  assert.match(main, /ipcMain\.handle\('glass:capabilities'/);
  assert.match(renderer, /getGlassCapabilities\(\)/);
  assert.match(renderer, /glass-gpu-disabled/);
  assert.match(css, /--glass-blur/);
  assert.match(css, /prefers-reduced-transparency/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /glass-gpu-disabled \.glass-surface/);
  assert.doesNotMatch(css, /\.workspace\.glass-surface/);
});

test('offline translation is optional and excluded from the main installer', () => {
  assert.doesNotMatch(packageJson.scripts.dist, /bundle\.py/);
  assert.doesNotMatch(packageJson.scripts.publish, /bundle\.py/);
  assert.equal(packageJson.extraResources, undefined);
  assert.ok(packageJson.build.files.includes('!src/portable.py'));
  assert.match(fs.readFileSync(path.join(__dirname, '../scripts/desktop-check.js'), 'utf8'), /optional\/not installed/);
});
