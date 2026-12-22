const test = require('node:test');
const assert = require('node:assert/strict');
const {readyChat,runInChat} = require('../src/chat-page');
test('blank, transitioning and unrelated pages never trigger a scan',async()=>{
  const page={isDestroyed:()=>false,isLoadingMainFrame:()=>false};
  for(const url of ['', 'about:blank','https://web.whatsapp.com.invalid/']){
    page.getURL=()=>url;
    assert.equal(await runInChat(page,'1'),null);
  }
  page.getURL=()=>'https://web.whatsapp.com/';
  assert(readyChat(page));
  page.executeJavaScriptInIsolatedWorld=async()=>{page.getURL=()=>'';throw Error('Invalid URL')};
  assert.equal(await runInChat(page,'1'),null);
});
