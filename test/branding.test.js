const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('both visible brand marks load the supplied dragon SVG', () => {
  const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
  assert.equal((html.match(/src="assets\/dragon-logo\.svg"/g) || []).length, 2);
  assert.match(html, /class="brand-icon"/);
  assert.match(html, /class="welcome-mark"/);
  const svg = fs.readFileSync(path.join(__dirname, '../src/assets/dragon-logo.svg'), 'utf8');
  assert.match(svg, /<circle[^>]+fill="#e32624"/);
  assert.match(svg, /<path[^>]+fill="#fff"/);
});

test('Windows installer icon is a valid 256x256 ICO', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
  assert.equal(pkg.build.win.icon, 'build/icon.ico');
  const ico = fs.readFileSync(path.join(__dirname, '../build/icon.ico'));
  assert.equal(ico.readUInt16LE(0), 0, 'ICO reserved field');
  assert.equal(ico.readUInt16LE(2), 1, 'ICO type field');
  assert.ok(ico.readUInt16LE(4) >= 1, 'ICO contains at least one image');
  const width = ico.readUInt8(6) || 256;
  const height = ico.readUInt8(7) || 256;
  assert.ok(width >= 256 && height >= 256, `ICO image must be at least 256x256; got ${width}x${height}`);
});
