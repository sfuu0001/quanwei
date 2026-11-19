#!/usr/bin/env node
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const URL = 'http://127.0.0.1:4180/';

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 420, height: 860 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 300)));
await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);

const hudDetail = () => page.evaluate(() => {
  for (const el of document.querySelectorAll('div,span')) {
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (/共\s*\d+\s*款/.test(t) && /浏览\s*\d+\s*%/.test(t) && t.length < 80) {
      // 向上找最近的 fixed 容器
      let node = el, fixed = null;
      while (node && node !== document.body) {
        const cs = getComputedStyle(node);
        if (cs.position === 'fixed') { fixed = node; break; }
        node = node.parentElement;
      }
      const target = fixed || el;
      const cs = getComputedStyle(target);
      const r = target.getBoundingClientRect();
      // 祖先链可见性
      let vis = true, why = '';
      let n = target;
      while (n && n !== document.documentElement) {
        const s = getComputedStyle(n);
        if (s.display === 'none') { vis = false; why = `祖先 ${n.tagName}.${(n.className||'').toString().split(' ')[0]} display:none`; break; }
        if (s.visibility === 'hidden') { vis = false; why = 'visibility:hidden'; break; }
        if (s.opacity === '0') { vis = false; why = `祖先 opacity:0`; break; }
        n = n.parentElement;
      }
      const inViewport = r.top >= -5 && r.top <= window.innerHeight && r.width > 0 && r.height > 0;
      return {
        text: t,
        fixedFound: !!fixed,
        opacity: cs.opacity,
        display: cs.display,
        rect: { top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) },
        ancestorVisible: vis, why, inViewport,
        elementFromPointAtHud: (() => { const p = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)); return p ? p.tagName + '.' + (p.className || '').toString().split(' ')[0] : 'null'; })()
      };
    }
  }
  return null;
});

console.log('--- 首页 60% ---');
await page.evaluate(() => { const el = document.getElementById('main-content-scroll-area'); if (el) el.scrollTop = Math.round((el.scrollHeight - el.clientHeight) * 0.6); });
await page.waitForTimeout(400);
console.log(JSON.stringify(await hudDetail(), null, 2));

console.log('--- 点击「我的」后 ---');
await page.locator('button:has-text("我的"), a:has-text("我的")').last().click();
await page.waitForTimeout(1600);
const d = await hudDetail();
console.log(JSON.stringify(d, null, 2));
console.log('activeTab =', await page.evaluate(() => document.querySelector('[id^="tab-view-container-"]')?.id));

await page.screenshot({ path: '.verify/shots/hud-after-profile.png' });
console.log('pageerrors:', errs.length, JSON.stringify(errs.slice(0, 3)));
await browser.close();
