import type React from 'react';
import type { AccountKey, PerkKey, TierId } from './member';

export type EditableComponentId =
  | 'header'
  | 'obsidianCard'
  | 'vipPerks'
  | 'accountServices'
  | 'footerActions'
  | 'subpageSheet'
  | 'couponsSubpage'
  | 'financeSubpage'
  | 'deviceSubpage'
  | 'profileSubpage'
  | 'paymentSubpage'
  | 'securitySubpage'
  | 'authSubpage'
  | 'devSubpage';

export type FontPresetId = 'default' | 'serif' | 'geometric' | 'mono';
export type IconStyle = 'default' | 'sharp' | 'soft';

export interface GlobalUiConfig {
  canvasColor: string;
  cardColor: string;
  obsidianColor: string;
  inkColor: string;
  inkSecondaryColor: string;
  lineColor: string;
  verifiedGreenColor: string;
  liveDotColor: string;
  fontPreset: FontPresetId;
  iconStyle: IconStyle;
  fontScale: number; // 0.85 - 1.25
  letterSpacingPx: number; // -0.5 - 2
  baseRadiusPx: number; // 0 - 20
  spacingScale: number; // 0.75 - 1.35
  showObsidianGrid: boolean;
  glassMode: boolean;
}

export type ShadowLevel = 'default' | 'none' | 'soft' | 'elevated';
export type FontWeightChoice = 'default' | '400' | '500' | '600' | '700';

export interface ComponentStyleOverride {
  bgColor?: string;
  textColor?: string;
  accentColor?: string;
  borderColor?: string;
  borderRadiusPx?: number;
  fontScale?: number;
  fontWeight?: FontWeightChoice;
  letterSpacingPx?: number;
  paddingPx?: number;
  shadowLevel?: ShadowLevel;
  customCss?: string;
  textOverrides?: Record<string, string>;
}

export interface ElementStyleOverride {
  label?: string;
  text?: string;
  bgColor?: string;
  textColor?: string;
  borderColor?: string;
  borderWidthPx?: number;
  borderRadiusPx?: number;
  fontSizePx?: number;
  fontWeight?: FontWeightChoice;
  letterSpacingPx?: number;
  paddingPx?: number;
  textAlign?: 'left' | 'center' | 'right';
  opacity?: number;
  shadowLevel?: ShadowLevel;
  customCss?: string;
}

export type PageModuleId = 'obsidianCard' | 'vipPerks' | 'accountServices' | 'footerActions';
export type AccountRowKey = 'coupons' | AccountKey;
export type FooterButtonKey = 'switch' | 'auth';
export type EditorInteractionMode = 'normal' | 'inspect' | 'drag';

export interface UiLayoutConfig {
  pageOrder: PageModuleId[];
  moduleColumns: Record<PageModuleId, 'left' | 'right'>;
  hiddenModules: Partial<Record<PageModuleId, boolean>>;
  tiersOrder: TierId[];
  perksOrder: PerkKey[];
  accountOrder: AccountRowKey[];
  footerOrder: FooterButtonKey[];
  hiddenPerks: Partial<Record<PerkKey, boolean>>;
  hiddenAccountRows: Partial<Record<AccountRowKey, boolean>>;
}

export interface UiEditorConfig {
  global: GlobalUiConfig;
  components: Partial<Record<EditableComponentId, ComponentStyleOverride>>;
  elements: Record<string, ElementStyleOverride>;
  layout: UiLayoutConfig;
}

export interface StaticTextFieldSchema {
  key: string;
  label: string;
  defaultValue: string;
  placeholder?: string;
}

export interface ComponentMeta {
  id: EditableComponentId;
  name: string;
  shortName: string;
  icon: string;
  category: '主页面' | '弹窗与子页';
  selector: string;
  isDarkHero?: boolean;
  subpageTarget?:
    | { kind: 'coupons' }
    | { kind: 'auth'; mode: 'sms' }
    | { kind: 'account'; key: 'finance' | 'device' | 'profile' | 'payment' | 'security' | 'dev' };
  textFields: StaticTextFieldSchema[];
}

export const UI_EDITOR_STORAGE_KEY = 'obsidian_ui_editor_config_v1';

export const FONT_PRESETS: Array<{
  id: FontPresetId;
  label: string;
  body: string;
  headline: string;
}> = [
  {
    id: 'default',
    label: '默认无衬线 (Instrument + 思源)',
    body: '"Instrument Sans", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif',
    headline: '"Afacad Flux", "Noto Sans SC", sans-serif',
  },
  {
    id: 'geometric',
    label: '几何展示 (Afacad Flux)',
    body: '"Afacad Flux", "Instrument Sans", "Noto Sans SC", sans-serif',
    headline: '"Afacad Flux", "Noto Sans SC", sans-serif',
  },
  {
    id: 'serif',
    label: '杂志衬线 (Songti / Georgia)',
    body: 'Georgia, "Noto Serif SC", "Songti SC", "STSong", serif',
    headline: 'Georgia, "Noto Serif SC", "Songti SC", serif',
  },
  {
    id: 'mono',
    label: '等宽极客 (JetBrains Mono)',
    body: '"JetBrains Mono", "Noto Sans SC", ui-monospace, monospace',
    headline: '"JetBrains Mono", "Noto Sans SC", monospace',
  },
];

export const ICON_STYLE_OPTIONS: Array<{
  id: IconStyle;
  label: string;
  desc: string;
  fontFamily: string;
  sampleFill: number;
}> = [
  {
    id: 'default',
    label: '默认',
    desc: '经典线框',
    fontFamily: '"Material Symbols Outlined"',
    sampleFill: 0,
  },
  {
    id: 'sharp',
    label: '锐利',
    desc: '直角硬朗',
    fontFamily: '"Material Symbols Sharp"',
    sampleFill: 0,
  },
  {
    id: 'soft',
    label: '柔和',
    desc: '圆润饱满',
    fontFamily: '"Material Symbols Rounded"',
    sampleFill: 1,
  },
];

export const DEFAULT_GLOBAL_UI: GlobalUiConfig = {
  canvasColor: '#f4f4f2',
  cardColor: '#ffffff',
  obsidianColor: '#111312',
  inkColor: '#1a1a17',
  inkSecondaryColor: '#474741',
  lineColor: '#e2e2df',
  verifiedGreenColor: '#0f7a4f',
  liveDotColor: '#12a35f',
  fontPreset: 'default',
  iconStyle: 'default',
  fontScale: 1,
  letterSpacingPx: 0,
  baseRadiusPx: 8,
  spacingScale: 1,
  showObsidianGrid: true,
  glassMode: false,
};

export const DEFAULT_UI_LAYOUT: UiLayoutConfig = {
  pageOrder: ['obsidianCard', 'vipPerks', 'accountServices', 'footerActions'],
  moduleColumns: {
    obsidianCard: 'left',
    footerActions: 'left',
    vipPerks: 'right',
    accountServices: 'right',
  },
  hiddenModules: {},
  tiersOrder: ['L1', 'L2', 'L3', 'L4'],
  perksOrder: ['radar', 'delivery', 'support', 'gift'],
  accountOrder: ['coupons', 'finance', 'device', 'profile', 'payment', 'security', 'dev'],
  footerOrder: ['switch', 'auth'],
  hiddenPerks: {},
  hiddenAccountRows: {},
};

export const PAGE_MODULE_META: Array<{
  id: PageModuleId;
  name: string;
  shortName: string;
  icon: string;
  desc: string;
}> = [
  {
    id: 'obsidianCard',
    name: '黑曜石会员卡',
    shortName: '会员卡',
    icon: 'credit_card',
    desc: '身份卡面、积分与 L1–L4 等级阶梯',
  },
  {
    id: 'vipPerks',
    name: 'VIP 四大权益',
    shortName: '权益卡',
    icon: 'workspace_premium',
    desc: '雷达、专送、客服与礼遇模块',
  },
  {
    id: 'accountServices',
    name: '账户与服务',
    shortName: '服务列表',
    icon: 'list_alt',
    desc: '优惠券包与 6 项账户入口',
  },
  {
    id: 'footerActions',
    name: '底部双按钮栏',
    shortName: '底部按钮',
    icon: 'smart_button',
    desc: '切换账号与登录退出操作栏',
  },
];

function mergeOrderedList<T extends string>(saved: unknown, defaults: readonly T[]): T[] {
  if (!Array.isArray(saved)) return [...defaults];
  const validSet = new Set<string>(defaults);
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of saved) {
    if (typeof item === 'string' && validSet.has(item) && !seen.has(item)) {
      seen.add(item);
      result.push(item as T);
    }
  }
  for (const d of defaults) {
    if (!seen.has(d)) result.push(d);
  }
  return result;
}

export function normalizeUiLayout(raw?: Partial<UiLayoutConfig>): UiLayoutConfig {
  return {
    pageOrder: mergeOrderedList(raw?.pageOrder, DEFAULT_UI_LAYOUT.pageOrder),
    moduleColumns: {
      ...DEFAULT_UI_LAYOUT.moduleColumns,
      ...(raw?.moduleColumns ?? {}),
    },
    hiddenModules: { ...(raw?.hiddenModules ?? {}) },
    tiersOrder: mergeOrderedList(raw?.tiersOrder, DEFAULT_UI_LAYOUT.tiersOrder),
    perksOrder: mergeOrderedList(raw?.perksOrder, DEFAULT_UI_LAYOUT.perksOrder),
    accountOrder: mergeOrderedList(raw?.accountOrder, DEFAULT_UI_LAYOUT.accountOrder),
    footerOrder: mergeOrderedList(raw?.footerOrder, DEFAULT_UI_LAYOUT.footerOrder),
    hiddenPerks: { ...(raw?.hiddenPerks ?? {}) },
    hiddenAccountRows: { ...(raw?.hiddenAccountRows ?? {}) },
  };
}

export function isLayoutCustomized(layout: UiLayoutConfig): boolean {
  if (layout.pageOrder.join(',') !== DEFAULT_UI_LAYOUT.pageOrder.join(',')) return true;
  if (layout.tiersOrder.join(',') !== DEFAULT_UI_LAYOUT.tiersOrder.join(',')) return true;
  if (layout.perksOrder.join(',') !== DEFAULT_UI_LAYOUT.perksOrder.join(',')) return true;
  if (layout.accountOrder.join(',') !== DEFAULT_UI_LAYOUT.accountOrder.join(',')) return true;
  if (layout.footerOrder.join(',') !== DEFAULT_UI_LAYOUT.footerOrder.join(',')) return true;
  for (const id of DEFAULT_UI_LAYOUT.pageOrder) {
    if (layout.moduleColumns[id] !== DEFAULT_UI_LAYOUT.moduleColumns[id]) return true;
    if (layout.hiddenModules[id]) return true;
  }
  if (Object.values(layout.hiddenPerks).some(Boolean)) return true;
  if (Object.values(layout.hiddenAccountRows).some(Boolean)) return true;
  return false;
}

export interface ThemePreset {
  id: string;
  name: string;
  desc: string;
  swatch: [string, string, string];
  isGlass?: boolean;
  global: Partial<GlobalUiConfig>;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'obsidian-paper',
    name: '黑曜纸韵',
    desc: '经典建筑纸白与黑曜绿',
    swatch: ['#f4f4f2', '#111312', '#12a35f'],
    global: { ...DEFAULT_GLOBAL_UI },
  },
  {
    id: 'frosted-glass',
    name: '晨雾毛玻璃',
    desc: '半透磨砂层叠与高光描边',
    swatch: ['#e8f0f3', '#16211f', '#12a35f'],
    isGlass: true,
    global: {
      canvasColor: '#e9f0f3',
      cardColor: 'rgba(255, 255, 255, 0.58)',
      obsidianColor: 'rgba(17, 24, 22, 0.78)',
      inkColor: '#131a18',
      inkSecondaryColor: '#45524f',
      lineColor: 'rgba(255, 255, 255, 0.68)',
      verifiedGreenColor: '#0f7a4f',
      liveDotColor: '#12a35f',
      fontPreset: 'default',
      iconStyle: 'soft',
      baseRadiusPx: 14,
      showObsidianGrid: true,
      glassMode: true,
    },
  },
  {
    id: 'warm-sand',
    name: '暖杏手账',
    desc: '米杏纸感配焦糖棕与琥珀',
    swatch: ['#f7f1e7', '#2c221b', '#c26d1f'],
    global: {
      canvasColor: '#f7f1e7',
      cardColor: '#fffdf9',
      obsidianColor: '#2c221b',
      inkColor: '#2b221c',
      inkSecondaryColor: '#6d5c4e',
      lineColor: '#e8dccb',
      verifiedGreenColor: '#a65514',
      liveDotColor: '#d97b29',
      fontPreset: 'serif',
      iconStyle: 'soft',
      baseRadiusPx: 12,
      showObsidianGrid: false,
      glassMode: false,
    },
  },
  {
    id: 'celadon-tea',
    name: '青瓷冷萃',
    desc: '淡青灰纸面与深松石绿',
    swatch: ['#edf3f1', '#102825', '#159882'],
    global: {
      canvasColor: '#edf3f1',
      cardColor: '#f9fcfb',
      obsidianColor: '#102825',
      inkColor: '#142623',
      inkSecondaryColor: '#4b6661',
      lineColor: '#d3e1dd',
      verifiedGreenColor: '#0f7a66',
      liveDotColor: '#159882',
      fontPreset: 'default',
      baseRadiusPx: 10,
      showObsidianGrid: true,
      glassMode: false,
    },
  },
  {
    id: 'indigo-slate',
    name: '深海青石',
    desc: '冷灰雾蓝配深靛蓝主卡',
    swatch: ['#eef1f6', '#111a2e', '#3b82f6'],
    global: {
      canvasColor: '#eef1f6',
      cardColor: '#ffffff',
      obsidianColor: '#111a2e',
      inkColor: '#131b2c',
      inkSecondaryColor: '#4c5973',
      lineColor: '#d8dfec',
      verifiedGreenColor: '#2563eb',
      liveDotColor: '#3b82f6',
      fontPreset: 'geometric',
      baseRadiusPx: 8,
      showObsidianGrid: true,
      glassMode: false,
    },
  },
  {
    id: 'sharp-brutal',
    name: '极简锐角',
    desc: '零圆角工业网格高反差',
    swatch: ['#f2f2f0', '#090909', '#16a34a'],
    global: {
      canvasColor: '#f2f2f0',
      cardColor: '#ffffff',
      obsidianColor: '#090909',
      inkColor: '#090909',
      inkSecondaryColor: '#444444',
      lineColor: '#cfcfca',
      verifiedGreenColor: '#15803d',
      liveDotColor: '#22c55e',
      fontPreset: 'mono',
      iconStyle: 'sharp',
      baseRadiusPx: 2,
      showObsidianGrid: true,
      glassMode: false,
    },
  },
];

export const COMPONENT_META: ComponentMeta[] = [
  {
    id: 'header',
    name: '顶部导航栏',
    shortName: '页头',
    icon: 'web_asset',
    category: '主页面',
    selector: '[data-ui-id="header"]',
    textFields: [
      { key: 'title', label: '主标题', defaultValue: '会员中心' },
      { key: 'onlineText', label: '在线状态词', defaultValue: '云端在线' },
      { key: 'offlineText', label: '离线状态词', defaultValue: '本地降级' },
    ],
  },
  {
    id: 'obsidianCard',
    name: '黑曜石会员卡',
    shortName: '会员卡',
    icon: 'credit_card',
    category: '主页面',
    selector: '[data-ui-id="obsidianCard"]',
    isDarkHero: true,
    textFields: [
      { key: 'brandTag', label: '左上品牌标语', defaultValue: 'OBSIDIAN PASS' },
      { key: 'cardNumber', label: '会员卡号', defaultValue: 'OB-2026-8001-3420' },
      { key: 'pointsLabel', label: '积分栏标题', defaultValue: '积分' },
      { key: 'multLabel', label: '倍率栏标题', defaultValue: '倍率' },
      { key: 'expiryLabel', label: '有效期标题', defaultValue: '有效期' },
      { key: 'expiryValue', label: '有效期日期', defaultValue: '2027.11' },
      { key: 'footerMatch', label: '底部识别提示', defaultValue: '本机指纹已绑定 · 自动识别' },
    ],
  },
  {
    id: 'vipPerks',
    name: 'VIP 四大权益',
    shortName: '权益卡',
    icon: 'workspace_premium',
    category: '主页面',
    selector: '[data-ui-id="vipPerks"]',
    textFields: [
      { key: 'title', label: '区块标题', defaultValue: 'VIP 权益' },
      { key: 'radarLabel', label: '权益1标题', defaultValue: '雷达' },
      { key: 'deliveryLabel', label: '权益2标题', defaultValue: '专送' },
      { key: 'supportLabel', label: '权益3标题', defaultValue: '客服' },
      { key: 'giftLabel', label: '权益4标题', defaultValue: '礼遇' },
    ],
  },
  {
    id: 'accountServices',
    name: '账户与服务列表',
    shortName: '服务列表',
    icon: 'list_alt',
    category: '主页面',
    selector: '[data-ui-id="accountServices"]',
    textFields: [
      { key: 'sectionTitle', label: '列表标题', defaultValue: '账户与服务' },
      { key: 'couponsTitle', label: '券包入口标题', defaultValue: '优惠券包' },
      { key: 'couponsSub', label: '券包副标题', defaultValue: '堂食 / 专送通用' },
      { key: 'financeTitle', label: '资金入口标题', defaultValue: '资金对账' },
      { key: 'deviceTitle', label: '设备入口标题', defaultValue: '设备身份' },
      { key: 'profileTitle', label: '资料入口标题', defaultValue: '资料与地址' },
      { key: 'paymentTitle', label: '支付入口标题', defaultValue: '支付管理' },
      { key: 'securityTitle', label: '安全入口标题', defaultValue: '隐私安全' },
      { key: 'devTitle', label: '调试入口标题', defaultValue: '调试中枢' },
    ],
  },
  {
    id: 'footerActions',
    name: '底部双按钮栏',
    shortName: '底部按钮',
    icon: 'smart_button',
    category: '主页面',
    selector: '[data-ui-id="footerActions"]',
    textFields: [
      { key: 'switchLabel', label: '左侧按钮文案', defaultValue: '切换账号' },
      { key: 'loginLabel', label: '访客态登录按钮', defaultValue: '立即登录' },
      { key: 'logoutLabel', label: '已登录退出按钮', defaultValue: '退出登录' },
    ],
  },
  {
    id: 'subpageSheet',
    name: '底部弹窗抽屉容器',
    shortName: '抽屉容器',
    icon: 'bottom_sheets',
    category: '弹窗与子页',
    selector: '[data-ui-id="subpageSheet"]',
    subpageTarget: { kind: 'coupons' },
    textFields: [{ key: 'titlePrefix', label: '标题前缀（可选）', defaultValue: '' }],
  },
  {
    id: 'couponsSubpage',
    name: '优惠券包子页',
    shortName: '优惠券包',
    icon: 'confirmation_number',
    category: '弹窗与子页',
    selector: '[data-ui-id="couponsSubpage"]',
    subpageTarget: { kind: 'coupons' },
    textFields: [
      { key: 'heroTitle', label: '顶部资产标题', defaultValue: '礼遇券包资产' },
      { key: 'heroUnit', label: '数量后缀文案', defaultValue: '张当前可用礼券' },
      { key: 'redeemBtn', label: '兑换按钮文字', defaultValue: '兑换' },
      { key: 'useBtn', label: '核销按钮文字', defaultValue: '去使用' },
    ],
  },
  {
    id: 'financeSubpage',
    name: '资金与对账子页',
    shortName: '资金对账',
    icon: 'account_balance_wallet',
    category: '弹窗与子页',
    selector: '[data-ui-id="financeSubpage"]',
    subpageTarget: { kind: 'account', key: 'finance' },
    textFields: [
      { key: 'balanceLabel', label: '余额卡标题', defaultValue: '可用储值余额' },
      { key: 'badgeText', label: '右上角徽章', defaultValue: '实时对账' },
      { key: 'topupTitle', label: '充值区块标题', defaultValue: '齿轮递增充值' },
    ],
  },
  {
    id: 'deviceSubpage',
    name: '同桌设备身份子页',
    shortName: '设备身份',
    icon: 'devices',
    category: '弹窗与子页',
    selector: '[data-ui-id="deviceSubpage"]',
    subpageTarget: { kind: 'account', key: 'device' },
    textFields: [
      { key: 'codeLabel', label: '识别码卡标题', defaultValue: '本机识别码' },
      { key: 'historyTitle', label: '使用历史标题', defaultValue: '使用过的身份' },
      { key: 'alignTitle', label: '对齐卡片标题', defaultValue: '身份对齐' },
      { key: 'recoverTitle', label: '恢复卡片标题', defaultValue: '身份恢复' },
    ],
  },
  {
    id: 'profileSubpage',
    name: '个人资料与地址子页',
    shortName: '资料地址',
    icon: 'badge',
    category: '弹窗与子页',
    selector: '[data-ui-id="profileSubpage"]',
    subpageTarget: { kind: 'account', key: 'profile' },
    textFields: [
      { key: 'tabBasic', label: '标签1', defaultValue: '基础资料' },
      { key: 'saveBtn', label: '保存按钮文案', defaultValue: '保存基础资料' },
      { key: 'prefTitle', label: '偏好卡标题', defaultValue: '点餐默认口味偏好' },
    ],
  },
  {
    id: 'paymentSubpage',
    name: '支付方式管理子页',
    shortName: '支付管理',
    icon: 'credit_score',
    category: '弹窗与子页',
    selector: '[data-ui-id="paymentSubpage"]',
    subpageTarget: { kind: 'account', key: 'payment' },
    textFields: [
      { key: 'title', label: '渠道列表标题', defaultValue: '默认免密渠道' },
      { key: 'nopassTitle', label: '授权项标题', defaultValue: '本机免密支付授权' },
      { key: 'securityNote', label: '底部加密说明', defaultValue: '全链路采用 TLS 1.3 加密传输与本机密钥隔离，保障免密扣款安全。' },
    ],
  },
  {
    id: 'securitySubpage',
    name: '隐私与安全中心子页',
    shortName: '隐私安全',
    icon: 'lock',
    category: '弹窗与子页',
    selector: '[data-ui-id="securitySubpage"]',
    subpageTarget: { kind: 'account', key: 'security' },
    textFields: [
      { key: 'heroTitle', label: '态势卡标题', defaultValue: '账号安全中心' },
      { key: 'pwdTitle', label: '改密入口标题', defaultValue: '修改登录密码' },
      { key: 'anonTitle', label: '匿名开关标题', defaultValue: '匿名点单保护' },
      { key: 'bioTitle', label: '指纹开关标题', defaultValue: '硬件指纹自动登录' },
    ],
  },
  {
    id: 'authSubpage',
    name: '登录与身份认证子页',
    shortName: '登录认证',
    icon: 'login',
    category: '弹窗与子页',
    selector: '[data-ui-id="authSubpage"]',
    subpageTarget: { kind: 'auth', mode: 'sms' },
    textFields: [
      { key: 'smsTitle', label: '短信登录标题', defaultValue: '手机号短信免密登录' },
      { key: 'pwdTitle', label: '账密登录标题', defaultValue: '账号密码登录' },
      { key: 'autoTitle', label: '指纹识别标题', defaultValue: '本机硬件指纹识别' },
      { key: 'presetsTitle', label: '预设快切标题', defaultValue: '预设身份快切（演示）' },
    ],
  },
  {
    id: 'devSubpage',
    name: '开发者调试中枢子页',
    shortName: '调试中枢',
    icon: 'terminal',
    category: '弹窗与子页',
    selector: '[data-ui-id="devSubpage"]',
    subpageTarget: { kind: 'account', key: 'dev' },
    textFields: [
      { key: 'title', label: '调试权限标题', defaultValue: '管理员调试权限' },
      { key: 'pointsLabel', label: '积分调试标题', defaultValue: '自定义成长积分调试（0–9999）' },
      { key: 'resetBtn', label: '重置按钮文案', defaultValue: '一键恢复初始演示数据' },
    ],
  },
];

export const COMPONENT_META_MAP: Record<EditableComponentId, ComponentMeta> = COMPONENT_META.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<EditableComponentId, ComponentMeta>
);

export function createDefaultUiEditorConfig(): UiEditorConfig {
  return {
    global: { ...DEFAULT_GLOBAL_UI },
    components: {},
    elements: {},
    layout: normalizeUiLayout(),
  };
}

export function loadUiEditorConfig(): UiEditorConfig {
  try {
    const raw = localStorage.getItem(UI_EDITOR_STORAGE_KEY);
    if (!raw) return createDefaultUiEditorConfig();
    const parsed = JSON.parse(raw) as Partial<UiEditorConfig>;
    return {
      global: { ...DEFAULT_GLOBAL_UI, ...(parsed.global ?? {}) },
      components: parsed.components ?? {},
      elements: parsed.elements ?? {},
      layout: normalizeUiLayout(parsed.layout),
    };
  } catch {
    return createDefaultUiEditorConfig();
  }
}

export function saveUiEditorConfig(cfg: UiEditorConfig): void {
  try {
    localStorage.setItem(UI_EDITOR_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

export function parseSafeCustomCss(raw?: string): React.CSSProperties {
  if (!raw || !raw.trim()) return {};
  const result: Record<string, string> = {};
  const declarations = raw.split(';');
  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) continue;
    const rawProp = decl.slice(0, colonIdx).trim();
    const rawVal = decl.slice(colonIdx + 1).trim();
    if (!rawProp || !rawVal) continue;
    // Block unsafe url() or expression() patterns
    if (/expression\s*\(|javascript:/i.test(rawVal)) continue;
    if (rawProp.startsWith('--')) {
      result[rawProp] = rawVal;
    } else {
      const camel = rawProp.toLowerCase().replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      result[camel] = rawVal;
    }
  }
  return result as React.CSSProperties;
}

export function getGlobalStyleVars(g: GlobalUiConfig): React.CSSProperties {
  const font = FONT_PRESETS.find((f) => f.id === g.fontPreset) ?? FONT_PRESETS[0];
  const iconOpt = ICON_STYLE_OPTIONS.find((i) => i.id === g.iconStyle) ?? ICON_STYLE_OPTIONS[0];
  const s = g.spacingScale;
  const r = g.baseRadiusPx;

  return {
    '--color-canvas': g.canvasColor,
    '--color-card': g.cardColor,
    '--color-obsidian-dark': g.obsidianColor,
    '--color-ink': g.inkColor,
    '--color-ink-secondary': g.inkSecondaryColor,
    '--color-line': g.lineColor,
    '--color-verified-green': g.verifiedGreenColor,
    '--color-live-dot': g.liveDotColor,
    '--font-body': font.body,
    '--font-title': font.body,
    '--font-label': font.body,
    '--font-headline': font.headline,
    '--font-display': font.headline,
    '--ui-icon-font': iconOpt.fontFamily,
    '--ui-font-scale': String(g.fontScale),
    '--ui-letter-spacing': `${g.letterSpacingPx}px`,
    '--ui-base-radius': `${r}px`,
    '--radius-xs': `${Math.max(0, Math.round(r * 0.5))}px`,
    '--radius-sm': `${Math.max(0, Math.round(r * 0.75))}px`,
    '--radius-md': `${Math.max(0, Math.round(r * 1.25))}px`,
    '--space-xs': `${Math.round(4 * s)}px`,
    '--space-sm': `${Math.round(8 * s)}px`,
    '--space-md': `${Math.round(12 * s)}px`,
    '--space-lg': `${Math.round(16 * s)}px`,
    '--space-xl': `${Math.round(22 * s)}px`,
    '--space-2xl': `${Math.round(28 * s)}px`,
    '--obsidian-grid-opacity': g.showObsidianGrid ? '0.055' : '0',
    fontFamily: font.body,
  } as React.CSSProperties;
}

const SHADOW_MAP: Record<ShadowLevel, string | undefined> = {
  default: undefined,
  none: 'none',
  soft: '0 4px 16px -4px rgba(17, 19, 18, 0.08)',
  elevated: '0 12px 28px -8px rgba(17, 19, 18, 0.22)',
};

export function getComponentInlineStyle(
  override: ComponentStyleOverride | undefined,
  meta: ComponentMeta,
  applyContainerBox = true
): React.CSSProperties {
  if (!override) return {};
  const style: Record<string, string | number> = {};

  if (override.bgColor) {
    if (meta.isDarkHero) {
      style['--color-obsidian-dark'] = override.bgColor;
    } else {
      style['--color-card'] = override.bgColor;
    }
    if (applyContainerBox) {
      style.backgroundColor = override.bgColor;
    }
  }

  if (override.textColor) {
    style['--color-ink'] = override.textColor;
    style['--color-light-on-primary'] = override.textColor;
    style.color = override.textColor;
  }

  if (override.accentColor) {
    style['--color-verified-green'] = override.accentColor;
    style['--color-live-dot'] = override.accentColor;
  }

  if (override.borderColor) {
    style['--color-line'] = override.borderColor;
    style['--color-line-subtle'] = override.borderColor;
    if (applyContainerBox) {
      style.borderColor = override.borderColor;
    }
  }

  if (typeof override.borderRadiusPx === 'number') {
    const r = override.borderRadiusPx;
    style['--ui-base-radius'] = `${r}px`;
    style['--radius-md'] = `${r}px`;
    style['--radius-sm'] = `${Math.max(0, r - 2)}px`;
    style['--radius-xs'] = `${Math.max(0, Math.round(r * 0.5))}px`;
    if (applyContainerBox) {
      style.borderRadius = `${r}px`;
    }
  }

  if (typeof override.fontScale === 'number') {
    style['--ui-font-scale'] = String(override.fontScale);
  }

  if (override.fontWeight && override.fontWeight !== 'default') {
    style.fontWeight = Number(override.fontWeight);
  }

  if (typeof override.letterSpacingPx === 'number') {
    style['--ui-letter-spacing'] = `${override.letterSpacingPx}px`;
    style.letterSpacing = `${override.letterSpacingPx}px`;
  }

  if (typeof override.paddingPx === 'number' && applyContainerBox) {
    style.padding = `${override.paddingPx}px`;
  }

  if (override.shadowLevel && override.shadowLevel !== 'default' && applyContainerBox) {
    const shadow = SHADOW_MAP[override.shadowLevel];
    if (shadow) style.boxShadow = shadow;
  }

  const extra = parseSafeCustomCss(override.customCss);
  return { ...(style as React.CSSProperties), ...extra };
}

export function synthesizeCssPreview(config: UiEditorConfig): string {
  const g = config.global;
  const font = FONT_PRESETS.find((f) => f.id === g.fontPreset) ?? FONT_PRESETS[0];
  const iconOpt = ICON_STYLE_OPTIONS.find((i) => i.id === g.iconStyle) ?? ICON_STYLE_OPTIONS[0];
  const lines: string[] = [
    ':root {',
    `  --color-canvas: ${g.canvasColor};`,
    `  --color-card: ${g.cardColor};`,
    `  --color-obsidian-dark: ${g.obsidianColor};`,
    `  --color-ink: ${g.inkColor};`,
    `  --color-ink-secondary: ${g.inkSecondaryColor};`,
    `  --color-line: ${g.lineColor};`,
    `  --color-verified-green: ${g.verifiedGreenColor};`,
    `  --color-live-dot: ${g.liveDotColor};`,
    `  --font-body: ${font.body};`,
    `  --ui-icon-font: ${iconOpt.fontFamily}; /* ${iconOpt.label} (${iconOpt.desc}) */`,
    `  --ui-font-scale: ${g.fontScale};`,
    `  --ui-letter-spacing: ${g.letterSpacingPx}px;`,
    `  --ui-base-radius: ${g.baseRadiusPx}px;`,
    `  --obsidian-grid-opacity: ${g.showObsidianGrid ? '0.055' : '0'};`,
    '}',
  ];

  for (const meta of COMPONENT_META) {
    const ov = config.components[meta.id];
    if (!ov) continue;
    const props: string[] = [];
    if (ov.bgColor) props.push(`  background-color: ${ov.bgColor};`);
    if (ov.textColor) props.push(`  color: ${ov.textColor};`);
    if (ov.accentColor) props.push(`  --color-live-dot: ${ov.accentColor};`);
    if (ov.borderColor) props.push(`  border-color: ${ov.borderColor};`);
    if (typeof ov.borderRadiusPx === 'number') props.push(`  border-radius: ${ov.borderRadiusPx}px;`);
    if (typeof ov.fontScale === 'number') props.push(`  --ui-font-scale: ${ov.fontScale};`);
    if (ov.fontWeight && ov.fontWeight !== 'default') props.push(`  font-weight: ${ov.fontWeight};`);
    if (typeof ov.letterSpacingPx === 'number') props.push(`  letter-spacing: ${ov.letterSpacingPx}px;`);
    if (typeof ov.paddingPx === 'number') props.push(`  padding: ${ov.paddingPx}px;`);
    if (ov.shadowLevel && ov.shadowLevel !== 'default') {
      props.push(`  box-shadow: ${SHADOW_MAP[ov.shadowLevel] ?? 'none'};`);
    }
    if (ov.customCss?.trim()) {
      props.push(`  ${ov.customCss.trim()}`);
    }
    if (props.length > 0) {
      lines.push('');
      lines.push(`/* ${meta.name} */`);
      lines.push(`${meta.selector} {`);
      lines.push(...props);
      lines.push('}');
    }
  }

  for (const [selector, ov] of Object.entries(config.elements ?? {})) {
    const props: string[] = [];
    if (ov.bgColor) props.push(`  background-color: ${ov.bgColor} !important;`);
    if (ov.textColor) props.push(`  color: ${ov.textColor} !important;`);
    if (ov.borderColor) props.push(`  border-color: ${ov.borderColor} !important;`);
    if (typeof ov.borderWidthPx === 'number') {
      props.push(`  border-width: ${ov.borderWidthPx}px !important;`);
      if (ov.borderWidthPx > 0) props.push(`  border-style: solid !important;`);
    }
    if (typeof ov.borderRadiusPx === 'number') {
      props.push(`  border-radius: ${ov.borderRadiusPx}px !important;`);
    }
    if (typeof ov.fontSizePx === 'number') {
      props.push(`  font-size: ${ov.fontSizePx}px !important;`);
      props.push(`  line-height: 1.35 !important;`);
    }
    if (ov.fontWeight && ov.fontWeight !== 'default') {
      props.push(`  font-weight: ${ov.fontWeight} !important;`);
    }
    if (typeof ov.letterSpacingPx === 'number') {
      props.push(`  letter-spacing: ${ov.letterSpacingPx}px !important;`);
    }
    if (typeof ov.paddingPx === 'number') {
      props.push(`  padding: ${ov.paddingPx}px !important;`);
    }
    if (ov.textAlign) {
      props.push(`  text-align: ${ov.textAlign} !important;`);
    }
    if (typeof ov.opacity === 'number') {
      props.push(`  opacity: ${ov.opacity} !important;`);
    }
    if (ov.shadowLevel && ov.shadowLevel !== 'default') {
      props.push(`  box-shadow: ${SHADOW_MAP[ov.shadowLevel] ?? 'none'} !important;`);
    }
    if (ov.customCss?.trim()) {
      for (const decl of ov.customCss.split(';')) {
        const idx = decl.indexOf(':');
        if (idx <= 0) continue;
        const prop = decl.slice(0, idx).trim();
        const val = decl.slice(idx + 1).trim();
        if (!prop || !val || /expression\s*\(|javascript:/i.test(val)) continue;
        props.push(`  ${prop}: ${val}${val.includes('!important') ? '' : ' !important'};`);
      }
    }
    if (props.length > 0) {
      lines.push('');
      lines.push(`/* 元素直改: ${ov.label || selector} */`);
      lines.push(`${selector} {`);
      lines.push(...props);
      lines.push('}');
    }
  }

  if (config.layout && isLayoutCustomized(config.layout)) {
    lines.push('');
    lines.push('/* 模块布局顺序 */');
    config.layout.pageOrder.forEach((id, idx) => {
      const hidden = Boolean(config.layout.hiddenModules[id]);
      lines.push(
        `[data-ui-id="${id}"] { order: ${idx + 1}; /* ${config.layout.moduleColumns[id]}栏${hidden ? ' · 已隐藏' : ''} */ }`
      );
    });
  }

  return lines.join('\n');
}

export function cssColorToHex(color: string, fallback = '#111312'): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!match) return fallback;
  if (match[4] !== undefined && Number(match[4]) === 0) return fallback;
  const toHex = (n: string) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
  return `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}`;
}

export function buildElementSelector(el: HTMLElement): {
  selector: string;
  componentId: EditableComponentId | null;
} {
  const compRoot = el.closest<HTMLElement>('[data-ui-id]');
  const compId = (compRoot?.getAttribute('data-ui-id') as EditableComponentId | null) ?? null;

  if (!compRoot) {
    return { selector: '#app-shell', componentId: null };
  }
  if (el === compRoot) {
    return { selector: `[data-ui-id="${compId}"]`, componentId: compId };
  }
  if (el.id && /^[a-zA-Z][\w-]*$/.test(el.id)) {
    return { selector: `#${el.id}`, componentId: compId };
  }

  const parts: string[] = [];
  let curr: HTMLElement | null = el;
  while (curr && curr !== compRoot) {
    const parent: HTMLElement | null = curr.parentElement;
    if (!parent) break;
    const tag = curr.tagName.toLowerCase();
    const siblings = Array.from(parent.children).filter(
      (c) => c.tagName.toLowerCase() === tag
    );
    if (siblings.length === 1) {
      parts.unshift(tag);
    } else {
      const idx = siblings.indexOf(curr) + 1;
      parts.unshift(`${tag}:nth-of-type(${idx})`);
    }
    curr = parent;
  }

  return {
    selector: `[data-ui-id="${compId}"] > ${parts.join(' > ')}`,
    componentId: compId,
  };
}

export function describeElementTag(el: HTMLElement): string {
  const tag = el.tagName.toLowerCase();
  if (el.classList.contains('material-symbols-outlined')) return '图标';
  if (tag === 'button') return '按钮';
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return '输入框';
  if (tag === 'h1' || tag === 'h2' || tag === 'h3') return '标题';
  if (tag === 'p') return '段落';
  if (tag === 'span') return '文本标签';
  if (tag === 'section' || tag === 'header' || tag === 'article') return '卡片容器';
  return '区块';
}

export function isLeafEditableTextElement(el: HTMLElement): boolean {
  if (el.classList.contains('material-symbols-outlined')) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'svg' || tag === 'path') {
    return false;
  }
  if (el.children.length === 0) {
    return (el.textContent ?? '').trim().length > 0;
  }
  return false;
}

export function synthesizeElementsOnlyCss(elements: Record<string, ElementStyleOverride>): string {
  const blocks: string[] = [];
  for (const [selector, ov] of Object.entries(elements)) {
    const props: string[] = [];
    if (ov.bgColor) props.push(`  background-color: ${ov.bgColor} !important;`);
    if (ov.textColor) props.push(`  color: ${ov.textColor} !important;`);
    if (ov.borderColor) props.push(`  border-color: ${ov.borderColor} !important;`);
    if (typeof ov.borderWidthPx === 'number') {
      props.push(`  border-width: ${ov.borderWidthPx}px !important;`);
      if (ov.borderWidthPx > 0) props.push(`  border-style: solid !important;`);
    }
    if (typeof ov.borderRadiusPx === 'number') {
      props.push(`  border-radius: ${ov.borderRadiusPx}px !important;`);
    }
    if (typeof ov.fontSizePx === 'number') {
      props.push(`  font-size: ${ov.fontSizePx}px !important;`);
      props.push(`  line-height: 1.35 !important;`);
    }
    if (ov.fontWeight && ov.fontWeight !== 'default') {
      props.push(`  font-weight: ${ov.fontWeight} !important;`);
    }
    if (typeof ov.letterSpacingPx === 'number') {
      props.push(`  letter-spacing: ${ov.letterSpacingPx}px !important;`);
    }
    if (typeof ov.paddingPx === 'number') {
      props.push(`  padding: ${ov.paddingPx}px !important;`);
    }
    if (ov.textAlign) {
      props.push(`  text-align: ${ov.textAlign} !important;`);
    }
    if (typeof ov.opacity === 'number') {
      props.push(`  opacity: ${ov.opacity} !important;`);
    }
    if (ov.shadowLevel && ov.shadowLevel !== 'default') {
      props.push(`  box-shadow: ${SHADOW_MAP[ov.shadowLevel] ?? 'none'} !important;`);
    }
    if (ov.customCss?.trim()) {
      for (const decl of ov.customCss.split(';')) {
        const idx = decl.indexOf(':');
        if (idx <= 0) continue;
        const prop = decl.slice(0, idx).trim();
        const val = decl.slice(idx + 1).trim();
        if (!prop || !val || /expression\s*\(|javascript:/i.test(val)) continue;
        props.push(`  ${prop}: ${val}${val.includes('!important') ? '' : ' !important'};`);
      }
    }
    if (props.length > 0) {
      blocks.push(`${selector} {\n${props.join('\n')}\n}`);
    }
  }
  return blocks.join('\n');
}
