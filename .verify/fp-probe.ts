import { buildBeautifiedLayoutLines } from '../src/utils/beautifiedLayout';
import { applyElementOverrides, ensureElementKeys, lineFingerprint } from '../src/utils/receiptTemplateStore';
import { DEFAULT_PRINT_STYLES } from '../src/utils/localPrintBridge';
import { INITIAL_RECEIPT_TEMPLATE } from '../src/data/merchantExtendedMockData';

const order: any = { id: 'x', orderNo: '#A108', customerName: 'c', userPhone: '13800008821', items: [{ name: 'a', quantity: 1, price: 10, options: 'o' }], totalAmount: 10, status: 'cooking', statusText: 's', createdTime: '12:00', tableCode: 'A-08', tableZone: 'z', dinerCount: 4, pickupCode: '6812', channelType: 'dine_in' };

const base = ensureElementKeys('dine_in', buildBeautifiedLayoutLines({ order, template: { ...INITIAL_RECEIPT_TEMPLATE } as any, style: DEFAULT_PRINT_STYLES.dine_in, ticketType: 'dine_in', paperWidth: '80mm', paperWidthMm: 80 }));

const target = base[3];
const text = String(target.t ?? '').slice(0, 12);
console.log(`目标元素 key=${target.key}  指纹=${lineFingerprint(target)}  内容="${text}"`);

const ov = { [target.key!]: { size: 2.5, b: true, _fp: lineFingerprint(target) } as any };

const same = applyElementOverrides('dine_in', base, ov);
const a: any = same.find((l) => l.size === 2.5);
console.log(`A. 结构未变        → key=${a?.key} 内容="${String(a?.t).slice(0, 12)}"  ${a?.key === target.key ? 'PASS' : 'FAIL'}`);

// 模拟排版结构变动：在最前面插入一行 → 所有索引后移一格
const shifted = ensureElementKeys('dine_in', [{ t: '新增说明行', a: 'center' } as any, ...base.slice(0, -1)]);
const moved = applyElementOverrides('dine_in', shifted, ov);
const b: any = moved.find((l) => l.size === 2.5);
console.log(`B. 结构变动(前插行) → 内容="${String(b?.t).slice(0, 12)}"  ${String(b?.t).slice(0, 12) === text ? 'PASS ✅ 指纹已搬回正确元素' : 'FAIL ❌ 套错元素'}`);

// 元素被彻底删除时不得乱套
const gone = ensureElementKeys('dine_in', base.filter((_, i) => i !== 3 && lineFingerprint(base[i]) !== lineFingerprint(target)));
const none = applyElementOverrides('dine_in', gone, ov);
console.log(`C. 元素被删除      → 残留覆盖数=${none.filter((l) => l.size === 2.5).length}  ${none.filter((l) => l.size === 2.5).length === 0 ? 'PASS ✅ 宁可不套也不套错' : 'FAIL ❌'}`);

const bad = [a?.key === target.key, String(b?.t).slice(0, 12) === text, none.filter((l) => l.size === 2.5).length === 0];
console.log(`\n结论: ${bad.every(Boolean) ? 'PASS ✅' : 'FAIL ❌'}`);
process.exit(bad.every(Boolean) ? 0 : 1);
