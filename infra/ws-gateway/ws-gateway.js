const { WebSocketServer } = require("ws");
const { Client } = require("pg");
const PORT = 3200;
const subs = new Map();
const wss = new WebSocketServer({ port: PORT, host: "127.0.0.1" });

function broadcast(tableCode, msg) {
  const out = JSON.stringify(Object.assign({ tableCode }, msg, { at: Date.now() }));
  for (const [ws, set] of subs) {
    if ((set.has(tableCode) || set.has("*")) && ws.readyState === 1) ws.send(out);
  }
}

let pgClient = null;
function connectPg() {
  if (pgClient) { try { pgClient.end(); } catch (e) {} }
  pgClient = new Client({ connectionString: "postgres://foodtruck_app:Ft1EVwUS60DZ9lDIRqxQ@localhost:5432/foodtruck" });
  pgClient.on("notification", (n) => {
    try {
      const p = JSON.parse(n.payload);
      broadcast(p.tableCode, { kind: "bell", tableCode: p.tableCode, cartRev: p.cartRev, sessionRev: p.sessionRev, status: p.status, evType: p.type });
    } catch {}
  });
  pgClient.on("error", () => { try { pgClient.end(); } catch (e) {} setTimeout(connectPg, 3000); });
  pgClient.connect().then(() => pgClient.query("LISTEN table_ev")).catch(() => setTimeout(connectPg, 3000));
}
connectPg();

wss.on("connection", (ws) => {
  ws.isAlive = true;
  subs.set(ws, new Set());
  console.log(new Date().toISOString() + " conn open, total=" + subs.size);
  ws.on("message", (raw) => {
    let m = null;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m.subscribe && typeof m.subscribe === "string") { subs.get(ws).add(m.subscribe); return; }
    if (m.unsubscribe && typeof m.unsubscribe === "string") { subs.get(ws).delete(m.unsubscribe); return; }
    // 应用层心跳：客户端 25s 一次，立即回 pong（客户端以此做半开连接探活）
    // 【2026-11-09】通用 topic 广播：菜品沽清 / 营业状态等业务域的跨设备实时推送。
    // 订阅方发 {subscribe:"@dishes"}，发布方发 {publishTopic:"@dishes", rev}。
    if (m.publishTopic && typeof m.publishTopic === "string") {
      const out = JSON.stringify({
        kind: "topic",
        topic: m.publishTopic,
        rev: typeof m.rev === "number" ? m.rev : Date.now(),
        by: typeof m.by === "string" ? m.by : "",
        payload: m.payload || null,
        at: Date.now()
      });
      let n = 0;
      for (const [c, set] of subs) {
        if ((set.has(m.publishTopic) || set.has("*")) && c.readyState === 1) {
          try { c.send(out); n++; } catch (e) {}
        }
      }
      console.log(new Date().toISOString() + " topic " + m.publishTopic + " -> " + n + " clients");
      return;
    }
    if (m.heartbeat) { try { ws.send(JSON.stringify({ kind: "pong", at: Date.now() })); } catch (e) {} return; }
    if (m.publish && m.payload && typeof m.payload.sessionId === "string" && typeof m.tableCode === "string") {
      broadcast(m.tableCode, { kind: "hot", payload: m.payload });
    }
  });
  ws.on("pong", () => { ws.isAlive = true; });
  ws.on("close", () => { subs.delete(ws); console.log(new Date().toISOString() + " conn close, total=" + subs.size); });
  ws.on("error", () => {});
});

// 协议层探活：30s ping；连续两轮无 pong 判死 terminate（回收半开连接）
setInterval(() => {
  for (const [ws] of subs) {
    if (ws.readyState !== 1) { subs.delete(ws); continue; }
    if (ws.isAlive === false) {
      try { ws.terminate(); } catch (e) {}
      subs.delete(ws);
      console.log(new Date().toISOString() + " conn reaped (no pong), total=" + subs.size);
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

console.log("ws-gateway listening 127.0.0.1:" + PORT);
