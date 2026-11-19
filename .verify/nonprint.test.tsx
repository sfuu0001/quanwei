/** 非打印区控件可用性实测 */
import React from 'react';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { PrintStyleTunerModal } from '../src/components/merchant/printer/PrintStyleTunerModal';
import { INITIAL_RECEIPT_TEMPLATE } from '../src/data/merchantExtendedMockData';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const g: any = globalThis;
g.IS_REACT_ACT_ENVIRONMENT = true;
g.window = { setTimeout, clearTimeout, setInterval, clearInterval };
Object.defineProperty(g, 'requestAnimationFrame', { value: (cb: any) => setTimeout(cb, 0), writable: true });
Object.defineProperty(g, 'cancelAnimationFrame', { value: (id: any) => clearTimeout(id), writable: true });
const store = new Map<string, string>();
g.localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear()
};
const posts: any[] = [];
g.fetch = async (url: string, init: any = {}) => {
  const href = String(url);
  if (href.includes('/api/status'))
    return { ok: true, status: 200, json: async () => ({ online: true, printer: 'POS-80', printableWidthMm: 71.95, headDpi: 203 }) };
  if (href.includes('/api/style')) {
    if ((init?.method || 'GET') === 'POST') {
      try { posts.push(JSON.parse(init.body)); } catch {}
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, style: { fontFamily: 'light', fontSizePt: 9, marginLeftMm: 3, marginRightMm: 3, marginTopMm: 4, marginBottomMm: 3, paperWidthMm: 80, lineSpacing: 'normal', headerScale: 1.5, feedLines: 3, showPrice: true, showQrCode: true } }) };
  }
  if (href.includes('/api/print')) return { ok: true, status: 200, json: async () => ({ ok: true, pngBase64: 'AA==', lineBoxes: [] }) };
  return { ok: false, status: 404, json: async () => ({}) };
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

const main = async () => {
  const fails: string[] = [];
  let r: any;
  await act(async () => {
    r = TestRenderer.create(
      React.createElement(PrintStyleTunerModal, {
        open: true, onClose: () => {}, showToast: (m: string) => console.log('TOAST:', m),
        sampleOrder: { id: 'x', orderNo: '#A108', customerName: 'c', userPhone: '13800008821', items: [{ name: 'a', quantity: 1, price: 10, options: 'x' }], totalAmount: 10, status: 'cooking', statusText: 's', createdTime: '12:00', tableCode: 'A-08', tableZone: 'z', dinerCount: 4, pickupCode: '6812', channelType: 'dine_in' } as any,
        sampleTemplate: { ...INITIAL_RECEIPT_TEMPLATE },
        sampleChannel: 'dine_in', autoPrintEnabled: true
      } as any)
    );
    await sleep(80);
  });
  await act(async () => { await sleep(1200); });

  const label = r.root.findAll((n: any) => typeof n.type === 'string' && textOf(n).includes('非打印区 (热敏头打不到)'));
  console.log(`① 找到「非打印区」文案节点: ${label.length}`);
  if (!label.length) fails.push('界面上根本没有「非打印区」控件');

  const ranges = r.root.findAllByType('input').filter((i: any) => i.props?.type === 'range');
  console.log(`② 滑杆总数: ${ranges.length}`);
  ranges.forEach((i: any, k: number) => {
    console.log(`   #${k} min=${i.props.min} max=${i.props.max} step=${i.props.step} value=${i.props.value}`);
  });
  const plus = r.root.findAllByType('button').find((b: any) => String(b.props?.title || '').includes('非打印区 +0.5mm'));
  const minus = r.root.findAllByType('button').find((b: any) => String(b.props?.title || '').includes('非打印区 −0.5mm'));
  const box = r.root.findAllByType('input').find((i: any) => i.props?.type === 'text' && /^\d+(\.\d+)?$/.test(String(i.props?.value ?? '')));
  console.log(`③ 步进器: + ${!!plus} / − ${!!minus} / 数值框 value=${box?.props?.value}`);
  if (!plus || !minus || !box) fails.push('非打印区步进器或数值框缺失');
  const before = Number(box?.props?.value);
  if (plus) { await act(async () => { plus.props.onClick(); }); await act(async () => { plus.props.onClick(); }); }
  await act(async () => { await sleep(250); });
  const box2 = r.root.findAllByType('input').find((i: any) => i.props?.type === 'text' && /^\d+(\.\d+)?$/.test(String(i.props?.value ?? '')));
  const after = Number(box2?.props?.value);
  console.log(`④ +1.0mm 后 非打印区 = ${after}mm (原 ${before}mm)`);
  if (!(after > before)) fails.push(`步进器未改变数值 (${before} -> ${after})`);
  const shown = textOf(r.root).match(/可打印\s*([\d.]+)mm/);
  console.log(`⑤ 界面显示: 可打印 ${shown?.[1]}mm`);
  if (!shown || Number(shown[1]) >= 80) fails.push(`可打印宽度未跟随 (${shown?.[1]})`);
  if (box2) { await act(async () => { box2.props.onChange({ target: { value: '5.0' } }); box2.props.onBlur({ target: { value: '5.0' } }); }); await act(async () => { await sleep(250); }); }
  const shown2 = textOf(r.root).match(/可打印\s*([\d.]+)mm/);
  console.log(`⑥ 直接输入 非打印区=5.0mm 后: 可打印 ${shown2?.[1]}mm`);
  if (!shown2 || Number(shown2[1]) > 72.01 || Number(shown2[1]) < 71) fails.push(`越小越被物理上限钳制 (`+shown2?.[1]+`)`);
  // 保存并确认写入打印桥
  const saveBtn = r.root.findAllByType('button').find((b: any) => textOf(b).includes('保存本联别'));
  if (saveBtn) {
    await act(async () => { saveBtn.props.onClick(); });
    await act(async () => { await sleep(500); });
    const post = posts.slice(-1)[0];
    console.log(`⑥ 保存请求 style.printableWidthMm = ${post?.style?.printableWidthMm}  (ticketType=${post?.ticketType})`);
    if (!(Number(post?.style?.printableWidthMm) > 0 && Number(post?.style?.printableWidthMm) <= 72.01)) fails.push(`保存未带非打印区 (`+post?.style?.printableWidthMm+`)`);
  } else fails.push('未找到「保存本联别」');

  await act(async () => { r.unmount(); });
  console.log(`\n结论: ${fails.length ? 'FAIL ❌' : 'PASS ✅'}`);
  fails.forEach((f) => console.log(`   - ${f}`));
  process.exit(fails.length ? 1 : 0);
};

main().catch((e) => { console.error(e); process.exit(1); });
