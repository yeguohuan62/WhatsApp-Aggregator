'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { isValidAccountId } = require('./security');
const { parseManualPhone } = require('./contact');

function storePath(userDataPath) {
  if (typeof userDataPath !== 'string' || !userDataPath) throw new Error('联系人数据目录无效');
  return path.join(userDataPath, 'contact-phone-cache.json');
}
function contactKey(accountId, name) {
  if (typeof accountId !== 'string' || !isValidAccountId(accountId)) throw new Error('账号 ID 无效');
  const cleanName = String(name || '').trim().normalize('NFKC').toLocaleLowerCase();
  if (!cleanName || cleanName.length > 100) throw new Error('联系人名称无效');
  return JSON.stringify([accountId, cleanName]);
}
function readAll(userDataPath) {
  const file = storePath(userDataPath);
  if (!fs.existsSync(file)) return {};
  let value;
  try { value = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { throw new Error('联系人号码缓存无法读取，原文件未修改'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('联系人号码缓存格式无效，原文件未修改');
  return value;
}
function getContactPhone(userDataPath, accountId, name) {
  const key = contactKey(accountId, name);
  const record = readAll(userDataPath)[key];
  if (!record || typeof record.number !== 'string') return null;
  const parsed = parseManualPhone(record.number);
  return parsed ? { ...parsed, savedAt: Number(record.savedAt) || 0 } : null;
}
function saveContactPhone(userDataPath, accountId, name, rawNumber) {
  const key = contactKey(accountId, name);
  const parsed = parseManualPhone(rawNumber);
  if (!parsed) throw new Error('电话号码无效，无法保存');
  const data = readAll(userDataPath);
  data[key] = { number: parsed.number, savedAt: Date.now() };
  const keys = Object.keys(data);
  if (keys.length > 2000) {
    keys.sort((a, b) => Number(data[a]?.savedAt || 0) - Number(data[b]?.savedAt || 0));
    for (const oldKey of keys.slice(0, keys.length - 2000)) delete data[oldKey];
  }
  const file = storePath(userDataPath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + '.' + process.pid + '.' + Date.now() + '.tmp';
  try {
    fs.writeFileSync(temp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temp, file);
  } catch (error) {
    try { if (fs.existsSync(temp)) fs.unlinkSync(temp); } catch {}
    throw new Error('保存联系人号码失败：' + error.message);
  }
  return parsed;
}
module.exports = { contactKey, getContactPhone, saveContactPhone };
