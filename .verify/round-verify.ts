/** 本轮改动验证：外框线增删/样式/边距 + 非打印区可调 + 元素 key + 模板覆盖闭环 */
import fs from 'node:fs';
import { buildBeautifiedLayoutLines } from '../src/utils/beautifiedLayout';
import {
  applyElementOverrides,
  describeElements,
  elementKeyOf,
  ensureElementKeys
} from '../src/utils/receiptTemplateStore';
import { previewLayoutViaBridge, getPrintStyle, DEFAULT_PRINT_STYLES } from '../src/utils/localPrintBridge';
import { INITIAL_RECEIPT_TEMPLATE } from '../src/data/merchantExtendedMockData';

const order: any = {
  id: 'x', orderNo: '#A108', customerName: '食客', userPhone: '13800008821',
  items: [{ name: '现烤招牌羊肉大串', quantity: 2, price: 48, options: '微辣' }],
  totalAmount: 96, status: 'cooking', statusText: '制作中', createdTime: '12:00',
  tableCode: 'A-08', tableZone: '餐车外摆区', dinerCount: 4, pickupCode: '6812', channelType: 'dine_in'
};
const template: any = { ...INITIAL_RECEIPT_TEMPLATE };

const fails: string[] = [];
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? '  ✅' : '  ❌'} ${msg}`);
  if (!cond) fails.push(msg);
};

const main = async () => {
  const style = DEFAULT_PRINT_STYLES.dine_in;
  const base = buildBeautifiedLayoutLines({
    order, template, style, ticketType: 'dine_in', paperWidth: '80mm', paperWidthMm: 80
  });
  const keyed = ensureElementKeys('dine_in', base);
  const infos = describeElements('dine_in', keyed);

  console.log('\n【1】元素 key 与元素清单');
  const keys = keyed.map((l) => l.key!);
  ok(keys.every(Boolean), `全部 ${keyed.length} 行都带上语义 key`);
  ok(new Set(keys).size === keys.length, `语义 key 唯一 (${new Set(keys).size}/${keys.length})`);
  console.log('     样例: ' + keys.slice(0, 6).join(' | '));
  ok(infos.length === keyed.length, `元素清单 ${infos.length} 项`);
  ok(infos.some((e) => e.kind === 'box') && infos.some((e) => e.kind === 'qr'), '清单能识别描边区块与二维码');

  console.log('\n【2】外框线：增加 / 删除 / 样式 / 上下左右边距');
  const addKey = keyed.find((l) => l.t && !l.box && !l.rule && !l.qr)!.key!;
  const added = applyElementOverrides('dine_in', keyed, {
    [addKey]: { boxAdd: true, borderStyle: 'double', borderWidth: 2, radius: 12, boxPadX: 22, boxPadY: 14 }
  });
  const addedLine: any = added.find((l) => l.key === addKey);
  ok(addedLine?.box === true, '「增加外框线」生效 (box=true)');
  ok(addedLine?.w === 2.8 && addedLine?.radius === 12 && addedLine?.boxPadX === 22 && addedLine?.boxPadY === 14,
    `框线样式/粗细/圆角/上下左右边距写入 (w=${addedLine?.w} r=${addedLine?.radius} padX=${addedLine?.boxPadX} padY=${addedLine?.boxPadY})`);

  const boxKey = keyed.find((l) => l.box)!.key!;
  const removed = applyElementOverrides('dine_in', keyed, { [boxKey]: { boxRemove: true } });
  ok((removed.find((l) => l.key === boxKey) as any)?.box === false, '「删除外框线」生效 (box=false)');

  const dashed = applyElementOverrides('dine_in', keyed, { [boxKey]: { borderStyle: 'dashed' } });
  ok((dashed.find((l) => l.key === boxKey) as any)?.dash === true, '框线样式切虚线生效');

  console.log('\n【3】隐藏 / 字号 / 行距 / 文案 覆盖');
  const hidden = applyElementOverrides('dine_in', keyed, { [addKey]: { hidden: true } });
  ok(hidden.length === keyed.length - 1, '「隐藏元素」生效');
  const styled = applyElementOverrides('dine_in', keyed, { [addKey]: { size: 2.2, lh: 1.9, b: true, a: 'right' } });
  const sl: any = styled.find((l) => l.key === addKey);
  ok(sl?.size === 2.2 && sl?.lh === 1.9 && sl?.b === true && sl?.a === 'right', '字号/行距/加粗/对齐覆盖写入');

  console.log('\n【4】非打印区可调 (端到端打到打印桥)');
  const st = await getPrintStyle('dine_in');
  const s = st.style || style;
  for (const mm of [null, 60]) {
    const use = mm ? { ...s, printableWidthMm: mm } : s;
    const res: any = await previewLayoutViaBridge(keyed, '验证', use, 'dine_in');
    console.log(`  可打印宽${mm ? `手动=${mm}mm` : '驱动实测'}: ok=${res.ok} 可打印=${res.printableWmm}mm 内容宽=${res.contentWmm}mm`);
    if (!res.ok) fails.push(`预览失败 (printable=${mm})`);
    if (mm && res.printableWmm > 60.01) fails.push(`非打印区手动值未被采纳 (${res.printableWmm})`);
  }

  console.log(`\n结论: ${fails.length ? 'FAIL ❌' : 'PASS ✅'}`);
  fails.forEach((f) => console.log(`   - ${f}`));
  process.exit(fails.length ? 1 : 0);
};

main().catch((e) => { console.error(e); process.exit(1); });
