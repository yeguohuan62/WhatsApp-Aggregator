'use strict';

function parseAccountProxy(input) {
  const value = String(input ?? '').trim();
  if (!value) return { enabled: false, proxyUrl: '', proxyRules: '' };
  if (value.length > 512) throw new Error('代理地址不能超过512个字符');

  let url;
  try { url = new URL(value); } catch { throw new Error('代理地址格式无效'); }
  const protocol = url.protocol.toLowerCase();
  if (protocol !== 'http:' && protocol !== 'socks5:') {
    throw new Error('目前仅支持 HTTP 和 SOCKS5 代理');
  }
  if (!url.hostname || url.username || url.password || url.search || url.hash ||
      (url.pathname && url.pathname !== '/')) {
    throw new Error('代理地址不能包含用户名、密码、路径、查询参数或片段');
  }
  if (!url.port) throw new Error('请在代理地址中明确填写端口');
  const port = Number(url.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('代理端口必须在1至65535之间');
  }

  const host = url.hostname.includes(':') ? `[${url.hostname.replace(/^\[|\]$/g, '')}]` : url.hostname;
  const proxyUrl = `${protocol}//${host}:${port}`;
  const proxyRules = protocol === 'http:'
    ? `http=${host}:${port};https=${host}:${port}`
    : `socks=socks5://${host}:${port}`;
  return { enabled: true, proxyUrl, proxyRules };
}

module.exports = { parseAccountProxy };
