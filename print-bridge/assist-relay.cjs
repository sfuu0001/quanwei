/**
 * Urban Radar · 远程协助 WebSocket 中继（零依赖 · node 原生实现）
 * ----------------------------------------------------------------------------
 * 用途：打通「CCTV 监控台 ↔ 真实食客端」的跨浏览器 / 跨设备协助通道。
 *   - 浏览器内多窗口：BroadcastChannel 已足够（同源同 profile）；
 *   - 跨浏览器（Chrome ↔ Edge）/ 跨设备（电脑 ↔ 手机）：BroadcastChannel 不通，
 *     统一经本中继转发。
 *
 * 协议（JSON 文本帧）：
 *   → { type:'hello',  fromId, room }            客户端加入（room 按桌位分组）
 *   → { type:'assist', fromId, room, kind, nx, ny }  协助事件（move/click）
 *   ← 服务端把 assist 广播给同 room 的其他客户端（不回发来源端）
 *   → { type:'ping' }  ← { type:'pong' }        心跳
 *
 * 启动：node assist-relay.js   （默认端口 17779，可用 PORT 环境变量覆盖）
 */
const http = require('http');
const crypto = require('crypto');
const os = require('os');

// 端口：ASSIST_RELAY_PORT > PORT > 17779（保持向后兼容）
const PORT = Number(process.env.ASSIST_RELAY_PORT || process.env.PORT || 17779);

// HOST（P2｜2026-10-03 本地部署收尾）：
//   默认 127.0.0.1（仅本机）——不给无意暴露面；
//   `--lan` 或 ASSIST_RELAY_HOST=0.0.0.0 → 开放局域网，供「店员在另一台机器看店内 CCTV / 跨设备协助」。
//   ⚠ 开放后仅依赖同网段隔离，未加鉴权（与既有设计一致：中继只转发协助事件，不含业务敏感数据）。
const HOST = (() => {
  if (process.env.ASSIST_RELAY_HOST) return String(process.env.ASSIST_RELAY_HOST).trim();
  const hostArg = process.argv.find((a) => typeof a === 'string' && a.startsWith('--host='));
  if (hostArg) return hostArg.slice('--host='.length).trim();
  if (process.argv.includes('--lan')) return '0.0.0.0';
  return '127.0.0.1';
})();

/** 列出本机局域网 IPv4（供 --lan 时打印给店员用的地址） */
function listLanAddresses() {
  const out = [];
  try {
    const ifaces = os.networkInterfaces();
    Object.keys(ifaces).forEach((name) => {
      (ifaces[name] || []).forEach((info) => {
        if (info && info.family === 'IPv4' && !info.internal) out.push(info.address);
      });
    });
  } catch {
    /* 忽略 */
  }
  return out;
}

const MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/** @type {Set<{socket: any, fromId: string, room: string, table?: string, isOwner?: boolean, ip?: string}>} */
const clients = new Set();

/** 桌号路由表：tableCode -> 该桌的客户端列表（桌主排前） */
const routes = new Map();
function tableHasOwner(table) {
  if (!table) return false;
  return (routes.get(table) || []).some((c) => c.isOwner);
}
function setTable(table, client, role) {
  if (!table) return;
  if (!routes.has(table)) routes.set(table, []);
  const list = routes.get(table);
  if (!list.includes(client)) list.push(client);
  client.isOwner = client.isOwner || role === 'owner' || list.length === 1;
}

const server = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/api/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      service: 'assist-relay',
      clients: clients.size,
      port: PORT,
      routes: [...routes.entries()].map(([t, list]) => ({ table: t, endpoints: list.map((c) => ({ fromId: c.fromId, ip: c.ip, owner: !!c.isOwner })) })),
    }));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('assist-relay');
});

/** 编码一个文本帧（服务端 → 客户端，不掩码） */
function encodeTextFrame(str) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

/** 解析收到的帧（客户端 → 服务端，带掩码）；返回 { opcode, payload } 或 null（数据不足） */
function decodeFrame(buf) {
  if (buf.length < 2) return null;
  const opcode = buf[0] & 0x0f;
  const masked = (buf[1] & 0x80) === 0x80;
  let len = buf[1] & 0x7f;
  let offset = 2;
  if (len === 126) {
    if (buf.length < 4) return null;
    len = buf.readUInt16BE(2);
    offset = 4;
  } else if (len === 127) {
    if (buf.length < 10) return null;
    len = Number(buf.readBigUInt64BE(2));
    offset = 10;
  }
  const maskLen = masked ? 4 : 0;
  if (buf.length < offset + maskLen + len) return null;
  let payload = buf.slice(offset + maskLen, offset + maskLen + len);
  if (masked) {
    const mask = buf.slice(offset, offset + 4);
    payload = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
  }
  return { opcode, payload, consumed: offset + maskLen + len };
}

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash('sha1').update(key + MAGIC).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  const client = { socket, fromId: '', room: 'default' };
  clients.add(client);
  console.log(`[relay] +client (${clients.size} online)`);

  let buffer = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      const frame = decodeFrame(buffer);
      if (!frame) break;
      buffer = buffer.slice(frame.consumed);
      if (frame.opcode === 0x8) {
        socket.end();
        return;
      }
      if (frame.opcode === 0x9) {
        socket.write(Buffer.from([0x8a, 0x00])); // pong
        continue;
      }
      if (frame.opcode !== 0x1) continue;
      let msg;
      try {
        msg = JSON.parse(frame.payload.toString('utf8'));
      } catch {
        continue;
      }
      if (msg.type === 'hello') {
        client.fromId = String(msg.fromId || '');
        client.room = String(msg.room || 'default');
        if (msg.table) setTable(String(msg.table), client, msg.role === 'owner' ? 'owner' : 'guest');
        continue;
      }
      // 桌号注册：绑定「桌位 → 客户端」，同桌第一个注册者为桌主（owner 优先路由）
      if (msg.type === 'register') {
        client.fromId = String(msg.fromId || client.fromId);
        client.table = String(msg.table || '');
        client.isOwner = msg.role === 'owner' || !tableHasOwner(client.table);
        client.ip = String(msg.ip || '');
        setTable(client.table, client, client.isOwner ? 'owner' : 'guest');
        console.log(`[relay] register table=${client.table} from=${client.fromId} role=${client.isOwner ? 'owner' : 'guest'}`);
        socket.write(encodeTextFrame(JSON.stringify({ type: 'registered', table: client.table, role: client.isOwner ? 'owner' : 'guest', fromId: client.fromId })));
        continue;
      }
      // 桌号路由查询：返回该桌的客户端（桌主优先）
      if (msg.type === 'lookup') {
        const t = String(msg.table || '');
        const list = routes.get(t) || [];
        const owner = list.find((c) => c.isOwner) || list[0];
        socket.write(encodeTextFrame(JSON.stringify({
          type: 'lookup-result',
          table: t,
          found: !!owner,
          target: owner ? { fromId: owner.fromId, ip: owner.ip, isOwner: !!owner.isOwner, count: list.length } : null,
        })));
        continue;
      }
      if (msg.type === 'ping') {
        socket.write(encodeTextFrame(JSON.stringify({ type: 'pong', t: Date.now() })));
        continue;
      }
      if (msg.type === 'assist') {
        const out = Object.assign({}, msg, { relayedAt: Date.now() });
        const wire = encodeTextFrame(JSON.stringify(out));
        let n = 0;
        const targetId = String(msg.targetId || '');
        clients.forEach((c) => {
          if (c === client) return; // 不回发来源端（来源端已本地注入）
          // 定向优先：指定 targetId 时只发给该客户端；否则退回同房间广播
          if (targetId) {
            if (c.fromId !== targetId) return;
          } else if (c.room !== client.room) {
            return;
          }
          try {
            c.socket.write(wire);
            n++;
          } catch {
            clients.delete(c);
          }
        });
        console.log(`[relay] assist ${msg.kind} ${targetId ? '→target ' + targetId : 'room=' + client.room} → ${n} client(s)`);
        continue;
      }
      // 映射回执（注入端 → 源宿主）：定向回传，让 CCTV 控台确知「操作是否真实映射」
      if (msg.type === 'ack') {
        const out = Object.assign({}, msg, { relayedAt: Date.now() });
        const wire = encodeTextFrame(JSON.stringify(out));
        const targetId = String(msg.targetId || '');
        let n = 0;
        clients.forEach((c) => {
          if (c === client) return; // 不回发来源端
          if (targetId) {
            if (c.fromId !== targetId) return;
          } else if (c.room !== client.room) {
            return;
          }
          try {
            c.socket.write(wire);
            n++;
          } catch {
            clients.delete(c);
          }
        });
        console.log(`[relay] ack ${msg.kind || ''} id=${msg.id || '-'} via=${msg.via || '-'} ok=${msg.ok} changed=${msg.changed} ${targetId ? '→' + targetId : 'room=' + client.room} → ${n} client(s)`);
      }
    }
  });

  const drop = () => {
    clients.delete(client);
    routes.forEach((list, t) => {
      const next = list.filter((c) => c !== client);
      if (next.length === 0) routes.delete(t);
      else routes.set(t, next);
    });
    console.log(`[relay] -client (${clients.size} online, ${routes.size} table(s))`);
  };
  socket.on('close', drop);
  socket.on('error', drop);
});

server.listen(PORT, HOST, () => {
  const opened = HOST === '0.0.0.0' || HOST === '::';
  console.log('============================================================');
  console.log('  Urban Radar · 远程协助中继 (WebSocket)');
  console.log(`  监听: ws://${HOST}:${PORT}   健康检查: http://${HOST}:${PORT}/health`);
  if (opened) {
    const lan = listLanAddresses();
    if (lan.length > 0) {
      console.log('  局域网可达地址（店员在别的设备上用这些）:');
      lan.forEach((ip) => {
        console.log(`    ws://${ip}:${PORT}   http://${ip}:${PORT}/health`);
      });
    } else {
      console.log('  (未检测到局域网 IPv4 地址，请检查网络连接)');
    }
    console.log('  [!] 首次开放可能被 Windows 防火墙拦截：弹窗请点"允许访问"。');
  } else {
    console.log('  当前仅本机可访问；需跨设备请加 --lan（或设 ASSIST_RELAY_HOST=0.0.0.0）');
  }
  console.log('  跨浏览器/跨设备协助通道；不启动时前端自动降级为同浏览器广播。');
  console.log('============================================================');
});
