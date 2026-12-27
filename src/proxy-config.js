'use strict';

function parseAccountProxy(input) {
  const value = String(input ?? '').trim();
  if (!value) return { enabled: false, proxyUrl: '', proxyRules: '' };
  if (value.length > 512) throw new Error('代理地址不能超过512个字符');
  const match = /^(https?|socks5):\/\/(\[[0-9a-f:.]+\]|[^\s:/@?#\\]+):(\d{1,5})\/?$/i.exec(value);
  if (!match) throw new Error('请输入 HTTP、HTTPS 或 SOCKS5 地址及端口，不要包含认证信息');
  const protocol = match[1].toLowerCase();
  const port = Number(match[3]);
  if (port < 1 || port > 65535) throw new Error('代理端口必须在1至65535之间');
  let url;
  try { url = new URL(protocol + '://' + match[2] + ':' + port); }
  catch { throw new Error('代理地址格式无效'); }
  if (!url.hostname || url.username || url.password) throw new Error('代理主机无效');
  const host = url.hostname.toLowerCase();
  const proxyUrl = protocol + '://' + host + ':' + port;
  // A single fixed proxy rule applies to all proxy-supported URL schemes.
  const proxyRules = proxyUrl;
  return { enabled: true, proxyUrl, proxyRules };
}

function proxyIsEnabled(account) {
  return Boolean(account.proxyUrl) && account.proxyEnabled !== false;
}
function normalizeCredentials(username, password, protocol) {
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password ||
      /[\u0000-\u001f\u007f]/.test(username + password) || username.length > 512 || password.length > 512) {
    throw new Error('请输入有效的代理用户名和密码');
  }
  if (protocol === 'socks5:' && (Buffer.byteLength(username) > 255 || Buffer.byteLength(password) > 255))
    throw new Error('SOCKS5 用户名和密码分别不能超过255字节');
  return { username, password };
}
function publicAccount(account) {
  const { proxyAuth, ...safe } = account;
  return { ...safe, proxyEnabled: proxyIsEnabled(account), hasProxyAuth: Boolean(proxyAuth) };
}
function proxyEndpoint(proxyUrl) {
  const url = new URL(proxyUrl);
  return { protocol: url.protocol, host: url.hostname.replace(/^\[|\]$/g, ''), port: Number(url.port || (url.protocol === 'https:' ? 443 : 80)) };
}
function matchesProxyChallenge(proxyUrl, info) {
  if (!info?.isProxy || !proxyUrl) return false;
  const { protocol, host, port } = proxyEndpoint(proxyUrl);
  return protocol !== 'socks5:' && host.toLowerCase() === String(info.host || '').replace(/^\[|\]$/g, '').toLowerCase() && port === Number(info.port);
}
module.exports = { parseAccountProxy, proxyIsEnabled, normalizeCredentials, publicAccount, proxyEndpoint, matchesProxyChallenge };
