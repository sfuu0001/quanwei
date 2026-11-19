#!/usr/bin/env node
/**
 * 验收：菜品滚动联动 HUD
 * 对 dist(4174) 与 snap-dist(4180, 当前源码构建) 各跑一遍
 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const CHROME = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const TARGETS = [
  { name: 'dist(4174)', url: 'http://127.0.0.1:4174/' },
  { name: 'snap(4180,当前源码)', url: 'http://127.0.0.1:4180/' }
];

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

for (const target of TARGETS) {
  console.log('\n' + '='.repeat(70));
  console.log('目标:', target.name, target.url);
  console.log('='.repeat(70));

  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 300)));

  await page.goto(target.url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  // 找滚动容器
  const containerInfo = await page.evaluate(() => {
    const cands = Array.from(document.querySelectorAll('*')).filter((el) => {
      const cs = getComputedStyle(el);
      return el.scrollHeight > el.clientHeight + 200 && /(auto|scroll)/.test(cs.overflowY);
    });
    const el = cands.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
    return el ? { tag: el.tagName, id: el.id, cls: (el.className || '').toString().slice(0, 80), sh: el.scrollHeight, ch: el.clientHeight } : null;
  });
  console.log('滚动容器:', JSON.stringify(containerInfo));

  // HUD 探测：找含 "共 N 款" 与 "浏览 X%" 的元素
  const findHud = () => page.evaluate(() => {
    const all = Array.from(document.querySelectorAll('div,span'));
    for (const el of all) {
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (/共\s*\d+\s*款/.test(t) && /浏览\s*\d+\s*%/.test(t) && t.length < 80) {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return { text: t, position: cs.position, top: Math.round(r.top), visible: r.width > 0 && r.height > 0 };
      }
    }
    return null;
  });

  const samples = [];
  const maxScroll = containerInfo ? containerInfo.sh - containerInfo.ch : 0;
  console.log('可滚动距离:', maxScroll);

  for (let i = 1; i <= 10; i++) {
    const y = Math.round((maxScroll * i) / 10);
    await page.evaluate((y) => {
      const cands = Array.from(document.querySelectorAll('*')).filter((el) => {
        const cs = getComputedStyle(el);
        return el.scrollHeight > el.clientHeight + 200 && /(auto|scroll)/.test(cs.overflowY);
      });
      const el = cands.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
      (el || document.scrollingElement).scrollTop = y;
    }, y);
    await page.waitForTimeout(300);
    const hud = await findHud();
    samples.push({ step: i, y, hud });
    console.log(`  步${i} y=${y}  HUD=${hud ? JSON.stringify(hud.text) : 'null'}`);
  }

  // 底部行为：滚到底
  await page.evaluate(() => {
    const cands = Array.from(document.querySelectorAll('*')).filter((el) => {
      const cs = getComputedStyle(el);
      return el.scrollHeight > el.clientHeight + 200 && /(auto|scroll)/.test(cs.overflowY);
    });
    const el = cands.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
    (el || document.scrollingElement).scrollTop = el.scrollHeight;
  });
  await page.waitForTimeout(400);
  const hudAtBottomEarly = await findHud();
  await page.waitForTimeout(1800);
  const hudAtBottomLate = await findHud();
  console.log(`底部: 400ms后=${hudAtBottomEarly ? JSON.stringify(hudAtBottomEarly.text) : 'null'} ; 2.2s后=${hudAtBottomLate ? JSON.stringify(hudAtBottomLate.text) : 'null'}`);

  const hudTexts = samples.filter((s) => s.hud).map((s) => s.hud.text);
  const catNames = hudTexts.map((t) => (t.match(/^[^\s]*\s*(\S+?)\s+共/) || [])[1] || t.split(' ')[0]);
  const distinctHud = Array.from(new Set(hudTexts));

  // 导航可点
  const navClickable = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('button, [role="button"], a'));
    const nav = els.filter((el) => /点餐|专送|消息|餐车|我的|工单/.test((el.textContent || '').trim()) && (el.textContent || '').trim().length < 8);
    return { count: nav.length, sample: nav.slice(0, 6).map((e) => (e.textContent || '').trim()) };
  });

  console.log('--- 结论 ---');
  console.log('HUD 出现次数:', hudTexts.length, '/ 10');
  console.log('HUD 不同文案数:', distinctHud.length);
  console.log('HUD 文案:', JSON.stringify(distinctHud, null, 2));
  console.log('底部导航按钮:', JSON.stringify(navClickable));
  console.log('pageerrors:', errs.length, JSON.stringify(errs.slice(0, 3)));

  await ctx.close();
}
await browser.close();
