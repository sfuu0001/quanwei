/**
 * 打印样式调校弹窗 · 实时出纸仿真渲染回归验证
 *
 * 目的：用可控的「打印桥在线」环境复现并锁定以下回归：
 *   打开弹窗 -> 立刻呈现美化版虚拟热敏纸 -> 打印桥异步返回 GDI 位图后
 *   被自动替换成朴素的黑白 GDI 渲染（即用户报告的「停顿后样式退化」）。
 *
 * 断言基线（修复后必须成立）：
 *   A. 打开后任意时刻，主舞台始终是美化版虚拟热敏纸（含联别标识 / WiFi 卡 / 二维码卡）；
 *   B. 打开过程中绝不自动向打印桥请求 type=preview 的 GDI 位图；
 *   C. GDI 样张仅能由用户显式点击「GDI 样张」按需查看。
 */
import React from 'react';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { INITIAL_RECEIPT_TEMPLATE } from '../src/data/merchantExtendedMockData';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const FAKE_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const SAMPLE_ORDER: any = {
  id: 'ord-verify-1',
  orderNo: '#A108',
  customerName: '流动餐车食客',
  userPhone: '13800008821',
  items: [
    { name: '现烤招牌羊肉大串', quantity: 4, price: 12, options: '微辣' },
    { name: '手作鲜柠檬冷萃茶', quantity: 2, price: 18, options: '少冰' }
  ],
  totalAmount: 84,
  status: 'cooking',
  statusText: '制作中',
  createdTime: '12:08',
  estimatedDeliveryTime: '约15分钟后',
  etaMinutes: 25,
  deliveryAddress: '黑石科技园区 1 号楼 B 座 1204 室',
  tableCode: 'A-08',
  tableZone: '餐车外摆休闲区',
  dinerCount: 4,
  pickupCode: '6812',
  pickupShelfCode: '02号保温自提柜',
  truckName: 'Urban Radar 流动餐车',
  progressPercent: 30,
  channelType: 'dine_in'
};

const SAMPLE_TEMPLATE: any = {
  ...INITIAL_RECEIPT_TEMPLATE,
  headerTitle: 'Urban Radar 流动餐车',
  subHeader: '现点现烤 · 极速出餐',
  customerCopyText: '【顾客联 · 请妥善保管小票】',
  footerNotes: '现点现烤请稍候，感谢您的惠顾，祝您用餐愉快！',
  wifiName: 'Obsidian_Guest_5G',
  wifiPassword: 'eat-good-food',
  showPrice: true,
  showOptionNotes: true,
  showFoodSafetySeal: true
};

function installBrowserShims() {
  const g: any = globalThis;
  g.IS_REACT_ACT_ENVIRONMENT = true;
  g.window = {
    setTimeout: (cb: any, ms?: number) => setTimeout(cb, ms),
    clearTimeout: (id: any) => clearTimeout(id),
    setInterval: (cb: any, ms?: number) => setInterval(cb, ms),
    clearInterval: (id: any) => clearInterval(id)
  };
  const store = new Map<string, string>();
  g.localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear()
  };
}

function installBridgeMock() {
  const calls: Array<{ url: string; method: string; body: any }> = [];
  const g: any = globalThis;
  g.fetch = async (url: string, init: any = {}) => {
    const href = String(url);
    let body: any = null;
    try {
      body = init?.body ? JSON.parse(init.body) : null;
    } catch {
      body = null;
    }
    calls.push({ url: href, method: init?.method || 'GET', body });

    if (href.includes('/api/status')) {
      return { ok: true, status: 200, json: async () => ({ online: true, printer: 'POS-80', status: 'ready' }) };
    }
    if (href.includes('/api/style')) {
      // 模拟打印桥只回传基础字段（旧结构化样式），不含前端美化版扩展参数
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          style: {
            fontFamily: 'regular',
            fontSizePt: 9,
            marginLeftMm: 3,
            marginRightMm: 3,
            marginTopMm: 4,
            marginBottomMm: 3,
            paperWidthMm: 80
          }
        })
      };
    }
    if (href.includes('/api/print')) {
      if (body?.type === 'preview') {
        return { ok: true, status: 200, json: async () => ({ ok: true, pngBase64: FAKE_PNG, ms: 1800 }) };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return calls;
}

function textOf(inst: any): string {
  const out: string[] = [];
  const walk = (n: any) => {
    if (typeof n === 'string') {
      out.push(n);
      return;
    }
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      n.forEach(walk);
      return;
    }
    if (Array.isArray(n.children)) n.children.forEach(walk);
  };
  walk(inst);
  return out.join('');
}

/** 美化版虚拟热敏纸的特征元素（朴素 GDI 位图里不可能出现） */
const BEAUTY_MARKERS = ['实时出纸仿真', '随车高速 WiFi', '扫码核验', 'Obsidian_Guest_5G'];

function beautyHits(renderer: any): string[] {
  const text = textOf(renderer.root);
  return BEAUTY_MARKERS.filter((m) => text.includes(m));
}

function gdiImages(renderer: any): any[] {
  return renderer.root.findAll((n: any) => n.type === 'img' && /GDI/.test(String(n.props?.alt || '')));
}

export interface ScenarioReport {
  label: string;
  beautyAtOpen: string[];
  beautyAfter3s: string[];
  gdiAutoInjectedAtOpen: number;
  gdiAutoInjectedAfter3s: number;
  autoPreviewRequests: number;
  gdiAfterManualToggle: number;
  previewRequestsAfterToggle: number;
  pass: boolean;
  failures: string[];
}

export async function runScenario(Component: any, label: string): Promise<ScenarioReport> {
  installBrowserShims();
  const calls = installBridgeMock();

  let renderer: any;
  await act(async () => {
    renderer = TestRenderer.create(
      React.createElement(Component, {
        open: true,
        onClose: () => {},
        showToast: () => {},
        sampleOrder: SAMPLE_ORDER,
        sampleTemplate: SAMPLE_TEMPLATE,
        sampleChannel: 'dine_in',
        autoPrintEnabled: true
      })
    );
    // 仅让首帧 + 微任务落地
    await sleep(60);
  });

  const beautyAtOpen = beautyHits(renderer);
  const gdiAutoInjectedAtOpen = gdiImages(renderer).length;

  // 模拟旧实现里 450ms 防抖 + 桥端 1.8s GDI 渲染的完整链路时间窗
  await act(async () => {
    await sleep(3200);
  });

  const beautyAfter3s = beautyHits(renderer);
  const gdiAutoInjectedAfter3s = gdiImages(renderer).length;
  const autoPreviewRequests = calls.filter((c) => c.body?.type === 'preview').length;

  const failures: string[] = [];
  if (beautyAtOpen.length !== BEAUTY_MARKERS.length) {
    failures.push(`打开瞬间未呈现完整美化版小票 (命中 ${beautyAtOpen.length}/${BEAUTY_MARKERS.length})`);
  }
  if (gdiAutoInjectedAtOpen !== 0) {
    failures.push('打开瞬间主舞台被 GDI 位图接管');
  }
  if (beautyAfter3s.length !== BEAUTY_MARKERS.length) {
    failures.push(`3.2s 后美化版小票样式退化 (命中 ${beautyAfter3s.length}/${BEAUTY_MARKERS.length})`);
  }
  if (gdiAutoInjectedAfter3s !== 0) {
    failures.push('3.2s 后主舞台被 GDI 位图自动接管 (样式回退)');
  }
  if (autoPreviewRequests !== 0) {
    failures.push(`打开过程中自动向打印桥请求了 ${autoPreviewRequests} 次 GDI 预览`);
  }

  // --- 显式按需通道仍须可用 ---
  const gdiBtn = renderer.root
    .findAllByType('button')
    .find((b: any) => String(b.props?.title || '').includes('按需查看打印桥 GDI'));

  let gdiAfterManualToggle = -1;
  let previewRequestsAfterToggle = -1;
  if (!gdiBtn) {
    failures.push('未找到「GDI 样张」按需查看按钮');
  } else {
    const before = calls.filter((c) => c.body?.type === 'preview').length;
    await act(async () => {
      gdiBtn.props.onClick();
    });
    await act(async () => {
      await sleep(1600);
    });
    gdiAfterManualToggle = gdiImages(renderer).length;
    previewRequestsAfterToggle = calls.filter((c) => c.body?.type === 'preview').length - before;
    if (gdiAfterManualToggle < 1) failures.push('显式点击后 GDI 样张未呈现');
    if (previewRequestsAfterToggle < 1) failures.push('显式点击后未向打印桥请求 GDI 样张');
  }

  await act(async () => {
    renderer.unmount();
  });

  return {
    label,
    beautyAtOpen,
    beautyAfter3s,
    gdiAutoInjectedAtOpen,
    gdiAutoInjectedAfter3s,
    autoPreviewRequests,
    gdiAfterManualToggle,
    previewRequestsAfterToggle,
    pass: failures.length === 0,
    failures
  };
}

export function report(r: ScenarioReport) {
  console.log(`\n================ ${r.label} ================`);
  console.log(`打开瞬间美化版命中    : ${r.beautyAtOpen.length}/${BEAUTY_MARKERS.length}  [${r.beautyAtOpen.join(' | ')}]`);
  console.log(`3.2s 后美化版命中     : ${r.beautyAfter3s.length}/${BEAUTY_MARKERS.length}  [${r.beautyAfter3s.join(' | ')}]`);
  console.log(`打开瞬间 GDI 位图数   : ${r.gdiAutoInjectedAtOpen}`);
  console.log(`3.2s 后 GDI 位图数    : ${r.gdiAutoInjectedAfter3s}`);
  console.log(`自动 GDI 预览请求数   : ${r.autoPreviewRequests}`);
  console.log(`按需点击后 GDI 位图数 : ${r.gdiAfterManualToggle}`);
  console.log(`按需点击后预览请求数  : ${r.previewRequestsAfterToggle}`);
  console.log(`结论                  : ${r.pass ? 'PASS ✅' : 'FAIL ❌'}`);
  r.failures.forEach((f) => console.log(`   - ${f}`));
}
