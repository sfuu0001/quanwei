import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 20000 });
const p = (b.contexts()[0]).pages().find((x) => x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);

await p.goto('https://dash.cloudflare.com/e59a284d78457e0dee6721ef63bab330/urbradar.com/dns/records', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
for (let i = 0; i < 10; i++) { await p.waitForTimeout(2500); const ok = await p.evaluate(() => /DNS only|Proxied/i.test(document.body.innerText || '')); if (ok) break; }

// 1) 打开 apex（非 www）行的 Edit
const opened = await p.evaluate(() => {
  // 找 all rows，定位 name 恰为 urbradar.com 的那行
  const rows = [...document.querySelectorAll('[role="row"],tr')];
  for (const tr of rows) {
    const txt = (tr.innerText || '').replace(/\s+/g, ' ');
    // 排除 www 行
    if (!/\burbradar\.com\b/.test(txt) || /www\.urbradar\.com/.test(txt)) continue;
    if (!/8\.218\.78\.55/.test(txt)) continue;
    const btn = [...tr.querySelectorAll('button,a')].find((x) => /^(Edit|编辑)$/i.test((x.innerText || '').trim()));
    if (btn) {
      const r = btn.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), row: txt.slice(0, 60) };
    }
  }
  return null;
});
console.log('打开 apex 编辑:', JSON.stringify(opened));
if (opened) {
  await p.mouse.click(opened.x, opened.y);
  await p.waitForTimeout(3000);
  // 2) 找 Delete 按钮
  const del = await p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /^(Delete|删除)$/i.test((x.innerText || '').trim()));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  });
  console.log('Delete 按钮:', JSON.stringify(del));
  if (del) {
    await p.mouse.click(del.x, del.y);
    await p.waitForTimeout(2500);
    // 确认弹窗
    const confirmed = await p.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /^(Delete|删除|Confirm|确认)$/i.test((x.innerText || '').trim()));
      if (b) { b.click(); return true; }
      return false;
    });
    console.log('确认删除:', confirmed);
    await p.waitForTimeout(5000);
    const rows = await p.evaluate(() => {
      const out = [];
      document.querySelectorAll('[role="row"],tr').forEach((tr) => {
        const t = (tr.innerText || '').replace(/\s+/g, ' ').trim();
        if (/urbradar\.com/.test(t) && t.length > 10) out.push(t.slice(0, 80));
      });
      return [...new Set(out)];
    });
    console.log('删除后记录:');
    rows.forEach((r) => console.log('  ' + r));
  }
}
await b.close().catch(() => {});
