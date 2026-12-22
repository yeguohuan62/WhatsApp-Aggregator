const fs = require('node:fs');
const crypto = require('node:crypto');
const digest = (pin, salt) => crypto.scryptSync(pin, salt, 32);
const valid = pin => typeof pin === 'string' && /^\d{6}$/.test(pin);

module.exports = function pinStore(file) {
  let state;
  try {
    state = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!state?.salt || !/^[a-f0-9]{64}$/.test(state.hash)) throw Error('锁屏配置损坏');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  function save(next) {
    fs.writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 });
    fs.renameSync(file + '.tmp', file);
    state = next;
  }
  return {
    get enabled() { return !!state; },
    get minutes() { return state?.minutes || 0; },
    verify(pin) {
      if (!state) throw Error('尚未设置');
      const wait = state.until - Date.now();
      if (wait > 0) throw Error('请等待 ' + Math.ceil(wait / 1000) + ' 秒再试');
      if (!valid(pin) || !crypto.timingSafeEqual(digest(pin, state.salt), Buffer.from(state.hash, 'hex'))) {
        const failures = state.failures + 1;
        save({ ...state, failures, until: Date.now() + (failures >= 5 ? 30000 : 0) });
        throw Error(failures >= 5 ? 'PIN 错误，请等待 30 秒' : 'PIN 错误');
      }
      if (state.failures) save({ ...state, failures: 0, until: 0 });
    },
    configure(old, pin, minutes) {
      if (state) this.verify(old);
      if (pin === null && state) {
        fs.unlinkSync(file);
        state = undefined;
        return;
      }
      if (![0, 1, 5, 10, 30].includes(minutes)) throw Error('请选择锁屏时间');
      if (state && pin === '') return save({ ...state, minutes });
      if (!valid(pin)) throw Error('请输入 6 位数字');
      const salt = crypto.randomBytes(16).toString('hex');
      save({ salt, hash: digest(pin, salt).toString('hex'), minutes, failures: 0, until: 0 });
    }
  };
};
