"""单账号 PyQt6 子进程入口和可见消息观察器。"""
from __future__ import annotations
import argparse, os, sys
from PyQt6.QtCore import QUrl
OBSERVER = r'''(() => { if (window.__zqObserverInstalled) return; window.__zqObserverInstalled=true; const emit=(type,data)=>console.log('ZQ_EVENT '+JSON.stringify({type,...data})); const translate=async(node,text)=>{ try { const res=await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t&q='+encodeURIComponent(text)); const data=await res.json(); const value=(data[0]||[]).map(x=>x[0]||'').join('').trim(); if(!value||value===text)return; const box=document.createElement('div'); box.className='zq-pyqt-translation'; box.textContent='中文 · Google：'+value; box.style.cssText='margin-top:5px;padding:4px 8px;border-left:2px solid #35d09a;color:#9bdcc5;font-size:12px;line-height:1.4;white-space:normal;overflow-wrap:anywhere'; node.appendChild(box); } catch(error) { emit('translation_error',{message:error.message}); } }; const read=()=>{ const header=document.querySelector('#main header'); const name=header?.innerText?.split('\n')[0]?.trim()||''; const drawer=[...document.querySelectorAll('[data-testid*=contact-info],[data-testid*=drawer],[role=dialog]')].find(x=>x.offsetParent!==null); const visiblePhone=(drawer?.innerText||'').match(/\+?[0-9][0-9\s().-]{7,}/)?.[0]?.trim()||''; if(visiblePhone) emit('contact',{name,phone:visiblePhone}); [...document.querySelectorAll('#main .message-in,#main .message-out')].slice(-30).forEach((node,index)=>{ if(node.dataset.zqSent)return; const text=node.querySelector('.selectable-text')?.innerText?.trim(); if(!text)return; node.dataset.zqSent='1'; emit('message',{name,text,incoming:node.classList.contains('message-in'),key:node.getAttribute('data-id')||String(index)}); if(!/^[\u4e00-\u9fa5\s\d\p{P}]+$/u.test(text))translate(node,text); }); }; new MutationObserver(read).observe(document.body,{subtree:true,childList:true,characterData:true}); setInterval(read,1500); read(); })()'''
def main() -> int:
    parser=argparse.ArgumentParser(); parser.add_argument('--account-id',required=True); parser.add_argument('--storage',required=True); parser.add_argument('--proxy',default=''); args=parser.parse_args()
    if args.proxy: os.environ['QTWEBENGINE_CHROMIUM_FLAGS']=f'--proxy-server={args.proxy}'
    from PyQt6.QtWidgets import QApplication
    from PyQt6.QtWebEngineCore import QWebEngineProfile, QWebEnginePage
    from PyQt6.QtWebEngineWidgets import QWebEngineView
    app=QApplication(sys.argv); print(f'ACCOUNT_READY {args.account_id}',flush=True)
    storage_path = os.path.abspath(os.path.join(args.storage, 'storage'))
    cache_path = os.path.abspath(os.path.join(args.storage, 'cache'))
    os.makedirs(storage_path, exist_ok=True)
    os.makedirs(cache_path, exist_ok=True)
    # 不把 account_id 作为 Chromium Profile 名称传入。Windows 下某些
    # QtWebEngine 版本会因此报 [Errno 22] Invalid argument。
    profile=QWebEngineProfile(); profile.setPersistentStoragePath(storage_path); profile.setCachePath(cache_path)
    class WhatsAppPage(QWebEnginePage):
        def javaScriptConsoleMessage(self,level,message,line,source):
            if message.startswith('ZQ_EVENT '): print(message,flush=True)
            super().javaScriptConsoleMessage(level,message,line,source)
    page=WhatsAppPage(profile); view=QWebEngineView(); view.setPage(page); view.setWindowTitle(f'卓子强 WhatsApp · {args.account_id}'); view.resize(1200,850); view.show()
    view.loadFinished.connect(lambda ok: print(f'PAGE_LOADED {args.account_id} {int(ok)}',flush=True)); view.loadFinished.connect(lambda ok: page.runJavaScript(OBSERVER) if ok else None); view.load(QUrl('https://web.whatsapp.com/'))
    return app.exec()
if __name__=='__main__': raise SystemExit(main())
