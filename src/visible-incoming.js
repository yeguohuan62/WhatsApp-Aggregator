function scanIncoming(batch = false) {
  const pending = [];
  const nodes = document.querySelectorAll('#main .message-in, #main .message-out, #main [data-id^="false_"], #main [data-id^="true_"]');
  const seen = new Set();
  for (const row of Array.from(nodes).reverse()) {
    const node = row.closest('.message-in, .message-out') || row.querySelector('.message-in, .message-out') || row.closest('[data-id]') || row;
    if (seen.has(node) || node.closest('[contenteditable=true], [data-testid*=quoted]')) continue;
    seen.add(node);
    const box = node.getBoundingClientRect();
    const visible = box.width > 0 && box.bottom > 0 && box.top < innerHeight;
    const source = node.querySelector('.selectable-text:not([data-testid*=quoted] *), [data-testid=msg-text]:not([data-testid*=quoted] *)');
    const body = source || node.querySelector('[data-pre-plain-text]:not(:has([data-testid*=quoted]))');
    const text = (body?.innerText || body?.textContent || '').trim();
    if (!text || !/[a-záéíóúüñ]/i.test(text)) continue;
    const key = node.closest('[data-id]')?.getAttribute('data-id') || '';
    if (node.dataset.zqSource !== text || node.dataset.zqKey !== key) {
      node.querySelector(':scope > .zq-translation-result')?.remove();
      node.dataset.zqSource = text;
      node.dataset.zqKey = key;
      node.dataset.zqToken = crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
      delete node.dataset.zqWait;
    }
    if (node.querySelector(':scope > .zq-translation-result') || Number(node.dataset.zqWait) > Date.now()) continue;
    pending.push({node,text,visible});
  }
  const items = pending.sort((a,b)=>Number(b.visible)-Number(a.visible)).slice(0,batch ? 2 : 1).map(({node,text})=>{
    node.dataset.zqWait = String(Date.now()+15000);
    return {messageId:node.dataset.zqToken,text};
  });
  return batch ? items : items[0] || null;
}
module.exports = scanIncoming;
