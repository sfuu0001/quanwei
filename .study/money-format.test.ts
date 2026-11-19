import { parseMoneyText, formatMoney, formatMoneyLike, roundToCents, decimalsNeeded, MONEY_TEXT_RE } from '../src/utils/moneyFormat.ts';

let pass = 0, fail = 0;
const eq = (label: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(46)} got=${JSON.stringify(got)}${ok ? '' : '  want=' + JSON.stringify(want)}`);
};

console.log('=== 1. 取整内核（浮点陷阱） ===');
eq('roundToCents(1.005)', roundToCents(1.005), 1.01);
eq('roundToCents(0.1+0.2)', roundToCents(0.1 + 0.2), 0.3);
eq('roundToCents(128.505)', roundToCents(128.505), 128.51);
eq('roundToCents(-19.999)', roundToCents(-19.999), -20);
eq('decimalsNeeded(88)', decimalsNeeded(88), 0);
eq('decimalsNeeded(88.5)', decimalsNeeded(88.5), 1);
eq('decimalsNeeded(88.55)', decimalsNeeded(88.55), 2);

console.log('\n=== 2. 解析：覆盖审计出的 13 种写法 ===');
eq('¥128.50 -> decimals', parseMoneyText('¥128.50')?.decimals, 2);
eq('¥128.50 -> thousands', parseMoneyText('¥128.50')?.thousands, false);
eq('¥1,280.50 -> thousands', parseMoneyText('¥1,280.50')?.thousands, true);
eq('-¥120.00 -> sign', parseMoneyText('-¥120.00')?.sign, '-');
eq('+¥88.00 -> sign', parseMoneyText('+¥88.00')?.sign, '+');
eq('88.5元 -> suffix', parseMoneyText('88.5元')?.suffix, '元');
eq('裸 128.50', parseMoneyText('128.50')?.value, 128.5);
eq('¥88 -> decimals', parseMoneyText('¥88')?.decimals, 0);
eq('￥ 全角符号', parseMoneyText('￥66.60')?.currency, '￥');

console.log('\n=== 3. 拒绝非金额（防止误伤散文/单位标签） ===');
for (const bad of ['订单 ¥128.50 已支付', '元/kg', '¥142.50/单', '共 3 件', '12:30', '', '¥'])
  eq(`reject ${JSON.stringify(bad)}`, parseMoneyText(bad), null);

console.log('\n=== 4. 统一格式化入口 ===');
eq('formatMoney(1280.5)', formatMoney(1280.5), '¥1,280.50');
eq('formatMoney(-5)', formatMoney(-5), '-¥5.00');
eq('formatMoney(88,{decimals:0})', formatMoney(88, { decimals: 0 }), '¥88');
eq('formatMoney(1280.5,{thousands:false})', formatMoney(1280.5, { thousands: false }), '¥1280.50');

console.log('\n=== 5. 按原位样式逐帧格式化（全局动效核心） ===');
const a = parseMoneyText('¥88')!;
eq('like ¥88 (无千分位), value 1280.5', formatMoneyLike(1280.5, a), '¥1280.5');
const b = parseMoneyText('¥1,280.50')!;
eq('like ¥1,280.50, value 999', formatMoneyLike(999, b), '¥999.00');
const c = parseMoneyText('-¥120.00')!;
eq('负号样例 + 正值 → 负号消失', formatMoneyLike(120, c), '¥120.00');
const d = parseMoneyText('+¥88.00')!;
eq('正号样例保持 +', formatMoneyLike(88, d), '+¥88.00');
eq('正号样例 + 负值 → 变 -', formatMoneyLike(-88, d), '-¥88.00');
const s = parseMoneyText('88.5元')!;
eq('后缀 元 保留 + 原位无千分位', formatMoneyLike(1024.25, s), '1024.25元');

console.log('\n=== 6. 动画中间帧必须仍是合法金额 ===');
const sample = parseMoneyText('¥1,280.50')!;
for (const step of [0, 12.4, 320.99, 999.995, 1280.5]) {
  const t = formatMoneyLike(step, sample);
  eq(`中间帧可重新解析 ${t}`, MONEY_TEXT_RE.test(t) && parseMoneyText(t) !== null, true);
}

console.log(`\n=== 结果：${pass} pass / ${fail} fail ===`);
process.exit(fail === 0 ? 0 : 1);
