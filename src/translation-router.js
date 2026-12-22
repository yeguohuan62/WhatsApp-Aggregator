'use strict';
const words = new Map(Object.entries({
  xq:'porque', q:'que', tb:'también', tmb:'también', finde:'fin de semana',
  laburo:'trabajo', laburar:'trabajar', guita:'dinero', mandame:'envíame',
  decime:'dime', contame:'cuéntame', haceme:'hazme', fijate:'fíjate',
  tenés:'tienes', podés:'puedes', querés:'quieres', sos:'eres', copado:'genial',
  buenisimo:'muy bueno', buenísimo:'muy bueno'
}));
function normalize(text) {
  return text.replace(/https?:\/\/\S+|\S+@\S+|[\p{L}\p{N}_]+/gu, word =>
    /^[A-Z]{2,}$/.test(word) ? word : words.get(word.toLowerCase()) || word);
}
async function google(text, request = globalThis.fetch, timeout = 6500) {
  const url = new URL('https://translate.googleapis.com/translate_a/single');
  url.search = new URLSearchParams({client:'gtx',sl:'es',tl:'zh-CN',dt:'t',q:text});
  if (url.href.length > 7500) throw Error('Long input');
  const response = await request(url.href, {signal:AbortSignal.timeout(timeout),
    credentials:'omit', redirect:'error',cache:'no-store'});
  if (!response.ok) throw Error('HTTP '+response.status);
  const [parts] = await response.json();
  if (!Array.isArray(parts) || !parts.length || parts.some(p=>!Array.isArray(p) || typeof p[0] !== 'string')) throw Error('Invalid translation');
  const value = parts.map(p=>p[0]).join('').trim();
  if (!value || value === text || !/\p{Script=Han}/u.test(value)) throw Error('Missing Chinese');
  return value;
}
function createRouter(local, request) {
  let retryAt = 0;
  return async function translate(text) {
    const clean = normalize(text);
    if (Date.now() >= retryAt && clean.length <= 5000) {
      try {
        return {provider:'Google', text:await google(clean,request)};
      } catch (err) {
        if (err.message !== 'Long input' && err.message !== 'Missing Chinese') {
          retryAt = Date.now() + (err.message === 'HTTP 429' ? 60000 : 15000);
        }
      }
    }
    return {provider:'本地',text:await local(clean.length <= 5000 ? clean : text)};
  };
}
module.exports = {normalize,google,createRouter};
