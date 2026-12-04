const test = require('node:test');
const assert = require('node:assert/strict');
const { parseAccountProxy } = require('../src/proxy-config');

test('empty proxy selects direct/system default mode', () => {
  assert.deepEqual(parseAccountProxy(''), { enabled: false, proxyUrl: '', proxyRules: '' });
});

test('normalizes HTTP and SOCKS5 proxies into Electron rules', () => {
  assert.deepEqual(parseAccountProxy('http://127.0.0.1:8080'), {
    enabled: true, proxyUrl: 'http://127.0.0.1:8080',
    proxyRules: 'http=127.0.0.1:8080;https=127.0.0.1:8080'
  });
  assert.equal(parseAccountProxy('socks5://proxy.example.com:1080').proxyRules,
    'socks=socks5://proxy.example.com:1080');
});

test('rejects unsupported schemes, credentials, paths and missing ports', () => {
  for (const value of [
    'ftp://proxy.example.com:21',
    'http://user:pass@proxy.example.com:8080',
    'http://proxy.example.com:8080/path',
    'http://proxy.example.com',
    'http://proxy.example.com:99999',
    'javascript:alert(1)'
  ]) assert.throws(() => parseAccountProxy(value));
});
