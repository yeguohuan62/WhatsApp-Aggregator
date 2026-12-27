'use strict';
const net = require('node:net');

// Chromium does not implement SOCKS5 username/password authentication.
// Translate its local no-auth SOCKS5 handshake to an authenticated upstream.
// Destination addresses are forwarded unchanged (including DNS names).
function readBytes(socket, length) {
  return new Promise((resolve, reject) => {
    function clean() {
      socket.off('readable', read);
      socket.off('end', fail);
      socket.off('close', fail);
      socket.off('error', fail);
    }
    function fail() { clean(); reject(new Error('SOCKS5 连接已关闭')); }
    function read() {
      const data = socket.read(length);
      if (data !== null) {
        if (data.length !== length) return fail();
        clean(); resolve(data);
      }
    }
    socket.on('readable', read);
    socket.once('end', fail);
    socket.once('close', fail);
    socket.once('error', fail);
    if (socket.destroyed || socket.readableEnded) fail();
    else read();
  });
}
async function readAddress(socket, type) {
  if (type === 1) return readBytes(socket, 6);
  if (type === 4) return readBytes(socket, 18);
  if (type === 3) {
    const length = await readBytes(socket, 1);
    if (!length[0]) throw new Error('SOCKS5 目标地址无效');
    return Buffer.concat([length, await readBytes(socket, length[0] + 2)]);
  }
  throw new Error('SOCKS5 地址类型不支持');
}
async function createSocksBridge({ host, port, username, password }) {
  const clients = new Set();
  const user = Buffer.from(username), pass = Buffer.from(password);
  if (!user.length || !pass.length || user.length > 255 || pass.length > 255) throw new Error('SOCKS5 认证长度无效');
  let closed = false;
  const server = net.createServer(client => {
    if (closed || clients.size >= 256) return client.destroy();
    clients.add(client);
    let upstream;
    const destroy = () => { client.destroy(); upstream?.destroy(); };
    client.on('error', destroy);
    client.once('close', () => { clients.delete(client); upstream?.destroy(); });
    client.setTimeout(15000, destroy);
    (async () => {
      const hello = await readBytes(client, 2);
      if (hello[0] !== 5 || !hello[1]) throw new Error('SOCKS5 握手格式错误');
      const methods = await readBytes(client, hello[1]);
      if (!methods.includes(0)) throw new Error('本机 SOCKS5 握手不支持');
      client.write(Buffer.from([5, 0]));
      const request = await readBytes(client, 4);
      if (request[0] !== 5 || request[1] !== 1 || request[2] !== 0) throw new Error('仅支持 SOCKS5 TCP CONNECT');
      const destination = await readAddress(client, request[3]);
      upstream = net.createConnection({ host, port });
      upstream.on('error', destroy);
      upstream.once('close', () => client.destroy());
      upstream.setTimeout(15000, destroy);
      upstream.write(Buffer.from([5, 1, 2]));
      const method = await readBytes(upstream, 2);
      if (method[0] !== 5 || method[1] !== 2) throw new Error('上游 SOCKS5 不接受用户名密码认证');
      upstream.write(Buffer.concat([Buffer.from([1, user.length]), user, Buffer.from([pass.length]), pass]));
      const auth = await readBytes(upstream, 2);
      if (auth[0] !== 1 || auth[1] !== 0) throw new Error('SOCKS5 认证失败');
      upstream.write(Buffer.concat([request, destination]));
      const reply = await readBytes(upstream, 4);
      if (reply[0] !== 5 || reply[2] !== 0) throw new Error('SOCKS5 上游响应无效');
      const bound = await readAddress(upstream, reply[3]);
      client.write(Buffer.concat([reply, bound]));
      if (reply[1] !== 0) return client.end();
      client.setTimeout(0);
      upstream.setTimeout(0);
      client.pipe(upstream);
      upstream.pipe(client);
    })().catch(destroy);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve(); });
  });
  server.on('error', () => { for (const client of clients) client.destroy(); });
  return {
    proxyRules: 'socks5://127.0.0.1:' + server.address().port,
    close() {
      if (closed) return;
      closed = true;
      for (const client of clients) client.destroy();
      server.close();
    }
  };
}
module.exports = { createSocksBridge, readBytes };
