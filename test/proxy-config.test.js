const test = require('node:test');
const assert = require('node:assert/strict');
const { parseAccountProxy } = require('../src/proxy-config');

test('empty proxy selects system proxy mode', () => {
  assert.deepEqual(parseAccountProxy(''), { enabled: false, proxyUrl: '', proxyRules: '' });
});

test('normalizes HTTP and SOCKS5 proxies into Electron rules', () => {
  assert.deepEqual(parseAccountProxy('http://127.0.0.1:8080'), {
    enabled: true, proxyUrl: 'http://127.0.0.1:8080',
    proxyRules: 'http://127.0.0.1:8080'
  });
  assert.equal(parseAccountProxy('socks5://proxy.example.com:1080').proxyRules,
    'socks5://proxy.example.com:1080');
});

test('keeps two account proxy configurations independent', () => {
  const accountA = parseAccountProxy('http://127.0.0.1:8080');
  const accountB = parseAccountProxy('socks5://127.0.0.1:1080');
  assert.notEqual(accountA.proxyRules, accountB.proxyRules);
  assert.equal(parseAccountProxy('').enabled, false);
});

test('rejects unsupported schemes, credentials, paths and invalid ports', () => {
  for (const value of [
    'ftp://proxy.example.com:21',
    'http://user:pass@proxy.example.com:8080',
    'http://proxy.example.com:8080/path',
    'http://proxy.example.com',
    'http://proxy.example.com:99999',
    'javascript:alert(1)'
  ]) assert.throws(() => parseAccountProxy(value));
});

test('HTTPS proxy and explicit default ports are accepted', () => {
  assert.equal(parseAccountProxy('https://PROXY.example.com:443').proxyRules, 'https://proxy.example.com:443');
  assert.equal(parseAccountProxy('http://proxy.example.com:80').proxyUrl, 'http://proxy.example.com:80');
  assert.equal(parseAccountProxy('socks5://[::1]:1080').proxyUrl, 'socks5://[::1]:1080');
});
test('credentials never appear in account list and proxy challenge matches only assigned endpoint', () => {
  const { publicAccount, proxyIsEnabled, matchesProxyChallenge, normalizeCredentials } = require('../src/proxy-config');
  const original = {id:'a',proxyUrl:'https://proxy.example.com:443',proxyAuth:'ciphertext'};
  assert.deepEqual(publicAccount(original), {id:'a',proxyUrl:original.proxyUrl,proxyEnabled:true,hasProxyAuth:true});
  assert.equal(proxyIsEnabled({...original,proxyEnabled:false}), false);
  const info = {isProxy:true,host:'proxy.example.com',port:443};
  assert.equal(matchesProxyChallenge(original.proxyUrl,info), true);
  assert.equal(matchesProxyChallenge(original.proxyUrl,{...info,isProxy:false}), false);
  assert.equal(matchesProxyChallenge(original.proxyUrl,{...info,host:'other.example.com'}), false);
  assert.equal(matchesProxyChallenge(original.proxyUrl,{...info,port:80}), false);
  assert.throws(() => normalizeCredentials('a','x'.repeat(256),'socks5:'));
});
