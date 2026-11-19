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
    throw new Error('bridge offline');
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
  const target = ranges.find((i: any) => Number(i.props.max) > 50 && Number(i.props.max) < 90 && Number(i.props.min) === 30);
  if (!target) {
    fails.push('未找到非打印区滑杆 (min=30)');
  } else {
    console.log(`③ 命中非打印区滑杆: min=${target.props.min} max=${target.props.max} value=${target.props.value}`);
    await act(async () => { target.props.onChange({ target: { value: '62.5' } }); });
    await act(async () => { await sleep(300); });
    const after = r.root.findAllByType('input').filter((i: any) => i.props?.type === 'range')
      .find((i: any) => Number(i.props.min) === 30);
    console.log(`④ 拖动后 value = ${after?.props?.value}`);
    if (Number(after?.props?.value) !== 62.5) fails.push(`滑杆未响应拖动 (value=${after?.props?.value})`);
    const shown = textOf(r.root).match(/可打印\s*([\d.]+)mm/);
    console.log(`⑤ 界面显示: 可打印 ${shown?.[1]}mm`);
    if (!shown || Number(shown[1]) !== 62.5) fails.push(`界面数值未跟随 (${shown?.[1]})`);
  }

  // 保存并确认写入打印桥
  const saveBtn = r.root.findAllByType('button').find((b: any) => textOf(b).includes('保存本联别'));
  if (saveBtn) {
    await act(async () => { saveBtn.props.onClick(); });
    await act(async () => { await sleep(500); });
    const post = posts.slice(-1)[0];
    console.log(`⑥ 保存请求 style.printableWidthMm = ${post?.style?.printableWidthMm}  (ticketType=${post?.ticketType})`);
    if (post?.style?.printableWidthMm !== 62.5) fails.push(`保存未带上手动非打印区 (${post?.style?.printableWidthMm})`);
  } else fails.push('未找到「保存本联别」');

  await act(async () => { r.unmount(); });
  console.log(`\n结论: ${fails.length ? 'FAIL ❌' : 'PASS ✅'}`);
  fails.forEach((f) => console.log(`   - ${f}`));
  process.exit(fails.length ? 1 : 0);
};

main().catch((e) => { console.error(e); process.exit(1); });
