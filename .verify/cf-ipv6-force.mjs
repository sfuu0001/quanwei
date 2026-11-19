import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 20000 });
const p = (b.contexts()[0]).pages().find((x) => x.url().includes('dash.cloudflare.com'));
p.setDefaultTimeout(25000);

await p.goto('https://dash.cloudflare.com/e59a284d78457e0dee6721ef63bab330/urbradar.com/network', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
for (let i = 0; i < 10; i++) { await p.waitForTimeout(2500); const ok = await p.evaluate(() => /IPv6 Compatibility/i.test(document.body.innerText || '')); if (ok) break; }

// 先看 switch 的结构与被遮挡情况
const detail = await p.evaluate(() => {
  const s = document.querySelectorAll('[role="switch"]')[0];
  if (!s) return { err: 'no switch' };
  s.scrollIntoView({ block: 'center' });
  const r = s.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  // React fiber
  const key = Object.keys(s).find((k) => k.startsWith('__reactProps$') || k.startsWith('__reactFiber$'));
  let hasOnClick = false;
  if (key) {
    const propsKey = Object.keys(s).find((k) => k.startsWith('__reactProps$'));
    if (propsKey) hasOnClick = typeof s[propsKey]?.onClick === 'function';
  }
  return {
    rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    center: { x: Math.round(cx), y: Math.round(cy) },
    aria: s.getAttribute('aria-checked'),
    topElement: top ? top.tagName + '.' + String(top.className).slice(0, 40) : null,
    isSelfOnTop: top === s || s.contains(top),
    reactKey: key || null,
    reactHasOnClick: hasOnClick,
    disabled: s.disabled,
  };
});
console.log('开关详情:', JSON.stringify(detail, null, 1));

const cx = detail.center?.x, cy = detail.center?.y;
const getAria = () => p.evaluate(() => document.querySelectorAll('[role="switch"]')[0]?.getAttribute('aria-checked'));

if (cx) {
  // 方案 1：CDP 原生鼠标事件（真实事件序列）
  console.log('\n[方案1] CDP 原生鼠标事件');
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy });
  await p.waitForTimeout(300);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 });
  await p.waitForTimeout(120);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', clickCount: 1 });
  await p.waitForTimeout(3000);
  console.log('  结果 aria:', await getAria());

  // 方案 2：React fiber onClick 直接调用
  if ((await getAria()) === 'true') {
    console.log('\n[方案2] React fiber onClick');
    const r2 = await p.evaluate(() => {
      const s = document.querySelectorAll('[role="switch"]')[0];
      const propsKey = Object.keys(s).find((k) => k.startsWith('__reactProps$'));
      if (!propsKey) return 'no props key';
      const props = s[propsKey];
      if (typeof props.onClick === 'function') {
        props.onClick({ preventDefault() {}, stopPropagation() {}, currentTarget: s, target: s });
        return 'called onClick';
      }
      if (typeof props.onChange === 'function') {
        props.onChange({ target: { checked: false }, currentTarget: s });
        return 'called onChange';
      }
      return 'no handler; keys=' + Object.keys(props).join(',');
    });
    console.log('  ' + r2);
    await p.waitForTimeout(3000);
    console.log('  结果 aria:', await getAria());
  }

  // 方案 3：聚焦 + 空格
  if ((await getAria()) === 'true') {
    console.log('\n[方案3] 聚焦 + 空格');
    await p.evaluate(() => document.querySelectorAll('[role="switch"]')[0]?.focus());
    await p.waitForTimeout(400);
    await p.keyboard.press('Space');
    await p.waitForTimeout(3000);
    console.log('  结果 aria:', await getAria());
  }
}

await b.close().catch(() => {});
