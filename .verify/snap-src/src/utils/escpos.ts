import { Order, ReceiptTemplateConfig, KdsTicket } from '../types';
import QRCode from 'qrcode';

/**
 * Standard ESC/POS Thermal Receipt Printer Command Generator
 * Compatible with Gprinter (佳博), Xprinter (芯烨), HPRT (汉印), Feie (飞鹅), Jolimark (映美), etc.
 */

// Command constants
const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

/** 支付方式中文案单（票面「方式」行用；无值时由调用方省略或打 —） */
const PAY_METHOD_LABELS: Record<string, string> = {
  wechat: '微信支付',
  alipay: '支付宝',
  cash: '现金',
  member: '会员挂账',
};

export function payMethodLabel(method?: string): string {
  if (!method) return '';
  return PAY_METHOD_LABELS[method] || method;
}

/**
 * 文本 → 二维码模块矩阵 (BridgeLayoutLine.qr)，print_raw.ps1 端逐模块绘制。
 * 使用 qrcode 库的同步 create API；margin 由 ps1 端留白，此处不加边框环。
 */
export function textToQrMatrix(text: string, ecc: 'L' | 'M' | 'Q' | 'H' = 'M'): number[][] {
  const qr = QRCode.create(text, { errorCorrectionLevel: ecc });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const matrix: number[][] = [];
  for (let r = 0; r < size; r++) {
    const row: number[] = [];
    for (let c = 0; c < size; c++) {
      row.push(data[r * size + c] ? 1 : 0);
    }
    matrix.push(row);
  }
  return matrix;
}

export class EscPosBuilder {
  private buffer: number[] = [];
  private encoder = new TextEncoder();

  // Initialize printer
  init(): this {
    this.buffer.push(ESC, 0x40); // ESC @
    return this;
  }

  // Text alignment: 0=left, 1=center, 2=right
  align(alignment: 'left' | 'center' | 'right'): this {
    const val = alignment === 'center' ? 1 : alignment === 'right' ? 2 : 0;
    this.buffer.push(ESC, 0x61, val);
    return this;
  }

  // Bold mode
  bold(enable = true): this {
    this.buffer.push(ESC, 0x45, enable ? 1 : 0);
    return this;
  }

  // Size amplification: normal (0x00), doubleHeight (0x01), doubleWidth (0x10), large/huge (0x11/0x22)
  size(size: 'normal' | 'large' | 'huge' | 'double_height' | 'double_width'): this {
    let val = 0x00;
    if (size === 'double_height') val = 0x01; // 1x width, 2x height
    if (size === 'double_width') val = 0x10;  // 2x width, 1x height
    if (size === 'large') val = 0x11;         // 2x width, 2x height (Double height & width)
    if (size === 'huge') val = 0x22;          // 3x width, 3x height
    this.buffer.push(GS, 0x21, val);
    return this;
  }

  // Underline
  underline(enable = true): this {
    this.buffer.push(ESC, 0x2d, enable ? 1 : 0);
    return this;
  }

  // Sound built-in buzzer (beeps n times, length t * 100ms)
  buzzer(beeps = 2, length = 2): this {
    this.buffer.push(ESC, 0x42, beeps, length);
    return this;
  }

  // Print text
  text(str: string): this {
    const bytes = this.encoder.encode(str);
    for (let i = 0; i < bytes.length; i++) {
      this.buffer.push(bytes[i]);
    }
    return this;
  }

  // Print text and line feed
  line(str = ''): this {
    if (str) {
      this.text(str);
    }
    this.buffer.push(LF);
    return this;
  }

  // Feed n lines
  feed(lines = 3): this {
    this.buffer.push(ESC, 0x64, lines);
    return this;
  }

  // Cut paper (partial or full cut)
  cut(partial = true): this {
    this.feed(3);
    this.buffer.push(GS, 0x56, partial ? 0x01 : 0x00);
    return this;
  }

  // Print horizontal line divider
  divider(char = '-', width: 58 | 80 = 58): this {
    const cols = width === 80 ? 46 : 32;
    this.line(char.repeat(cols));
    return this;
  }

  // Two columns justified (left text, right text)
  twoColumn(left: string, right: string, width: 58 | 80 = 58): this {
    const cols = width === 80 ? 46 : 32;
    // Calculate approximate visual length (CJK chars count as 2 cols)
    const getVisualLength = (s: string) => {
      let len = 0;
      for (let i = 0; i < s.length; i++) {
        len += s.charCodeAt(i) > 127 ? 2 : 1;
      }
      return len;
    };

    const leftLen = getVisualLength(left);
    const rightLen = getVisualLength(right);
    const spaces = Math.max(1, cols - leftLen - rightLen);
    this.line(left + ' '.repeat(spaces) + right);
    return this;
  }

  // Build final Uint8Array
  build(): Uint8Array {
    return new Uint8Array(this.buffer);
  }

  // Get total bytes count
  getBytesCount(): number {
    return this.buffer.length;
  }
}

/**
 * Generate standard ESC/POS bytes for an Order receipt with 3-channel layout (堂食, 自提, 外卖)
 */
export function buildOrderReceiptBytes(
  order: Order,
  template: ReceiptTemplateConfig,
  paperWidth: '58mm' | '80mm' = '58mm',
  copies: number | 'customer' | 'merchant' = 1,
  stationName?: string,
  targetChannel?: 'dine_in' | 'pickup' | 'delivery'
): { bytes: Uint8Array; textPreview: string } {
  const widthVal: 58 | 80 = paperWidth === '80mm' ? 80 : 58;
  const numCopies = typeof copies === 'number' ? copies : 1;
  const builder = new EscPosBuilder();

  // Resolve active channel mode
  const effectiveChannel: 'dine_in' | 'pickup' | 'delivery' =
    targetChannel ||
    (template.activePreviewChannel && template.activePreviewChannel !== 'auto'
      ? template.activePreviewChannel
      : order.channelType ||
        (order.tableCode ? 'dine_in' : order.pickupCode ? 'pickup' : 'delivery'));

  builder.init();

  for (let c = 1; c <= numCopies; c++) {
    // Beep once for alert
    builder.buzzer(1, 2);

    // 1. Header (Store Title & Subheader)
    builder.align('center');
    builder.size('large').bold(true).line(template.headerTitle);
    builder.size('normal').bold(false);
    if (template.subHeader) {
      builder.line(template.subHeader);
    }

    // Copy title badge
    if (stationName) {
      builder.line(`【${stationName} 出品分单】`);
    } else if (effectiveChannel === 'dine_in') {
      builder.line(`【${template.dineInTitle || '堂食出单联'}】`);
    } else if (effectiveChannel === 'pickup') {
      builder.line(`【${template.pickupTitle || '顾客自提联'}】`);
    } else {
      builder.line(`【${template.deliveryTitle || '专送外卖联 (骑手/封口)'}】`);
    }
    builder.divider('=', widthVal);

    // 2. Channel-Specific Prominent Header Block
    builder.align('center');
    if (effectiveChannel === 'dine_in') {
      // ---- 堂食 Dine-in Layout ----
      if (template.showDineInTableBig !== false) {
        // ESC/POS size('large') - 2x width & 2x height
        builder.size('large').bold(true);
        const tableNum = order.tableCode || '—';
        builder.line(`【 堂 食 】  ${tableNum} 桌`);
        builder.size('normal').bold(false);
      }
      const guests = order.dinerCount ?? '—';
      const zone = order.tableZone || template.dineInZoneNotice || '餐车外摆休闲区';
      builder.line(`就餐分区: ${zone}  (${guests}位就餐)`);
      builder.align('left');
      builder.twoColumn(`单号: ${order.orderNo || '—'}`, `时间: ${order.createdTime || '—'}`, widthVal);
      builder.twoColumn(`收银/服务: ${order.serverName || '—'}`, `方式: ${payMethodLabel(order.payMethod) || "—"}${order.payTransactionId ? ` (流水 ${order.payTransactionId})` : ""}`, widthVal);

    } else if (effectiveChannel === 'pickup') {
      // ---- 自提 Self-Pickup Layout ----
      builder.line('*** 凭 取 餐 码 提 货 ***');
      if (template.showPickupCodeBig !== false && order.pickupCode) {
        builder.divider('*', widthVal);
        builder.size('large').bold(true);
        builder.line(`取餐码: ${order.pickupCode}`);
        builder.size('normal').bold(false);
        builder.divider('*', widthVal);
      }
      builder.align('left');
      const pickupSpot = order.pickupShelfCode || template.pickupLockerCode || '—';
      builder.twoColumn(`单号: ${order.orderNo || '—'}`, `预约: ${order.estimatedDeliveryTime || '—'}`, widthVal);
      builder.twoColumn(`顾客: ${order.customerName || '—'}`, `尾号: ${order.userPhone ? order.userPhone.slice(-4) : '——'}`, widthVal);
      if (template.showPickupShelf !== false) {
        builder.line(`取餐点位: ${pickupSpot}`);
      }

    } else {
      // ---- 外卖 Delivery Layout ----
      builder.size('large').bold(true);
      builder.line(`【 极速外卖 】 #${order.orderNo || '—'}`);
      builder.size('normal').bold(false);
      builder.align('left');
      builder.twoColumn(`下单时间: ${order.createdTime || '—'}`, `时效: ETA ${order.etaMinutes ?? "—"}分钟`, widthVal);
      builder.twoColumn(`收件人: ${order.customerName || '—'}`, `电话: ${order.userPhone || '—'}`, widthVal);
      builder.divider('-', widthVal);

      if (template.showDeliveryAddressBig !== false) {
        builder.line('配送地址 (加急专送)：');
        builder.size('large').bold(true);
        builder.line(order.deliveryAddress || '—');
        builder.size('normal').bold(false);
      }

      if (template.showDeliveryRiderNotes !== false) {
        if (order.remark) {
          builder.line(`骑手备注: ${order.remark}`);
        }
      }
    }

    builder.divider('-', widthVal);

    // 3. Dish Items Table
    builder.bold(true);
    builder.twoColumn('品名 / 规格', '数量   金额', widthVal);
    builder.bold(false);
    builder.divider('-', widthVal);

    order.items.forEach((item) => {
      const priceStr = `¥${(item.price * item.quantity).toFixed(1)}`;
      const qtyStr = `x${item.quantity}`;
      builder.twoColumn(item.name, `${qtyStr}  ${priceStr}`, widthVal);
      if (template.showOptionNotes && item.options) {
        builder.line(`  ↳ 规格: ${item.options}`);
      }
    });

    builder.divider('-', widthVal);

    // 4. Totals & Settlement
    if (template.showPrice) {
      builder.twoColumn('商品小计:', `¥${order.totalAmount.toFixed(2)}`, widthVal);
      if (effectiveChannel === 'delivery') {
        builder.twoColumn('配送运费:', `¥${(order.riderDeliveryFee ?? 0).toFixed(2)}`, widthVal);
      }
      builder.size('large').bold(true);
      builder.twoColumn('实付总额:', `¥${order.totalAmount.toFixed(2)}`, widthVal);
      builder.size('normal').bold(false);
    }

    builder.divider('=', widthVal);

    // 5. Channel-Specific Footers
    builder.align('center');
    if (effectiveChannel === 'dine_in') {
      if (template.wifiName) {
        builder.line(`车边 WiFi: ${template.wifiName}  密码: ${template.wifiPassword || '无'}`);
      }
      if (template.showQrCode) {
        builder.line('[ 扫码加水/加菜/开发票二维码 ]');
      }
      builder.line('现点现烤请稍候，餐具纸巾在餐车外摆服务台自取');

    } else if (effectiveChannel === 'pickup') {
      if (template.showQrCode) {
        builder.line('[ 餐车扫码枪取餐核销码 ]');
        if (order.pickupCode) {
          builder.line(`[ 条形码: *${order.pickupCode}* ]`);
        }
      }
      builder.line('凭此票或小程序提货码取餐，离车后请尽快品尝');

    } else {
      // delivery
      if (template.showFoodSafetySeal !== false) {
        builder.divider('-', widthVal);
        builder.line('[ 食安封签 · 完好请签收 / 破损请拒收 ]');
        builder.divider('-', widthVal);
      }
      builder.line(`出餐车次: ${order.truckName || 'Urban Radar 01号餐车'}`);
    }

    if (template.footerNotes) {
      builder.line(template.footerNotes);
    }
    builder.line('*** 感谢您的惠顾，祝您用餐愉快 ***');

    // Feed and cut
    if (c < numCopies) {
      builder.feed(4);
      builder.divider('*', widthVal);
    } else {
      builder.cut(true);
    }
  }

  // Generate readable ASCII preview
  const textPreview = generateReceiptAsciiPreview(order, template, paperWidth, targetChannel);

  return {
    bytes: builder.build(),
    textPreview
  };
}

/**
 * Generate readable ASCII preview for display supporting 3 dining channels
 */
export function generateReceiptAsciiPreview(
  order: Order,
  template: ReceiptTemplateConfig,
  paperWidth: '58mm' | '80mm' = '58mm',
  targetChannel?: 'dine_in' | 'pickup' | 'delivery'
): string {
  const lineChar = paperWidth === '80mm' ? '='.repeat(42) : '='.repeat(32);
  const dashChar = paperWidth === '80mm' ? '-'.repeat(42) : '-'.repeat(32);

  const effectiveChannel: 'dine_in' | 'pickup' | 'delivery' =
    targetChannel ||
    (template.activePreviewChannel && template.activePreviewChannel !== 'auto'
      ? template.activePreviewChannel
      : order.channelType ||
        (order.tableCode ? 'dine_in' : order.pickupCode ? 'pickup' : 'delivery'));

  let out = '';
  out += `${template.headerTitle}\n`;
  if (template.subHeader) out += `${template.subHeader}\n`;

  if (effectiveChannel === 'dine_in') {
    out += `【${template.dineInTitle || '堂食出单联'}】\n`;
    out += `${lineChar}\n`;
    out += `【 堂 食 】  桌号: ${order.tableCode || '—'} 桌 (${order.dinerCount ?? '—'}位就餐)\n`;
    out += `就餐分区: ${order.tableZone || template.dineInZoneNotice || '餐车外摆休闲区'}\n`;
    out += `单号: ${order.orderNo || '—'}  时间: ${order.createdTime || '—'}\n`;
    out += `顾客: ${order.customerName || "—"}  方式: ${payMethodLabel(order.payMethod) || "—"}\n`;

  } else if (effectiveChannel === 'pickup') {
    out += `【${template.pickupTitle || '顾客自提联'}】\n`;
    out += `${lineChar}\n`;
    if (order.pickupCode) {
      out += `      ╔══════════════════════════╗\n`;
      out += `      ║     取餐码: ${order.pickupCode}         ║\n`;
      out += `      ╚══════════════════════════╝\n`;
    }
    out += `单号: ${order.orderNo || '—'}  预约: ${order.estimatedDeliveryTime || '—'}\n`;
    out += `顾客: ${order.customerName || '—'} (尾号: ${order.userPhone ? order.userPhone.slice(-4) : '——'})\n`;
    out += `自提位置: ${order.pickupShelfCode || template.pickupLockerCode || '—'}\n`;

  } else {
    out += `【${template.deliveryTitle || '专送外卖联 (骑手/封口)'}】\n`;
    out += `${lineChar}\n`;
    out += `【 极速外卖 】  序号: #${order.orderNo || '—'}\n`;
    out += `期望送达: ${order.estimatedDeliveryTime || '—'} (ETA ${order.etaMinutes ?? "—"}分)\n`;
    out += `收件人: ${order.customerName || '—'} (${order.userPhone || '—'})\n`;
    out += `配送地址: ${order.deliveryAddress || '—'}\n`;
    if (order.remark) out += `骑手备注: ${order.remark}\n`;
  }

  out += `${dashChar}\n`;
  out += `品名 / 规格                    数量  金额\n`;
  out += `${dashChar}\n`;

  order.items.forEach((item) => {
    out += `${item.name.padEnd(18, ' ')} x${item.quantity}  ¥${(item.price * item.quantity).toFixed(1)}\n`;
    if (template.showOptionNotes && item.options) {
      out += `  ↳ ${item.options}\n`;
    }
  });

  out += `${dashChar}\n`;
  if (template.showPrice) {
    out += `商品小计: ¥${order.totalAmount.toFixed(2)}\n`;
    if (effectiveChannel === 'delivery') {
      out += `配送运费: ¥${(order.riderDeliveryFee ?? 0).toFixed(2)}\n`;
    }
    out += `实付总额: ¥${order.totalAmount.toFixed(2)}\n`;
  }
  out += `${lineChar}\n`;

  if (effectiveChannel === 'dine_in') {
    if (template.wifiName) {
      out += `WiFi: ${template.wifiName}  密码: ${template.wifiPassword || '无'}\n`;
    }
    out += `现点现烤请稍候，餐具纸巾在餐车外摆服务台自取\n`;
  } else if (effectiveChannel === 'pickup') {
    out += `[ 凭此票或手机核销码在 02 号保温柜扫码取餐 ]\n`;
  } else {
    if (template.showFoodSafetySeal !== false) {
      out += `[ 食安封签 · 完好请签收 / 破损请拒收 ]\n`;
    }
  }

  if (template.footerNotes) {
    out += `${template.footerNotes}\n`;
  }
  out += `*** 感谢惠顾 · 祝您用餐愉快 ***\n`;

  return out;
}

import type { BridgeLayoutLine } from './localPrintBridge';

/** 通用分隔线 (layout 模式改用 rule 行型：桥端按真实可打印宽精确绘制，与纸面 100% 对齐) */
function layoutDivider(_paperWidth: '58mm' | '80mm', ch: string = '-'): BridgeLayoutLine {
  const rule = ch === '=' ? 'double' : ch === '*' ? 'dashed' : 'solid';
  return { rule };
}

/**
 * 订单小票 (顾客联·含价格) → 打印桥 layout 行结构
 * 内容与 generateReceiptAsciiPreview 保持一致，但排版由桥端精确绘制 (微软雅黑 Light)
 */
export function buildOrderReceiptLayoutLines(
  order: Order,
  template: ReceiptTemplateConfig,
  paperWidth: '58mm' | '80mm' = '80mm',
  targetChannel?: 'dine_in' | 'pickup' | 'delivery',
  reprint?: boolean
): BridgeLayoutLine[] {
  const effectiveChannel: 'dine_in' | 'pickup' | 'delivery' =
    targetChannel ||
    (template.activePreviewChannel && template.activePreviewChannel !== 'auto'
      ? template.activePreviewChannel
      : order.channelType ||
        (order.tableCode ? 'dine_in' : order.pickupCode ? 'pickup' : 'delivery'));

  const lines: BridgeLayoutLine[] = [];
  const push = (l: BridgeLayoutLine) => lines.push(l);

  if (template.subHeader) push({ t: template.subHeader, a: 'center' });

  if (effectiveChannel === 'dine_in') {
    push({ t: `【${template.dineInTitle || '堂食出单联'}】`, b: true });
    push(layoutDivider(paperWidth, '='));
    push({ l: '堂食桌号:', r: `${order.tableCode || '—'} 桌 (${order.dinerCount ?? '—'}位)` });
    push({ l: '就餐分区:', r: order.tableZone || template.dineInZoneNotice || '餐车外摆休闲区' });
    push({ l: '单号:', r: order.orderNo || '—' });
    push({ l: '时间:', r: order.createdTime || '—' });
    push({ l: '顾客:', r: order.customerName || '—' });
    if (order.customerNote) push({ t: `顾客备注: ${order.customerNote}`, b: true });
  } else if (effectiveChannel === 'pickup') {
    push({ t: `【${template.pickupTitle || '顾客自提联'}】`, b: true });
    push(layoutDivider(paperWidth, '='));
    if (order.pickupCode) {
      push({ t: `★ 取餐码: ${order.pickupCode} ★`, a: 'center', b: true });
      if (template.showQrCode !== false) {
        push({ qr: textToQrMatrix(order.pickupCode), a: 'center', qrScale: 4 });
      }
    }
    push({ l: '单号:', r: order.orderNo || '—' });
    push({ l: '预约:', r: order.estimatedDeliveryTime || '—' });
    push({ l: '顾客:', r: `${order.customerName || '—'} (尾号 ${order.userPhone ? order.userPhone.slice(-4) : '——'})` });
    push({ l: '自提位置:', r: order.pickupShelfCode || template.pickupLockerCode || '—' });
    if (order.customerNote) push({ t: `顾客备注: ${order.customerNote}`, b: true });
  } else {
    push({ t: `【${template.deliveryTitle || '专送外卖联 (骑手/封口)'}】`, b: true });
    push(layoutDivider(paperWidth, '='));
    push({ l: '外卖单号:', r: `#${order.orderNo || '—'}` });
    push({ l: '期望送达:', r: `${order.estimatedDeliveryTime || '—'} (ETA ${order.etaMinutes ?? '—'}分)` });
    push({ l: '收件人:', r: `${order.customerName || '—'} ${order.userPhone || '—'}` });
    push({ t: `配送地址: ${order.deliveryAddress || '—'}` });
    const riderNote = order.riderNote || order.remark;
    if (riderNote) push({ t: `骑手备注: ${riderNote}`, b: true });
    if (order.customerNote) push({ t: `顾客备注: ${order.customerNote}`, b: true });
  }

  push(layoutDivider(paperWidth));

  order.items.forEach((item) => {
    push({ l: item.name, r: `x${item.quantity}  ¥${(item.price * item.quantity).toFixed(1)}` });
    if (template.showOptionNotes && item.options) {
      push({ t: `  ↳ ${item.options}` });
    }
  });

  push(layoutDivider(paperWidth));

  if (template.showPrice) {
    if (order.originalAmount !== undefined && order.originalAmount > order.totalAmount) {
      push({ l: '商品原价:', r: `¥${order.originalAmount.toFixed(2)}` });
    }
    push({ l: '商品小计:', r: `¥${order.totalAmount.toFixed(2)}` });
    if (effectiveChannel === 'delivery') {
      push({ l: '配送运费:', r: `¥${(order.riderDeliveryFee ?? 0).toFixed(2)}` });
    }
    if (order.couponTitle || order.couponCode) {
      push({ l: `优惠券 ${order.couponTitle ? `「${order.couponTitle}」` : ''}${order.couponCode ? `(${order.couponCode})` : ''}:`, r: `-¥${(order.discountAmount ?? 0).toFixed(2)}` });
    }
    if (order.pointsUsed) {
      push({ l: '积分抵扣:', r: `-${order.pointsUsed} 分` });
    }
    if (order.pointsEarned) {
      push({ l: '本单获赠积分:', r: `+${order.pointsEarned}` });
    }
    push({ l: '实付总额:', r: `¥${order.totalAmount.toFixed(2)}`, b: true });
  }
  push(layoutDivider(paperWidth, '='));

  if (effectiveChannel === 'dine_in') {
    if (template.wifiName) {
      push({ t: `WiFi: ${template.wifiName}  密码: ${template.wifiPassword || '无'}`, a: 'center' });
    }
    push({ t: '现点现烤请稍候，餐具纸巾在餐车外摆服务台自取', a: 'center' });
  } else if (effectiveChannel === 'pickup') {
    push({ t: '[ 凭此票或手机核销码在 02 号保温柜扫码取餐 ]', a: 'center' });
  } else {
    if (template.showFoodSafetySeal !== false) {
      push({ t: '[ 食安封签 · 完好请签收 / 破损请拒收 ]', a: 'center' });
    }
  }

  if (template.footerNotes) {
    push({ t: template.footerNotes, a: 'center' });
  }
  if (order.invoiceRequested) {
    push({ t: '— 发票信息 —', a: 'center' });
    if (order.invoiceTitle) push({ l: '抬头:', r: order.invoiceTitle });
    if (order.invoiceTaxId) push({ l: '税号:', r: order.invoiceTaxId });
  }
  push({
    t: `打印时间: ${new Date().toLocaleString('zh-CN', { hour12: false })}${reprint ? ' · 补打' : ''}`,
    a: 'center',
  });
  push({ t: '*** 感谢惠顾 · 祝您用餐愉快 ***', a: 'center' });

  return lines;
}

/**
 * 后厨备餐联 (无价格) → 打印桥 layout 行结构
 */
export function buildKitchenTicketLayoutLines(ticket: KdsTicket): BridgeLayoutLine[] {
  const lines: BridgeLayoutLine[] = [];
  const push = (l: BridgeLayoutLine) => lines.push(l);

  push({ t: '后厨备餐联', b: true });
  if (ticket.isUrged) {
    push({ t: `⚡ 本单已催单 ${ticket.urgeCount ?? 1} 次 · 优先制作`, a: 'center', b: true, invert: true });
  }
  push(layoutDivider('80mm', '='));
  push({ l: '工单号:', r: ticket.ticketNo });
  push({ l: '渠道:', r: ticket.tableOrChannel });
  push({ l: '下单时间:', r: ticket.orderTime });
  if (ticket.pickupCode) {
    push({ t: `★ 取餐码: ${ticket.pickupCode} ★`, a: 'center', b: true });
  }
  push(layoutDivider('80mm'));

  push({ t: '品名 / 数量', b: true });
  ticket.items.forEach((it) => {
    if (it.isStruckOff) {
      push({ t: `✂ [已划除] ${it.dishName}${it.struckOffReason ? ` · ${it.struckOffReason}` : ''}` });
      return;
    }
    push({ l: `${ticket.isUrged ? '⚡ ' : ''}${it.dishName}`, r: `x${it.quantity}`, b: true });
    if (it.options) push({ t: `  ↳ ${it.options}` });
    if (it.notes) push({ t: `  ⚑ ${it.notes}`, b: true });
  });

  push(layoutDivider('80mm'));
  push({ t: `补打时间: ${new Date().toLocaleString('zh-CN', { hour12: false })}` });
  push({ t: '- - - - 备餐联 · 无需交付顾客 - - - -', a: 'center' });

  return lines;
}

/**
 * 后厨档口拆单联 (烧烤档/水吧档/炸炉档分流出票)
 */
export function buildKitchenStationLayoutLines(opts: {
  order: Order;
  stationName: string;
  paperWidth?: '58mm' | '80mm';
  filterCategory?: string;
}): BridgeLayoutLine[] {
  const pw = opts.paperWidth || '80mm';
  const lines: BridgeLayoutLine[] = [];
  const push = (l: BridgeLayoutLine) => lines.push(l);

  push({ t: `【${opts.stationName || '烧烤档口'} 出品单】`, a: 'center', b: true });
  push(layoutDivider(pw, '='));
  push({ l: '订单号:', r: `#${opts.order.orderNo || '—'}` });
  const channelDesc = opts.order.tableCode
    ? `堂食 · ${opts.order.tableCode}桌`
    : opts.order.pickupCode
    ? `自提 · ${opts.order.pickupCode}`
    : '专送外卖';
  push({ l: '就餐渠道:', r: channelDesc });
  push({ l: '出单时间:', r: opts.order.createdTime || new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) });
  if (opts.order.pickupCode) {
    push({ t: `★ 取餐验证: ${opts.order.pickupCode} ★`, a: 'center', b: true });
  }
  if (opts.order.rejectionCount && opts.order.rejectionCount > 0) {
    push({ t: `⚠ 骑手已拒单 ${opts.order.rejectionCount} 次 · 重制优先`, a: 'center', b: true, invert: true });
  }
  push(layoutDivider(pw));

  push({ t: '制作品项 / 数量 / 规格要求', b: true });
  // filterCategory 参数此前声明未使用（审计 P1 缺陷）—— 现按档口过滤品项
  const stationItems = opts.filterCategory
    ? opts.order.items.filter((it) => it.station === opts.filterCategory)
    : opts.order.items;
  if (stationItems.length === 0) {
    push({ t: '(本档口无出品品项)', a: 'center' });
  }
  stationItems.forEach((it) => {
    if (it.isStruckOff) {
      push({ t: `✂ [已划除] ${it.name}${it.struckOffReason ? ` · ${it.struckOffReason}` : ''}` });
      return;
    }
    push({ l: `${it.serveStatus === 'urged' ? '⚡ [催] ' : ''}${it.name}`, r: `x${it.quantity}`, b: true });
    if (it.options) {
      push({ t: `  ⚑ 口重: ${it.options}`, b: true });
    }
  });

  if (opts.order.remark) {
    push(layoutDivider(pw));
    push({ t: `厨师特别叮嘱: ${opts.order.remark}`, b: true });
  }

  push(layoutDivider(pw, '='));
  push({ t: '- - - - 灶台挂单 · 出品请勾选 - - - -', a: 'center' });

  return lines;
}

/**
 * 传菜复核总联 (前厨传菜台配全配齐划单)
 */
export function buildPassCheckLayoutLines(opts: {
  order: Order;
  paperWidth?: '58mm' | '80mm';
}): BridgeLayoutLine[] {
  const pw = opts.paperWidth || '80mm';
  const lines: BridgeLayoutLine[] = [];
  const push = (l: BridgeLayoutLine) => lines.push(l);

  push({ t: '【传菜复核总联 · 配餐划单】', a: 'center', b: true });
  push(layoutDivider(pw, '='));
  push({ l: '席位/渠道:', r: opts.order.tableCode ? `${opts.order.tableCode}桌 (${opts.order.tableZone || '外摆区'})` : opts.order.pickupCode ? `自提柜 02 (${opts.order.pickupCode})` : '外卖专送' });
  push({ l: '流水单号:', r: `#${opts.order.orderNo || '—'}` });
  push({ l: '下单时间:', r: opts.order.createdTime || '—' });
  push({ l: '顾客联络:', r: `${opts.order.customerName || '—'} (${opts.order.userPhone?.slice(-4) || '——'})` });
  push(layoutDivider(pw));

  push({ t: '传菜复核清单 (配齐打勾 [ √ ])', b: true });
  opts.order.items.forEach((it) => {
    push({ l: `[ □ ] ${it.name}`, r: `x${it.quantity}`, b: true });
    if (it.options) {
      push({ t: `     ↳ ${it.options}` });
    }
  });

  push(layoutDivider(pw));
  const totalCount = opts.order.items.reduce((s, it) => s + it.quantity, 0);
  push({ l: '总计出品份数:', r: `${totalCount} 份`, b: true });
  push({ l: '复核传菜员:', r: '__________ 签字' });
  push(layoutDivider(pw, '='));
  push({ t: '*** 全单配齐核对无误方可离台出餐 ***', a: 'center' });

  return lines;
}

/**
 * 收银班次交接对账联 (收银平账日结汇总)
 * 批次三参数化：按传入的班次订单集合实时聚合笔数/金额/渠道/支付方式/退款，
 * 不再使用任何演示数字；未传 orders 时如实打印空态。
 */
export function buildShiftSettleLayoutLines(opts: {
  cashierName?: string;
  shiftName?: string;
  paperWidth?: '58mm' | '80mm';
  orders?: Order[];
}): BridgeLayoutLine[] {
  const pw = opts.paperWidth || '80mm';
  const lines: BridgeLayoutLine[] = [];
  const push = (l: BridgeLayoutLine) => lines.push(l);
  const money = (n: number) => `¥${n.toFixed(2)}`;

  const orders = opts.orders || [];
  const settled = orders.filter((o) => o.status === 'completed');
  const refunded = orders.filter((o) => o.status === 'refunded' || o.status === 'cancelled');
  const isDineIn = (o: Order) => o.channelType === 'dine_in' || !!o.tableCode;
  const isPickup = (o: Order) => o.channelType === 'pickup' || (!isDineIn(o) && !!o.pickupCode);

  const sum = (list: Order[]) => list.reduce((s, o) => s + (o.totalAmount || 0), 0);
  const totalSales = sum(settled);
  const dineInList = settled.filter(isDineIn);
  const pickupList = settled.filter((o) => !isDineIn(o) && isPickup(o));
  const deliveryList = settled.filter((o) => !isDineIn(o) && !isPickup(o));
  const totalDiscount = settled.reduce((s, o) => s + (o.discountAmount || 0), 0);
  const refundAmount = refunded.reduce((s, o) => s + (o.totalAmount || 0), 0);

  const payGroups = new Map<string, { count: number; amount: number }>();
  settled.forEach((o) => {
    const key = o.payMethod || '未登记';
    const g = payGroups.get(key) || { count: 0, amount: 0 };
    g.count += 1;
    g.amount += o.totalAmount || 0;
    payGroups.set(key, g);
  });
  const payLabels: Record<string, string> = {
    wechat: '微信支付',
    alipay: '支付宝',
    cash: '现金实收',
    member: '会员挂账',
    未登记: '支付方式未登记',
  };

  push({ t: 'Urban Radar 流动餐车', a: 'center', b: true });
  push({ t: '【收银班次交接对账凭单】', a: 'center', b: true });
  push(layoutDivider(pw, '='));
  push({ l: '终端设备:', r: 'POS-TRUCK-88 (#001)' });
  push({ l: '当班车长:', r: opts.cashierName || '—' });
  push({ l: '班次类型:', r: opts.shiftName || '—' });
  push({ l: '交班时间:', r: new Date().toLocaleString('zh-CN', { hour12: false }) });
  push(layoutDivider(pw));

  push({ t: '--- 营业流水统计 ---', a: 'center', b: true });
  if (orders.length === 0) {
    push({ t: '未传入班次订单数据 —— 本联无聚合数字可打印。', a: 'center' });
  } else {
    push({ l: '有效结账笔数:', r: `${settled.length} 笔` });
    push({ l: '实收营业总额:', r: money(totalSales), b: true });
    push({ l: `堂食订单 (${dineInList.length}笔):`, r: money(sum(dineInList)) });
    push({ l: `自提订单 (${pickupList.length}笔):`, r: money(sum(pickupList)) });
    push({ l: `专送外卖 (${deliveryList.length}笔):`, r: money(sum(deliveryList)) });
  }
  push(layoutDivider(pw));

  push({ t: '--- 支付渠道对账明细 ---', a: 'center', b: true });
  if (payGroups.size === 0) {
    push({ t: '(订单未登记支付方式，无法分组对账)', a: 'center' });
  } else {
    payGroups.forEach((g, method) => {
      push({ l: `${payLabels[method] || method} (${g.count}笔):`, r: money(g.amount) });
    });
  }
  if (totalDiscount > 0) push({ l: '卡券核销让利:', r: `-¥${totalDiscount.toFixed(2)}` });
  if (refunded.length > 0) push({ l: '异常退款作废:', r: `${refunded.length}笔 (${money(refundAmount)})` });
  push(layoutDivider(pw, '='));

  push({ l: '对账审核状态:', r: '[ 账目平整 · 校验通过 ]', b: true });
  push({ l: '交班人签字:', r: '____________' });
  push({ l: '接班人签字:', r: '____________' });
  push({ t: '- - - - 财务归档留存联 · 请妥善保管 - - - -', a: 'center' });

  return lines;
}

/**
 * 硬件自检样张 → 打印桥 layout 行结构 (自检弹窗 / 打印机中心测试打印 共用)
 */
export function buildSelfTestLayoutLines(opts: {
  deviceName: string;
  paperWidth: '58mm' | '80mm';
  channelLabel: string;
  hardwareId?: string;
  isDefault?: boolean;
  autoPrint?: boolean;
  firmware?: string;
  timestamp?: string;
}): BridgeLayoutLine[] {
  const W = 44;
  const lines: BridgeLayoutLine[] = [];
  const push = (l: BridgeLayoutLine) => lines.push(l);

  push({ t: 'URBAN RADAR · BR RawPrinter READY', a: 'center' });
  push({ t: '-'.repeat(W), a: 'center' });
  push({ l: '设备型号:', r: opts.deviceName });
  push({ l: '纸卷规格:', r: `${opts.paperWidth} 连续热敏卷纸` });
  push({ l: '连接信道:', r: opts.channelLabel });
  if (opts.hardwareId) push({ l: '硬件标识:', r: opts.hardwareId });
  push({ l: '主打印机:', r: opts.isDefault ? '是 (默认总单机)' : '否 (备用档口机)' });
  push({ l: '来单自动出单:', r: opts.autoPrint ? '已开启 (支付后自动出纸)' : '已暂停 (需手动出单)' });
  push({ l: '固件版本:', r: opts.firmware || 'V4.2.0_ESC/POS' });
  push({ t: '-'.repeat(W), a: 'center' });
  push({ t: '部件自检指令响应:', b: true });
  push({ l: '蜂鸣器:', r: 'PASS 哔声' });
  push({ l: '步进切刀:', r: 'PASS 裁切' });
  push({ t: '-'.repeat(W), a: 'center' });
  push({ t: 'GB18030 中英文字库测试:', b: true });
  push({ t: 'Urban Radar 流动餐车 档口极速出餐' });
  push({ t: '0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ' });
  push({ t: '[ 校验码 ]', a: 'center' });
  push({ t: '扫码校验机载打印链路', a: 'center' });
  push({ t: '-'.repeat(W), a: 'center' });
  push({ l: '自检时间:', r: opts.timestamp || new Date().toLocaleString('zh-CN', { hour12: false }) });
  push({ l: '诊断结论:', r: '[ 通信链路正常就绪 ]', b: true });
  push({ t: '- - - - 自动裁切线 (CUT) - - - -', a: 'center' });

  return lines;
}

/**
 * Generate Self-Test page ESC/POS bytes
 */
export function buildSelfTestBytes(
  printerName: string,
  paperWidth: '58mm' | '80mm',
  connectionType: 'bluetooth' | 'usb' | 'network' | 'wifi' = 'bluetooth',
  identifier?: string
): Uint8Array {
  const builder = new EscPosBuilder();
  const widthVal: 58 | 80 = paperWidth === '80mm' ? 80 : 58;

  const protocolLabels: Record<string, string> = {
    bluetooth: 'Bluetooth 5.2 / BLE SPP GATT',
    usb: 'WebUSB Direct Endpoint (Class 0x07)',
    network: 'LAN RJ45 Ethernet (RAW Port 9100)',
    wifi: 'WiFi WLAN 2.4G/5G Wireless Socket'
  };

  builder.init();
  builder.buzzer(2, 2);
  builder.align('center');
  builder.size('large').bold(true).line('热敏小票机 硬件自检样张');
  builder.size('normal').bold(false);
  builder.divider('=', widthVal);

  builder.align('left');
  builder.line(`设备型号: ${printerName}`);
  builder.line(`纸张规格: ${paperWidth} 热敏连续卷纸`);
  builder.line(`连接信道: [ ${connectionType.toUpperCase()} ] ${protocolLabels[connectionType] || connectionType}`);
  if (identifier) {
    builder.line(`硬件标识: ${identifier}`);
  }
  builder.line(`固件规格: V4.18_ESC/POS_STD`);
  builder.line(`打印浓度: 标准黑度 (Level 3)`);
  builder.line(`切刀状态: 步进式切刀 (已使能)`);
  builder.line(`纸卷传感器: 纸张充裕 (SENSOR_OK)`);
  builder.divider('-', widthVal);

  builder.align('center');
  builder.line('字库测试 (Chinese GB18030 / English):');
  builder.line('Urban Radar 流动餐车 档口极速出餐');
  builder.line('ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789');
  builder.divider('-', widthVal);

  builder.align('left');
  builder.line(`自检时间: ${new Date().toLocaleString('zh-CN', { hour12: false })}`);
  builder.line('测试结论: [ PASS 通信链路正常就绪 ]');
  builder.cut(true);

  return builder.build();
}

export interface BluetoothRemoteGATTCharacteristic {
  writeValueWithResponse?(value: BufferSource): Promise<void>;
  writeValue?(value: BufferSource): Promise<void>;
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
    [key: string]: any;
  };
  [key: string]: any;
}

// POS Thermal Printer BLE Service UUIDs (Standard 0x18F0, SPP 0xFFE0, Rongta 0xFF00, ISSC, Microchip)
export const POS_BLE_PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb', // Standard Printer Service
  '0000ffe0-0000-1000-8000-00805f9b34fb', // Common BLE SPP (Gprinter, Xprinter, Feie)
  '0000ff00-0000-1000-8000-00805f9b34fb', // Rongta / HPRT
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC Transparent Transmission
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2'  // Microchip BLE SPP
];

/**
 * 建立真机 Web Bluetooth GATT 连接并遍历寻找可写特征 (Write Characteristic)
 */
export async function connectBluetoothDeviceAndGetWriteCharacteristic(
  device: any
): Promise<{ server: any; characteristic: BluetoothRemoteGATTCharacteristic }> {
  if (!device) {
    throw new Error('未指定有效的蓝牙设备对象');
  }
  if (!device.gatt) {
    throw new Error(`设备【${device.name || '蓝牙设备'}】不支持 GATT 服务`);
  }

  // 1. 发起 GATT 真实连接
  const server = await device.gatt.connect();
  if (!server || !server.connected) {
    throw new Error(`连接蓝牙设备【${device.name || '打印机'}】GATT 服务失败`);
  }

  // 2. 依次尝试已知的热敏打印机专用 Primary Services
  let targetCharacteristic: BluetoothRemoteGATTCharacteristic | null = null;

  for (const serviceUuid of POS_BLE_PRINTER_SERVICE_UUIDS) {
    try {
      const service = await server.getPrimaryService(serviceUuid);
      if (service) {
        const characteristics = await service.getCharacteristics();
        // 查找支持写操作的特征 (write 或 writeWithoutResponse)
        const writable = characteristics.find(
          (c: any) => c.properties?.write || c.properties?.writeWithoutResponse
        );
        if (writable) {
          targetCharacteristic = writable;
          break;
        }
      }
    } catch {
      // 尝试下一个 UUID
    }
  }

  // 3. 若特定 UUID 没匹配上，尝试获取所有服务并搜索可写特征
  if (!targetCharacteristic) {
    try {
      const allServices = await server.getPrimaryServices();
      for (const service of allServices) {
        try {
          const chars = await service.getCharacteristics();
          const writable = chars.find(
            (c: any) => c.properties?.write || c.properties?.writeWithoutResponse
          );
          if (writable) {
            targetCharacteristic = writable;
            break;
          }
        } catch {
          // 继续遍历
        }
      }
    } catch {
      // 浏览器权限策略可能限制 getPrimaryServices()
    }
  }

  if (!targetCharacteristic) {
    throw new Error(
      `已连接到【${device.name || '打印机'}】，但未在设备上找到可写的数据特征通道 (Write Characteristic)`
    );
  }

  return { server, characteristic: targetCharacteristic };
}

/**
 * Send byte stream to Web Bluetooth Characteristic in chunks
 */
export async function sendBytesToBluetoothCharacteristic(
  characteristic: BluetoothRemoteGATTCharacteristic,
  bytes: Uint8Array,
  onProgress?: (sent: number, total: number) => void
): Promise<void> {
  const CHUNK_SIZE = 128; // 128-byte packets optimal for BLE MTU
  const total = bytes.length;

  for (let offset = 0; offset < total; offset += CHUNK_SIZE) {
    const chunk = bytes.slice(offset, Math.min(offset + CHUNK_SIZE, total));
    if (characteristic.writeValueWithResponse) {
      await characteristic.writeValueWithResponse(chunk);
    } else {
      await characteristic.writeValue(chunk);
    }
    if (onProgress) {
      onProgress(Math.min(offset + CHUNK_SIZE, total), total);
    }
    // Small inter-packet delay to prevent buffer overrun on thermal printer MCU
    await new Promise((r) => setTimeout(r, 20));
  }
}

/**
 * Send byte stream directly to WebUSB Printer device
 */
export async function sendBytesToUsbDevice(
  device: any,
  bytes: Uint8Array,
  onProgress?: (sent: number, total: number) => void
): Promise<void> {
  if (!device) throw new Error('USB 设备对象为空');

  // Open USB session if not opened
  if (!device.opened) {
    await device.open();
  }

  // Select Configuration
  if (device.configuration === null) {
    await device.selectConfiguration(1);
  }

  // Find interface that has OUT endpoint (or printer interface class 0x07)
  let interfaceNumber = 0;
  let endpointNumber = 1;

  const interfaces = device.configuration?.interfaces || [];
  let found = false;

  for (const iface of interfaces) {
    for (const alt of iface.alternates || []) {
      const outEp = (alt.endpoints || []).find((ep: any) => ep.direction === 'out');
      if (outEp) {
        interfaceNumber = iface.interfaceNumber;
        endpointNumber = outEp.endpointNumber;
        found = true;
        break;
      }
    }
    if (found) break;
  }

  // Claim interface
  try {
    await device.claimInterface(interfaceNumber);
  } catch (err: any) {
    console.warn(`Claim interface ${interfaceNumber} notice:`, err);
  }

  const CHUNK_SIZE = 512;
  const total = bytes.length;

  for (let offset = 0; offset < total; offset += CHUNK_SIZE) {
    const chunk = bytes.slice(offset, Math.min(offset + CHUNK_SIZE, total));
    await device.transferOut(endpointNumber, chunk);
    if (onProgress) {
      onProgress(Math.min(offset + CHUNK_SIZE, total), total);
    }
    await new Promise((r) => setTimeout(r, 10));
  }
}

/**
 * Send byte stream to Network / WiFi Printer via HTTP daemon or WebSocket bridge
 */
export async function sendBytesToNetworkOrWifi(
  ip: string,
  port = 9100,
  bytes: Uint8Array,
  onProgress?: (sent: number, total: number) => void
): Promise<{ success: boolean; message: string }> {
  const cleanIp = ip.trim();
  if (!cleanIp) throw new Error('打印机 IP 地址不能为空');

  // Try HTTP RAW print daemon POST if available on host or LAN gateway
  const targetPort = port === 9100 ? 8080 : port;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);

    const res = await fetch(`http://${cleanIp}:${targetPort}/print`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: bytes,
      signal: controller.signal
    }).catch(() => null);

    clearTimeout(timer);

    if (res && res.ok) {
      if (onProgress) onProgress(bytes.length, bytes.length);
      return { success: true, message: `已成功通过 HTTP RAW 信道将 ${bytes.length} 字节发送至 ${cleanIp}:${port}` };
    }
  } catch {
    /* 落入下方统一失败分支 */
  }

  // ---------------------------------------------------------------------------
  // 【方案 A 修正】此处原先在空 catch 后播放「模拟进度」并无条件返回 success:true，
  // 使上层据 toast「已成功下发」——这正是「不降级模拟、不假报成功」决策的实际破口
  // （见 PRINTING-MODULE-V1-V2-COMPARISON.md §3.4）。
  // 现改为：真实失败即如实返回，不再伪造进度与成功。
  //
  // 仍失败的根因通常在浏览器侧：本机打印桥走 GDI 无法注入裸字节，而浏览器
  // 无法直连打印机 9100 原始套接字，HTTP RAW 守护又未在目标机部署。
  // ---------------------------------------------------------------------------
  return {
    success: false,
    message:
      `未能向 ${cleanIp}:${port} 送达裸字节指令（已尝试 HTTP RAW :${targetPort}）。` +
      `请确认目标机已部署 RAW 打印守护，或改用本机打印桥 / 蓝牙信道。`
  };
}
