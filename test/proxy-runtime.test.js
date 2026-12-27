const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createProxyRuntime } = require('../src/proxy-runtime');
function runtime() {
  const app = new EventEmitter();
  const safeStorage = {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString: value => Buffer.from(value),
    decryptString: value => value.toString()
  };
  return { app, proxy:createProxyRuntime({ app, safeStorage }) };
}
function fakeSession() {
  return {
    config:null, closed:0, cleared:0,
    async setProxy(config) { this.config = config; },
    async closeAllConnections() { this.closed++; },
    async clearAuthCache() { this.cleared++; }
  };
}
test('configured session is fixed-only, no implicit bypass; unrelated account stays unchanged', async () => {
  const { proxy, app } = runtime();
  const a = fakeSession(), b = fakeSession();
  await proxy.apply(a,{proxyUrl:'https://proxy-a.test:443'});
  await proxy.apply(b,{proxyUrl:'http://proxy-b.test:8080'});
  assert.deepEqual(a.config,{mode:'fixed_servers',proxyRules:'https://proxy-a.test:443',proxyBypassRules:'<-loopback>'});
  assert.equal(b.config.proxyRules,'http://proxy-b.test:8080');
  await proxy.apply(a,{proxyUrl:'https://proxy-a.test:443'});
  assert.equal(a.closed,1);
  await proxy.apply(a,{proxyUrl:'https://proxy-a.test:443',proxyEnabled:false});
  assert.deepEqual(a.config,{mode:'system'});
  assert.equal(b.closed,1);
  app.emit('before-quit');
});
test('proxy challenges use credentials only for matching session, endpoint and first attempt', async () => {
  const { proxy, app } = runtime();
  const a = fakeSession(), b = fakeSession();
  await proxy.apply(a,{proxyUrl:'http://proxy.test:8080',proxyAuth:proxy.encrypt({username:'account-a',password:'pass-a'})});
  await proxy.apply(b,{proxyUrl:'http://proxy.test:8080',proxyAuth:proxy.encrypt({username:'account-b',password:'pass-b'})});
  const challenge = {isProxy:true,host:'proxy.test',port:8080};
  function login(session, info=challenge, firstAuthAttempt=true) {
    let result;
    app.emit('login',{preventDefault(){}},{session},{firstAuthAttempt},info,(...args)=>{result=args;});
    return result;
  }
  assert.deepEqual(login(a),['account-a','pass-a']);
  assert.deepEqual(login(b),['account-b','pass-b']);
  assert.deepEqual(login(a,{...challenge,host:'other.test'}),[]);
  assert.deepEqual(login(a,challenge,false),[]);
  assert.equal(login(a,{...challenge,isProxy:false}),undefined);
  app.emit('before-quit');
});
test('failed proxy activation never calls system mode', async () => {
  const { proxy } = runtime();
  const calls = [];
  const ses = fakeSession();
  ses.setProxy = async cfg => {calls.push(cfg); throw Error('failure');};
  await assert.rejects(proxy.apply(ses,{proxyUrl:'http://proxy.test:8080'}));
  assert.deepEqual(calls.map(c=>c.mode),['fixed_servers']);
});
