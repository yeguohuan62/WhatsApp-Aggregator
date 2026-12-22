function scanIncoming(batch = false) {
  const main = document.querySelector?.('#main');
  const state = globalThis.__zqQueue ||= {};
  if (batch && main && typeof MutationObserver !== 'undefined') {
    if (main !== state.main) {
      state.observer?.disconnect();
      state.main = main;
      state.dirty = true;
      state.observer = new MutationObserver(records => {
        for (const r of records) {
          if (r.target.closest?.('.zq-translation-result')) continue;
          if (r.addedNodes.length && !r.removedNodes.length &&
              [...r.addedNodes].every(n=>n.classList?.contains('zq-translation-result'))) continue;
          state.dirty = true;
          break;
        }
      });
      state.observer.observe(main,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-id','data-pre-plain-text']});
    }
    if (!state.dirty && Date.now()<state.refresh) return [];
    state.dirty = false;
    state.refresh = Date.now()+16000;
  }
  const pending = [];
  const nodes = document.querySelectorAll('#main [data-pre-plain-text], #main .message-in, #main .message-out, #main [data-id^="false_"], #main [data-id^="true_"]');
  const seen = new Set();
  for (const row of Array.from(nodes).reverse()) {
    const node = row.closest('.message-in, .message-out') || row.querySelector('.message-in, .message-out') || row.closest('[data-id]') || row;
    if (node.closest('header, footer, [role=textbox], .zq-translation-result')) continue;
    if (seen.has(node) || node.closest('[contenteditable=true], [data-testid*=quoted]')) continue;
    seen.add(node);

    const source = node.querySelector('.selectable-text:not([data-testid*=quoted] *), [data-testid=msg-text]:not([data-testid*=quoted] *)');
    const body = source || (node.matches?.('[data-pre-plain-text]') && !node.querySelector('[data-testid*=quoted]') ? node : null) || node.querySelector('[data-pre-plain-text]:not(:has([data-testid*=quoted]))');
    if (!body) continue;
    const text = body === node ? [...node.childNodes].filter(n=>!n.classList?.contains('zq-translation-result')).map(n=>n.textContent).join('').trim() : (body.textContent || body.innerText || '').trim();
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
    const box = node.getBoundingClientRect();
    const visible = box.width > 0 && box.bottom > 0 && box.top < innerHeight;
    pending.push({node,text,visible});
  }
  const items = pending.sort((a,b)=>Number(b.visible)-Number(a.visible)).slice(0,batch ? 2 : 1).map(({node,text})=>{
    node.dataset.zqWait = String(Date.now()+15000);
    return {messageId:node.dataset.zqToken,text};
  });
  if (pending.length > items.length) state.dirty = true;
  state.count = seen.size;
  return batch ? items : items[0] || null;
}
module.exports = scanIncoming;
