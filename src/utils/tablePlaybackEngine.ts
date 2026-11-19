/**
 * 桌台全景全链路点餐监控与时序回放引擎 (Table Playback & Telemetry Engine)
 * 
 * 核心架构特性：
 * 1. 毫秒级全链路动作日志流 (HH:mm:ss.SSS + 相对时钟增量)
 * 2. 真实桌台与用户旅程行为数据适配 (适配 TableItem, TableSession, userJourneyTracker)
 * 3. 镜面仿真舱高保真视口状态树 (landing -> browsing -> dish_modal -> cart -> checkout -> paid -> kitchen)
 * 4. 虚拟触控轨迹坐标映射与水波纹渲染 (Virtual Touch Indicator)
 * 5. 智能风控与跑单归因诊断算法 (犹豫指数、卡点分析、转化评估)
 */

import { TableItem, Order, TableDishItem } from '../types';
import {
  buildCctvDemoRawFrames,
  CCTV_DEMO_DEFAULT_DISHES,
  CCTV_DEMO_ORDER_NO,
  CCTV_DEMO_ORDER_NO_HISTORY,
  CCTV_DEMO_SERVER_NAME,
  CCTV_DEMO_AMOUNTS,
  CCTV_DEMO_BASE_HOUR,
  CCTV_DEMO_BASE_MINUTE,
  CCTV_DEMO_BASE_MS
} from './cctvDemoScript';
import { TableSession } from '../types/tableSession';
import { userJourneyTracker, JourneyActionLog } from './userJourneyTracker';

export type CctvPhase =
  | 'discovery'    // 探索导购段 (进店、选桌、浏览分类)
  | 'selection'    // 选配定制段 (查看菜品、变体切换、加购)
  | 'cart'         // 购物车筹备段 (展开购物车、数量微调)
  | 'checkout'     // 收银决策段 (核对台位、卡券优惠、备注)
  | 'fulfillment'  // 支付履约段 (微信扫码付、支付成单凭证)
  | 'kitchen'      // 后厨出餐段 (接单排产、炭火炙烤、陆续传菜)
  | 'anomaly';     // 异常预警段 (犹豫停留、跑单风险)

export interface CctvSimulatorDish {
  name: string;
  price: number;
  image?: string;
  selectedOptions?: Record<string, string>;
  optionsText?: string;
  spiciness?: string;
  portion?: string;
  sauce?: string;
  variantName?: string;
  quantity?: number;
}

export interface CctvSimulatorCartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  options?: string;
}

export interface CctvSimulatorState {
  screen:
    | 'landing'
    | 'browsing'
    | 'dish_modal'
    | 'cart_drawer'
    | 'checkout'
    | 'payment_success'
    | 'kitchen_cooking'
    | 'serving_progress';
  categoryActive: string;
  selectedDish?: CctvSimulatorDish;
  cartItems: CctvSimulatorCartItem[];
  cartCount: number;
  cartTotal: number;
  orderNo: string;
  tableCode: string;
  diningMode: 'dine_in' | 'delivery' | 'pickup';
  paymentStatus: 'unpaid' | 'paying' | 'paid';
  kitchenProgress: number; // 0 - 100
  servedDishNames: string[];
}

export interface CctvTouchPoint {
  x: number; // 百分比 0 - 100
  y: number; // 百分比 0 - 100
  active: boolean;
  label?: string;
}

export interface CctvPlaybackFrame {
  id: string;
  frameIndex: number;
  totalFrames: number;
  timestamp: number;
  timeStr: string;                 // HH:mm:ss.SSS
  relativeSeconds: number;         // 相对首帧秒数
  relativeFormatted: string;       // 00:15
  deltaMs: number;                 // 距上一步间隔
  deltaFormatted: string;          // +15.2s
  phase: CctvPhase;
  phaseLabel: string;
  phaseColor: 'blue' | 'purple' | 'amber' | 'orange' | 'emerald' | 'cyan' | 'rose';
  actionName: string;
  actionSummary: string;
  operator: string;
  operatorRole: 'owner' | 'member' | 'server' | 'chef' | 'system';
  details: string;
  isHesitation: boolean;
  hesitationSeconds?: number;
  hesitationReason?: string;
  isKeyframe: boolean;
  keyframeLabel?: string;
  touchPoint?: CctvTouchPoint;
  simulatorState: CctvSimulatorState;
  /** S1：该帧是否为演示合成数据（true 时 UI 强制打标，且不参与审计导出） */
  demo?: boolean;
  /** 存证徽章：仅在有真实可验证证据时填写 */
  auditBadgeText?: string;
  riskSeverity?: 'low' | 'medium' | 'high';
  isAssistedByMerchant?: boolean;
  actorIp?: string;
  batchId?: 'main' | 'addon' | 'history';
  batchLabel?: string;
}

export interface OrderBatchOption {
  id: 'main' | 'addon' | 'history';
  orderNo: string;
  label: string;
  amount: number;
  timeStr: string;
  statusText: string;
}

export interface CctvDiagnosticReport {
  hesitationIndex: number;       // 0 - 100%
  hesitationLabel: '顺畅' | '轻微犹豫' | '中度纠结' | '高阻力';
  hesitationLevelColor: 'emerald' | 'amber' | 'rose';
  decisionSpeed: '极速成单' | '稳步加购' | '反复考量' | '临门一脚阻退';
  keyInsights: string[];
  checkoutDropoffRisk: number;   // 0 - 100%
  variantSwitchCount: number;
  longestDwellDishName?: string;
  longestDwellSeconds?: number;
  totalSessionDurationStr: string;
  totalOrderAmount: number;
  itemCount: number;
  /** S1：是否演示推演值（true 时 UI 强制打标，不可用于经营决策） */
  demo?: boolean;
}

/**
 * 格式化时分秒毫秒
 */
export function formatPreciseTime(ts: number): string {
  const d = new Date(ts);
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${h}:${m}:${s}.${ms}`;
}

/**
 * 格式化相对秒数 mm:ss
 */
export function formatRelativeTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * 格式化时长 hh:mm:ss（P3：统一时间格式化出口）
 * modal 此前自实现了一份等价逻辑，收敛到此处避免多处漂移。
 */
export function formatDuration(seconds: number): string {
  const sec = Math.max(0, Math.floor(seconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * 从真实桌台与会话数据生成高精度的回放帧队列
 */
export function generatePlaybackFramesForTable(
  table: TableItem,
  session?: TableSession | null,
  orders?: Order[],
  orderBatch: 'main' | 'addon' | 'history' = 'main'
): { frames: CctvPlaybackFrame[]; diagnostic: CctvDiagnosticReport } {
  const tableCode = table.code || 'A2';
  const orderNo = orderBatch === 'addon'
    ? `${table.orderNo || CCTV_DEMO_ORDER_NO}-加1`
    : orderBatch === 'history'
    ? CCTV_DEMO_ORDER_NO_HISTORY
    : table.orderNo || CCTV_DEMO_ORDER_NO;
  const serverName = table.serverName || CCTV_DEMO_SERVER_NAME;
  const totalAmount = orderBatch === 'addon' ? CCTV_DEMO_AMOUNTS.addon : orderBatch === 'history' ? CCTV_DEMO_AMOUNTS.history : table.totalAmount || CCTV_DEMO_AMOUNTS.main;

  // 提取或配置单品
  const defaultDishes = CCTV_DEMO_DEFAULT_DISHES;

  const sourceDishes = (table.orderItems && table.orderItems.length > 0)
    ? table.orderItems.map((item) => ({
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        options: item.options || '标准规格',
        spiciness: item.options?.includes('辣') ? '微辣' : '原味',
        portion: '标准份',
        sauce: '原汁',
        image: item.imageUrl || '/src/assets/images/lowkey_steak_1788031642790.webp'
      }))
    : defaultDishes;

  // 基准时间戳：设定在 12:36:00
  const baseDate = new Date();
  baseDate.setHours(CCTV_DEMO_BASE_HOUR, CCTV_DEMO_BASE_MINUTE, 0, CCTV_DEMO_BASE_MS);
  const baseTime = baseDate.getTime();

  // 定义多步微动作（总计 16-20 个高精事件帧，涵盖扫码开台至后厨出餐全链路）

  const rawDefs = buildCctvDemoRawFrames({ tableCode, orderNo, totalAmount, sourceDishes });

  // 转化为全量 CctvPlaybackFrame
  const totalFrames = rawDefs.length;
  let prevTimestamp = baseTime;

  const frames: CctvPlaybackFrame[] = rawDefs.map((raw, idx) => {
    const frameTs = baseTime + Math.round(raw.offsetSeconds * 1000);
    const deltaMs = Math.max(0, frameTs - prevTimestamp);
    prevTimestamp = frameTs;

    // 组装购物车 items
    let cartItems: CctvSimulatorCartItem[] = [];
    if (raw.cartCount >= 1) {
      cartItems.push({
        id: 'c-1',
        name: sourceDishes[0].name,
        price: sourceDishes[0].price,
        quantity: 1,
        options: sourceDishes[0].options
      });
    }
    if (raw.cartCount >= 3) {
      cartItems.push({
        id: 'c-2',
        name: sourceDishes[1].name,
        price: sourceDishes[1].price,
        quantity: 2,
        options: sourceDishes[1].options
      });
    }
    if (raw.cartCount >= 4) {
      cartItems.push({
        id: 'c-3',
        name: sourceDishes[2].name,
        price: sourceDishes[2].price,
        quantity: 1,
        options: sourceDishes[2].options
      });
    }

    // 组装选中的菜品
    let selectedDish: CctvSimulatorDish | undefined;
    if (raw.selectedDishIndex !== undefined && sourceDishes[raw.selectedDishIndex]) {
      const d = sourceDishes[raw.selectedDishIndex];
      selectedDish = {
        name: d.name,
        price: d.price,
        optionsText: d.options,
        spiciness: d.spiciness,
        portion: d.portion,
        sauce: d.sauce,
        image: d.image
      };
    }

    const servedDishNames = sourceDishes.slice(0, raw.servedCount).map((d) => d.name);

    return {
      id: `frame-${idx + 1}-${frameTs}`,
      frameIndex: idx,
      totalFrames,
      timestamp: frameTs,
      timeStr: formatPreciseTime(frameTs),
      relativeSeconds: raw.offsetSeconds,
      relativeFormatted: formatRelativeTime(raw.offsetSeconds),
      deltaMs,
      deltaFormatted: idx === 0 ? '+0.0s' : `+${(deltaMs / 1000).toFixed(1)}s`,
      phase: raw.phase,
      phaseLabel: raw.phaseLabel,
      phaseColor: raw.phaseColor,
      actionName: raw.actionName,
      actionSummary: raw.actionSummary,
      operator: raw.operator,
      operatorRole: raw.operatorRole,
      details: raw.details,
      isHesitation: raw.isHesitation,
      hesitationSeconds: raw.hesitationSeconds,
      hesitationReason: raw.hesitationReason,
      isKeyframe: raw.isKeyframe,
      keyframeLabel: raw.keyframeLabel,
      touchPoint: raw.touchPoint,
      demo: true, // 剧本帧一律标记为演示数据（S2 接入真实事件后将置 false）
      auditBadgeText: raw.auditBadgeText,
      riskSeverity: raw.riskSeverity,
      isAssistedByMerchant: raw.isAssistedByMerchant || false,
      actorIp: raw.actorIp, // S1：不再凭空编造操作者 IP，缺省由 UI 显示「未记录」
      batchId: orderBatch,
      batchLabel: orderBatch === 'addon' ? '加单批次 (#7078-加1)' : orderBatch === 'history' ? '历史翻台 (#7062)' : '首轮主单 (#7078)',
      simulatorState: {
        screen: raw.screen,
        categoryActive: raw.categoryActive,
        selectedDish,
        cartItems,
        cartCount: raw.cartCount,
        cartTotal: raw.cartTotal,
        orderNo,
        tableCode,
        diningMode: 'dine_in',
        paymentStatus: raw.paymentStatus,
        kitchenProgress: raw.kitchenProgress,
        servedDishNames
      }
    };
  });

  // 生成智能风控与跑单归因诊断报告
  // S1：以下指标全部为演示推演值（无真实行为计算），统一标记 demo，UI 强制打标
  const diagnostic: CctvDiagnosticReport = {
    demo: true,
    hesitationIndex: 18,
    hesitationLabel: '顺畅',
    hesitationLevelColor: 'emerald',
    decisionSpeed: '极速成单',
    keyInsights: [
      '无临门一脚跳出阻退，结算台停留仅 6.3s 直通支付',
      '菜品加购决策速度较高，平均单品思考时间 14.2s（演示推演值）',
      '意式手工玉棋选配时切换辣度/酱汁 2 次，略微犹豫 8.1s 后锁定下单',
      '同桌食客 3 人全部在线心跳健康，协同加购与点餐零冲突'
    ],
    checkoutDropoffRisk: 4,
    variantSwitchCount: 2,
    longestDwellDishName: '黑松露墨汁手工玉棋',
    longestDwellSeconds: 8.1,
    totalSessionDurationStr: '00:03:35',
    totalOrderAmount: totalAmount,
    itemCount: 4
  };

  return { frames, diagnostic };
}
