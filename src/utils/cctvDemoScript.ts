/**
 * CCTV 演示剧本 (CCTV Demo Script) — 2026-10-01 抽取自 tablePlaybackEngine
 * ---------------------------------------------------------------------------
 * 本文件承载监控台的**演示/培训用合成数据**：默认菜品、订单兜底常量、19 帧时序剧本。
 * 为什么外置：
 *   · 与「真实数据回放」解耦——将来把 session/orders/reactiveSyncBus 事件接进引擎时，
 *     只需替换 buildCctvDemoRawFrames 的实现，引擎与 UI 均无需改动；
 *   · 让"这是演示数据"在代码层面显式可见（CCTV_DEMO_MODE 供 UI 打标）。
 * 注意：数值与文案与抽取前逐字一致（纯搬运，无行为变化）。
 */
import type { CctvPhase, CctvTouchPoint, CctvSimulatorState } from './tablePlaybackEngine';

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
export const CCTV_DEMO_DEFAULT_DISHES: CctvDemoDish[] =   [
    {
      name: '果木烟熏黑豚炙烤五花',
      price: 55.0,
      quantity: 1,
      options: '孜然椒盐味, 焦香金黄',
      spiciness: '微辣',
      portion: '标准份',
      sauce: '招牌干碟',
      image: '/src/assets/images/lowkey_skewers_1788031604251.webp'
    },
    {
      name: '黑松露墨汁手工玉棋',
      price: 88.0,
      quantity: 2,
      options: '浓郁黑松露酱, 现磨巴马干酪',
      spiciness: '不辣',
      portion: '浓香主食份',
      sauce: '黑松露奶油',
      image: '/src/assets/images/lowkey_gnocchi_1788031630806.webp'
    },
    {
      name: '火山岩黑熔岩蛋糕',
      price: 36.0,
      quantity: 1,
      options: '流心爆浆, 搭配香草冰淇淋',
      spiciness: '微甜',
      portion: '现烤单客',
      sauce: '浓香巧克力',
      image: '/src/assets/images/lowkey_dessert_1788031701857.webp'
    }
  ];;

  export interface CctvRawFrameDef {
    offsetSeconds: number;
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
    screen: CctvSimulatorState['screen'];
    categoryActive: string;
    selectedDishIndex?: number;
    cartCount: number;
    cartTotal: number;
    paymentStatus: CctvSimulatorState['paymentStatus'];
    kitchenProgress: number;
    servedCount: number;
    auditBadgeText?: string;
    riskSeverity?: 'low' | 'medium' | 'high';
    isAssistedByMerchant?: boolean;
    actorIp?: string;
  }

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
  return   [
    {
      offsetSeconds: 0.0,
      phase: 'discovery',
      phaseLabel: '探索导购段',
      phaseColor: 'blue',
      actionName: '扫码进店识别',
      actionSummary: '微信扫码开台成功，解析桌号A2',
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: `定位识别：静安大悦城流动餐车站位，台位：${tableCode}号桌 (4人位)`,
      isHesitation: false,
      isKeyframe: true,
      keyframeLabel: '扫码进店',
      touchPoint: { x: 50, y: 78, active: true, label: '点击进入菜单' },
      screen: 'landing',
      categoryActive: '炭火炙烤',
      cartCount: 0,
      cartTotal: 0,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0,
    },
    {
      offsetSeconds: 5.4,
      phase: 'discovery',
      phaseLabel: '探索导购段',
      phaseColor: 'blue',
      actionName: '进入餐车点餐页',
      actionSummary: '进入菜单并加载实时沽清状态',
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: '全量 28 道单品就绪，炭火炙烤档与现煮档全开',
      isHesitation: false,
      isKeyframe: false,
      touchPoint: { x: 42, y: 22, active: false },
      screen: 'browsing',
      categoryActive: '炭火炙烤',
      cartCount: 0,
      cartTotal: 0,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0,
    },
    {
      offsetSeconds: 15.2,
      phase: 'discovery',
      phaseLabel: '探索导购段',
      phaseColor: 'blue',
      actionName: '浏览分类与榜单',
      actionSummary: '浏览炭烤档与招牌推荐 (停留10s)',
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: '滑动查看果木黑豚五花、黑松露玉棋、和牛小汉堡',
      isHesitation: false,
      isKeyframe: false,
      touchPoint: { x: 48, y: 38, active: true, label: '上下滑动浏览' },
      screen: 'browsing',
      categoryActive: '炭火炙烤',
      cartCount: 0,
      cartTotal: 0,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0
    },
    {
      offsetSeconds: 22.8,
      phase: 'selection',
      phaseLabel: '选配定制段',
      phaseColor: 'purple',
      actionName: '查看菜品详情',
      actionSummary: `展开【${sourceDishes[0].name}】定制面板`,
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: `查看工艺、原料溯源与辣度分量选项 (¥${sourceDishes[0].price.toFixed(2)})`,
      isHesitation: false,
      isKeyframe: false,
      touchPoint: { x: 75, y: 35, active: true, label: '点击展开选配' },
      screen: 'dish_modal',
      categoryActive: '炭火炙烤',
      selectedDishIndex: 0,
      cartCount: 0,
      cartTotal: 0,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0
    },
    {
      offsetSeconds: 27.5,
      phase: 'selection',
      phaseLabel: '选配定制段',
      phaseColor: 'purple',
      actionName: '选配首项加购',
      actionSummary: `选定标准微辣 + 招牌干碟，加购入袋`,
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: `加入【${sourceDishes[0].name}】x1，小计 ¥${sourceDishes[0].price.toFixed(2)}`,
      isHesitation: false,
      isKeyframe: true,
      keyframeLabel: '首道加购',
      touchPoint: { x: 78, y: 92, active: true, label: '加入购物车' },
      screen: 'browsing',
      categoryActive: '炭火炙烤',
      cartCount: 1,
      cartTotal: sourceDishes[0].price,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0,
      auditBadgeText: '演示 · 飞入购物车动效'
    },
    {
      offsetSeconds: 34.1,
      phase: 'discovery',
      phaseLabel: '探索导购段',
      phaseColor: 'blue',
      actionName: '切换分类标签',
      actionSummary: '横向切换至【意式现煮】分类',
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: '查看黑松露手工玉棋、宽面与浓汤',
      isHesitation: false,
      isKeyframe: false,
      touchPoint: { x: 38, y: 14, active: true, label: '切换意式现煮' },
      screen: 'browsing',
      categoryActive: '意式现煮',
      cartCount: 1,
      cartTotal: sourceDishes[0].price,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0
    },
    {
      offsetSeconds: 40.8,
      phase: 'selection',
      phaseLabel: '选配定制段',
      phaseColor: 'purple',
      actionName: '展开黑松露玉棋',
      actionSummary: `点击【${sourceDishes[1].name}】`,
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: '进入规格选择：黑松露奶油酱、浓香主食份 (¥88.00/份)',
      isHesitation: false,
      isKeyframe: false,
      touchPoint: { x: 62, y: 46, active: true, label: '选择玉棋' },
      screen: 'dish_modal',
      categoryActive: '意式现煮',
      selectedDishIndex: 1,
      cartCount: 1,
      cartTotal: sourceDishes[0].price,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0
    },
    {
      offsetSeconds: 48.9,
      phase: 'anomaly',
      phaseLabel: '选配定制段',
      phaseColor: 'amber',
      actionName: '规格切换纠结',
      actionSummary: '切换辣度/酱汁2次，犹豫耗时8s',
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: '原味/黑松露加浓切换2次，最终锁定原味浓郁黑松露酱',
      isHesitation: true,
      hesitationSeconds: 8.1,
      hesitationReason: '规格切换2次，停留8.1s',
      isKeyframe: false,
      touchPoint: { x: 45, y: 64, active: true, label: '切换规格' },
      screen: 'dish_modal',
      categoryActive: '意式现煮',
      selectedDishIndex: 1,
      cartCount: 1,
      cartTotal: sourceDishes[0].price,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0,
      riskSeverity: 'low'
    },
    {
      offsetSeconds: 50.8,
      phase: 'selection',
      phaseLabel: '选配定制段',
      phaseColor: 'emerald',
      actionName: '店员远程协助代客选配',
      actionSummary: '店长远程协助定制微辣并加购主食',
      operator: '餐车店长 (No.01) [远程协助]',
      operatorRole: 'server',
      details: '食客授权同意协议后，店长通过 CCTV 镜像代客选定微辣规格并飞入购物车',
      isHesitation: false,
      isKeyframe: true,
      keyframeLabel: '店员远程协助',
      touchPoint: { x: 78, y: 88, active: true, label: '店员代客加购' },
      screen: 'dish_modal',
      categoryActive: '意式现煮',
      selectedDishIndex: 1,
      cartCount: 2,
      cartTotal: sourceDishes[0].price + sourceDishes[1].price,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0,
      isAssistedByMerchant: true,
      actorIp: '116.228.***.42'
    },
    {
      offsetSeconds: 52.3,
      phase: 'selection',
      phaseLabel: '选配定制段',
      phaseColor: 'purple',
      actionName: '加购主食2份',
      actionSummary: `确认加购【${sourceDishes[1].name}】x2`,
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: `同桌2人共享，数量加至2，单项 ¥176.00`,
      isHesitation: false,
      isKeyframe: false,
      touchPoint: { x: 80, y: 92, active: true, label: '确认加购x2' },
      screen: 'browsing',
      categoryActive: '意式现煮',
      cartCount: 3,
      cartTotal: sourceDishes[0].price + sourceDishes[1].price * 2,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0
    },
    {
      offsetSeconds: 58.7,
      phase: 'selection',
      phaseLabel: '选配定制段',
      phaseColor: 'purple',
      actionName: '加购甜品熔岩蛋糕',
      actionSummary: `选购【${sourceDishes[2].name}】x1`,
      operator: '同桌食客 (李女士)',
      operatorRole: 'member',
      details: '同桌授权成员点选西点甜品，流心爆浆现烤 (¥36.00)',
      isHesitation: false,
      isKeyframe: false,
      touchPoint: { x: 84, y: 55, active: true, label: '快捷加购+1' },
      screen: 'browsing',
      categoryActive: '西点烘焙',
      cartCount: 4,
      cartTotal: totalAmount,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0,
      auditBadgeText: '演示 · 同桌成员协同提交'
    },
    {
      offsetSeconds: 65.4,
      phase: 'cart',
      phaseLabel: '购物车筹备段',
      phaseColor: 'amber',
      actionName: '展开购物车核对',
      actionSummary: '打开购物车抽屉，核对4件菜品与价格',
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: `共计 3 类 4 件，总额 ¥${totalAmount.toFixed(2)}，无起送门槛限制`,
      isHesitation: false,
      isKeyframe: true,
      keyframeLabel: '展开购物车',
      touchPoint: { x: 50, y: 95, active: true, label: '展开购物车' },
      screen: 'cart_drawer',
      categoryActive: '西点烘焙',
      cartCount: 4,
      cartTotal: totalAmount,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0
    },
    {
      offsetSeconds: 70.2,
      phase: 'checkout',
      phaseLabel: '收银决策段',
      phaseColor: 'orange',
      actionName: '进入结算收银台',
      actionSummary: `点击【去结算】，核对台位 ${tableCode}`,
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: `确认堂食免餐具费、无打包费，预收应付金额 ¥${totalAmount.toFixed(2)}`,
      isHesitation: false,
      isKeyframe: true,
      keyframeLabel: '结算成单',
      touchPoint: { x: 82, y: 95, active: true, label: '点击去结算' },
      screen: 'checkout',
      categoryActive: '西点烘焙',
      cartCount: 4,
      cartTotal: totalAmount,
      paymentStatus: 'unpaid',
      kitchenProgress: 0,
      servedCount: 0
    },
    {
      offsetSeconds: 76.5,
      phase: 'fulfillment',
      phaseLabel: '支付履约段',
      phaseColor: 'emerald',
      actionName: '微信支付提交',
      actionSummary: `调用微信支付拉起预授权，支付 ¥${totalAmount.toFixed(2)}`,
      operator: '桌主 (张先生)',
      operatorRole: 'owner',
      details: `交易订单号：${orderNo}，支付凭证：#PAY-WX-7078-OK`,
      isHesitation: false,
      isKeyframe: true,
      keyframeLabel: '支付成单',
      touchPoint: { x: 50, y: 88, active: true, label: '确认微信支付' },
      screen: 'payment_success',
      categoryActive: '西点烘焙',
      cartCount: 4,
      cartTotal: totalAmount,
      paymentStatus: 'paid',
      kitchenProgress: 15,
      servedCount: 0,
      auditBadgeText: '演示 · 微信分账已冻结'
    },
    {
      offsetSeconds: 95.0,
      phase: 'kitchen',
      phaseLabel: '后厨出餐段',
      phaseColor: 'cyan',
      actionName: '后厨分档接单',
      actionSummary: `KDS 智能接单，分发至炭火炙烤与现煮档`,
      operator: '主理人阿豪',
      operatorRole: 'chef',
      details: `炭火档接到五花肉，现煮档接到黑松露玉棋，烘焙档接到熔岩蛋糕`,
      isHesitation: false,
      isKeyframe: true,
      keyframeLabel: '后厨接单',
      touchPoint: { x: 50, y: 50, active: false },
      screen: 'kitchen_cooking',
      categoryActive: '西点烘焙',
      cartCount: 4,
      cartTotal: totalAmount,
      paymentStatus: 'paid',
      kitchenProgress: 35,
      servedCount: 0,
      auditBadgeText: '演示 · KDS Ticket #7078'
    },
    {
      offsetSeconds: 130.4,
      phase: 'kitchen',
      phaseLabel: '后厨出餐段',
      phaseColor: 'cyan',
      actionName: '核心单品炙烤',
      actionSummary: '果木五花肉入炭火慢烘，玉棋沸水下锅',
      operator: '炭烤专岗 (厨师)',
      operatorRole: 'chef',
      details: '温度监测：果木炭火中心 380℃，烹饪进度 65%',
      isHesitation: false,
      isKeyframe: false,
      touchPoint: { x: 50, y: 50, active: false },
      screen: 'kitchen_cooking',
      categoryActive: '西点烘焙',
      cartCount: 4,
      cartTotal: totalAmount,
      paymentStatus: 'paid',
      kitchenProgress: 65,
      servedCount: 0
    },
    {
      offsetSeconds: 172.8,
      phase: 'kitchen',
      phaseLabel: '后厨出餐段',
      phaseColor: 'cyan',
      actionName: '陆续出餐上桌',
      actionSummary: `首道【${sourceDishes[0].name}】出餐传菜`,
      operator: '传菜员 (小林)',
      operatorRole: 'server',
      details: `传菜员核对台位 ${tableCode}，送达五花肉与配酱`,
      isHesitation: false,
      isKeyframe: true,
      keyframeLabel: '传菜上桌',
      touchPoint: { x: 50, y: 65, active: false },
      screen: 'serving_progress',
      categoryActive: '西点烘焙',
      cartCount: 4,
      cartTotal: totalAmount,
      paymentStatus: 'paid',
      kitchenProgress: 80,
      servedCount: 1,
      auditBadgeText: '演示 · 已核验上桌 1/3'
    },
    {
      offsetSeconds: 215.0,
      phase: 'kitchen',
      phaseLabel: '后厨出餐段',
      phaseColor: 'cyan',
      actionName: '全部齐菜享用',
      actionSummary: `黑松露玉棋与熔岩蛋糕上齐，就餐中`,
      operator: '主理人阿豪',
      operatorRole: 'chef',
      details: '台位状态：炙烤烹饪中 -> 全餐品齐备享用',
      isHesitation: false,
      isKeyframe: true,
      keyframeLabel: '全部齐菜',
      touchPoint: { x: 50, y: 50, active: false },
      screen: 'serving_progress',
      categoryActive: '西点烘焙',
      cartCount: 4,
      cartTotal: totalAmount,
      paymentStatus: 'paid',
      kitchenProgress: 100,
      servedCount: 3,
      auditBadgeText: '演示 · 全部上齐 · 无客诉'
    }
  ];;
}
