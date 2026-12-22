const query = new URLSearchParams(location.search);
const mode = query.get('mode');
const $ = selector => document.querySelector(selector);
$('h2').textContent = { setup: '设置应用锁', edit: '锁屏设置', unlock: '应用已锁定' }[mode];
$('p').textContent = {
  setup: '请牢记 PIN，重启后需要输入。锁屏会隐藏聊天窗口，解锁后恢复原页面。',
  edit: '仅调整时间时，新 PIN 留空即可。关闭应用锁需验证当前 PIN。',
  unlock: '请输入 6 位数字 PIN 以继续。'
}[mode];
$('#old').hidden = mode === 'setup';
$('#settings').hidden = mode === 'unlock';
$('#remove').hidden = mode !== 'edit';
$('select').value = query.get('minutes');
$('button').textContent = mode === 'unlock' ? '解锁' : '保存设置';
$(mode === 'setup' ? '#pin' : '#old').focus();
async function submit(remove) {
  const pin = $('#pin').value;
  if (!remove && pin !== $('#again').value) {
    $('output').textContent = '两次输入的 PIN 不一致';
    return;
  }
  const old = $('#old').value;
  $('#old').value = '';
  $('output').textContent = await window.submitPin(old, remove ? null : pin, Number($('select').value));
  $('#old').focus();
}
$('form').onsubmit = event => { event.preventDefault(); submit(false); };
$('#remove').onclick = () => submit(true);
