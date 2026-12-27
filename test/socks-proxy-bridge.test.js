const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { createSocksBridge, readBytes } = require('../src/socks-proxy-bridge');
test('authenticated SOCKS5 bridge forwards domain intact and tunnels payload', {timeout:5000}, async () => {
  const sockets = new Set();
  let received;
  const upstream = net.createServer(socket => {
    sockets.add(socket);
    socket.on('error',()=>{});
    socket.on('close',()=>sockets.delete(socket));
    (async()=>{
      assert.deepEqual(await readBytes(socket,3),Buffer.from([5,1,2]));
      socket.write(Buffer.from([5,2]));
      const auth = await readBytes(socket,2);
      assert.equal(auth[0],1);
      const user = (await readBytes(socket,auth[1])).toString();
      const plen = (await readBytes(socket,1))[0];
      const pass = (await readBytes(socket,plen)).toString();
      assert.equal(user,'alice'); assert.equal(pass,'secret');
      socket.write(Buffer.from([1,0]));
      assert.deepEqual(await readBytes(socket,4),Buffer.from([5,1,0,3]));
      const domainLen = (await readBytes(socket,1))[0];
      received = (await readBytes(socket,domainLen)).toString();
      assert.deepEqual(await readBytes(socket,2),Buffer.from([1,187]));
      socket.write(Buffer.from([5,0,0,1,127,0,0,1,0,80]));
      const data = await readBytes(socket,4);
      socket.write(data);
    })().catch(error=>socket.destroy(error));
  });
  await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
  const bridge = await createSocksBridge({host:'127.0.0.1',port:upstream.address().port,username:'alice',password:'secret'});
  const local = new URL(bridge.proxyRules);
  const client = net.createConnection({host:local.hostname,port:Number(local.port)});
  client.on('error',()=>{});
  try {
    client.write(Buffer.from([5,1,0]));
    assert.deepEqual(await readBytes(client,2),Buffer.from([5,0]));
    const name = Buffer.from('example.test');
    client.write(Buffer.concat([Buffer.from([5,1,0,3,name.length]),name,Buffer.from([1,187])]));
    assert.equal((await readBytes(client,10))[1],0);
    client.write('ping');
    assert.equal((await readBytes(client,4)).toString(),'ping');
    assert.equal(received,'example.test');
  } finally {
    client.destroy(); bridge.close();
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve=>upstream.close(resolve));
  }
});
