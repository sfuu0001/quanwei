const checks = [
  ['应用外壳 /', 'http://localhost:3000/', 'id="root"', '含 #root 挂载点'],
  ['入口 /src/main.tsx', 'http://localhost:3000/src/main.tsx', 'GlobalMoneyCounter', '含 GlobalMoneyCounter 导入'],
  ['全局层 GlobalMoneyCounter.tsx', 'http://localhost:3000/src/components/ui/GlobalMoneyCounter.tsx', 'installMoneyCounter', '调用引擎安装'],
  ['引擎 moneyCounterEngine.ts', 'http://localhost:3000/src/utils/moneyCounterEngine.ts', 'refreshMoneyCounters', '导出扫描入口'],
  ['格式化 moneyFormat.ts', 'http://localhost:3000/src/utils/moneyFormat.ts', 'MONEY_FIELD_SELECTOR', '含金额字段条件'],
  ['滚轮组件 MoneyCounter.tsx', 'http://localhost:3000/src/components/ui/MoneyCounter.tsx', 'shortestWheelDelta', '引用最短路径'],
  ['样式 /src/index.css', 'http://localhost:3000/src/index.css', '--font-amount', '含金额字体令牌'],
  ['React 依赖预构建', 'http://localhost:3000/node_modules/.vite/deps/react.js', 'react', 'Vite 依赖优化就绪']
];

const h = { 'user-agent': 'dsh-verify' };
let ok = 0;
for (const [label, url, needle, note] of checks) {
  try {
    const r = await fetch(url, { headers: h });
    const t = await r.text();
    const hit = t.includes(needle);
    if (r.ok && hit) ok++;
    console.log(`${r.ok && hit ? 'OK  ' : 'FAIL'}  HTTP ${r.status}  ${String(t.length).padStart(8)}B  ${label.padEnd(34)} ${hit ? '→ ' + note : '→ 未找到: ' + needle}`);
  } catch (e) {
    console.log(`ERR   ${label.padEnd(34)} ${e.message}`);
  }
}
console.log(`\n=== ${ok}/${checks.length} 项通过 ===`);
