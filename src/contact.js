function readContact() {
  const main = document.querySelector('#main');
  const header = main?.querySelector('header');
  // The account picture sits at the bottom of the narrow WhatsApp toolbar.
  const avatar = [...document.querySelectorAll('img')].filter(img => {
    if (img.closest('#main, #pane-side, [role="listitem"], [data-id]')) return false;
    const r = img.getBoundingClientRect();
    return r.width >= 18 && r.width <= 68 && r.left >= 0 && r.right <= 84 &&
      r.bottom <= innerHeight && r.top > innerHeight - 110;
  }).sort((a,b) => b.getBoundingClientRect().bottom-a.getBoundingClientRect().bottom)[0];
  let photo = '';
  if (avatar?.naturalWidth) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 80;
      canvas.getContext('2d').drawImage(avatar,0,0,80,80);
      photo = canvas.toDataURL('image/jpeg',0.82);
    } catch {}
  }
  if (!header) return {photo};
  const title = header.querySelector('span[title], span[dir="auto"]')?.textContent.trim() || '';
  const rows = [...main.querySelectorAll('[data-id]')].filter(el => /^(true|false)_/.test(el.dataset.id));
  const key = rows.at(-1)?.dataset.id.split('_')[1] || '';
  const group = key.endsWith('@g.us') || !!header.querySelector('[data-icon="default-group"]');
  const phone = value => {
    const raw = value.trim().replace(/[\s().-]/g,'');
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
  if (!group && !number && title) {
    const pane = document.querySelector('[data-testid="contact-info-drawer"]');
    if (pane && [...pane.querySelectorAll('span')].some(n=>n.textContent.trim()===title)) {
      number = [...pane.querySelectorAll('span[dir]')].map(n=>phone(n.textContent)).find(Boolean) || '';
    }
  }
  return {photo, name:name.slice(0,100), group, number, contact, selected:!!(group && window.__zqSender && rows.some(r=>r.dataset.id===window.__zqSender))};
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
