const sessions = new WeakMap();

function parts(text) {
  const chars = Array.from(text);
  const result = [];
  for (let start=0; start<chars.length;) {
    let end = Math.min(start+1200,chars.length);
    if (end < chars.length) {
      let cut = end;
      while (cut > start+600 && !/[.!?\s]/u.test(chars[cut-1])) cut--;
      if (cut > start+600) end = cut;
    }
    result.push(chars.slice(start,end).join(''));
    start = end;
  }
  return result;
}

async function translateHistory(page,text,translate,active) {
  if (!sessions.has(page)) sessions.set(page,new Map());
  const cache = sessions.get(page);
  const values = [];
  for (const part of parts(text)) {
    if (!active()) return null;
    if (!/[a-záéíóúüñ]/i.test(part)) { values.push({text:part}); continue; }
    let pending = cache.get(part);
    if (!pending) {
      pending = Promise.resolve().then(()=>translate(part));
      cache.set(part,pending);
      if (cache.size>1500) cache.delete(cache.keys().next().value);
    }
    try { values.push(await pending); }
    catch (error) { cache.delete(part); throw error; }
  }
  return {text:values.map(v=>v.text).join(''),provider:[...new Set(values.map(v=>v.provider).filter(Boolean))].join(' + ')};
}
module.exports = {translateHistory,parts};
