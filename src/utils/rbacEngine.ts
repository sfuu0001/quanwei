/**
 * Urban Radar 流动餐车 GPS 极速专送平台 - RBAC 精细化权限与多级安全访问控制引擎
 * 
 * 权限分级体系架构:
 * - L0: 顾客端 (Customer) - 浏览选品、加购、雷达追踪、领券
 * - L1: 骑手端 (Rider) - 抢单派送、状态汇报、车载轨迹、收益结算、客商联络室
 * - L2: 商家餐车端 (Merchant RBAC)
 *       ├─ manager (店长/运营总管): 全域管辖、改价、退款、查看利润、考勤与员工RBAC分配、应急容灾
 *       ├─ cashier (前台领班/收银): 堂食桌台开台/结账、POS下单、打印小票、排队叫号、打卡
 *       ├─ grill_chef (炭烤档口主厨): KDS烤炉看板划单、工艺SOP、出肉率与初加工登记、原料报损
 *       ├─ barista (特调水吧师): KDS水吧看板划单、咖啡茶饮制作、工艺SOP、原料报损
 *       └─ staff (驻店学徒/传菜): 基础备菜出餐查看
 * - L3: 特许加盟联邦 (Franchise Federation)
 *       ├─ hq_admin (总部超管): 全国爆品强锁定、分账提成费率、保证金扣罚、全网透视
 *       ├─ hq_finance (总部财务): 周期结算单划付、分账审计
 *       └─ franchisee_owner (加盟商主账号): 辖下多车调配、供应链订货、对账单确认
 * - L4: 平台监管端 (Platform Super Control) - 跨店抽佣设置、全网网格监控、争议仲裁
 * - L5: 开发者与底层运维 (Developer & DBA) - 灾备重置、环境模拟、硬件黑名单解除
 */

import { StaffRole } from '../types';
import { MerchantSession } from './staffAndRiderAuthEngine';
import { safeGetStorage, safeSetStorage } from './safeStorage';

// ==================== 1. 标准权限编码定义 ====================
export type PermissionCode =
  // 订单与交易
  | 'order:view'                  // 查看订单列表
  | 'order:operate'               // 接单、备餐、完成出餐
  | 'order:cancel'                // 主动取消订单
  | 'order:refund'                // 发起与审批整单退款 (敏感)
  | 'order:delivery_operate'      // 骑手专送操作
  | 'order:view_assigned'         // 查看指派给本人的订单

  // 堂食与收银
  | 'pos:order'                   // POS 开单与改单
  | 'pos:checkout'                // 收银结账扣款
  | 'pos:discount'                // 赋予临时减免或赠饮折扣 (敏感)
  | 'table:manage'                // 堂食桌台开台/拼桌/清台
  | 'queue:call'                  // 等位叫号与号单作废
  | 'receipt:print'               // 补打/重打消费小票

  // KDS 厨房显示系统
  | 'kds:grill_view'              // 炭烤档口看板
  | 'kds:barista_view'            // 水吧冷萃看板
  | 'kds:finish_dish'             // 划单完成出品

  // 菜品、供应链与成本
  | 'menu:view'                   // 查看菜单列表
  | 'menu:status_toggle'          // 临时沽清/上架菜品
  | 'menu:price_edit'             // 修改菜品销售价与外卖价 (敏感)
  | 'sop:view'                    // 查看标准配方与工艺工序
  | 'supply:order'                // 供应链采购/订货申请
  | 'loss:record'                 // 损耗与初加工出肉率登记
  | 'inventory:close'             // 每日打烊盘点确认

  // 财务核算与敏感报表
  | 'finance:view_basic'          // 查看基础营收流水
  | 'finance:view_profit'         // 查看纯利润、物料成本与毛利率 (极度敏感)
  | 'finance:export'              // 导出财务与销售 CSV 报表 (敏感)
  | 'finance:data_correct'        // 收款台账/流水数据删除与更正 (敏感)
  | 'marketing:data_correct'      // 优惠券与营销统计数据删改/废弃 (敏感)
  | 'finance:settle'              // 结算打款确认（对公划付）

  // 门店经营风控（2026-11-22 拆码：原来由 finance:view_basic 兼管，导致收银越权进 manager 敏感页）
  | 'finance:view_risk'           // 挂账风控：授信额度、账期与应收余额 (敏感)
  | 'channel:manage'              // 收款渠道与费率配置 (敏感)
  | 'shift:settle'                // 交班对账与现金封账 (敏感)

  // 团队与组织权限
  | 'staff:view_roster'           // 查看员工花名册
  | 'staff:clockin'               // 个人考勤上下班打卡
  | 'staff:manage_members'        // 增删员工档案、薪资与提成设定 (敏感)
  | 'staff:edit_rbac'             // 调整岗位权限矩阵 (敏感)

  // 应急容灾与底盘控制
  | 'contingency:view'            // 查看数据修改记录
  | 'contingency:rollback'        // 执行版本指针回滚 (敏感)
  | 'contingency:wipe_db'         // 生产数据库重置/模拟清空 (极度危险)

  // 特许加盟总部
  | 'franchise:view'              // 查看特许经营联邦
  | 'franchise:hq_policy_lock'    // 锁定总部爆品配方与价格 (总部权限)
  | 'franchise:settle_payout'     // 划拨加盟商分账 (总部权限)
  | 'franchise:audit_store'       // 执行督导巡检并扣罚保证金 (总部权限)
  | 'franchise:order_supply'      // 加盟商订购物料

  // 平台监管
  | 'platform:access'             // 进入平台监管总控
  | 'platform:commission_edit'    // 调整商家抽佣比例 (平台敏感)
  | 'platform:arbitration'        // 裁决客商争议 (平台敏感)
  | 'platform:truck_matrix'       // 调度全域餐车网格

  // 门店配置与外设（2026-11-22 权限归位：从 POS / 收银类权限中拆分独立）
  | 'gps:config'                  // 餐车停靠坐标与配送半径广播配置
  | 'device:pair'                 // 智能扫码枪等外设配对与指令下发
  | 'member:view';                // 查看会员统一档案与消费画像

// ==================== 2. 角色默认基线权限映射 ====================
export const ROLE_DEFAULT_PERMISSIONS: Record<StaffRole, PermissionCode[]> = {
  manager: [
    // 店长拥有一切餐车经营与审批权限
    'order:view', 'order:operate', 'order:cancel', 'order:refund',
    'pos:order', 'pos:checkout', 'pos:discount', 'table:manage', 'queue:call', 'receipt:print',
    'kds:grill_view', 'kds:barista_view', 'kds:finish_dish',
    'menu:view', 'menu:status_toggle', 'menu:price_edit', 'sop:view', 'supply:order', 'loss:record', 'inventory:close',
    'finance:view_basic', 'finance:view_profit', 'finance:export', 'finance:settle',
    'finance:view_risk', 'channel:manage', 'shift:settle',
    'finance:data_correct', 'marketing:data_correct',
    'staff:view_roster', 'staff:clockin', 'staff:manage_members', 'staff:edit_rbac',
    'contingency:view', 'contingency:rollback', 'contingency:wipe_db',
    'franchise:view', 'franchise:order_supply', 'gps:config', 'device:pair', 'member:view'
  ],
  cashier: [
    'order:view', 'order:operate',
    'pos:order', 'pos:checkout', 'table:manage', 'queue:call', 'receipt:print',
    'menu:view', 'menu:status_toggle',
    'finance:view_basic',
    'staff:view_roster', 'staff:clockin',
    'inventory:close',
    'franchise:view', 'gps:config', 'device:pair', 'supply:order', 'shift:settle'
  ],
  grill_chef: [
    'order:view',
    'kds:grill_view', 'kds:finish_dish',
    'sop:view', 'loss:record', 'inventory:close',
    'staff:clockin'
  ],
  barista: [
    'order:view',
    'kds:barista_view', 'kds:finish_dish',
    'sop:view', 'loss:record', 'inventory:close',
    'staff:clockin'
  ],
  hq_admin: [
    // 总部超管：加盟联邦全量管控 + 全网财务透视 + 平台监管入口
    'franchise:view', 'franchise:hq_policy_lock', 'franchise:settle_payout', 'franchise:audit_store', 'franchise:order_supply',
    'finance:view_basic', 'finance:view_profit', 'finance:view_risk', 'channel:manage',
    'platform:access'
  ],
  hq_finance: [
    // 总部财务：分账划付、财务导出与结算确认、应收挂账审计
    'franchise:view', 'franchise:settle_payout',
    'finance:view_basic', 'finance:view_profit', 'finance:export', 'finance:settle', 'finance:view_risk'
  ],
  franchisee_owner: [
    // 加盟商主账号：查看辖下门店经营与订货，不含改价与人事权限
    'franchise:view', 'franchise:order_supply',
    'finance:view_basic', 'finance:view_profit',
    'menu:view', 'order:view', 'staff:view_roster'
  ],
  rider: [
    'order:view_assigned',
    'order:delivery_operate',
    'staff:clockin'
  ]
};

// 角色友好中文名与职责等级
export const ROLE_LEVEL_META: Record<StaffRole, { name: string; tier: string; badgeColor: string; description: string }> = {
  manager: {
    name: '店长 / 运营总管',
    tier: 'Tier 1 · 核心支配者',
    badgeColor: 'bg-amber-100 text-amber-900 border-amber-300',
    description: '掌控餐车全生命周期：定价调幅、全额退款、财务损益净利、人员权限调度及系统应急容灾。'
  },
  cashier: {
    name: '前台领班 / 收银员',
    tier: 'Tier 2 · 营业窗口',
    badgeColor: 'bg-blue-50 text-blue-800 border-blue-200',
    description: '负责堂食接待、桌台矩阵维护、POS开单结账、小票打印及等位叫号流转。'
  },
  grill_chef: {
    name: '炭烤档口主厨',
    tier: 'Tier 3 · 生产出品',
    badgeColor: 'bg-orange-50 text-orange-900 border-orange-200',
    description: '专注于KDS出餐看板划单、炭火炉温控制、标准工艺配方执行与初加工出肉率登记。'
  },
  barista: {
    name: '特调水吧师',
    tier: 'Tier 3 · 饮品出品',
    badgeColor: 'bg-cyan-50 text-cyan-900 border-cyan-200',
    description: '负责冷萃咖啡、特调气泡水制作划单，管理水吧工器具与原料损耗。'
  },
  hq_admin: {
    name: '总部超级管理员',
    tier: 'Tier 5 · 总部联邦',
    badgeColor: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    description: '掌控特许加盟联邦：全国爆品配方与价格强锁定、分账提成费率、督导巡检扣罚及全网经营透视。'
  },
  hq_finance: {
    name: '总部财务专员',
    tier: 'Tier 5 · 总部财务',
    badgeColor: 'bg-violet-50 text-violet-900 border-violet-300',
    description: '负责周期结算单划付、加盟商分账打款确认、财务损益审计与报表导出，不参与门店运营调度。'
  },
  franchisee_owner: {
    name: '加盟商主账号',
    tier: 'Tier 6 · 加盟经营',
    badgeColor: 'bg-teal-50 text-teal-900 border-teal-300',
    description: '查看辖下多车经营流水与利润、提交供应链订货单、核对总部对账单；不含改价、退款与人事权限。'
  },
  rider: {
    name: '流动专送骑士',
    tier: 'Tier 4 · 物流履约',
    badgeColor: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    description: '负责雷达指派订单配送、在途轨迹上报、驻点保温箱监控与客商联络。'
  }
};

// ==================== 2.1 岗位权限矩阵覆盖（店长在「员工与权限」中可编辑） ====================
/**
 * 岗位权限覆盖值的持久化键。
 * 写入方：MerchantStaffHub 的权限矩阵编辑区；读取方：checkStaffPermission / 审计面板。
 * 两侧必须共用本常量，禁止在别处硬编码字符串。
 */
export const ROLE_PERMISSION_OVERRIDES_KEY = 'obsidian_role_permission_overrides_v1';

/**
 * 覆盖结构：只有显式出现的权限码才生效，未出现的回退 ROLE_DEFAULT_PERMISSIONS。
 * 例：{ cashier: { 'order:refund': true, 'pos:checkout': false } }
 */
export type RolePermissionOverrides = Partial<Record<StaffRole, Partial<Record<PermissionCode, boolean>>>>;

/**
 * 读取岗位权限覆盖值。任何脏数据（null / 数组 / 字符串 / 手改 JSON）一律回落空对象，
 * 保证覆盖失效时行为与「无覆盖」完全一致。
 */
export function readRolePermissionOverrides(): RolePermissionOverrides {
  const raw = safeGetStorage<unknown>(ROLE_PERMISSION_OVERRIDES_KEY, {});
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return raw as RolePermissionOverrides;
}

// ==================== 3. 商家工作台 Tab 权限需求矩阵 ====================
export interface TabPermissionRequirement {
  tabId: string;
  tabLabel: string;
  requiredPermission: PermissionCode;
  minimumRole: StaffRole;
  category: string;
  isSensitive: boolean;
  helpTip: string;
}

export const MERCHANT_TAB_PERMISSIONS: Record<string, TabPermissionRequirement> = {
  // 实时经营
  orders: {
    tabId: 'orders',
    tabLabel: '极速出餐流水看板',
    requiredPermission: 'order:view',
    minimumRole: 'barista',
    category: '实时经营',
    isSensitive: false,
    helpTip: '所有在岗员工均可查看实时出餐订单流水。'
  },
  pos: {
    tabId: 'pos',
    tabLabel: '前台开台点单与扫码结账',
    requiredPermission: 'pos:checkout',
    minimumRole: 'cashier',
    category: '实时经营',
    isSensitive: false,
    helpTip: '前台领班与收银员具备操作开台、点单与扫码收银权限。'
  },
  kds: {
    tabId: 'kds',
    tabLabel: 'KDS 后厨出品大屏',
    requiredPermission: 'kds:finish_dish',
    minimumRole: 'barista',
    category: '实时经营',
    isSensitive: false,
    helpTip: '厨师与水吧师可进行出品状态划单推进。'
  },
  queue: {
    tabId: 'queue',
    tabLabel: '等位叫号呼叫中心',
    requiredPermission: 'queue:call',
    minimumRole: 'cashier',
    category: '实时经营',
    isSensitive: false,
    helpTip: '前台收银负责叫号呼叫、过号处理与桌号绑定。'
  },

  // 【2026-11-22 权限收口】以下 6 个模块此前未在矩阵中声明，走 canAccessMerchantTab 的默认放行；
  // 现按最小权限原则补齐，兜底默认拒绝生效后仍可正常授权访问。
  operations_deck: {
    tabId: 'operations_deck',
    tabLabel: '运营总控',
    requiredPermission: 'finance:view_basic',
    minimumRole: 'cashier',
    category: '实时经营',
    isSensitive: false,
    helpTip: '运营漏斗与容灾入口，涉及基础营收流水，收银及以上可查看。'
  },
  precision_console: {
    tabId: 'precision_console',
    tabLabel: '供售打样',
    requiredPermission: 'menu:view',
    minimumRole: 'cashier',
    category: '实时经营',
    isSensitive: false,
    helpTip: '供售配比与打样试算，需要能读取菜单与出品结构。'
  },
  tables: {
    tabId: 'tables',
    tabLabel: '台位矩阵',
    requiredPermission: 'table:manage',
    minimumRole: 'cashier',
    category: '实时经营',
    isSensitive: false,
    helpTip: '堂食桌台开台、拼桌、转台与清台操作，前台收银与店长可操作。'
  },
  printing_v2: {
    tabId: 'printing_v2',
    tabLabel: '打印新版',
    requiredPermission: 'receipt:print',
    minimumRole: 'cashier',
    category: '实时经营',
    isSensitive: false,
    helpTip: '新版打印链路调试与补打重打，需具备小票打印权限。'
  },
  held: {
    tabId: 'held',
    tabLabel: '挂账风控',
    requiredPermission: 'finance:view_risk',
    minimumRole: 'manager',
    category: '实时经营',
    isSensitive: true,
    helpTip: '挂账（赊账）余额与逾期风险名单涉及应收款项，仅店长可查。'
  },
  contingency: {
    tabId: 'contingency',
    tabLabel: '退款审核',
    requiredPermission: 'order:refund',
    minimumRole: 'manager',
    category: '实时经营',
    isSensitive: true,
    helpTip: '审批整单退款与驳回重提，涉及资金回收，仅店长可裁决。'
  },

  // 支付财务
  finance: {
    tabId: 'finance',
    tabLabel: '财务对账与损益',
    requiredPermission: 'finance:view_profit',
    minimumRole: 'manager',
    category: '支付财务',
    isSensitive: true,
    helpTip: '涉及店铺净利润、营业额及抽佣成本，仅限店长权限查阅。'
  },
  audit: {
    tabId: 'audit',
    tabLabel: '操作审计与离线队列',
    requiredPermission: 'finance:view_basic',
    minimumRole: 'cashier',
    category: '支付财务',
    isSensitive: false,
    helpTip: '收银与店长可核对历史交易与离线重发队列。'
  },
  analytics: {
    tabId: 'analytics',
    tabLabel: '营收与客流大屏',
    requiredPermission: 'finance:view_profit',
    minimumRole: 'manager',
    category: '支付财务',
    isSensitive: true,
    helpTip: '全维度毛利走势与畅销客流模型仅向店长开放。'
  },

  // 【2026-11-22 权限收口】收款渠道与交班对账此前未声明，默认放行；现纳入财务敏感区。
  payment_channels: {
    tabId: 'payment_channels',
    tabLabel: '收款渠道',
    requiredPermission: 'channel:manage',
    minimumRole: 'manager',
    category: '支付财务',
    isSensitive: true,
    helpTip: '微信/支付宝/聚合支付渠道开关与费率绑定涉及资金通道，仅店长可改。'
  },
  shifts: {
    tabId: 'shifts',
    tabLabel: '交班对账',
    requiredPermission: 'shift:settle',
    minimumRole: 'cashier',
    category: '支付财务',
    isSensitive: true,
    helpTip: '当班现金盘点与交接班对账，收银需在结算确认权限下完成封账。'
  },

  // 菜品供应
  menu: {
    tabId: 'menu',
    tabLabel: '菜品多渠道与沽清',
    requiredPermission: 'menu:status_toggle',
    minimumRole: 'cashier',
    category: '菜品供应',
    isSensitive: false,
    helpTip: '收银与店长均可执行临时售罄与重新上架。'
  },
  // 【2026-11-19 归一批次二】原 'craft_standards' 独立页下线（纯展示，降级为菜品页「配方」弹窗）。
  // 弹窗位于 menu 页内，访问权限由 menu:status_toggle 管控；老授权的 sop:view 权限串保留（不影响其他校验点）。
  // 【2026-11-19 归一批次二】原 'processing_loss' 独立页下线，并入 loss 页初加工通道。
  // loss 条目 requiredPermission 同为 loss:record、minimumRole 同为 grill_chef，权限语义不变，故直接收敛不另建条目。
  materials: {
    tabId: 'materials',
    tabLabel: '原物料与安全库存',
    requiredPermission: 'supply:order',
    minimumRole: 'cashier',
    category: '菜品供应',
    isSensitive: false,
    helpTip: '查看辅料用量、低水位补货提醒。'
  },
  // 【2026-11-19 归一批次三】原 'sku_params' 独立页下线，并入「物料与SKU」页 SKU 子页签。
  // 子页签内部保留 checkStaffPermission('menu:price_edit') 店长级门禁（原条目 isSensitive 语义不变），
  // 合并页入口沿用 materials 的 supply:order（收银级）。
  // 【2026-11-19 归一批次三】原 'master_control' 独立页下线，并入运营总控「漏斗与容灾」子页签；
  // 该 tab 原本无 RBAC 条目（默认放行），无需迁移。
  inventory_close: {
    tabId: 'inventory_close',
    tabLabel: '每日打烊闭环盘点',
    requiredPermission: 'inventory:close',
    minimumRole: 'cashier',
    category: '菜品供应',
    isSensitive: false,
    helpTip: '每日打烊由收银与当值厨师协同实物盘点并提交确认。'
  },
  loss: {
    tabId: 'loss',
    tabLabel: '全链路损耗监控',
    requiredPermission: 'loss:record',
    minimumRole: 'grill_chef',
    category: '菜品供应',
    isSensitive: false,
    helpTip: '后厨对烤焦、变质、撒漏等实际耗损进行录入申报。'
  },

  // 营销会员
  marketing: {
    tabId: 'marketing',
    tabLabel: '优惠券发布与营销风控中枢',
    requiredPermission: 'menu:price_edit',
    minimumRole: 'manager',
    category: '营销会员',
    isSensitive: true,
    helpTip: '优惠券面额发放与风控防刷阈值涉及营业成本，必须店长授权。'
  },
  category_brands: {
    tabId: 'category_brands',
    tabLabel: '分类品牌弹窗与类目故事管理',
    requiredPermission: 'menu:price_edit',
    minimumRole: 'manager',
    category: '营销会员',
    isSensitive: false,
    helpTip: '品牌宣发与故事文案设定由店长统筹维护。'
  },
  members: {
    tabId: 'members',
    tabLabel: '会员储值卡与积分资产',
    requiredPermission: 'pos:checkout',
    minimumRole: 'cashier',
    category: '营销会员',
    isSensitive: false,
    helpTip: '收银可协助顾客进行储值充卡与积分抵现。'
  },
  user_data_mgmt: {
    tabId: 'user_data_mgmt',
    tabLabel: '用户数据中心 (统一档案)',
    requiredPermission: 'member:view',
    minimumRole: 'manager',
    category: '营销会员',
    isSensitive: true,
    helpTip: '涉及客群隐私与消费画像，仅供店长查阅。'
  },

  gps: {
    tabId: 'gps',
    tabLabel: '餐车停靠与 GPS 广播',
    requiredPermission: 'gps:config',
    minimumRole: 'cashier',
    category: '门店位置',
    isSensitive: false,
    helpTip: '广播当前餐车驻点坐标与极速配送半径。'
  },

  // 系统硬件
  // 【2026-11-19 归一批次一】原 'staff' 独立页下线（mock 数据源，与 staff_center 同域重复），
  // 权限条目迁移指向 staff_center——老员工授权数据存的是 tabId 字符串，必须迁移而非删除。
  staff_center: {
    tabId: 'staff_center',
    tabLabel: '员工与权限（含花名册/岗位/考勤）',
    requiredPermission: 'staff:manage_members',
    minimumRole: 'manager',
    category: '实时经营',
    isSensitive: true,
    helpTip: '录用新员工、指派岗位以及调整权限矩阵仅限店长操作。'
  },
  cloud_sync: {
    tabId: 'cloud_sync',
    tabLabel: '腾讯云服务数据同步中枢 (CloudBase)',
    requiredPermission: 'contingency:view',
    minimumRole: 'manager',
    category: '系统硬件',
    isSensitive: true,
    helpTip: '云端双向同步状态监控与离线缓存同步指令。'
  },
  version_tracking: {
    tabId: 'version_tracking',
    tabLabel: '数据修改指针与版本追踪修复',
    requiredPermission: 'contingency:rollback',
    minimumRole: 'manager',
    category: '系统硬件',
    isSensitive: true,
    helpTip: '敏感指针追踪与时光机回滚操作，防人为误删。'
  },
  // 【2026-11-19 归一批次一】原 'sentinel' 独立页下线（仿真态势演示），权限迁移指向 data_fallback（容灾与安全态势承接页）。
  data_fallback: {
    tabId: 'data_fallback',
    tabLabel: '数据容灾与安全防护',
    requiredPermission: 'contingency:view',
    minimumRole: 'manager',
    category: '实时经营',
    isSensitive: false,
    helpTip: '实时监听后厨超载、网络中断、围栏脱圈与自适应熔断执行（安全态势并入容灾中心）。'
  },
  scanner: {
    tabId: 'scanner',
    tabLabel: '智能扫码枪硬件控制台',
    requiredPermission: 'device:pair',
    minimumRole: 'cashier',
    category: '系统硬件',
    isSensitive: false,
    helpTip: '硬件条码扫描器配对与指令模拟。'
  }
};

// ==================== 4. 临时店长代签提权机制 (Emergency Manager Override) ====================
const STORAGE_KEY_OVERRIDE_TOKEN = 'obsidian_temp_manager_override';
const DEFAULT_MANAGER_OVERRIDE_PINS = ['8888', '666666', '123456'];

export interface ManagerOverrideSession {
  authorizedBy: string;
  grantedAt: string;
  expiresAt: string; // ISO string, 15 minutes window
  reason: string;
}

/**
 * 获取当前有效的店长临时提权授权
 */
export function getActiveManagerOverride(): ManagerOverrideSession | null {
  const session = safeGetStorage<ManagerOverrideSession | null>(STORAGE_KEY_OVERRIDE_TOKEN, null);
  if (!session) return null;

  if (new Date(session.expiresAt).getTime() > Date.now()) {
    return session;
  }
  // 已过期，清除
  safeSetStorage(STORAGE_KEY_OVERRIDE_TOKEN, null);
  return null;
}

/**
 * 校验并激活店长临时放行授权
 */
export function verifyAndGrantManagerOverride(pin: string, operatorName: string, reason: string = '业务紧急调权'): { success: boolean; message: string } {
  const trimmed = pin.trim();
  if (DEFAULT_MANAGER_OVERRIDE_PINS.includes(trimmed)) {
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15分钟有效期
    const session: ManagerOverrideSession = {
      authorizedBy: '张伟 (店长)',
      grantedAt: new Date().toISOString(),
      expiresAt,
      reason
    };
    safeSetStorage(STORAGE_KEY_OVERRIDE_TOKEN, session);

    // 记录安全审计事件
    recordSecurityAuditLog({
      action: 'manager_override_granted',
      operator: operatorName,
      target: reason,
      status: 'granted',
      details: `店长授权码校验通过，为操作员 [${operatorName}] 授予 15 分钟临时高权放行。`
    });

    return {
      success: true,
      message: '店长临时授权通过！已为您授予 15 分钟紧急操作窗口。'
    };
  }

  // 记录未授权尝试
  recordSecurityAuditLog({
    action: 'manager_override_failed',
    operator: operatorName,
    target: reason,
    status: 'denied',
    details: `输入了错误的店长授权码: [${trimmed.slice(0, 2)}**]`
  });

  return {
    success: false,
    message: '授权码有误，请输入有效的 4~6 位店长安全授权码 (默认 8888)'
  };
}

/**
 * 提前吊销临时提权
 */
export function revokeManagerOverride(): void {
  safeSetStorage(STORAGE_KEY_OVERRIDE_TOKEN, null);
}

// ==================== 5. 权限判断工具函数 ====================

/**
 * 检查当前员工是否具备指定权限
 */
export function checkStaffPermission(
  session: MerchantSession | null | undefined,
  requiredPermission: PermissionCode
): { allowed: boolean; reason?: string } {
  // 1. 若无员工会话
  if (!session || !session.isLoggedIn) {
    return { allowed: false, reason: '未登录商家员工账号，请先通过手机号验真登录。' };
  }

  // 2. 店长拥有全域特权
  // 2026-09-28 修复：session.permissions 加空值防护 —— 极简/旧版 localStorage 会话
  // 可能没有 permissions 字段，此前在这里直接 .includes('all') 会抛
  // "Cannot read properties of undefined (reading 'includes')" 整页崩进错误边界。
  if (session.role === 'manager' || (session.permissions || []).includes('all')) {
    return { allowed: true };
  }

  // 3. 检查是否有处于有效期内的店长临时提权
  const activeOverride = getActiveManagerOverride();
  if (activeOverride) {
    return { allowed: true, reason: `已获得店长临时放行授权 (有效期至 ${new Date(activeOverride.expiresAt).toLocaleTimeString()})` };
  }

  // 4. 个人级显式授权（session.permissions 由该员工档案单独下发）优先于岗位级配置
  const customPermissions = (session.permissions || []) as PermissionCode[];
  if (customPermissions.includes(requiredPermission)) {
    return { allowed: true };
  }

  // 5. 岗位权限矩阵覆盖（店长在【员工与权限】中勾选，本地持久化）
  // 必须早于基线判定：矩阵里被显式关闭（false）的权限，若放在基线之后判断，
  // 会被 ROLE_DEFAULT_PERMISSIONS 里的 true 重新放行，导致「勾掉无效」。
  const roleOverrides = readRolePermissionOverrides()[session.role];
  const override = roleOverrides ? roleOverrides[requiredPermission] : undefined;
  if (override === false) {
    const roleLabelForOverride = ROLE_LEVEL_META[session.role]?.name || session.roleTitle || session.role || '未知岗位';
    return {
      allowed: false,
      reason: `该功能已被店长在权限矩阵中显式关闭，如需开启请到【员工与权限】重新勾选（当前岗位：${roleLabelForOverride}）。`
    };
  }
  if (override === true) {
    return { allowed: true };
  }

  // 6. 回退到所属岗位的基线权限（覆盖值未显式声明该权限码时）
  const roleDefaultPermissions = ROLE_DEFAULT_PERMISSIONS[session.role] || [];
  if (roleDefaultPermissions.includes(requiredPermission)) {
    return { allowed: true };
  }

  // 7. 全部未命中：拒绝并给出岗位友好提示
  // 2026-11-18 修复：ROLE_LEVEL_META 可能不含 session.role（历史会话 / 自定义角色 /
  // 旧版 localStorage），此前直接 roleMeta.name 会抛
  // "Cannot read properties of undefined (reading 'name')"，把整个商家端打进错误边界。
  const roleMeta = ROLE_LEVEL_META[session.role];
  const roleLabel = roleMeta?.name || session.roleTitle || session.role || '未知岗位';
  return {
    allowed: false,
    reason: `当前岗位【${roleLabel}】无权访问该功能，该操作仅限上级岗位或店长授权。`
  };
}

/**
 * 检查当前员工是否允许访问指定的商家功能 Tab
 */
export function canAccessMerchantTab(
  tabId: string,
  session: MerchantSession | null | undefined
): { allowed: boolean; requirement?: TabPermissionRequirement; reason?: string } {
  const req = MERCHANT_TAB_PERMISSIONS[tabId];
  if (!req) {
    // 2026-11-22 安全收口：未声明的 Tab 一律默认拒绝。
    // 原逻辑为「未特别声明即默认允许」，导致任何新上线页面在未登记权限前对全体员工裸奔。
    return {
      allowed: false,
      requirement: undefined,
      reason: '该功能未对当前岗位开放，如需使用请联系店长'
    };
  }

  const check = checkStaffPermission(session, req.requiredPermission);
  return {
    allowed: check.allowed,
    requirement: req,
    reason: check.reason
  };
}

// ==================== 5.5 会话作用域（Merchant Scope） ====================
/**
 * 会话数据作用域：
 * - truck     ：单台餐车（默认，门店级员工）
 * - franchise ：加盟商辖下多车
 * - network   ：总部全网（跨店）
 */
export type MerchantScope = 'truck' | 'franchise' | 'network';

/**
 * 解析当前会话的数据可见范围。
 * 仅用于数据过滤与展示分级，不参与 checkStaffPermission 的放行判定（保持原行为不变）。
 */
export function resolveSessionScope(session?: MerchantSession | null): MerchantScope {
  if (!session) return 'truck';
  if (session.scope === 'all' || session.truckId === '*') return 'network';
  // franchiseId 尚未写入 MerchantSession 契约（由总部/加盟会话注入），按可选字段读取
  const franchiseId = (session as MerchantSession & { franchiseId?: string }).franchiseId;
  if (franchiseId) return 'franchise';
  return 'truck';
}

// ==================== 6. 安全审计日志系统 (Security Audit Logger) ====================
export interface SecurityAuditEvent {
  id: string;
  timestamp: string;
  action:
    | 'auth_login'
    | 'auth_logout'
    | 'tab_access_denied'
    | 'action_denied'               // 页面内敏感动作被权限守卫拦截（actionGuard 写入）
    | 'sensitive_price_override'
    | 'sensitive_refund'
    | 'sensitive_staff_modify'
    | 'manager_override_granted'
    | 'manager_override_failed'
    | 'platform_access_granted'
    | 'platform_access_denied';
  operator: string;
  target: string;
  status: 'allowed' | 'denied' | 'granted' | 'revoked';
  details: string;
}

const STORAGE_KEY_SECURITY_AUDIT = 'obsidian_security_audit_events';

export function getSecurityAuditLogs(): SecurityAuditEvent[] {
  return safeGetStorage<SecurityAuditEvent[]>(STORAGE_KEY_SECURITY_AUDIT, [
    {
      id: 'sec-init-01',
      timestamp: new Date(Date.now() - 3600000).toISOString(),
      action: 'auth_login',
      operator: '张伟 (店长)',
      target: 'ST-001',
      status: 'allowed',
      details: '通过 138****8000 手机号实名验证登录商家总管工作台。'
    },
    {
      id: 'sec-init-02',
      timestamp: new Date(Date.now() - 1800000).toISOString(),
      action: 'tab_access_denied',
      operator: '李晓芳 (前台领班/收银)',
      target: 'finance',
      status: 'denied',
      details: '尝试访问【财务对账与损益】受阻，已引导提权或交接班。'
    }
  ]);
}

export function recordSecurityAuditLog(event: Omit<SecurityAuditEvent, 'id' | 'timestamp'>): void {
  try {
    const existing = getSecurityAuditLogs();
    const newRecord: SecurityAuditEvent = {
      ...event,
      id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString()
    };
    const updated = [newRecord, ...existing.slice(0, 99)]; // 保持最新 100 条
    safeSetStorage(STORAGE_KEY_SECURITY_AUDIT, updated);
  } catch (err) {
    console.warn('[RBAC] 记录安全日志失败:', err);
  }
}
