const $ = (id) => document.getElementById(id);
let accounts = [];
let selected = new Set();
let editingId = null;

function setStatus(text) { $('statusText').textContent = text; }
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function visibleAccounts() {
  const group = $('groupFilter').value;
  return accounts.filter(a => group === '全部分组' || a.group === group);
}
function render() {
  $('totalCount').textContent = `${accounts.length}/20`;
  const currentGroup = $('groupFilter').value || '全部分组';
  const groups = ['全部分组', ...new Set(accounts.map(a => a.group || '未分组'))];
  $('groupFilter').innerHTML = groups.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
  $('groupFilter').value = groups.includes(currentGroup) ? currentGroup : '全部分组';

  const nav = $('accountNav');
  nav.innerHTML = accounts.map(a => `
    <button class="nav-item ${selected.has(a.id) ? 'active' : ''}" data-id="${esc(a.id)}">
      <span class="nav-dot">W</span><span class="nav-label"><b>${esc(a.name)}</b><small>${esc(a.group || '未分组')}</small></span>
    </button>`).join('');
  nav.querySelectorAll('[data-id]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.dataset.id;
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    render();
  }));

  const items = visibleAccounts();
  $('cards').innerHTML = items.length ? items.map(a => `
    <article class="card">
      <div class="card-top"><div class="card-icon">W</div><div class="card-title"><b>${esc(a.name)}</b><small>${esc(a.group || '未分组')}</small></div><span class="dots">●</span></div>
      <div class="card-note">${esc(a.note || '暂无备注')} · 独立登录空间</div>
      <div class="card-actions">
        <button class="primary" data-open="${esc(a.id)}">打开独立窗口</button>
        <button class="secondary" data-edit="${esc(a.id)}">编辑</button>
        <button class="secondary" data-delete="${esc(a.id)}">删除</button>
      </div>
    </article>`).join('') : `<div class="empty">还没有账号，点击右上角「添加账号」开始使用。</div>`;

  $('cards').querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openOne(b.dataset.open)));
  $('cards').querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => editOne(b.dataset.edit)));
  $('cards').querySelectorAll('[data-delete]').forEach(b => b.addEventListener('click', () => deleteOne(b.dataset.delete)));
}
async function reload() { accounts = await window.waApp.listAccounts(); render(); }
async function openOne(id) {
  try { await window.waApp.openAccount(id); setStatus('已打开独立 WhatsApp 窗口'); }
  catch (e) { alert(e.message); }
}
function showDialog(account = null) {
  editingId = account?.id || null;
  $('dialogTitle').textContent = account ? '编辑账号' : '添加账号';
  $('accountId').value = account?.id || '';
  $('accountName').value = account?.name || '';
  $('accountGroup').value = account?.group || '未分组';
  $('accountNote').value = account?.note || '';
  $('accountDialog').showModal();
  $('accountName').focus();
}
function editOne(id) { const a = accounts.find(x => x.id === id); if (a) showDialog(a); }
async function deleteOne(id) {
  const a = accounts.find(x => x.id === id);
  if (!a || !confirm(`删除账号“${a.name}”的管理记录？为避免误删登录资料，程序不会自动清除该账号的本地会话文件。`)) return;
  accounts = await window.waApp.deleteAccount(id); selected.delete(id); render(); setStatus('账号管理记录已删除');
}
$('addBtn').addEventListener('click', () => accounts.length >= 20 ? alert('最多管理 20 个账号') : showDialog());
$('closeDialog').addEventListener('click', () => $('accountDialog').close());
$('cancelDialog').addEventListener('click', () => $('accountDialog').close());
$('accountForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = { id: editingId, name: $('accountName').value, group: $('accountGroup').value, note: $('accountNote').value };
  try {
    if (editingId) await window.waApp.updateAccount(data);
    else await window.waApp.addAccount(data);
    $('accountDialog').close(); await reload(); setStatus('账号资料已保存');
  } catch (err) { alert(err.message); }
});
$('groupFilter').addEventListener('change', render);
$('openSelectedBtn').addEventListener('click', async () => {
  if (!selected.size) { alert('请先在左侧选择账号，或在账号卡片上直接打开。'); return; }
  try { const n = await window.waApp.openMany([...selected]); setStatus(`已请求打开 ${n} 个独立窗口`); }
  catch (e) { alert(e.message); }
});
$('openAllBtn').addEventListener('click', async () => {
  if (!accounts.length) { alert('请先添加账号'); return; }
  if (!confirm(`准备分批打开全部 ${accounts.length} 个账号，每个窗口间隔约 1.8 秒。16GB 内存建议同时运行 4–6 个账号。继续吗？`)) return;
  try { const n = await window.waApp.openMany(accounts.map(a => a.id)); setStatus(`已请求打开 ${n} 个独立窗口`); }
  catch (e) { alert(e.message); }
});
$('openDataBtn').addEventListener('click', () => window.waApp.openData());
window.waApp.onAccountsUpdated(items => { accounts = items; render(); });
reload();
