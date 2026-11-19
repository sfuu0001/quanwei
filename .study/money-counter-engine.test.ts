import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { JSDOM } = require(process.env.JSDOM_PATH as string);

let pass = 0, fail = 0;
const check = (label: string, cond: boolean, detail = '') => {
  cond ? pass++ : fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? '   [' + detail + ']' : ''}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const dom = new JSDOM(`<!doctype html><html><body>
  <div id="a" class="price-value">¥128.50</div>
  <div id="b" class="price-value">¥<span>88.00</span></div>
  <div id="c" id="cartTotalAmount">¥1,280.50</div>
  <div id="d">订单 ¥128.50 已支付</div>
  <div id="e" class="price-value" data-money-counter="off">¥99.00</div>
  <div id="f" class="unit">元/kg</div>
  <div id="g">128.50</div>
</body></html>`, { pretendToBeVisual: true, url: 'https://localhost/' });

const w: any = dom.window;
Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get(this: any) { return this.parentElement ?? null; } });
(globalThis as any).window = w;
(globalThis as any).document = w.document;
(globalThis as any).Node = w.Node;
(globalThis as any).Element = w.Element;
(globalThis as any).NodeFilter = w.NodeFilter;
(globalThis as any).MutationObserver = w.MutationObserver;
(globalThis as any).requestAnimationFrame = w.requestAnimationFrame.bind(w);
(globalThis as any).cancelAnimationFrame = w.cancelAnimationFrame.bind(w);
if (!(globalThis as any).performance) (globalThis as any).performance = w.performance;

const engine = await import('../src/utils/moneyCounterEngine.ts');

console.log('=== 1. 滚轮最短路径（纯函数） ===');
check('9 → 0 只滚 +1 格', engine.shortestWheelDelta(9, 0) === 1, String(engine.shortestWheelDelta(9, 0)));
check('0 → 9 只滚 -1 格', engine.shortestWheelDelta(0, 9) === -1, String(engine.shortestWheelDelta(0, 9)));
check('3 → 8 走 +5', engine.shortestWheelDelta(3, 8) === 5, String(engine.shortestWheelDelta(3, 8)));
check('3 → 9 走 -4', engine.shortestWheelDelta(3, 9) === -4, String(engine.shortestWheelDelta(3, 9)));
check('增量恒在 [-5,5]', Array.from({ length: 100 }, (_, i) => Math.abs(engine.shortestWheelDelta(i % 10, (i * 7) % 10)) <= 5).every(Boolean));

console.log('\n=== 2. 零改动接管：结构快照必须完全不变 ===');
const before = {
  bodyChildren: w.document.body.childNodes.length,
  aChildren: w.document.getElementById('a').childNodes.length,
  bChildren: w.document.getElementById('b').childNodes.length,
  bSpan: w.document.getElementById('b').querySelector('span'),
  bYenNode: w.document.getElementById('b').firstChild,
  cTree: w.document.getElementById('c').innerHTML
};

const handle = engine.installMoneyCounter({ scanOnMount: true });
await sleep(60);

check('已产生活动动画', engine.activeTweenCount() > 0, 'tweens=' + engine.activeTweenCount());
check('金额 a 已进入滚动（文本 ≠ 终值）', w.document.getElementById('a').textContent !== '¥128.50', 'now=' + w.document.getElementById('a').textContent);
check('正文 d 未被接管', w.document.getElementById('d').textContent === '订单 ¥128.50 已支付');
check('显式排除 e 未被接管', w.document.getElementById('e').textContent === '¥99.00');
check('单位标签 f 未被接管', w.document.getElementById('f').textContent === '元/kg');
check('无金额标记的纯数字 g 未被接管', w.document.getElementById('g').textContent === '128.50');

console.log('\n=== 3. 首次加载：从 0 滚到目标，且必须精确落值 ===');
const seenA: string[] = [];
for (let i = 0; i < 14; i++) { seenA.push(w.document.getElementById('a').textContent); await sleep(90); }
check('滚动过程中出现过中间值', new Set(seenA).size >= 3, seenA.slice(0, 6).join(' → '));
await sleep(600);
check('a 精确落入终值 ¥128.50', w.document.getElementById('a').textContent === '¥128.50', 'now=' + w.document.getElementById('a').textContent);
check('c 保留原千分位与两位小数', w.document.getElementById('c').textContent === '¥1,280.50', 'now=' + w.document.getElementById('c').textContent);
check('b 的数字子节点落入 ¥88.00', w.document.getElementById('b').textContent === '¥88.00', 'now=' + w.document.getElementById('b').textContent);
check('动画全部收敛', engine.activeTweenCount() === 0, 'tweens=' + engine.activeTweenCount());

console.log('\n=== 4. 零改动验证：DOM 结构/节点身份未被触碰 ===');
check('body 子节点数不变', w.document.body.childNodes.length === before.bodyChildren);
check('a 子节点数不变', w.document.getElementById('a').childNodes.length === before.aChildren);
check('b 子节点数不变', w.document.getElementById('b').childNodes.length === before.bChildren);
check('b 的 span 元素仍是同一节点', w.document.getElementById('b').querySelector('span') === before.bSpan);
check('b 的 ¥ 文本节点仍是同一节点', w.document.getElementById('b').firstChild === before.bYenNode);
check('b 的 ¥ 前缀未被改动', (before.bYenNode as Text).data === '¥');

console.log('\n=== 5. 金额变化：模拟 React 写入新值 ===');
const nodeA = w.document.getElementById('a').firstChild as Text;
nodeA.data = '¥999.00';                    // ← React 的一次重渲染
await sleep(80);
check('检测到外部改写并开始滚向新值', w.document.getElementById('a').textContent !== '¥999.00', 'now=' + w.document.getElementById('a').textContent);
await sleep(1100);
check('精确落入新值 ¥999.00', w.document.getElementById('a').textContent === '¥999.00', 'now=' + w.document.getElementById('a').textContent);

console.log('\n=== 6. 新增节点（列表项/异步渲染）也能被接管 ===');
const fresh = w.document.createElement('div');
fresh.className = 'price-value';
fresh.textContent = '¥66.60';
w.document.body.appendChild(fresh);
await sleep(80);
check('新增金额节点被接管并滚动', fresh.textContent !== '¥66.60', 'now=' + fresh.textContent);
await sleep(1200);
check('新增节点精确落值', fresh.textContent === '¥66.60', 'now=' + fresh.textContent);

console.log('\n=== 7. 关闭开关与清理 ===');
handle.disconnect();
check('卸载后无活动动画', engine.activeTweenCount() === 0, 'tweens=' + engine.activeTweenCount());
w.__DISABLE_MONEY_COUNTER__ = true;
const off = w.document.createElement('div');
off.className = 'price-value';
off.textContent = '¥12.34';
w.document.body.appendChild(off);
const h2 = engine.installMoneyCounter({ scanOnMount: true });
await sleep(120);
check('关闭开关生效：文本保持原样', off.textContent === '¥12.34', 'now=' + off.textContent);
h2.disconnect();

console.log(`\n=== 结果：${pass} pass / ${fail} fail ===`);
process.exit(fail === 0 ? 0 : 1);
