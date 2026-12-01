const $ = (id) => document.getElementById(id);
let accounts = [];
let activeId = null;
let editingId = null;

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function setStatus(text) { $('statusPill').textContent = text; }
function render() {
  $('totalCount').textContent = `${accounts.length}/20`;
  $('accountNav').innerHTML = accounts.map((a, i) => `
    <button class="nav-item ${activeId === a.id ? 'active' : ''}" data-id="${esc(a.id)}">
      <span class="nav-dot">W</span>
      <span class="nav-label"><b>${esc(a.name)}</b><small>${esc(a.group || '未分组')}</small></span>
      ${activeId === a.id ? '<span class="nav-state">当前</span>' : ''}
    </button>`).join('');
  $('accountNav').querySelectorAll('[data-id]').forEach(btn => btn.addEventListener('click', () => selectAccount(btn.dataset.id)));
  $('editActiveBtn').disabled = !activeId;
  if (activeId) {
    const a = accounts.find(x => x.id === activeId);
    $('activeName').textContent = a ? a.name : 'WhatsApp';
  } else {
    $('activeName').textContent = '选择一个账号';
  }
}
async function reload() { accounts = await window.waApp.listAccounts(); render(); }
async function selectAccount(id) {
  try {
    activeId = id;
    render();
    $('welcome').hidden = true;
    $('errorBox').hidden = true;
    $('webPlaceholder').hidden = false;
    setStatus('正在切换');
    await window.waApp.selectAccount(id);
  } catch (e) {
    $('webPlaceholder').hidden = true;
    $('errorBox').textContent = e.message;
    $('errorBox').hidden = false;
    setStatus('加载失败');
  }
}
async function showDialog(account = null) {
  // The embedded WhatsApp WebContentsView sits above the manager page.
  // Temporarily detach it so the HTML dialog can appear above the whole workspace.
  await window.waApp.dialogOpen();
  editingId = account?.id || null;
  $('dialogTitle').textContent = account ? '编辑账号' : '添加账号';
  $('accountId').value = account?.id || '';
  $('accountName').value = account?.name || '';
  $('accountGroup').value = account?.group || '未分组';
  $('accountNote').value = account?.note || '';
  $('accountDialog').showModal();
  $('accountName').focus();
}
async function deleteActive() {
  const a = accounts.find(x => x.id === activeId);
  if (!a || !confirm(`删除账号“${a.name}”的管理记录？本地登录会话文件不会自动删除。`)) return;
  await window.waApp.deleteAccount(a.id);
  activeId = null;
  $('welcome').hidden = false;
  $('webPlaceholder').hidden = true;
  await reload();
  setStatus('账号已删除');
}
$('addBtn').addEventListener('click', () => accounts.length >= 20 ? alert('最多管理 20 个账号') : showDialog());
$('welcomeAddBtn').addEventListener('click', () => $('addBtn').click());
async function closeDialog() {
  $('accountDialog').close();
  await window.waApp.dialogClose();
}
$('closeDialog').addEventListener('click', closeDialog);
$('cancelDialog').addEventListener('click', closeDialog);
$('accountDialog').addEventListener('close', () => {
  window.waApp.dialogClose();
});
$('editActiveBtn').addEventListener('click', () => {
  const a = accounts.find(x => x.id === activeId);
  if (a) showDialog(a);
});
$('accountForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = { id: editingId, name: $('accountName').value, group: $('accountGroup').value, note: $('accountNote').value };
  try {
    if (editingId) await window.waApp.updateAccount(data);
    else await window.waApp.addAccount(data);
    $('accountDialog').close();
    await window.waApp.dialogClose();
    const wasNew = !editingId;
    await reload();
    if (wasNew && accounts.length) await selectAccount(accounts[accounts.length - 1].id);
    else setStatus('账号资料已保存');
  } catch (err) { alert(err.message); }
});
$('openDataBtn').addEventListener('click', () => window.waApp.openData());
async function openTranslationSettings() {
  await window.waApp.dialogOpen();
  const settings = await window.waApp.getTranslationSettings();
  $('translationApiKey').value = '';
  $('translationApiKey').placeholder = settings.hasApiKey ? '已保存 API Key；留空则保持不变' : 'sk-...';
  $('autoTranslate').checked = settings.autoTranslate;
  $('targetLanguage').value = settings.targetLanguage;
  $('translationDialog').showModal();
}
$('translationSettingsBtn').addEventListener('click', openTranslationSettings);
async function closeTranslationSettings() { $('translationDialog').close(); await window.waApp.dialogClose(); }
$('closeTranslationDialog').addEventListener('click', closeTranslationSettings);
$('cancelTranslationDialog').addEventListener('click', closeTranslationSettings);
$('translationForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const settings = await window.waApp.saveTranslationSettings({
      apiKey: $('translationApiKey').value,
      autoTranslate: $('autoTranslate').checked,
      targetLanguage: $('targetLanguage').value
    });
    $('translationDialog').close();
    await window.waApp.dialogClose();
    alert('翻译设置已保存。' + (settings.hasApiKey ? ' API Key 已配置。' : ' 请填写 API Key 后才能翻译。'));
  } catch (error) { alert(error.message); }
});
window.waApp.onAccountsUpdated(items => { accounts = items; render(); });
window.waApp.onAccountLoading(data => {
  if (data.id !== activeId) return;
  $('webPlaceholder').hidden = true;
  setStatus('WhatsApp 已打开');
});
window.waApp.onAccountError(data => {
  if (data.id !== activeId) return;
  $('webPlaceholder').hidden = true;
  $('errorBox').textContent = data.message;
  $('errorBox').hidden = false;
  setStatus('页面异常');
});
reload();
