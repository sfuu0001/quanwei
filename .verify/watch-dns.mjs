import { execSync } from 'node:child_process';
import fs from 'node:fs';

/**
 * 等 CF 权威 DNS 刷新（记录已改 DNS only，权威有缓存）。
 * 每 60 秒查一次，最多 8 分钟；一旦 apex 返回源站 IP 就报告并结束。
 */
const LOG = 'C:/Users/Public/wb-p0-ws/.verify/dns-watch.log';
const SRC_IP = '8.218.78.55';

function query() {
  try {
    const out = execSync('nslookup urbradar.com ariella.ns.cloudflare.com', { encoding: 'utf8', timeout: 15000 });
    const addrs = [...out.matchAll(/(\d+\.\d+\.\d+\.\d+)/g)].map((m) => m[1]);
    return [...new Set(addrs)];
  } catch {
    return [];
  }
}

fs.writeFileSync(LOG, `开始等待 DNS 生效 ${new Date().toISOString()}\n`);

let done = false;
for (let i = 0; i < 8; i++) {
  const addrs = query();
  const ok = addrs.includes(SRC_IP);
  const line = `[${new Date().toISOString()}] apex=${JSON.stringify(addrs)} ${ok ? '✓ 已生效' : '（仍缓存）'}`;
  console.log(line);
  fs.appendFileSync(LOG, line + '\n');
  if (ok) { done = true; break; }
  await new Promise((r) => setTimeout(r, 60000));
}

fs.appendFileSync(LOG, done ? 'DNS 已生效\n' : '等待超时（可能需要更久）\n');
process.exit(0);
