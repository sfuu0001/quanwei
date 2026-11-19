/**
 * 美化版出纸 · 全票别无纸预览 (不消耗纸张)
 * 走网页端同一份客户端代码 previewLayoutViaBridge → 打印桥 GDI 203dpi 渲染
 */
import fs from 'node:fs';
import { previewLayoutViaBridge, getPrintStyle, DEFAULT_PRINT_STYLES } from '../src/utils/localPrintBridge';
import {
  buildBeautifiedLayoutLines,
  BEAUTIFIED_TICKET_LABELS,
  type BeautifiedTicketType
} from '../src/utils/beautifiedLayout';
import { INITIAL_RECEIPT_TEMPLATE } from '../src/data/merchantExtendedMockData';

const sampleOrder: any = {
  id: 'ord-current-real',
  orderNo: '#A108',
  customerName: '流动餐车食客',
  userPhone: '138****0000',
  items: [
    { name: '现烤招牌羊肉大串', quantity: 4, price: 48.0, options: '微辣 · 孜然' },
    { name: '手作鲜柠檬冷萃茶', quantity: 2, price: 36.0, options: '少冰 · 七分糖' }
  ],
  totalAmount: 264.0,
  status: 'cooking',
  statusText: '制作中',
  createdTime: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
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
  channelType: 'dine_in',
  remark: '不要葱 · 多加辣'
};

const template: any = { ...INITIAL_RECEIPT_TEMPLATE };

const TYPES: BeautifiedTicketType[] = [
  'dine_in',
  'pickup',
  'delivery',
  'kitchen_station',
  'pass_check',
  'shift_settle',
  'selftest'
];

const main = async () => {
  fs.mkdirSync('.verify/beautified', { recursive: true });
  for (const t of TYPES) {
    // 与弹窗一致：先按票别读取打印桥持久化样式（含内容要素开关），再渲染
    const loaded = await getPrintStyle(t as any);
    const style = loaded.style || DEFAULT_PRINT_STYLES[t as any] || DEFAULT_PRINT_STYLES.dine_in;
    const pw: '58mm' | '80mm' = style.paperWidthMm === 58 ? '58mm' : '80mm';
    const lines = buildBeautifiedLayoutLines({
      order: sampleOrder,
      template,
      style,
      ticketType: t,
      paperWidth: pw,
      paperWidthMm: style.paperWidthMm,
      stationName: '烧烤档口',
      cashierName: '01号收银车长',
      shiftName: '早中晚全日营运班',
      deviceName: 'POS-80 极速热敏小票机',
      channelLabel: '本机打印桥 · Windows 队列直连',
      hardwareId: 'USB-POS001',
      isDefault: true,
      autoPrint: true,
      orders: [sampleOrder]
    });
    const res = await previewLayoutViaBridge(lines, BEAUTIFIED_TICKET_LABELS[t], style as any, t as any);
    if (res.ok && res.pngBase64) {
      const file = `.verify/beautified/${t}.png`;
      fs.writeFileSync(file, Buffer.from(res.pngBase64, 'base64'));
      console.log(`${t.padEnd(16)} 行数=${String(lines.length).padStart(3)}  ${res.ms}ms  -> ${file}`);
    } else {
      console.log(`${t.padEnd(16)} 失败: ${res.error}`);
    }
  }
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
