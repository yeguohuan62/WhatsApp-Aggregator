module.exports = function closePage(contents, timeout = 10000) {
  if (contents.isDestroyed()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    function finish(error) {
      clearTimeout(timer);
      contents.removeListener('destroyed', closed);
      if (error) reject(error);
      else resolve();
    }
    const closed = () => finish();
    const timer = setTimeout(() => finish(new Error('账号页面关闭超时，已保留账号，请重试')), timeout);
    contents.once('destroyed', closed);
    try {
      contents.close({ waitForBeforeUnload: false });
    } catch (error) { finish(error); }
  });
};
