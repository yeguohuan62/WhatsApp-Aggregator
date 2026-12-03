const net = require('node:net');
const path = require('node:path');
const { fileURLToPath } = require('node:url');
const WA_ORIGIN = 'https://web.whatsapp.com';
const ACCOUNT_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
function isValidAccountId(id) { return typeof id === 'string' && ACCOUNT_ID_PATTERN.test(id); }
function isRefreshShortcut(input) {
  if (!input || input.type !== 'keyDown') return false;
  const key = String(input.key || '').toLowerCase();
  if (key === 'f5') return true;
  return key === 'r' && (input.control || input.meta) && !input.alt;
}
function createAccountPartition(id) {
  if (!isValidAccountId(id)) throw new Error('账号 ID 格式无效，已拒绝创建 Session');
  return `persist:wa-${id}`;
}
function isAllowedPermission(origin, permission, mediaTypes) {
  if (origin !== WA_ORIGIN) return false;
  if (permission === 'notifications') return true;
  if (permission === 'media') {
    if (mediaTypes === undefined) return true;
    return Array.isArray(mediaTypes) && mediaTypes.length > 0 &&
      mediaTypes.every(type => type === 'audio' || type === 'video');
  }
  return false;
}
function parseWhatsAppUnreadCount(title) {
  const value = String(title || '').trim();
  const patterns = [
    /^\((\d+)\)\s*WhatsApp/i,
    /WhatsApp\s*\((\d+)\)/i,
    /^(\d+)\s+unread\b/i,
    /(\d+)\s+unread\s+messages?\b/i
  ];
  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match) {
      const count = Number(match[1]);
      return Number.isSafeInteger(count) && count > 0 ? count : 0;
    }
  }
  return 0;
}
function isTrustedManagerUrl(frameUrl, expectedFilePath) {
  try {
    const url = new URL(frameUrl);
    return url.protocol === 'file:' && !url.search && !url.hash &&
      path.resolve(fileURLToPath(url)) === path.resolve(expectedFilePath);
  } catch { return false; }
}
function isPrivateOrLocalHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
      host.endsWith('.internal') || host.endsWith('.test')) return true;
  if (net.isIP(host)) return true;
  return !host.includes('.') || host.includes('..');
}
function isAllowedExternalUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    if (url.port && url.port !== '443') return false;
    return !isPrivateOrLocalHost(url.hostname);
  } catch { return false; }
}
module.exports = { WA_ORIGIN, isValidAccountId, createAccountPartition, isAllowedPermission, isAllowedExternalUrl, isTrustedManagerUrl, parseWhatsAppUnreadCount, isRefreshShortcut };
