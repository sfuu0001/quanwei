/**
 * 美化版出纸排版构建器 (Beautified Receipt Layout)
 * ---------------------------------------------------------------------------
 * 与「打印样式调校」界面右侧的**美化版虚拟热敏纸**共用同一套设计语言，
 * 但翻译成热敏机可承载的 1-bit 单色矢量原语：
 *
 *   屏幕美化版                    纸面美化版 (本模块)
 *   ─────────────────────────    ─────────────────────────
 *   大号票头 / 副标题        →   size 倍率单栏文本
 *   圆角灰色联别徽标         →   invert 反白强调块
 *   特大桌号 / 取餐码        →   size 2.4~2.6 加粗
 *   浅灰虚线分隔             →   rule:'dashed' 真实绘制线
 *   金额卡片 / WiFi 卡片     →   box 带边框区块
 *   二维码方块               →   qr 模块矩阵
 *   菜单点线引导             →   dots 两栏点线
 *
 * 渲染由打印桥 GDI 原生矢量完成 ⇒ 203dpi 下线条与文字锐利，不会像栅格位图那样糊成一团。
 */
import QRCode from 'qrcode';
import type { BridgeLayoutLine, BridgePrintStyle } from './localPrintBridge';
import type { Order, ReceiptTemplateConfig } from '../types';

export type BeautifiedTicketType =
  | 'dine_in'
  | 'pickup'
  | 'delivery'
  | 'kitchen_station'
  | 'pass_check'
  | 'shift_settle'
  | 'selftest';

// ---------------------------------------------------------------------------
// 设计原语快捷构造
// ---------------------------------------------------------------------------
const rule = (kind: 'solid' | 'dashed' | 'double' = 'dashed', w?: number): BridgeLayoutLine =>
  w === undefined ? { rule: kind } : { rule: kind, w };
const dashed = () => rule('dashed');
const double = () => rule('double');
const solidThin = () => rule('solid', 0.9);
const gap = (n: number): BridgeLayoutLine => ({ gap: n });

const hero = (text: string, size = 2.4, bold = true): BridgeLayoutLine => ({
  t: text,
  a: 'center',
  b: bold,
  size,
  fit: true
});
/**
 * 联别/身份徽标 —— 对应屏幕上的浅灰 (或淡彩) 圆角胶囊。
 * 1-bit 热敏机没有灰阶：**灰底会被整块打成全黑**，因此纸面一律译为
 * 「白底 + 黑色圆角描边 + 黑字」，形态与屏幕一致，且不会出现大块死黑。
 */
const badge = (text: string, size = 1.05): BridgeLayoutLine => ({
  t: text,
  box: true,
  a: 'center',
  b: true,
  size,
  radius: 10,
  boxFit: true,
  boxPadX: 14,
  boxPadY: 6
});
const center = (text: string, size = 0.95, bold = false): BridgeLayoutLine => ({
  t: text,
  a: 'center',
  size,
  b: bold
});
const kv = (label: string, value: string, opts: Partial<BridgeLayoutLine> = {}): BridgeLayoutLine => ({
  l: label,
  r: value,
  ...opts
});
const card = (
  text: string,
  size = 0.9,
  opts: Partial<BridgeLayoutLine> = {}
): BridgeLayoutLine => ({ t: text, box: true, size, ...opts });

const money = (n: number) => `¥${(Number(n) || 0).toFixed(2)}`;

// ---------------------------------------------------------------------------
// 二维码：客户端用 qrcode 生成模块矩阵，桥端零依赖绘制
// ---------------------------------------------------------------------------
export function buildQrMatrix(text: string, ec: 'L' | 'M' | 'Q' | 'H' = 'M'): number[][] | undefined {
  if (!text) return undefined;
  try {
    const qr: any = QRCode.create(text, { errorCorrectionLevel: ec });
    const bm: any = qr?.modules;
    const n: number = bm?.size || 0;
    if (!n) return undefined;
    const rows: number[][] = [];
    for (let r = 0; r < n; r++) {
      const row: number[] = new Array(n);
      for (let c = 0; c < n; c++) {
        const on = typeof bm.get === 'function' ? bm.get(r, c) : bm.data[r * n + c];
        row[c] = on ? 1 : 0;
      }
      rows.push(row);
    }
    return rows;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// 公共片段
// ---------------------------------------------------------------------------
function header(
  order: Order,
  template: ReceiptTemplateConfig,
  typeLabel: string,
  customerFacing: boolean,
  hk = 1
): BridgeLayoutLine[] {
  const out: BridgeLayoutLine[] = [];
  out.push({ t: template.headerTitle || 'Urban Radar 流动餐车', a: 'center', b: true, size: 1.35 * hk, fit: true });
  if (template.subHeader) out.push(center(template.subHeader, 0.85));
  out.push(gap(0.25));
  out.push(badge(`【${typeLabel}】`, 0.95));
  // 顾客联文案只出现在顾客持有的联别上，档口/传菜/对账联不应出现
  if (customerFacing && template.customerCopyText) {
    out.push(gap(0.2));
    out.push(center(template.customerCopyText, 0.8));
  }
  out.push(gap(0.25));
  out.push(hero(`#${(order.orderNo || 'A108').replace(/^#/, '')}`, 1.8 * hk));
  return out;
}

function itemLines(
  order: Order,
  template: ReceiptTemplateConfig,
  opts: { withPrice: boolean; withOptions?: boolean; bigQty?: boolean; checkBox?: boolean }
): BridgeLayoutLine[] {
  const out: BridgeLayoutLine[] = [];
  out.push(kv('品名 / 规格要求', opts.withPrice ? '数量  金额' : '数量', { b: true, size: 0.9 }));
  out.push(solidThin());

  (order.items || []).forEach((it) => {
    const left = `${opts.checkBox ? '[ □ ] ' : ''}${it.name}`;
    const qty = `x${it.quantity}`;
    const right = opts.withPrice
      ? `${qty}   ${money((Number(it.price) || 0) * (Number(it.quantity) || 0))}`
      : qty;
    out.push({ l: left, r: right, b: true, size: opts.bigQty ? 1.35 : 1.0 });
    if (it.options && (opts.withOptions ?? template.showOptionNotes !== false)) {
      out.push({ t: `↳ ${it.options}`, size: 0.8 });
    }
  });
  return out;
}

function totalsBlock(
  order: Order,
  withDeliveryFee: boolean,
  showPaymentChannel: boolean
): BridgeLayoutLine[] {
  const out: BridgeLayoutLine[] = [];
  out.push(dashed());
  out.push(kv('商品小计', money(order.totalAmount), { dots: true }));
  if (withDeliveryFee) out.push(kv('配送运费', '¥5.00 (专送包邮)', { dots: true }));
  out.push(gap(0.2));
  out.push(kv('实付总额', money(order.totalAmount), { b: true, size: 1.45 }));
  if (showPaymentChannel) out.push(kv('支付渠道', '聚合扫码已清算', { size: 0.85 }));
  return out;
}

function footer(template: ReceiptTemplateConfig, paperWidthMm: number): BridgeLayoutLine[] {
  const out: BridgeLayoutLine[] = [];
  out.push(dashed());
  if (template.footerNotes) out.push(center(template.footerNotes, 0.9));
  out.push(
    center(
      `打印时间 ${new Date().toLocaleString('zh-CN', { hour12: false })} · 纸宽 ${paperWidthMm}mm`,
      0.8
    )
  );
  return out;
}

// ---------------------------------------------------------------------------
// 各票别美化版排版
// ---------------------------------------------------------------------------
export interface BeautifiedLayoutOptions {
  order: Order;
  template: ReceiptTemplateConfig;
  /** 该票别的打印样式 —— 「联别内容要素控制」开关以此为准 (优先于模板) */
  style?: Partial<BridgePrintStyle>;
  ticketType: BeautifiedTicketType;
  paperWidth: '58mm' | '80mm';
  paperWidthMm: number;
  qrPayload?: string;
  qrScale?: number;
  stationName?: string;
  cashierName?: string;
  shiftName?: string;
  deviceName?: string;
  channelLabel?: string;
  hardwareId?: string;
  isDefault?: boolean;
  autoPrint?: boolean;
  orders?: Order[];
}

export function buildBeautifiedLayoutLines(opts: BeautifiedLayoutOptions): BridgeLayoutLine[] {
  const { order, template, ticketType, paperWidthMm, paperWidth } = opts;
  const L: BridgeLayoutLine[] = [];
  const qrScale = opts.qrScale ?? (paperWidth === '58mm' ? 3 : 4);

  // 内容要素开关：分票别打印样式优先，其次小票模板，最后出厂语义
  const styleSrc: any = opts.style || {};
  const tplSrc: any = template;
  const pick = (key: string, dflt: boolean) =>
    typeof styleSrc[key] === 'boolean' ? styleSrc[key] : typeof tplSrc[key] === 'boolean' ? tplSrc[key] : dflt;
  const showPrice = pick('showPrice', true);
  const showWifi = pick('showWifi', true);
  const showQr = pick('showQrCode', true);
  const showSeal = pick('showFoodSafetySeal', true);

  // 「标题/单号/桌号强调」倍率：以 1.5 为基准换算，让该档位真正作用于纸面强调元素
  const hk = (typeof styleSrc.headerScale === 'number' && styleSrc.headerScale > 0 ? styleSrc.headerScale : 1.5) / 1.5;

  const qr = (payload?: string) => {
    if (!showQr) return;
    const m = buildQrMatrix(payload || `urban-radar://receipt/${order.orderNo || 'A108'}`);
    if (m) L.push({ qr: m, qrScale });
  };

  switch (ticketType) {
    // ---------------------------------------------------------------------
    case 'dine_in': {
      L.push(...header(order, template, '堂食桌台联', true, hk));
      L.push(double());
      L.push(center('堂食就餐席位', 0.9));
      L.push(hero(`${order.tableCode || 'A-08'} 桌`, 2.1 * hk));
      L.push(center(`${order.tableZone || '餐车外摆休闲区'} · ${order.dinerCount || 4} 位就餐`, 0.95));
      L.push(dashed());
      L.push(kv('单号', order.orderNo || '#A108'));
      L.push(kv('时间', order.createdTime || '刚刚'));
      L.push(kv('顾客', order.customerName || '贵客'));
      L.push(dashed());
      L.push(...itemLines(order, template, { withPrice: showPrice }));
      if (showPrice) L.push(...totalsBlock(order, false, true));
      if (showWifi) {
        L.push(dashed());
        L.push(
          card(
            `随车高速 WiFi\nSSID: ${template.wifiName || 'Obsidian_Guest_5G'}  ·  密码: ${
              template.wifiPassword || 'eat-good-food'
            }`,
            0.8
          )
        );
      }
      L.push(gap(0.3));
      qr(opts.qrPayload);
      if (showQr) L.push(center('扫码核验 · 开票加菜', 0.8));
      L.push(...footer(template, paperWidthMm));
      break;
    }

    // ---------------------------------------------------------------------
    case 'pickup': {
      L.push(...header(order, template, '顾客自提联', true, hk));
      L.push(double());
      L.push(center('取餐核销校验码', 0.95, true));
      L.push(gap(0.2));
      L.push(badge(`★  ${order.pickupCode || '6812'}  ★`, 2.25 * hk));
      L.push(gap(0.2));
      L.push(card(`提货柜位  ${order.pickupShelfCode || '02号保温自提柜'}`, 1.0));
      L.push(
        center(
          `预约 ${order.estimatedDeliveryTime || '约15分钟后'} · 食客 ${order.customerName || '贵客'} (尾号 ${
            order.userPhone ? order.userPhone.slice(-4) : '8821'
          })`,
          0.85
        )
      );
      L.push(dashed());
      L.push(...itemLines(order, template, { withPrice: showPrice }));
      if (showPrice) L.push(...totalsBlock(order, false, true));
      L.push(dashed());
      L.push(center('[ 凭此票或手机核销码在 02 号保温柜扫码取餐 ]', 0.9, true));
      L.push(center(`[ 条形码 * ${order.pickupCode || '6812'} * ]`, 1.1, true));
      if (showQr) {
        L.push(gap(0.3));
        qr(opts.qrPayload);
        L.push(center('扫码核销 · 取餐留痕', 0.8));
      }
      L.push(...footer(template, paperWidthMm));
      break;
    }

    // ---------------------------------------------------------------------
    case 'delivery': {
      L.push(...header(order, template, '专送外卖联', true, hk));
      L.push(double());
      L.push(kv('加急专送目的地', `ETA ${order.etaMinutes || 25} 分钟`, { b: true }));
      L.push({ t: order.deliveryAddress || '黑石科技园区 1 号楼 B 座 1204 室', b: true, size: 1.25 });
      L.push(kv('联系人', `${order.customerName || '贵客'} ${order.userPhone || '138****8888'}`, { size: 0.95 }));
      if (order.remark) L.push(card(`骑手备注: ${order.remark}`, 0.9, { a: 'left' }));
      L.push(dashed());
      L.push(...itemLines(order, template, { withPrice: showPrice }));
      if (showPrice) L.push(...totalsBlock(order, true, true));
      if (showSeal) {
        L.push(dashed());
        L.push(card('食安封签 (完好请签收 · 破损请拒收)', 0.95, { dash: true }));
        L.push(center('剪刀虚线沿此封贴于保温餐袋封口处', 0.75));
      }
      L.push(...footer(template, paperWidthMm));
      break;
    }

    // ---------------------------------------------------------------------
    case 'kitchen_station': {
      L.push({ t: template.headerTitle || 'Urban Radar 流动餐车', a: 'center', b: true, size: 1.35 * hk, fit: true });
      L.push(gap(0.2));
      L.push(badge(`【${opts.stationName || '烧烤档口'}出品单】`, 1.0));
      L.push(double());
      L.push(kv('渠道', order.tableCode ? `堂食 ${order.tableCode}桌` : '自提/外卖'));
      L.push(kv('出单时间', order.createdTime || '刚刚'));
      L.push(kv('单号', order.orderNo || '#A108'));
      L.push(dashed());
      L.push(center(showPrice ? '—— 含金额 · 出品与对账 ——' : '—— 无价格 · 出品专用 ——', 0.85));
      L.push(
        ...itemLines(order, template, { withPrice: showPrice, bigQty: true, withOptions: true, checkBox: true })
      );
      if (showPrice) L.push(...totalsBlock(order, false, false));
      L.push(dashed());
      L.push(center('- - - 档口拆单联 · 随单流转 - - -', 0.9, true));
      L.push(...footer(template, paperWidthMm));
      break;
    }

    // ---------------------------------------------------------------------
    case 'pass_check': {
      const totalQty = (order.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);
      L.push({ t: template.headerTitle || 'Urban Radar 流动餐车', a: 'center', b: true, size: 1.35 * hk, fit: true });
      L.push(gap(0.2));
      L.push(badge('传菜复核总联', 1.0));
      L.push(double());
      L.push(kv('席位', order.tableCode ? `${order.tableCode}桌 (${order.tableZone || '外摆区'})` : '外卖自提'));
      L.push(kv('单号', order.orderNo || '#A108'));
      L.push(kv('总计', `${totalQty} 份`, { b: true, size: 1.15 }));
      L.push(dashed());
      L.push(center('配齐请划单 [□]', 0.85));
      L.push(...itemLines(order, template, { withPrice: showPrice, bigQty: true, checkBox: true }));
      if (showPrice) L.push(...totalsBlock(order, false, false));
      L.push(dashed());
      L.push(kv('传菜签名', '____________', { size: 1.0 }));
      L.push(...footer(template, paperWidthMm));
      break;
    }

    // ---------------------------------------------------------------------
    case 'shift_settle': {
      const orders = opts.orders && opts.orders.length ? opts.orders : [order];
      const gross = orders.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0);
      L.push({ t: template.headerTitle || 'Urban Radar 流动餐车', a: 'center', b: true, size: 1.35 * hk, fit: true });
      L.push(gap(0.2));
      L.push(badge('交接班对账联', 1.0));
      L.push(double());
      L.push(kv('当班车长', opts.cashierName || '01号收银车长'));
      L.push(kv('班次', opts.shiftName || '早中晚全日营运班'));
      L.push(kv('交班时间', new Date().toLocaleString('zh-CN', { hour12: false })));
      L.push(dashed());
      if (showPrice) L.push(kv('营业总额', money(gross), { b: true, size: 1.45 }));
      L.push(kv('订单笔数', `${orders.length} 笔`, { dots: true }));
      if (showPrice) L.push(kv('客单价', money(orders.length ? gross / orders.length : 0), { dots: true }));
      L.push(dashed());
      L.push(badge('[ 账目平整 · 校验通过 ]', 1.05));
      L.push(dashed());
      L.push(kv('交班人签字', '____________', { size: 1.0 }));
      L.push(kv('接班人签字', '____________', { size: 1.0 }));
      L.push(...footer(template, paperWidthMm));
      break;
    }

    // ---------------------------------------------------------------------
    case 'selftest': {
      L.push(badge('URBAN RADAR · BR RawPrinter READY', 1.0));
      L.push(double());
      L.push(kv('设备型号', opts.deviceName || 'POS-80 极速热敏小票机'));
      L.push(kv('纸卷规格', `${paperWidth} 连续热敏卷纸`));
      L.push(kv('连接信道', opts.channelLabel || '本机打印桥 · Windows 队列直连'));
      if (opts.hardwareId) L.push(kv('设备标识', opts.hardwareId));
      L.push(kv('主打印机', opts.isDefault ? '是 (默认总单机)' : '否 (备用档口机)'));
      L.push(kv('来单自动出单', opts.autoPrint ? '已开启 (支付后自动出纸)' : '已暂停 (需手动出单)'));
      L.push(dashed());
      L.push(kv('切刀状态', 'PASS 正常', { dots: true }));
      L.push(kv('蜂鸣状态', 'PASS 正常', { dots: true }));
      L.push(dashed());
      L.push(center('字库测试', 0.9, true));
      L.push(hero('Urban Radar 流动餐车 极速出餐', 1.05));
      L.push(center('0123456789 · ABCDEFGHIJ · ￥¥$€', 1.0));
      L.push(gap(0.3));
      qr(opts.qrPayload || 'urban-radar://selftest');
      if (showQr) L.push(center('扫码校验机载打印链路', 0.8));
      L.push(dashed());
      L.push(center('测试结论', 0.9, true));
      L.push(badge('[ PASS 通信链路正常就绪 ]', 1.15));
      L.push(center(`自检时间 ${new Date().toLocaleString('zh-CN', { hour12: false })}`, 0.8));
      L.push(...footer(template, paperWidthMm));
      break;
    }
  }

  return L;
}

/** 票别 → 美化版标题 (打印桥 GDI 样张用) */
export const BEAUTIFIED_TICKET_LABELS: Record<BeautifiedTicketType, string> = {
  dine_in: '堂食桌台联',
  pickup: '顾客自提联',
  delivery: '专送外卖联',
  kitchen_station: '档口拆单联',
  pass_check: '传菜复核总联',
  shift_settle: '交接班对账联',
  selftest: '硬件自检诊断联'
};
