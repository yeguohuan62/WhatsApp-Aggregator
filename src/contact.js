function readContact(withAvatar = true) {
  const main = document.querySelector('#main');
  const header = main?.querySelector('header');
  const avatar = withAvatar ? [...document.querySelectorAll('img, canvas, [role="img"], [style*="background-image"]')].filter(img => {
    if (img.closest('#main, #pane-side')) return false;
    const rect = img.getBoundingClientRect();
    return rect.width >= 18 && rect.width <= 68 && rect.left >= 0 && rect.right <= 84 && rect.bottom <= innerHeight && rect.top > innerHeight - 110;
  }).sort((a,b) => b.getBoundingClientRect().bottom-a.getBoundingClientRect().bottom)[0] : null;
  let photo = '', crop;
  const bounds = avatar?.getBoundingClientRect();
  if (bounds) crop = {x:Math.round(bounds.left),y:Math.round(bounds.top),width:Math.round(Math.min(bounds.width,bounds.height)),height:Math.round(Math.min(bounds.width,bounds.height))};
  if (avatar?.naturalWidth) {
    try { const canvas=document.createElement('canvas'); canvas.width=canvas.height=80; canvas.getContext('2d').drawImage(avatar,0,0,80,80); photo=canvas.toDataURL('image/jpeg',0.82); } catch {}
  }
  if (!header) return {photo,crop};
  const name = header.querySelector('span[title], span[dir="auto"]')?.textContent.trim() || '';
  // Read only rendered, visible text from WhatsApp's open contact-information panel.
  const panels = [...document.querySelectorAll('[role="dialog"], [role="complementary"], [data-testid*="drawer"], [data-testid*="contact-info"]')]
    .filter(el => el.getClientRects().length && !el.closest('#main') && el.innerText?.trim());
  const visibleText = panels.map(el=>el.innerText).join('\n');
  const match = visibleText.match(/(?:\+|00)[1-9](?:[\d\s().-]{5,20}\d)/);
  const number = match ? match[0].replace(/^00/,'+').replace(/[\s().-]/g,'') : '';
  const group = !!header.querySelector('[data-icon="default-group"]');
  return {photo,crop,name:name.slice(0,100),group,number,contact:number,selected:false};
}
function details(info) {
  const {parsePhoneNumberFromString}=require('libphonenumber-js');
  const tz=require('countries-and-timezones');
  const number=/^\+\d{7,15}$/.test(info.number)?info.number:'';
  const parsed=number&&parsePhoneNumberFromString(number);
  const code=parsed?.country;
  const zones=code?tz.getCountry(code)?.timezones||[]:[];
  const zone=code==='AR'?'America/Argentina/Buenos_Aires':zones.length===1?zones[0]:'';
  const region=code?new Intl.DisplayNames(['zh-CN'],{type:'region'}).of(code):'';
  const id=info.name?'name:'+String(info.name).trim().normalize('NFKC').toLocaleLowerCase().slice(0,100):(number?'phone:'+number:'');
  return {number,region,zone,zones,id,name:String(info.name||'').slice(0,100),group:!!info.group,photo:typeof info.photo==='string'&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]{1,30000}$/.test(info.photo)?info.photo:''};
}
function parseManualPhone(raw) {
  const {parsePhoneNumberFromString}=require('libphonenumber-js');
  const parsed=parsePhoneNumberFromString(String(raw||'').trim());
  if (!parsed?.isValid()) return null;
  const zones=require('countries-and-timezones').getCountry(parsed.country)?.timezones||[];
  return {number:parsed.number,region:new Intl.DisplayNames(['zh-CN'],{type:'region'}).of(parsed.country),zones,zone:parsed.country==='AR'?'America/Argentina/Buenos_Aires':zones.length===1?zones[0]:''};
}
module.exports={readContact,details,parseManualPhone};
