'use strict';

const SHORTCUT_PATTERN = /^\/[a-z0-9_-]{1,24}$/i;
function validateQuickReply(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('快捷回复数据无效');
  const title = String(input.title || '').trim();
  const shortcut = String(input.shortcut || '').trim();
  const text = String(input.text || '').trim();
  const category = String(input.category || '通用').trim() || '通用';
  if (!title || title.length > 40) throw new Error('标题必须为1至40个字符');
  if (!SHORTCUT_PATTERN.test(shortcut)) throw new Error('快捷指令格式应为 / 加 1 至 24 位字母、数字、下划线或短横线');
  if (!text || text.length > 2000) throw new Error('话术内容必须为1至2000个字符');
  if (category.length > 30) throw new Error('分类不能超过30个字符');
  return { title, shortcut, text, category };
}
function validateQuickReplyList(items) {
  if (!Array.isArray(items) || items.length > 200) throw new Error('快捷回复数量无效');
  const shortcuts = new Set();
  const ids = new Set();
  return items.map(item => {
    const clean = validateQuickReply(item);
    const id = String(item.id || '').trim();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new Error('快捷回复 ID 无效');
    if (ids.has(id) || shortcuts.has(clean.shortcut.toLowerCase())) throw new Error('快捷回复 ID 或指令重复');
    ids.add(id);
    shortcuts.add(clean.shortcut.toLowerCase());
    return { id, ...clean };
  });
}
module.exports = { validateQuickReply, validateQuickReplyList };
