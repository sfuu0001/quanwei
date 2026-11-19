/**
 * CCTV 剧本外置脚本 (2026-10-01 P3)
 * 用法: node .workbuddy-tools/cctv-extract-script.mjs
 * ---------------------------------------------------------------------------
 * 把 tablePlaybackEngine.ts 内嵌的「演示剧本」机械抽取到 utils/cctvDemoScript.ts：
 *   · 三道默认菜品 + 兜底图片
 *   · 订单号 / 服务员 / 金额 兜底常量
 *   · 19 帧时序剧本（rawDefs，约 400 行）
 * 并在引擎中以 import 引用，同时补导出 formatDuration（统一时间格式化）。
 * 纯机械搬运：不改动任何数值与文案，抽取后行为与抽取前一致。
 */
import fs from 'node:fs';

const ENGINE = 'src/utils/tablePlaybackEngine.ts';
const OUT = 'src/utils/cctvDemoScript.ts';

const src = fs.readFileSync(ENGINE, 'utf8');
const lines = src.split('\n');

const findLine = (needle) => {
  const i = lines.findIndex((l) => l.includes(needle));
  if (i < 0) throw new Error('未找到锚点: ' + needle);
  return i;
};

// ---- 1. 定位区块 ----
const dishesStart = findLine('const defaultDishes = [');
const dishesEnd = (() => {
  for (let i = dishesStart; i < lines.length; i++) {
    if (lines[i].trim() === '];') return i;
  }
  throw new Error('默认菜品数组未闭合');
})();

const ifaceStart = findLine('interface RawFrameDef {');
const defsStart = findLine('const rawDefs: RawFrameDef[] = [');
const defsEnd = (() => {
  for (let i = defsStart; i < lines.length; i++) {
    if (lines[i].trim() === '];') return i;
  }
  throw new Error('剧本数组未闭合');
})();

console.log(`默认菜品: ${dishesStart + 1}-${dishesEnd + 1} 行`);
console.log(`帧接口:   ${ifaceStart + 1} 行`);
console.log(`19 帧剧本: ${defsStart + 1}-${defsEnd + 1} 行（共 ${defsEnd - defsStart + 1} 行）`);

const dishesBlock = lines.slice(dishesStart, dishesEnd + 1).join('\n');
const ifaceBlock = lines.slice(ifaceStart, ifaceEnd(lines, ifaceStart)).join('\n');
const defsBlock = lines.slice(defsStart, defsEnd + 1).join('\n');

function ifaceEnd(arr, start) {
  let depth = 0;
  for (let i = start; i < arr.length; i++) {
    depth += (arr[i].match(/\{/g) || []).length;
    depth -= (arr[i].match(/\}/g) || []).length;
    if (depth === 0) return i + 1;
  }
  throw new Error('接口未闭合');
}

// ---- 2. 扫描区块内引用的引擎类型，生成 type-only import ----
const engineTypes = ['CctvPhase', 'CctvTouchPoint', 'CctvSimulatorCartItem', 'CctvSimulatorState', 'CctvSimulatorDish'];
const usedTypes = engineTypes.filter((t) => new RegExp(`\\b${t}\\b`).test(ifaceBlock + defsBlock));

// ---- 3. 生成新文件 ----
const out = `/**
 * CCTV 演示剧本 (CCTV Demo Script) — 2026-10-01 抽取自 tablePlaybackEngine
 * ---------------------------------------------------------------------------
 * 本文件承载监控台的**演示/培训用合成数据**：默认菜品、订单兜底常量、19 帧时序剧本。
 * 为什么外置：
 *   · 与「真实数据回放」解耦——将来把 session/orders/reactiveSyncBus 事件接进引擎时，
 *     只需替换 buildCctvDemoRawFrames 的实现，引擎与 UI 均无需改动；
 *   · 让"这是演示数据"在代码层面显式可见（CCTV_DEMO_MODE 供 UI 打标）。
 * 注意：数值与文案与抽取前逐字一致（纯搬运，无行为变化）。
 */
import type { ${usedTypes.join(', ')} } from './tablePlaybackEngine';

/** 演示数据开关：UI 据此显示「演示数据」标识；接真实数据后置 false */
export const CCTV_DEMO_MODE = true;

/** 演示菜品结构（剧本与默认菜品共用） */
export interface CctvDemoDish {
  name: string;
  price: number;
  quantity: number;
  options: string;
  spiciness: string;
  portion: string;
  sauce: string;
  image: string;
}

/** 订单号兜底（无真实订单时使用） */
export const CCTV_DEMO_ORDER_NO = 'UR-DIN-7078';
/** 历史批次订单号 */
export const CCTV_DEMO_ORDER_NO_HISTORY = 'UR-DIN-7062';
/** 服务员兜底 */
export const CCTV_DEMO_SERVER_NAME = '阿豪 (No.02)';
/** 金额兜底（元） */
export const CCTV_DEMO_AMOUNTS = { main: 248.0, addon: 42.0, history: 320.0 } as const;

/** 时间基准：剧本起点固定为「今天 12:36:00.120」（演示时间，非真实事件时间） */
export const CCTV_DEMO_BASE_HOUR = 12;
export const CCTV_DEMO_BASE_MINUTE = 36;
export const CCTV_DEMO_BASE_MS = 120;

/** 默认菜品（无 table.orderItems 时使用） */
export const CCTV_DEMO_DEFAULT_DISHES: CctvDemoDish[] = ${dishesBlock.replace('const defaultDishes = ', '')};

${ifaceBlock.replace('interface RawFrameDef', 'export interface CctvRawFrameDef')}

/**
 * 剧本构建上下文
 * 说明：原剧本内嵌在引擎函数体内，闭包内插了下列运行时值；外置后以显式上下文传入，
 *       语义完全等价（builder 模式）。接真实数据时，把上下文换成真实事件序列即可。
 */
export interface CctvDemoScriptContext {
  /** 桌位编号（剧本文案内插） */
  tableCode: string;
  /** 批次订单号（剧本文案内插） */
  orderNo: string;
  /** 批次总额（元，剧本文案内插） */
  totalAmount: number;
  /** 本单菜品：真实订单优先，缺省时由调用方传默认菜品 */
  sourceDishes: CctvDemoDish[];
}

/**
 * 19 帧演示时序剧本（扫码开台 → 浏览 → 加购 → 下单 → 支付 → 后厨出品）
 * 这是**合成剧本**，非真实事件回放；接真实数据时替换本函数实现即可。
 */
export function buildCctvDemoRawFrames(ctx: CctvDemoScriptContext): CctvRawFrameDef[] {
  const { tableCode, orderNo, totalAmount, sourceDishes } = ctx;
  return ${defsBlock.replace('const rawDefs: RawFrameDef[] = ', '')};
}
`;

fs.writeFileSync(OUT, out, 'utf8');
console.log(`已生成 ${OUT}（${out.split('\n').length} 行，引用类型：${usedTypes.join(', ')}）`);

// ---- 4. 引擎侧：删除原区块 + 加 import ----
const removeRanges = [
  [dishesStart, dishesEnd],
  [ifaceStart, ifaceEnd(lines, ifaceStart) - 1],
  [defsStart, defsEnd]
].sort((a, b) => b[0] - a[0]);

const kept = [...lines];
for (const [s, e] of removeRanges) {
  if (s === dishesStart) {
    kept.splice(s, e - s + 1, '  const defaultDishes = CCTV_DEMO_DEFAULT_DISHES;');
  } else if (s === defsStart) {
    // 剧本改为 builder 调用：保持 rawDefs 变量名与位置语义（sourceDishes 已在上方定义）
    kept.splice(s, e - s + 1, '  const rawDefs = buildCctvDemoRawFrames({ tableCode, orderNo, totalAmount, sourceDishes });');
  } else {
    kept.splice(s, e - s + 1);
  }
}

let engine = kept.join('\n');

// 插入 import（放在第一个 import 之后）
const firstImport = engine.indexOf('\n', engine.indexOf('import '));
engine = engine.slice(0, firstImport + 1)
  + `import {\n  buildCctvDemoRawFrames,\n  CCTV_DEMO_DEFAULT_DISHES,\n  CCTV_DEMO_ORDER_NO,\n  CCTV_DEMO_ORDER_NO_HISTORY,\n  CCTV_DEMO_SERVER_NAME,\n  CCTV_DEMO_AMOUNTS,\n  CCTV_DEMO_BASE_HOUR,\n  CCTV_DEMO_BASE_MINUTE,\n  CCTV_DEMO_BASE_MS\n} from './cctvDemoScript';\n`
  + engine.slice(firstImport + 1);

// 引用替换（rawDefs 名称保持不变，故无需替换其使用点）
engine = engine
  .replace(/'UR-DIN-7062'/g, 'CCTV_DEMO_ORDER_NO_HISTORY')
  .replace(/'UR-DIN-7078'/g, 'CCTV_DEMO_ORDER_NO')
  .replace(/'阿豪 \(No\.02\)'/g, 'CCTV_DEMO_SERVER_NAME')
  .replace(/orderBatch === 'addon' \? 42\.0 : orderBatch === 'history' \? 320\.0 : table\.totalAmount \|\| 248\.0/,
    "orderBatch === 'addon' ? CCTV_DEMO_AMOUNTS.addon : orderBatch === 'history' ? CCTV_DEMO_AMOUNTS.history : table.totalAmount || CCTV_DEMO_AMOUNTS.main")
  .replace(/baseDate\.setHours\(12, 36, 0, 120\)/, 'baseDate.setHours(CCTV_DEMO_BASE_HOUR, CCTV_DEMO_BASE_MINUTE, 0, CCTV_DEMO_BASE_MS)');

fs.writeFileSync(ENGINE, engine, 'utf8');
console.log('引擎侧已完成：删除内嵌剧本 + 引入常量');
