'use strict';

const MESSAGE_MARKER = '__ZQ_WA_INCOMING__';

function buildIncomingMessageObserverScript() {
  return `(() => {
    const marker = ${JSON.stringify(MESSAGE_MARKER)};
    if (window.__zqIncomingObserverInstalled) return;
    window.__zqIncomingObserverInstalled = true;
    const seen = new Set();
    const maxSeen = 3000;
    const extract = (root) => {
      if (!(root instanceof Element)) return;
      const candidates = [];
      if (root.matches('div.message-in')) candidates.push(root);
      candidates.push(...root.querySelectorAll('div.message-in'));
      for (const node of candidates) {
        const textNode = node.querySelector('.selectable-text');
        const text = (textNode?.innerText || textNode?.textContent || '').trim();
        if (!text || text.length > 5000) continue;
        const meta = node.querySelector('[data-pre-plain-text]')?.getAttribute('data-pre-plain-text') || '';
        const idNode = node.closest('[data-id]') || node.querySelector('[data-id]');
        const messageId = idNode?.getAttribute('data-id') || meta + '|' + text.slice(0, 80);
        if (seen.has(messageId)) continue;
        seen.add(messageId);
        if (seen.size > maxSeen) seen.clear();
        console.info(marker + JSON.stringify({ messageId, text, meta }));
      }
    };
    const scan = () => document.querySelectorAll('div.message-in').forEach(extract);
    scan();
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) extract(node);
        }
      }
    });
    observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
    window.__zqIncomingObserver = observer;
  })();`;
}

function parseIncomingMessageConsole(details) {
  if (!details || typeof details.message !== 'string' || !details.message.startsWith(MESSAGE_MARKER)) return null;
  let payload;
  try { payload = JSON.parse(details.message.slice(MESSAGE_MARKER.length)); } catch { return null; }
  if (!payload || typeof payload !== 'object' || typeof payload.text !== 'string') return null;
  const text = payload.text.trim();
  if (!text || text.length > 5000) return null;
  const messageId = typeof payload.messageId === 'string' ? payload.messageId.slice(0, 256) : '';
  const meta = typeof payload.meta === 'string' ? payload.meta.slice(0, 512) : '';
  return { messageId, text, meta };
}

module.exports = { MESSAGE_MARKER, buildIncomingMessageObserverScript, parseIncomingMessageConsole };
