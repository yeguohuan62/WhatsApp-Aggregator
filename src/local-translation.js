'use strict';

const { execFile } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const bundle = path.join(path.basename(path.dirname(__dirname)) === 'app.asar' ? path.resolve(__dirname, '..', '..') : process.resourcesPath || __dirname, 'offline');
function hasBundle() {
  return ['portable.py', 'python.exe'].every(file => fs.existsSync(path.join(bundle, file)));
}

function pythonExecutable(userDataPath) {
  if (hasBundle()) return path.join(bundle, 'python.exe');
  const candidate = path.join(userDataPath, 'translation', 'venv', 'Scripts', 'python.exe');
  return fs.existsSync(candidate) ? candidate : null;
}

function translateSpanishToChinese({ text, userDataPath, timeoutMs = 60000 }) {
  return new Promise((resolve, reject) => {
    if (typeof text !== 'string' || !text.trim() || text.length > 5000) { reject(new Error('待翻译消息无效')); return; }
    const python = pythonExecutable(userDataPath);
    if (!python) { reject(new Error('本地翻译引擎尚未安装。请先运行 scripts/setup-local-translation.ps1。')); return; }
    const runtimeDir = path.join(userDataPath, 'translation');
    if (!hasBundle()) fs.mkdirSync(runtimeDir, { recursive: true });
    const worker = hasBundle() ? path.join(bundle, 'portable.py') : path.join(runtimeDir, 'local-translation-worker.py');
    if (!hasBundle()) fs.copyFileSync(path.join(__dirname, 'local-translation-worker.py'), worker);
    const child = execFile(python, [worker], { windowsHide: true, timeout: timeoutMs, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      let result;
      try { result = JSON.parse(String(stdout || '').trim()); }
      catch { reject(new Error(error && error.killed ? '本地翻译超时' : '本地翻译进程异常：' + String(stderr || (error && error.message) || '无有效输出').slice(0, 300))); return; }
      if (error || !result.ok || typeof result.translation !== 'string') { reject(new Error(result.error || (error && error.message) || '本地翻译失败')); return; }
      resolve(result.translation);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify({ text }));
  });
}

function buildTranslationInsertScript(messageId, translation, sourceText, provider = '本地') {
  const idLiteral = JSON.stringify(messageId);
  const translationLiteral = JSON.stringify(translation);
  return '(() => {' +
    'const messageId = ' + idLiteral + ';' +
    'const translation = ' + translationLiteral + ';' +
    'const nodes = Array.from(document.querySelectorAll("div.message-in, div.message-out, [data-zq-token]"));' +
    'const message = nodes.find(node => node.dataset.zqToken === messageId);' +
    'if (!message || message.closest("[contenteditable=true]")) return false;' +
    'const source = message.querySelector(".selectable-text:not([data-testid*=quoted] *), [data-testid=msg-text]:not([data-testid*=quoted] *)") || (message.matches?.("[data-pre-plain-text]") ? message : null) || message.querySelector("[data-pre-plain-text]:not(:has([data-testid*=quoted]))");' +
    'if ((source?.textContent || source?.innerText || "").trim() !== ' + JSON.stringify(sourceText) + ') return false;' +
    'if ((message.closest("[data-id]")?.getAttribute("data-id") || "") !== message.dataset.zqKey) return false;' +
    'const bubble = source?.closest?.("[data-pre-plain-text]");' +
    'const host = bubble && message.contains(bubble) ? bubble : source === message ? message : source?.parentElement || message;' +
    'let panel = message.querySelector(":scope .zq-translation-result");' +
    'if (!panel) {' +
      'panel = document.createElement("div"); panel.className = "zq-translation-result";' +
      'panel.dataset.zqDirection = message.closest(".message-out, [data-id^=true_]") ? "out" : "in";' +
      'panel.style.cssText = "box-sizing:border-box;min-width:0;white-space:normal;overflow-wrap:anywhere;word-break:break-word;font-size:12px;line-height:1.55;color:#a8e6c0;";' +
      'const label = document.createElement("div"); label.className = "zq-translation-label"; label.textContent = ' + JSON.stringify('中文 · ' + provider) + ';' +
      'const body = document.createElement("div"); body.className = "zq-translation-text";' +
      'panel.append(label, body); host.appendChild(panel);' +
    '}' +
    'panel.querySelector(".zq-translation-text").textContent = translation; return true;' +
  '})()';
}
module.exports = { hasBundle, pythonExecutable, translateSpanishToChinese, buildTranslationInsertScript };
