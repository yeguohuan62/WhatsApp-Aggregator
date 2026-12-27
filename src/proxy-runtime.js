'use strict';
const { parseAccountProxy, proxyIsEnabled, proxyEndpoint, normalizeCredentials, matchesProxyChallenge } = require('./proxy-config');
const { createSocksBridge } = require('./socks-proxy-bridge');

function createProxyRuntime({ safeStorage, net, app }) {
  const states = new Map();
  const queues = new Map();
  function ensureEncryption() {
    if (!safeStorage.isEncryptionAvailable() || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text'))
      throw new Error('系统安全存储不可用，无法保存代理认证信息');
  }
  function encrypt(credentials) {
    ensureEncryption();
    return safeStorage.encryptString(JSON.stringify(credentials)).toString('base64');
  }
  function decrypt(account) {
    if (!account.proxyAuth) return null;
    ensureEncryption();
    try {
      const data = JSON.parse(safeStorage.decryptString(Buffer.from(account.proxyAuth, 'base64')));
      return normalizeCredentials(data.username, data.password, proxyEndpoint(account.proxyUrl).protocol);
    } catch { throw new Error('无法解密代理认证，请重新输入用户名和密码'); }
  }
  function apply(ses, account) {
    const operation = (queues.get(ses) || Promise.resolve()).catch(() => {}).then(async () => {
      const configured = proxyIsEnabled(account);
      const key = JSON.stringify([configured, account.proxyUrl, account.proxyAuth]);
      if (states.get(ses)?.key === key) return;
      const old = states.get(ses);
      let bridge;
      try {
        const proxy = parseAccountProxy(account.proxyUrl);
        const credentials = configured ? decrypt(account) : null;
        if (configured && credentials && proxyEndpoint(proxy.proxyUrl).protocol === 'socks5:')
          bridge = await createSocksBridge({ ...proxyEndpoint(proxy.proxyUrl), ...credentials });
        await ses.clearAuthCache();
        states.set(ses, { key: null, proxyUrl: configured ? proxy.proxyUrl : '', credentials, bridge });
        await ses.setProxy(configured
          ? { mode: 'fixed_servers', proxyRules: bridge?.proxyRules || proxy.proxyRules, proxyBypassRules: '<-loopback>' }
          : { mode: 'system' });
        await ses.closeAllConnections();
        states.get(ses).key = key;
        old?.bridge?.close();
      } catch (error) {
        // Do not fall back to system/direct mode when an enabled proxy fails.
        bridge?.close();
        old?.bridge?.close();
        states.delete(ses);
        throw error;
      }
    });
    queues.set(ses, operation);
    operation.finally(() => { if (queues.get(ses) === operation) queues.delete(ses); }).catch(() => {});
    return operation;
  }
  function release(ses) {
    states.get(ses)?.bridge?.close();
    states.delete(ses);
  }
  function sendCredentials(ses, info, callback, firstAttempt = true) {
    const state = states.get(ses);
    if (firstAttempt && state?.credentials && matchesProxyChallenge(state.proxyUrl, info))
      callback(state.credentials.username, state.credentials.password);
    else callback();
  }
  app.on('login', (event, contents, details, info, callback) => {
    if (!info.isProxy || !contents || !states.has(contents.session)) return;
    event.preventDefault();
    sendCredentials(contents.session, info, callback, details.firstAuthAttempt);
  });
  app.on('before-quit', () => { for (const ses of states.keys()) release(ses); });

  // Isolated in-memory session, no WhatsApp cookies, no message contents.
  function check(ses) {
    return new Promise((resolve, reject) => {
      const started = Date.now();
      const req = net.request({ method: 'HEAD', url: 'https://web.whatsapp.com/', session: ses, redirect: 'manual', useSessionCookies: false });
      let attempted = false, finished = false;
      function done(error, statusCode) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        req.abort();
        if (error) reject(error);
        else if (statusCode >= 200 && statusCode < 400) resolve({ latency: Date.now() - started, statusCode });
        else reject(new Error('WhatsApp 返回 HTTP ' + statusCode));
      }
      const timer = setTimeout(() => done(new Error('连接检测超时（15秒）')), 15000);
      req.on('login', (info, callback) => { sendCredentials(ses, info, callback, !attempted); attempted = true; });
      req.on('redirect', status => done(null, status));
      req.on('response', res => done(null, res.statusCode));
      req.on('error', () => done(new Error('代理连接失败，请检查地址、端口和认证')));
      req.end();
    });
  }
  return { apply, release, encrypt, check };
}
module.exports = { createProxyRuntime };
