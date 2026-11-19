import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { JSDOM } = require(process.env.JSDOM_PATH as string);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const check = (label: string, cond: boolean, detail = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? '   [' + detail + ']' : ''}`); };

function boot(html: string, fromZero: boolean) {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, { pretendToBeVisual: true });
  const w: any = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get(this: any) { return this.parentElement ?? null; } });
  (globalThis as any).window = w; (globalThis as any).document = w.document; (globalThis as any).Node = w.Node;
  (globalThis as any).Element = w.Element; (globalThis as any).NodeFilter = w.NodeFilter;
  (globalThis as any).MutationObserver = w.MutationObserver;
  (globalThis as any).requestAnimationFrame = w.requestAnimationFrame.bind(w);
  (globalThis as any).cancelAnimationFrame = w.cancelAnimationFrame.bind(w);
  if (fromZero) w.__MONEY_COUNTER_FROM_ZERO__ = true;
  return w;
}

console.log('=== 默认：布局零回流模式（起点与目标同位数） ===');
let w = boot('<div id="a" class="price-value">¥1,280.50</div>', false);
let engine: any = await import('../src/utils/moneyCounterEngine.ts');
let h = engine.installMoneyCounter({ scanOnMount: true });
await sleep(90);
const firstStable = String(w.document.getElementById('a').textContent);
check('首帧整数位仍为 4 位（宽度不变）', /^¥\d,\d{3}\.\d{2}$/.test(firstStable), 'first=' + firstStable);
await sleep(1300);
check('精确落入终值', w.document.getElementById('a').textContent === '¥1,280.50', 'now=' + w.document.getElementById('a').textContent);
h.disconnect();

console.log('\n=== 开关：经典从 0 滚起 ===');
w = boot('<div id="a" class="price-value">¥1,280.50</div>', true);
h = engine.installMoneyCounter({ scanOnMount: true });
await sleep(90);
const firstZero = String(w.document.getElementById('a').textContent);
check('首帧从小额开始（位数更少）', !/^¥\d,\d{3}\.\d{2}$/.test(firstZero), 'first=' + firstZero);
await sleep(1300);
check('同样精确落入终值', w.document.getElementById('a').textContent === '¥1,280.50', 'now=' + w.document.getElementById('a').textContent);
h.disconnect();

console.log(`\n=== 结果：${pass} pass / ${fail} fail ===`);
process.exit(fail === 0 ? 0 : 1);
