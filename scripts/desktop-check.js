const {app,BrowserWindow,ipcMain,session,safeStorage,net} = require('electron');
const path = require('node:path');
const assert = require('node:assert/strict');
const resources = path.resolve('dist/win-unpacked/resources');
const source = path.join(resources,'app.asar','src');
const local = require(path.join(source,'local-translation'));
const scan = require(path.join(source,'visible-incoming'));
const {readContact} = require(path.join(source,'contact'));
const run = async () => {
  // The offline translation runtime is now optional and installed under the
  // user's data directory. The packaged desktop check must work before it is
  // installed, while still exercising the Google/local fallback path below.
  console.log('Bundled offline translation:', local.hasBundle() ? 'yes' : 'optional/not installed');
  const router = require(path.join(source,'translation-router'));
  try {
    const sample = await router.google('Hola, buenos días. ¿Cómo estás?');
    console.log('Google sample OK',sample);
  } catch (err) { console.log('Google sample unavailable',err.name,err.message); }
  const win = new BrowserWindow({width:1200,height:740,show:false,frame:false,webPreferences:{preload:path.join(source,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  const js = code => win.webContents.executeJavaScriptInIsolatedWorld(1007,[{code}]);
  let contentBounds, toggleCount = 0, lockMenuCount = 0;
  const fixtures = Array.from({length:8},(_,i)=>({id:String(i),name:'Account '+i,proxyUrl:i===0?'https://proxy-a.example:443':'',proxyEnabled:i===0,hasProxyAuth:false}));
  ipcMain.handle('accounts:list',()=>fixtures);
  ipcMain.handle('accounts:select',()=>true);
  let proxyPayload;
  ipcMain.handle('proxy:test',(_event,payload)=>{proxyPayload=payload;return {latency:75,statusCode:200};});
  ipcMain.handle('proxy:save',(_event,payload)=>{proxyPayload=payload;return {...fixtures[Number(payload.id)],proxyUrl:payload.proxyUrl,proxyEnabled:payload.enabled};});
  ipcMain.handle('translation:bundled',()=>true);
  ipcMain.handle('ui:set-layout-widths',()=>true);
  ipcMain.handle('ui:set-content-bounds',(_event, bounds)=>{contentBounds = bounds; return true});
  ipcMain.handle('window:is-maximized',()=>false);
  ipcMain.handle('window:toggle-maximize',()=>{toggleCount++});
  ipcMain.handle('window:minimize',()=>{});
  ipcMain.handle('window:close',()=>{});
  ipcMain.handle('lock:menu',()=>{lockMenuCount++});
  ipcMain.handle('lock:status',()=>false);
  await win.loadFile(path.join(source,'index.html'));
  await new Promise(r=>setTimeout(r,500));
  for(const w of [1024,1366,1920]){
    win.setContentSize(w,760);
    await new Promise(r=>setTimeout(r,250));
    const dims = await js(`['.account-dock','#accountNav','.workspace','.utility-sidebar','#clientNote'].map(s=>{
      const b=document.querySelector(s).getBoundingClientRect(); return [b.left,b.top,b.width,b.height]
    })`);
    console.log('Layout',w,JSON.stringify(dims));
    assert(dims[0][2]<300 && dims[1][3]>200 && dims[2][0]>=210 && dims[2][1]>=36 && dims[4][2]>180);
    assert(contentBounds && Math.abs(contentBounds.x-dims[2][0])<1 && Math.abs(contentBounds.y-dims[2][1])<1 && Math.abs(contentBounds.width-dims[2][2])<1);
  }
  // Verify the panel is collapsed by default, opens inside the right rail,
  // uses the selected account's settings and sends only that account's draft.
  assert(await js(`!document.querySelector('#accountProxyPanel').open &&
    document.querySelector('.utility-sidebar').contains(document.querySelector('#accountProxyPanel'))`));
  await js(`document.querySelector('[data-id="0"]').click();document.querySelector('#accountProxyPanel summary').click();void 0`);
  await new Promise(r=>setTimeout(r,100));
  assert(await js(`document.querySelector('#proxyProtocol').value==='https' &&
    document.querySelector('#proxyPort').value==='443' && document.querySelector('#proxyEnabled').checked`));
  await js(`document.querySelector('#proxyTest').click();void 0`);
  await new Promise(r=>setTimeout(r,100));
  assert.equal(proxyPayload.id,'0');
  assert.equal(proxyPayload.proxyUrl,'https://proxy-a.example:443');
  assert(await js(`document.querySelector('#proxyStatus').textContent.includes('75')`));
  await js(`document.querySelector('[data-id="1"]').click();void 0`);
  await new Promise(r=>setTimeout(r,100));
  assert(await js(`!document.querySelector('#proxyEnabled').checked && document.querySelector('#proxyHost').value==='' &&
    document.querySelector('#proxyAccountName').textContent==='Account 1'`));
  await js(`document.querySelector('#accountProxyPanel summary').click();void 0`);
  assert(await js(`!document.querySelector('#accountProxyPanel').open`));
  const {createProxyRuntime} = require(path.join(source,'proxy-runtime'));
  const runtime = createProxyRuntime({safeStorage,net,app});
  const sa=session.fromPartition('desktop-proxy-check-a'),sb=session.fromPartition('desktop-proxy-check-b');
  await runtime.apply(sa,{proxyUrl:'http://127.0.0.1:18080'});
  await runtime.apply(sb,{proxyUrl:'socks5://127.0.0.1:18081'});
  assert.equal(await sa.resolveProxy('https://web.whatsapp.com/'),'PROXY 127.0.0.1:18080');
  assert.equal(await sa.resolveProxy('http://localhost/'),'PROXY 127.0.0.1:18080');
  assert.equal(await sb.resolveProxy('https://web.whatsapp.com/'),'SOCKS5 127.0.0.1:18081');
  runtime.release(sa);runtime.release(sb);
  console.log('Account-level proxy panel and isolated Chromium rules passed');
  await js(`document.querySelector('#windowMaximize').click();document.querySelector('#appLock').click();void 0`);
  await new Promise(r=>setTimeout(r,100));
  assert.equal(toggleCount,1);
  assert.equal(lockMenuCount,1);
  win.webContents.send('window:maximized-changed',true);
  await new Promise(r=>setTimeout(r,100));
  assert(await js(`document.body.classList.contains('is-maximized') && document.querySelector('#windowMaximize').title === '还原'`));
  const html = '<div id="main"><header><span title="Test">Test</span></header><div class="message-in" data-id="false_123456789@lid_x"><span class="selectable-text">Bueno. Luego veo. Estoy en la calle ahora.</span></div></div>';
  await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));
  const info = await js('('+readContact.toString()+')()');
  assert.equal(info.name,'Test');
  assert.equal(info.number,'');
  await js(`document.querySelector('#main header span').onclick=()=>{
    const drawer = document.createElement('div');
    drawer.dataset.testid='contact-info-drawer';
    drawer.innerHTML='<span>Test</span><span dir="ltr">+54 9 11 1234 5678</span>';
    document.body.append(drawer);
  };
  document.querySelector('#main header span').click();
  const avatar = document.createElement('canvas');
  avatar.style.cssText='position:fixed;bottom:16px;left:20px;width:32px;height:32px';
  document.body.append(avatar); void 0`);
  await js('('+readContact.toString()+')()');
  const profile = await js('('+readContact.toString()+')()');
  assert.equal(profile.number,'+5491112345678');
  assert.equal(profile.crop.width,32);
  const item = await js('('+scan.toString()+')()');
  // The optional offline runtime is not part of the slim installer. Keep the
  // packaged smoke test deterministic by using a small local stub when the
  // user has not installed the runtime yet. A real installed runtime is still
  // exercised whenever it is present.
  const localTranslate = local.hasBundle()
    ? text=>local.translateSpanishToChinese({text,userDataPath:app.getPath('userData')})
    : async()=> '测试翻译';
  const fallback = router.createRouter(localTranslate, async()=>({ok:false,status:429}));
  const {text:result,provider} = await fallback(item.text);
  assert.equal(provider,'本地');
  assert(await js(local.buildTranslationInsertScript(item.messageId,result,item.text)));
  const output = await js('document.querySelector(".zq-translation-text").innerText');
  console.log('Packaged translation',output);
  await js(`document.querySelector('#main').insertAdjacentHTML('beforeend',
    '<div class="message-out"><span class="selectable-text">Gracias</span></div>' +
    '<div style="margin-top:3000px" data-id="true_history"><span class="selectable-text">Hasta luego</span></div>');void 0`);
  const both = await js('('+scan.toString()+')(true)');
  assert.deepEqual(both.map(m=>m.text),['Gracias','Hasta luego']);
  for (const msg of both) assert(await js(local.buildTranslationInsertScript(msg.messageId,'测试',msg.text)));
  assert.equal(await js('document.querySelectorAll(".zq-translation-text").length'),3);
  assert.equal(await js('('+scan.toString()+')()'),null);
  await js(`document.querySelector('#main').insertAdjacentHTML('beforeend',
    '<div data-pre-plain-text="17:04"><span dir="ltr">Genial. Gracias por tu atencion</span></div>');void 0`);
  const legacy = await js('('+scan.toString()+')(true)');
  assert.equal(legacy.length,1);
  assert.equal(legacy[0].text,'Genial. Gracias por tu atencion');
  assert(await js(local.buildTranslationInsertScript(legacy[0].messageId,'太好了，谢谢你的关注。',legacy[0].text)));
  const checks = await js(`(()=>{
    const original = document.querySelectorAll;
    let scans=0;
    document.querySelectorAll = function(...args){scans++;return original.apply(this,args)};
    try { for(let i=0;i<30;i++) (${scan.toString()})(true); } finally {document.querySelectorAll=original}
    return scans;
  })()`);
  assert.equal(checks,0);
  console.log('Incoming, outgoing, history and metadata-only messages passed. Idle scans:',checks);
  assert(/[\u4e00-\u9fff]/.test(output));
  const css = require('node:fs').readFileSync(path.join(source,'main.js'),'utf8')
    .split('const TRANSLATION_FALLBACK_CSS = '+String.fromCharCode(96))[1].split(String.fromCharCode(96))[0];
  await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(
    '<div id="main" style="width:400px"><div class="message-out" style="display:flex;justify-content:flex-end"><div style="width:160px;background:green" data-pre-plain-text="m"><span class="selectable-text">Hola</span></div></div></div>'));
  await win.webContents.insertCSS(css,{cssOrigin:'user'});
  const msg = await js('('+scan.toString()+')()');
  assert(await js(local.buildTranslationInsertScript(msg.messageId,'你好'+'a'.repeat(120),msg.text,'Google')));
  assert(await js(`(() => {
    const panel = document.querySelector('[data-pre-plain-text] > .zq-translation-result');
    const rect = panel.getBoundingClientRect();
    return rect.top >= document.querySelector('.selectable-text').getBoundingClientRect().bottom &&
      Math.abs(rect.right-panel.parentElement.getBoundingClientRect().right)<1 &&
      rect.width<=160 && panel.scrollWidth<=panel.clientWidth;
  })()`));
  assert.equal(await js('('+scan.toString()+')()'),null);
};
setTimeout(()=>app.exit(1),100000);
app.whenReady().then(run).then(()=>app.exit(0),err=>{console.error(err.stack);app.exit(1)});
