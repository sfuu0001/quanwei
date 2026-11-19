import net from 'node:net';

// 1) 3000 端口能否真正绑定（netstat 无 LISTENING ≠ 一定能 bind）
await new Promise((resolve) => {
  const srv = net.createServer();
  srv.once('error', (e) => {
    console.log(`3000 绑定测试: 失败 (${e.code}) —— 端口仍被占用`);
    resolve();
  });
  srv.once('listening', () => {
    console.log('3000 绑定测试: 成功 —— 端口彻底空闲，可被任意服务接管');
    srv.close(() => resolve());
  });
  srv.listen(3000, '0.0.0.0');
});

// 2) 逐个探测本项目相关端口：串行绑定，握有 LISTENING 的必然 EADDRINUSE
const ports = [3000, 3001, 3010, 3080, 8742, 9999, 17778, 19000, 19001, 9224, 9226, 7897];
const probe = (port) =>
  new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', (e) => resolve({ port, free: false, code: e.code }));
    srv.once('listening', () => srv.close(() => resolve({ port, free: true })));
    srv.listen(port, '0.0.0.0');
  });

console.log('\n端口    状态        说明');
for (const port of ports) {
  const r = await probe(port);
  const note = r.free ? '空闲（可立即被接管）' : `被占用 ${r.code === 'EADDRINUSE' ? '(有服务在监听)' : '(' + r.code + ')'}`;
  console.log(`${String(port).padEnd(7)} ${(r.free ? 'FREE  ' : 'IN-USE').padEnd(11)} ${note}`);
}
