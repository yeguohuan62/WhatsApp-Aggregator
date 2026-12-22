function readContact() {
  const main = document.querySelector('#main');
  const header = main?.querySelector('header');
  const avatar = document.querySelector('nav img, [data-testid="menu-bar-profile"] img, [data-icon="settings-refreshed"] ~ button img, [aria-label="个人资料"] img, [aria-label="Profile"] img, [aria-label="Perfil"] img');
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
  const id = number || (/^\d{5,25}@lid$/.test(info.contact) ? info.contact : '');
  return {number, region, zone, zones, id, name:String(info.name || '').slice(0,100), group:!!info.group, selected:!!info.selected,
    photo:typeof info.photo === 'string' && /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]{1,30000}$/.test(info.photo) ? info.photo : ''};
}
module.exports = {readContact, details};
