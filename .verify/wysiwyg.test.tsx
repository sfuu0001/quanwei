/** 所见即所得元素调校 + 自定义模板 闭环验证 */
import React from 'react';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { PrintStyleTunerModal } from '../src/components/merchant/printer/PrintStyleTunerModal';
import { INITIAL_RECEIPT_TEMPLATE } from '../src/data/merchantExtendedMockData';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const g: any = globalThis;
g.IS_REACT_ACT_ENVIRONMENT = true;
g.window = { setTimeout, clearTimeout, setInterval, clearInterval };
const store = new Map<string, string>();
g.localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear()
};
g.fetch = async (url: string, init: any = {}) => {
  const href = String(url);
  if (href.includes('/api/status')) return { ok: true, status: 200, json: async () => ({ online: true, printer: 'POS-80', printableWidthMm: 71.95 }) };
  if (href.includes('/api/style')) return { ok: true, status: 200, json: async () => ({ ok: true, style: { fontFamily: 'light', fontSizePt: 9, marginLeftMm: 3, marginRightMm: 3, marginTopMm: 4, marginBottomMm: 3, paperWidthMm: 80 } }) };
  if (href.includes('/api/print')) return { ok: true, status: 200, json: async () => ({ ok: true, pngBase64: 'AA==' }) };
  return { ok: false, status: 404, json: async () => ({}) };
};

const ORDER: any = {
  id: 'x', orderNo: '#A108', customerName: '食客', userPhone: '13800008821',
  items: [{ name: '现烤招牌羊肉大串', quantity: 2, price: 48, options: '微辣' }],
  totalAmount: 96, status: 'cooking', statusText: '制作中', createdTime: '12:00',
  tableCode: 'A-08', tableZone: '餐车外摆区', dinerCount: 4, pickupCode: '6812', channelType: 'dine_in'
};

const textOf = (n: any): string => {
  const out: string[] = [];
  const walk = (x: any) => {
    if (typeof x === 'string') return void out.push(x);
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach(walk);
    if (Array.isArray(x.children)) x.children.forEach(walk);
  };
  walk(n);
  return out.join('');
};
const btn = (r: any, needle: string) =>
  r.root.findAllByType('button').find((b: any) => textOf(b).includes(needle));

const main = async () => {
  const fails: string[] = [];
  let r: any;
  await act(async () => {
    r = TestRenderer.create(
      React.createElement(PrintStyleTunerModal, {
        open: true, onClose: () => {}, showToast: () => {},
        sampleOrder: ORDER, sampleTemplate: { ...INITIAL_RECEIPT_TEMPLATE },
        sampleChannel: 'dine_in', autoPrintEnabled: true
      } as any)
    );
    await sleep(80);
  });
  await act(async () => { await sleep(1200); });

  // 1) 舞台是否已换成「排版协议渲染器」
  const keyed = r.root.findAll((n: any) => typeof n.type === 'string' && n.props?.['data-element-key']);
  console.log(`① 舞台元素节点 (data-element-key): ${keyed.length}`);
  if (keyed.length < 10) fails.push(`排版协议渲染器未生效，仅 ${keyed.length} 个元素节点`);

  // 2) 进入元素编辑模式
  const editBtn = btn(r, '元素编辑');
  if (!editBtn) fails.push('未找到「元素编辑」开关');
  else await act(async () => { editBtn.props.onClick(); });
  await act(async () => { await sleep(200); });

  // 3) 点击舞台上的一个元素
  const target = r.root.findAll((n: any) => typeof n.type === 'string' && n.props?.['data-element-key'])[3];
  const targetKey = target?.props?.['data-element-key'];
  console.log(`② 点击元素: ${targetKey}`);
  await act(async () => { target.props.onClick(); });
  await act(async () => { await sleep(200); });
  const boldBtn = btn(r, '加粗');
  if (!boldBtn) fails.push('选中元素后未出现调校面板 (加粗按钮缺失)');

  // 4) 改字号 + 加粗
  if (boldBtn) {
    await act(async () => { boldBtn.props.onClick(); });
  }
  const ranges = r.root.findAllByType('input').filter((i: any) => i.props?.type === 'range');
  console.log(`③ 调校滑杆数量: ${ranges.length}`);
  if (ranges.length < 3) fails.push(`调校滑杆不足 (字号/行距/留白，实际 ${ranges.length})`);
  if (ranges[0]) {
    await act(async () => { ranges[0].props.onChange({ target: { value: '1.8' } }); });
  }
  await act(async () => { await sleep(300); });

  // 5) 模板是否落盘
  const raw = store.get('obsidian_receipt_custom_templates') || '[]';
  const list = JSON.parse(raw);
  const ovCount = list[0] ? Object.keys(list[0].overrides || {}).length : 0;
  console.log(`④ 本地模板: ${list.length} 套; 首套「${list[0]?.name || '-'}」覆盖 ${ovCount} 个元素`);
  console.log(`   覆盖明细: ${JSON.stringify(list[0]?.overrides || {})}`);
  if (list.length < 1) fails.push('未自动创建自定义模板');
  if (ovCount < 1) fails.push('元素调校未写入模板覆盖');

  // 6) 模板是否可命名/切换
  const nameInput = r.root.findAllByType('input').find((i: any) => i.props?.value && String(i.props.value).includes('自定义模板'));
  if (!nameInput) fails.push('未找到模板命名输入框');
  else {
    await act(async () => { nameInput.props.onChange({ target: { value: '夜宵档专用' } }); });
    await act(async () => { await sleep(200); });
    const after = JSON.parse(store.get('obsidian_receipt_custom_templates') || '[]');
    console.log(`⑤ 改名后: 「${after[0]?.name}」`);
    if (after[0]?.name !== '夜宵档专用') fails.push('模板命名未持久化');
  }

  await act(async () => { r.unmount(); });
  console.log(`\n结论: ${fails.length ? 'FAIL ❌' : 'PASS ✅'}`);
  fails.forEach((f) => console.log(`   - ${f}`));
  if (fails.length) process.exit(1);
};

main().catch((e) => { console.error(e); process.exit(1); });
