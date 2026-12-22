function readyChat(contents) {
  try {
    return !!contents && !contents.isDestroyed() && !contents.isLoadingMainFrame() &&
      new URL(contents.getURL()).origin === 'https://web.whatsapp.com';
  } catch { return false; }
}
async function runInChat(contents, code) {
  if (!readyChat(contents)) return null;
  try {
    return await contents.executeJavaScriptInIsolatedWorld(1007, [{code}]);
  } catch (error) {
    if (!readyChat(contents)) return null;
    throw error;
  }
}
module.exports = {readyChat, runInChat};
