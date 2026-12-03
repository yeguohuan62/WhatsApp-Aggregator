'use strict';

// Isolated proof-of-concept only. This client has its own profile directory and
// must never be pointed at an existing Electron account partition.
const path = require('node:path');
const fs = require('node:fs');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

const CLIENT_ID = 'poc-account-01';
const DATA_PATH = path.join(__dirname, '.data');
const PROXY_URL = process.env.POC_PROXY_URL || '';

function validateProxy(value) {
  if (!value) return null;
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('POC_PROXY_URL must be a valid proxy URL'); }
  if (!['http:', 'https:', 'socks5:', 'socks5h:'].includes(parsed.protocol)) {
    throw new Error('Proxy protocol must be HTTP, HTTPS, SOCKS5, or SOCKS5H');
  }
  if (!parsed.hostname || !parsed.port || Number(parsed.port) < 1 || Number(parsed.port) > 65535) {
    throw new Error('Proxy URL must include a valid host and port');
  }
  return parsed;
}

const proxy = validateProxy(PROXY_URL);
fs.mkdirSync(DATA_PATH, { recursive: true });

const puppeteer = { headless: false, args: [] };
const options = { authStrategy: new LocalAuth({ clientId: CLIENT_ID, dataPath: DATA_PATH }), puppeteer };
if (proxy) {
  puppeteer.args.push(`--proxy-server=${proxy.protocol}//${proxy.host}`);
  if (proxy.username || proxy.password) {
    options.proxyAuthentication = {
      username: decodeURIComponent(proxy.username),
      password: decodeURIComponent(proxy.password)
    };
  }
}

const client = new Client(options);
let stopping = false;

client.on('qr', qr => {
  console.log('\nScan this QR using a dedicated TEST WhatsApp account:');
  qrcode.generate(qr, { small: true });
});
client.on('authenticated', () => console.log('Test account authenticated.'));
client.on('ready', () => console.log('Test client ready. Profile is isolated under poc/wwebjs/.data.'));
client.on('auth_failure', message => console.error('Authentication failed:', String(message).slice(0, 300)));
client.on('disconnected', reason => console.log('Client disconnected:', String(reason).slice(0, 200)));
client.on('message', message => {
  // Do not log message text or contact details; only confirm event delivery.
  console.log('Incoming message event received (content intentionally not logged).');
});

async function stop() {
  if (stopping) return;
  stopping = true;
  try { await client.destroy(); } catch {}
  console.log('Test client stopped. Its local profile is retained for restart testing.');
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

client.initialize().catch(error => {
  console.error('Test client initialization failed:', error && error.message ? error.message : 'unknown error');
  process.exitCode = 1;
});
