/**
 * 「打印样式调校」界面偏好持久化 + 恢复默认写穿 行为测试
 *
 * 断言：
 *   1. 出纸排版样式（美化版/标准版）与当前联别在弹窗重开后保持上次选择；
 *   2. 「恢复默认」必须写穿到打印桥 (POST /api/style)，否则重开会被旧持久化样式顶回来。
 */
import React from 'react';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { PrintStyleTunerModal } from '../src/components/merchant/printer/PrintStyleTunerModal';
import { INITIAL_RECEIPT_TEMPLATE } from '../src/data/merchantExtendedMockData';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const g: any = globalThis;
g.IS_REACT_ACT_ENVIRONMENT = true;
g.window = { setTimeout, clearTimeout, setInterval, clearInterval };

// 跨挂载复用的伪 localStorage —— 模拟浏览器同一标签页内反复开关弹窗
const store = new Map<string, string>();
g.localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear()
};

const calls: any[] = [];
g.fetch = async (url: string, init: any = {}) => {
  const href = String(url);
  let body: any = null;
  try {
    body = init?.body ? JSON.parse(init.body) : null;
  } catch {}
  calls.push({ href, method: init?.method || 'GET', body });
  if (href.includes('/api/status')) {
    return { ok: true, status: 200, json: async () => ({ online: true, printer: 'POS-80', status: 'ready' }) };
  }
  if (href.includes('/api/style')) {
    if ((init?.method || 'GET') === 'POST') return { ok: true, status: 200, json: async () => ({ ok: true }) };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        style: {
          fontFamily: 'regular',
          fontSizePt: 10.5,
          marginLeftMm: 2,
          marginRightMm: 2,
          marginTopMm: 3,
          marginBottomMm: 3,
          paperWidthMm: 80,
          lineSpacing: 'compact',
          headerScale: 1.5,
          feedLines: 3,
          showPrice: false,
          showWifi: false,
          showQrCode: false
        }
      })
    };
  }
  if (href.includes('/api/print')) {
    return { ok: true, status: 200, json: async () => ({ ok: true, pngBase64: 'AA==', ms: 10 }) };
  }
  return { ok: false, status: 404, json: async () => ({}) };
};

const SAMPLE_ORDER: any = {
  id: 'x',
  orderNo: '#A108',
  customerName: '流动餐车食客',
  userPhone: '13800008821',
  items: [{ name: '现烤招牌羊肉大串', quantity: 2, price: 48, options: '微辣' }],
  totalAmount: 96,
  status: 'cooking',
  statusText: '制作中',
  createdTime: '16:12',
  tableCode: 'A-08',
  tableZone: '餐车外摆休闲区',
  dinerCount: 4,
  pickupCode: '6812',
  channelType: 'dine_in'
};

function textOf(inst: any): string {
  const out: string[] = [];
  const walk = (n: any) => {
    if (typeof n === 'string') return void out.push(n);
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (Array.isArray(n.children)) n.children.forEach(walk);
  };
  walk(inst);
  return out.join('');
}

function findButton(renderer: any, needle: string) {
  return renderer.root.findAllByType('button').find((b: any) => textOf(b).includes(needle));
}

async function mount() {
  let renderer: any;
  await act(async () => {
    renderer = TestRenderer.create(
      React.createElement(PrintStyleTunerModal, {
        open: true,
        onClose: () => {},
        showToast: () => {},
        sampleOrder: SAMPLE_ORDER,
        sampleTemplate: { ...INITIAL_RECEIPT_TEMPLATE },
        sampleChannel: 'dine_in',
        autoPrintEnabled: true
      } as any)
    );
    await sleep(60);
  });
  await act(async () => {
    await sleep(900);
  });
  return renderer;
}

async function unmount(renderer: any) {
  await act(async () => {
    renderer.unmount();
  });
}

/** 当前高亮的「出纸排版样式」/「联别」由按钮选中态样式判定 */
function selectedPreset(renderer: any): string {
  const b = renderer.root
    .findAllByType('button')
    .find((x: any) => /border-emerald-600/.test(String(x.props?.className || '')) && /美化版|标准版/.test(textOf(x)));
  return b ? (textOf(b).includes('标准版') ? 'standard' : 'beautified') : '?';
}

const TAB_LABELS = [
  '堂食桌台联',
  '顾客自提联',
  '专送外卖联',
  '档口拆单联',
  '传菜复核总联',
  '交接班对账联',
  '硬件自检诊断联'
];

function selectedTab(renderer: any): string {
  const b = renderer.root.findAllByType('button').find((x: any) => {
    const txt = textOf(x).trim();
    return TAB_LABELS.includes(txt) && /ring-/.test(String(x.props?.className || ''));
  });
  return b ? textOf(b).trim() : '?';
}

const main = async () => {
  const failures: string[] = [];

  // ---- 第一次打开：默认 美化版 + 堂食桌台联 ----
  let r = await mount();
  const p1 = selectedPreset(r);
  const t1 = selectedTab(r);
  console.log(`第 1 次打开: 排版=${p1}  联别=${t1}`);
  if (p1 !== 'beautified') failures.push(`默认排版应为 beautified，实际 ${p1}`);

  // ---- 切换到「标准版」并切到「档口拆单联」 ----
  await act(async () => {
    findButton(r, '标准版')!.props.onClick();
  });
  await act(async () => {
    findButton(r, '档口拆单联')!.props.onClick();
  });
  await act(async () => {
    await sleep(300);
  });
  console.log(`切换后    : 排版=${selectedPreset(r)}  联别=${selectedTab(r)}`);
  await unmount(r);

  // ---- 重开：应记住上次选择 ----
  r = await mount();
  const p2 = selectedPreset(r);
  const t2 = selectedTab(r);
  console.log(`第 2 次打开: 排版=${p2}  联别=${t2}`);
  if (p2 !== 'standard') failures.push(`重开后排版未持久化，实际 ${p2}`);
  if (!t2.includes('档口拆单联')) failures.push(`重开后联别未持久化，实际 ${t2}`);

  // ---- 「恢复默认」必须写穿打印桥 ----
  const before = calls.filter((c) => c.href.includes('/api/style') && c.method === 'POST').length;
  await act(async () => {
    findButton(r, '恢复默认')!.props.onClick();
  });
  await act(async () => {
    await sleep(400);
  });
  const after = calls.filter((c) => c.href.includes('/api/style') && c.method === 'POST').length;
  const posted = calls.filter((c) => c.href.includes('/api/style') && c.method === 'POST').slice(-1)[0];
  console.log(`恢复默认  : 写桥 POST 次数 ${before} -> ${after}${posted ? `  (ticketType=${posted.body?.ticketType})` : ''}`);
  if (after <= before) failures.push('「恢复默认」没有写穿到打印桥');
  if (posted && posted.body?.ticketType !== 'kitchen_station') {
    failures.push(`「恢复默认」写错票别: ${posted.body?.ticketType}`);
  }

  await unmount(r);

  console.log(`\n结论: ${failures.length ? 'FAIL ❌' : 'PASS ✅'}`);
  failures.forEach((f) => console.log(`   - ${f}`));
  if (failures.length) process.exit(1);
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
