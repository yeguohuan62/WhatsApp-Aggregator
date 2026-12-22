const {app,BrowserWindow,ipcMain} = require('electron');
const path = require('node:path');
const assert = require('node:assert/strict');
const resources = path.resolve('dist/win-unpacked/resources');
const source = path.join(resources,'app.asar','src');
const local = require(path.join(source,'local-translation'));
const scan = require(path.join(source,'visible-incoming'));
const {readContact} = require(path.join(source,'contact'));
const run = async () => {
  assert(local.hasBundle());
  const win = new BrowserWindow({width:1200,height:740,show:false,webPreferences:{preload:path.join(source,'preload.js')}});
  const js = code => win.webContents.executeJavaScript(code);
  ipcMain.handle('accounts:list',()=>Array.from({length:8},(_,i)=>({id:String(i),name:'Account '+i})));
  ipcMain.handle('translation:bundled',()=>true);
  ipcMain.handle('ui:set-layout-widths',()=>true);
  await win.loadFile(path.join(source,'index.html'));
  await new Promise(r=>setTimeout(r,500));
  for(const w of [1024,1366,1920]){
    win.setContentSize(w,760);
    await new Promise(r=>setTimeout(r,250));
    const dims = await js(`['.account-dock','#accountNav','.workspace','.utility-sidebar','#clientNote'].map(s=>{
      const b=document.querySelector(s).getBoundingClientRect(); return [b.left,b.top,b.width,b.height]
    })`);
    console.log('Layout',w,JSON.stringify(dims));
    assert(dims[1][2]>200 && dims[2][1]>=72 && dims[4][2]>180);
  }
  const html = '<div id="main"><header><span title="Test">Test</span></header><div class="message-in" data-id="false_123456789@lid_x"><span class="selectable-text">Bueno. Luego veo. Estoy en la calle ahora.</span></div></div>';
  await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));
  const info = await js('('+readContact.toString()+')()');
  assert.equal(info.name,'Test');
  const item = await js('('+scan.toString()+')()');
  const result = await local.translateSpanishToChinese({text:item.text,userDataPath:app.getPath('userData')});
  assert(await js(local.buildTranslationInsertScript(item.messageId,result,item.text)));
  const output = await js('document.querySelector(".zq-translation-text").innerText');
  console.log('Packaged translation',output);
  assert(/[\u4e00-\u9fff]/.test(output));
};
setTimeout(()=>app.exit(1),100000);
app.whenReady().then(run).then(()=>app.exit(0),err=>{console.error(err.stack);app.exit(1)});
