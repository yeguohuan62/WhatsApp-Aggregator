const test = require('node:test');
const assert = require('node:assert/strict');
const { MESSAGE_MARKER, buildIncomingMessageObserverScript, parseIncomingMessageConsole } = require('../src/whatsapp-message-observer');

test('observer script only scans incoming WhatsApp message containers', () => {
  const script = buildIncomingMessageObserverScript();
  assert.match(script, /div\.message-in/);
  assert.match(script, /MutationObserver/);
  assert.match(script, /selectable-text/);
  assert.match(script, /characterData: true/);
  assert.match(script, /Establish a baseline without emitting existing chat history/);
  assert.doesNotMatch(script, /div\.message-out/);
});

test('parses bounded incoming message payloads from the observer marker', () => {
  const parsed = parseIncomingMessageConsole({
    message: MESSAGE_MARKER + JSON.stringify({ messageId: 'msg-1', text: 'Che, cómo andás?', meta: '[10:20, 12/12/2026] Contacto:' })
  });
  assert.deepEqual(parsed, {
    messageId: 'msg-1',
    text: 'Che, cómo andás?',
    meta: '[10:20, 12/12/2026] Contacto:'
  });
});

test('rejects non-observer logs, malformed payloads, and oversized messages', () => {
  assert.equal(parseIncomingMessageConsole({ message: 'ordinary console log' }), null);
  assert.equal(parseIncomingMessageConsole({ message: MESSAGE_MARKER + '{bad json' }), null);
  assert.equal(parseIncomingMessageConsole({ message: MESSAGE_MARKER + JSON.stringify({ text: ' '.repeat(10), messageId: 'msg-2' }) }), null);
  assert.equal(parseIncomingMessageConsole({ message: MESSAGE_MARKER + JSON.stringify({ text: 'valid text without a stable id' }) }), null);
  assert.equal(parseIncomingMessageConsole({ message: MESSAGE_MARKER + JSON.stringify({ messageId: 'msg-long', text: 'x'.repeat(5001) }) }), null);
});
