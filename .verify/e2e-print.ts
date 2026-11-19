/**
 * 网页端真实出纸 · 端到端执行
 *
 * 本脚本不自己造请求，而是直接调用网页端运行时使用的同一份代码：
 *   src/utils/localPrintBridge.ts  (probeLocalBridge / previewLayoutViaBridge / printLayoutViaBridge)
 *   src/utils/escpos.ts            (buildOrderReceiptLayoutLines)
 * 即浏览器里点「测试出纸」所走的完整链路。
 */
import fs from 'node:fs';
import {
  probeLocalBridge,
  previewLayoutViaBridge,
  printLayoutViaBridge,
  getPrintStyle,
  DEFAULT_PRINT_STYLES
} from '../src/utils/localPrintBridge';
import { buildOrderReceiptLayoutLines } from '../src/utils/escpos';
import { buildBeautifiedLayoutLines, BEAUTIFIED_TICKET_LABELS } from '../src/utils/beautifiedLayout';
import { INITIAL_RECEIPT_TEMPLATE } from '../src/data/merchantExtendedMockData';

const mode = process.argv[2] || 'print'; // print | preview
const ticket = (process.argv[3] as any) || 'dine_in';
const preset = process.argv[4] || 'beautified'; // beautified | standard

// 与 MerchantPrintingHub 中 currentOrder 的兜底样例一致
const sampleOrder: any = {
  id: 'ord-current-real',
  orderNo: '#A108',
  customerName: '流动餐车食客',
  userPhone: '138****0000',
  items: [
    { name: '现烤招牌羊肉大串', quantity: 4, price: 48.0, options: '微辣' },
    { name: '手作鲜柠檬冷萃茶', quantity: 2, price: 36.0, options: '少冰' }
  ],
  totalAmount: 264.0,
  status: 'cooking',
  statusText: '制作中',
  createdTime: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
  estimatedDeliveryTime: '30分钟后',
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

const sampleTemplate: any = { ...INITIAL_RECEIPT_TEMPLATE };

const main = async () => {
  console.log('=== 1. 探测本地打印桥 (网页端 probeLocalBridge) ===');
  const status = await probeLocalBridge();
  console.log(JSON.stringify(status));
  if (!status.online) {
    console.error('打印桥不在线，终止。');
    process.exit(1);
  }

  // 与弹窗一致：先按票别读取打印桥持久化样式（含内容要素开关），再构建排版
  const loaded = await getPrintStyle(ticket);
  const style = loaded.style || DEFAULT_PRINT_STYLES[ticket] || DEFAULT_PRINT_STYLES.dine_in;
  console.log(
    `样式: font=${style.fontFamily} ${style.fontSizePt}pt margin=${style.marginLeftMm}/${style.marginRightMm}/${style.marginTopMm}/${style.marginBottomMm}mm ` +
      `spacing=${style.lineSpacing} header=${style.headerScale} feed=${style.feedLines} ` +
      `price=${style.showPrice} wifi=${style.showWifi} qr=${style.showQrCode} seal=${style.showFoodSafetySeal}`
  );

  console.log(`\n=== 2. 构建【${ticket}】联别排版行 (${preset === 'beautified' ? '美化版' : '标准版'}) ===`);
  const pw: '58mm' | '80mm' = style.paperWidthMm === 58 ? '58mm' : '80mm';
  const lines =
    preset === 'beautified'
      ? buildBeautifiedLayoutLines({
          order: sampleOrder,
          template: sampleTemplate,
          style,
          ticketType: ticket,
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
        })
      : buildOrderReceiptLayoutLines(sampleOrder, sampleTemplate, pw, ticket);
  console.log(`排版行数: ${lines.length}，纸宽: ${pw}`);

  const title =
    preset === 'beautified'
      ? `${BEAUTIFIED_TICKET_LABELS[ticket as keyof typeof BEAUTIFIED_TICKET_LABELS] || ticket} · 美化版`
      : `${ticket}预览`;

  console.log('\n=== 3. 无纸预览 (网页端 previewLayoutViaBridge · 203dpi GDI) ===');
  const prev = await previewLayoutViaBridge(lines, title, style, ticket as any);
  console.log(`ok=${prev.ok} ms=${prev.ms} err=${prev.error || '-'}`);
  if (prev.ok && prev.pngBase64) {
    fs.writeFileSync(`.verify/e2e-${ticket}-preview.png`, Buffer.from(prev.pngBase64, 'base64'));
    console.log(`预览已保存: .verify/e2e-${ticket}-preview.png`);
  }

  if (mode !== 'print') {
    console.log('\n(preview 模式，未出纸)');
    return;
  }

  console.log('\n=== 4. 真实出纸 (网页端 printLayoutViaBridge → GDI → POS-80) ===');
  const res = await printLayoutViaBridge(lines, title, ticket as any);
  console.log(`ok=${res.ok} ms=${res.ms} err=${res.error || '-'}`);
  if (!res.ok) process.exit(1);
  console.log('\n已向本机热敏机下发实物出纸样张，请查看出纸口。');
};

main().catch((e) => {
  console.error('执行异常:', e);
  process.exit(1);
});
