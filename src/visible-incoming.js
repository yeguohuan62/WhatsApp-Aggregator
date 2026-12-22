function scanIncoming() {
  const nodes = document.querySelectorAll('.message-in, [data-id^="false_"], [data-id^="false_"] [data-pre-plain-text]');
  const seen = new Set();
  for (const row of Array.from(nodes).reverse()) {
    const node = row.closest('.message-in') || row.querySelector('.message-in') || row.closest('[data-id]') || row;
    if (node.closest('.message-out, [data-id^="true_"]') || seen.has(node)) continue;
    seen.add(node);
    const box = node.getBoundingClientRect();
    if (!box.width || box.bottom <= 0 || box.top >= innerHeight) continue;
    const source = node.querySelector('.selectable-text:not([data-testid*=quoted] *), [data-testid=msg-text]:not([data-testid*=quoted] *)');
    const body = source || node.querySelector('[data-pre-plain-text]:not(:has([data-testid*=quoted]))');
    const text = (body?.innerText || body?.textContent || '').trim();
    if (!text || text.length > 5000 || !/[a-záéíóúüñ]/i.test(text)) continue;
    const key = node.closest('[data-id]')?.getAttribute('data-id') || '';
    if (node.dataset.zqSource !== text || node.dataset.zqKey !== key) {
      node.querySelector(':scope > .zq-translation-result')?.remove();
      node.dataset.zqSource = text;
      node.dataset.zqKey = key;
      node.dataset.zqToken = crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
      delete node.dataset.zqWait;
    }
    if (node.querySelector(':scope > .zq-translation-result') || Number(node.dataset.zqWait) > Date.now()) continue;
    node.dataset.zqWait = String(Date.now() + 15000);
    return { messageId: node.dataset.zqToken, text };
  }
  return null;
}
module.exports = scanIncoming;
