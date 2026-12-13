'use strict';

const MESSAGE_MARKER = '__ZQ_WA_INCOMING__';

function buildIncomingMessageObserverScript() {
  return `(() => {
    const marker = ${JSON.stringify(MESSAGE_MARKER)};
    if (window.__zqIncomingObserverInstalled) return;
    window.__zqIncomingObserverInstalled = true;
    const seen = new Set();
    const maxSeen = 3000;
    const getId = (node, text) => {
      const idNode = node.closest('[data-id]') || node.querySelector('[data-id]');
      const meta = node.querySelector('[data-pre-plain-text]')?.getAttribute('data-pre-plain-text') || '';
      return idNode?.getAttribute('data-id') || (meta ? meta + '|' + text.slice(0, 80) : '');
    };
    const getText = (node) => {
      const textNode = node.querySelector('.selectable-text');
      return (textNode?.innerText || textNode?.textContent || '').trim();
    };
    const emit = (node) => {
      if (!(node instanceof Element) || !node.matches('div.message-in')) return;
      const text = getText(node);
      if (!text || text.length > 5000) return;
      const messageId = getId(node, text);
      if (!messageId || seen.has(messageId)) return;
      seen.add(messageId);
      if (seen.size > maxSeen) {
        const oldest = seen.values().next().value;
        if (oldest) seen.delete(oldest);
      }
      const meta = node.querySelector('[data-pre-plain-text]')?.getAttribute('data-pre-plain-text') || '';
      console.info(marker + JSON.stringify({ messageId, text, meta }));
    };
    // Establish a baseline without emitting existing chat history for translation.
    document.querySelectorAll('div.message-in').forEach(node => {
      const text = getText(node);
      const id = getId(node, text);
      if (id) seen.add(id);
    });
    const findMessages = (root) => {
      if (!(root instanceof Element)) return [];
      const found = [];
      if (root.matches('div.message-in')) found.push(root);
      found.push(...root.querySelectorAll('div.message-in'));
      return found;
    };
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === 'characterData') {
          const parent = record.target.parentElement?.closest('div.message-in');
          if (parent) emit(parent);
          continue;
        }
        for (const added of record.addedNodes) {
          if (added.nodeType !== Node.ELEMENT_NODE) continue;
          for (const node of findMessages(added)) emit(node);
          const parentMessage = added.parentElement?.closest('div.message-in');
          if (parentMessage) emit(parentMessage);
        }
      }
    });
    observer.observe(document.body || document.documentElement, {
      childList: true,
      characterData: true,
      subtree: true
    });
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
  if (!messageId) return null;
  return { messageId, text, meta };
}

module.exports = { MESSAGE_MARKER, buildIncomingMessageObserverScript, parseIncomingMessageConsole };
