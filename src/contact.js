function readContact(withAvatar = true) {
  const main = document.querySelector('#main');
  const header = main?.querySelector('header');
  // The account picture sits at the bottom of the narrow WhatsApp toolbar.
  const avatar = withAvatar && [...document.querySelectorAll('img, canvas, [role="img"], [style*="background-image"]')].filter(img => {
    if (img.closest('#main, #pane-side')) return false;
    const r = img.getBoundingClientRect();
    return r.width >= 18 && r.width <= 68 && r.left >= 0 && r.right <= 84 &&
      r.bottom <= innerHeight && r.top > innerHeight - 110;
  }).sort((a,b) => b.getBoundingClientRect().bottom-a.getBoundingClientRect().bottom)[0];
  let photo = '', crop;
  const bounds = avatar && avatar.getBoundingClientRect();
  if (bounds) {
    const width = Math.round(Math.min(bounds.width,bounds.height));
    crop = {x:Math.round(bounds.left), y:Math.round(bounds.top), width, height:width};
  }
  if (avatar?.naturalWidth) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 80;
      canvas.getContext('2d').drawImage(avatar,0,0,80,80);
      photo = canvas.toDataURL('image/jpeg',0.82);
    } catch {}
  }
  if (!header) return {photo,crop};
  const title = header.querySelector('span[title], span[dir="auto"]')?.textContent.trim() || '';
  const rows = [...main.querySelectorAll('[data-id]')].filter(el => /^(true|false)_/.test(el.dataset.id));
  const key = rows.at(-1)?.dataset.id.split('_')[1] || '';
  const group = key.endsWith('@g.us') || !!header.querySelector('[data-icon="default-group"]');
  const phone = value => {
    const raw = value.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,"").trim().replace(/[\s().-]/g,'');
    return /^\+[1-9]\d{6,14}$/.test(raw) ? raw : '';
  };
  const jidPhone = value => /^(\d{7,15})@(c\.us|s\.whatsapp\.net)$/.test(value) ? '+'+value.split('@')[0] : '';
  let number = group ? '' : jidPhone(key) || phone(title);
  if (!group && !number) {
    for (const el of header.querySelectorAll('span[title],span[dir]')) {
      number = phone(el.textContent);
      if (number) break;
    }
  }
  if (!number && !group && (key.endsWith('@lid') || key.endsWith('@c.us') || key.endsWith('@s.whatsapp.net'))) {
    const senders = new Set();
    for (const el of main.querySelectorAll('.message-in [data-pre-plain-text], [data-id^="false_"] [data-pre-plain-text]')) {
      const meta = el.getAttribute?.('data-pre-plain-text') || '';
      const match = meta.match(/\]\s*([^:]+):\s*$/u);
      if (match) senders.add(match[1].trim());
      if (senders.size>1) break;
    }
    if (senders.size===1) number = phone([...senders][0]);
  }
  let name = title;
  let contact = key;
  if (group) {
    if (!window.__zqSelectSender) {
      window.__zqSelectSender = true;
      document.addEventListener('click', e => {
        const row = e.target.closest('#main [data-id^="false_"]');
        if (row) window.__zqSender = row.dataset.id;
      },true);
    }
    const row = rows.find(r => r.dataset.id === window.__zqSender && r.dataset.id.split('_')[1] === key);
    const participant = row?.dataset.id.split('_').at(-1) || '';
    const meta = row?.querySelector('[data-pre-plain-text]')?.getAttribute('data-pre-plain-text') || '';
    name = meta.replace(/^.*?\]\s*/, '').replace(/:\s*$/, '').trim() || (row ? '群成员' : title);
    number = jidPhone(participant) || phone(name);
    if (!number && row) {
      for (const el of row.querySelectorAll('span[dir]')) {
        if (!el.closest('.selectable-text, [data-pre-plain-text]') && phone(el.textContent)) {
          number = phone(el.textContent); break;
        }
      }
    }
    contact = participant.endsWith('@lid') ? participant : '';
  }
  if (!group && !number && title && typeof window !== 'undefined') {
    const state = window.__zqProfile ||= {};
    const identity = title + '|' + key;
    if (state.identity !== identity) {
      Object.assign(state,{identity,started:Date.now(),opened:0,done:false,number:''});
    }
    number = state.number;
    const pane = document.querySelector('[data-testid="contact-info-drawer"], [data-testid="drawer-right"], [data-testid="drawer-right-content"], #app [role="region"][aria-label*="contact" i], #app [aria-label*="联系人信息"]') ||
      [...document.querySelectorAll('#app header')].find(h=>h!==header && /contact info|datos del contacto|info. del contacto|联系人信息|联系人资料|联系信息/i.test(h.innerText))?.parentElement;
    if (pane && !pane.contains(main) && [...pane.querySelectorAll('span, h2, h3, [title]')].some(n=>n.textContent.trim()===title)) {
      const candidates = [...pane.querySelectorAll('a[href^="tel:"],span[dir],div[dir],span[title]')];
      number = candidates.map(el=>phone(el.getAttribute('href')?.slice(4) || el.textContent)).find(Boolean) || number;
      if (number) state.number = number;
      if (state.opened && (number || Date.now()-state.opened>3600)) {
        const close = pane.querySelector('header [data-icon="x"], header [data-icon="x-alt"], header [aria-label="关闭"], header [aria-label="Close"], header [aria-label="Cerrar"]');
        close?.closest('button,[role="button"]')?.click();
        state.opened = 0;
      }
    } else if (!pane && !number && !state.done && Date.now()-state.started>900 &&
        !document.querySelector('[role="dialog"]') && !(document.activeElement?.isContentEditable && document.activeElement?.textContent.trim())) {
      const label = header.querySelector('span[title], span[dir="auto"]');
      if (label && !label.closest('button')) {
        state.done = true;
        state.opened = Date.now();
        label.click();
      }
    }
  }
  return {photo,crop, name:name.slice(0,100), group, number, contact, selected:!!(group && window.__zqSender && rows.some(r=>r.dataset.id===window.__zqSender))};
}

function details(info) {
  const {parsePhoneNumberFromString} = require('libphonenumber-js');
  const tz = require('countries-and-timezones');
  const number = /^\+\d{7,15}$/.test(info.number) ? info.number : '';
  const code = number && parsePhoneNumberFromString(number)?.country;
  const zones = code ? tz.getCountry(code)?.timezones || [] : [];
  const zone = code === 'AR' ? 'America/Argentina/Buenos_Aires' : zones.length === 1 ? zones[0] : '';
  const region = code ? new Intl.DisplayNames(['zh-CN'],{type:'region'}).of(code) : '';
  const stable = /^\d{5,25}(?::\d+)?@lid$/.test(info.contact);
  const id = stable ? info.contact : number || (!info.group && info.name ? 'name:'+String(info.name).slice(0,100) : '');
  return {number, region, zone, zones, id, name:String(info.name || '').slice(0,100), group:!!info.group, selected:!!info.selected,
    photo:typeof info.photo === 'string' && /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]{1,30000}$/.test(info.photo) ? info.photo : ''};
}
module.exports = {readContact, details};
