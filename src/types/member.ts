export type TierId = 'L1' | 'L2' | 'L3' | 'L4';

export type PerkKey = 'radar' | 'delivery' | 'support' | 'gift';

export type AccountKey =
  | 'finance'
  | 'device'
  | 'profile'
  | 'payment'
  | 'security'
  | 'dev';

export type AuthTab = 'sms' | 'password' | 'auto' | 'presets';

export type CouponStatus = 'available' | 'claimable' | 'used';

export type TxFilter = '全部' | '充值' | '消费' | '退款';

export type TxType = '消费' | '赠送' | '充值' | '退款';

export type DevLatency = '0ms' | '600ms' | '2000ms';

export type DevPayResult = '成功' | '余额不足' | '超时';

export interface AddressItem {
  id: string;
  label: string;
  contact: string;
  mobile: string;
  text: string;
  isDefault: boolean;
}

export interface TransactionItem {
  id: string;
  title: string;
  time: string;
  amount: number;
  type: TxType;
}

export interface CouponItem {
  id: string;
  title: string;
  desc: string;
  status: CouponStatus;
}

export interface UsedIdentityItem {
  uid: string;
  nickname: string;
  points: number;
  authMethod: string;
  deviceCode: string;
  lastUsedAt: string;
  phone?: string;
}

export interface TierConfig {
  id: TierId;
  shortName: string;
  name: string;
  min: number;
  discount: string;
  mult: string;
  cardTitle: string;
  perkSummary: string;
  icon: string;
}

export interface MemberState {
  isGuest: boolean;
  nickname: string;
  uid: string;
  phone: string;
  birthday: string;
  gender: string;
  authMethod: string;
  points: number;
  balance: number;
  txFilter: TxFilter;
  topupAmount: number;
  deviceCode: string;
  identityAligned: boolean;
  lastAlignedAt: string;
  sameTableSync: boolean;
  notifyOn: boolean;
  giftClaimed: boolean;
  prioritySupportOn: boolean;
  inspectedTier: TierId | null;
  defaultPayment: '微信免密支付' | '支付宝免密支付';
  nopassAuthorized: boolean;
  hasPassword: boolean;
  secSmsVerified: boolean;
  anonymousOrder: boolean;
  autoLoginOn: boolean;
  isAdminDeveloper: boolean;
  devLatency: DevLatency;
  devOffline: boolean;
  devPayResult: DevPayResult;
  addresses: AddressItem[];
  tastePrefs: string[];
  transactions: TransactionItem[];
  coupons: CouponItem[];
  redeemedCodes: string[];
  usedIdentities: UsedIdentityItem[];
}

export const TIERS: TierConfig[] = [
  {
    id: 'L1',
    shortName: 'L1 探索',
    name: 'L1 探索食客',
    min: 0,
    discount: '9.8 折',
    mult: '1.0×',
    cardTitle: 'L1 探索食客卡',
    perkSummary: '满 ¥49 免邮 · 1.0× 积分',
    icon: 'explore',
  },
  {
    id: 'L2',
    shortName: 'L2 领航',
    name: 'L2 城市领航',
    min: 1000,
    discount: '9.5 折',
    mult: '1.1×',
    cardTitle: 'L2 城市领航卡',
    perkSummary: '满 ¥39 免邮 · 1.1× 积分',
    icon: 'rocket_launch',
  },
  {
    id: 'L3',
    shortName: 'L3 黑金',
    name: 'L3 黑金尊享',
    min: 3000,
    discount: '9 折',
    mult: '1.25×',
    cardTitle: 'L3 黑金尊享卡',
    perkSummary: '满 ¥30 免邮 · 1.25× 积分',
    icon: 'workspace_premium',
  },
  {
    id: 'L4',
    shortName: 'L4 主理',
    name: 'L4 传奇主理',
    min: 5000,
    discount: '8.5 折',
    mult: '1.5×',
    cardTitle: 'L4 传奇主理卡',
    perkSummary: '全时段 0 元专送 · 1.5× 积分',
    icon: 'diamond',
  },
];

export const PERK_COPY: Record<PerkKey, { title: string; desc: string }> = {
  radar: { title: '雷达优先排位', desc: '高峰期餐车雷达排位 +30%，到站优先提醒。' },
  delivery: { title: '专送免邮', desc: '实付满 ¥30 自动免全城专送配送费。' },
  support: { title: '1v1 客服', desc: '专属专员 15 秒内接入，支持加急与售后。' },
  gift: { title: '本月礼遇', desc: '每月可领 100 积分与饮品升级券。' },
};

export const GEAR_STEPS = [50, 100, 150, 200, 300, 500, 1000];

export const NOTIFY_STORAGE_KEY = 'obsidian_member_notification_on';
export const MEMBER_STATE_STORAGE_KEY = 'obsidian_member_state_v1';

export function safeGetStorage(key: string, fallback: string): string {
  try {
    const val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

export function safeSetStorage(key: string, val: string): void {
  try {
    localStorage.setItem(key, val);
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function safeRemoveStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function loadMemberState(): MemberState {
  const initial = createInitialMemberState();
  try {
    const raw = localStorage.getItem(MEMBER_STATE_STORAGE_KEY);
    if (!raw) return initial;
    const parsed = JSON.parse(raw) as Partial<MemberState>;
    return {
      ...initial,
      ...parsed,
      addresses: Array.isArray(parsed.addresses) ? parsed.addresses : initial.addresses,
      tastePrefs: Array.isArray(parsed.tastePrefs) ? parsed.tastePrefs : initial.tastePrefs,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : initial.transactions,
      coupons: Array.isArray(parsed.coupons) ? parsed.coupons : initial.coupons,
      redeemedCodes: Array.isArray(parsed.redeemedCodes) ? parsed.redeemedCodes : initial.redeemedCodes,
      usedIdentities: Array.isArray(parsed.usedIdentities) ? parsed.usedIdentities : initial.usedIdentities,
      notifyOn: safeGetStorage(NOTIFY_STORAGE_KEY, String(parsed.notifyOn ?? initial.notifyOn)) === 'true',
    };
  } catch {
    return initial;
  }
}

export function saveMemberState(state: MemberState): void {
  try {
    localStorage.setItem(MEMBER_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function resetMemberStateStorage(): MemberState {
  safeRemoveStorage(MEMBER_STATE_STORAGE_KEY);
  safeRemoveStorage(NOTIFY_STORAGE_KEY);
  return createInitialMemberState();
}

export function createInitialMemberState(): MemberState {
  return {
    isGuest: false,
    nickname: '先锋食客 (8001)',
    uid: 'tcb_u_8001',
    phone: '13800138001',
    birthday: '1996-08-18',
    gender: '保密',
    authMethod: '短信免密',
    points: 3420,
    balance: 286.5,
    txFilter: '全部',
    topupAmount: 200,
    deviceCode: '1cG7-GB',
    identityAligned: true,
    lastAlignedAt: '刚刚 · 本机指纹',
    sameTableSync: true,
    notifyOn: safeGetStorage(NOTIFY_STORAGE_KEY, 'true') === 'true',
    giftClaimed: false,
    prioritySupportOn: true,
    inspectedTier: null,
    defaultPayment: '微信免密支付',
    nopassAuthorized: true,
    hasPassword: true,
    secSmsVerified: false,
    anonymousOrder: false,
    autoLoginOn: true,
    isAdminDeveloper: false,
    devLatency: '0ms',
    devOffline: false,
    devPayResult: '成功',
    addresses: [
      {
        id: 'a1',
        label: '公司',
        contact: '林先生',
        mobile: '13800138001',
        text: '静安区南京西路 1266 号恒隆广场 2 座',
        isDefault: true,
      },
      {
        id: 'a2',
        label: '家',
        contact: '林先生',
        mobile: '13800138001',
        text: '徐汇区衡山路 880 号 402 室',
        isDefault: false,
      },
    ],
    tastePrefs: ['少辣', '不吃香菜'],
    transactions: [
      { id: 'tx1', title: '备长炭烤牛串（堂食）', time: '今天 19:24', amount: -64.0, type: '消费' },
      { id: 'tx2', title: '黑金储值礼遇赠送', time: '11-28 14:10', amount: 30.0, type: '赠送' },
      { id: 'tx3', title: '账户快捷充值', time: '11-28 14:10', amount: 200.0, type: '充值' },
      { id: 'tx4', title: '夜间专送订单退款', time: '11-24 21:45', amount: 42.5, type: '退款' },
    ],
    coupons: [
      { id: 'c1', title: '专送免邮券', desc: '满 ¥30 可用 · 2026.12.31 止', status: 'available' },
      { id: 'c2', title: '烤串立减 ¥10', desc: '满 ¥58 可用 · 堂食外卖通用', status: 'available' },
      { id: 'c3', title: '冰饮升级券', desc: '主食订单免费升大杯', status: 'available' },
      { id: 'c4', title: 'L3 黑金周免邮券', desc: '满 ¥25 可用 · 领取后 7 天内有效', status: 'claimable' },
      { id: 'c5', title: '夜宵满 ¥80 减 ¥15', desc: '21:00–02:00 专享 · 领取后可用', status: 'claimable' },
      { id: 'c6', title: '首单饮品立减 ¥8', desc: '已于 11-20 堂食核销', status: 'used' },
    ],
    redeemedCodes: [],
    usedIdentities: [
      {
        uid: 'tcb_u_8001',
        nickname: '先锋食客 (8001)',
        points: 3420,
        authMethod: '短信免密',
        deviceCode: '1cG7-GB',
        lastUsedAt: '刚刚 · 当前设备',
        phone: '13800138001',
      },
      {
        uid: 'tcb_u_2048',
        nickname: '城市领航 (2048)',
        points: 1450,
        authMethod: '硬件指纹',
        deviceCode: '9K4M-P2',
        lastUsedAt: '3 天前 · 同桌点餐',
        phone: '13800132048',
      },
      {
        uid: 'tcb_u_1024',
        nickname: '探索食客 (1024)',
        points: 120,
        authMethod: '账密登录',
        deviceCode: '4H8T-W9',
        lastUsedAt: '11-22 · 堂食扫码',
        phone: '13800131024',
      },
    ],
  };
}

export function upsertUsedIdentity(
  list: UsedIdentityItem[],
  entry: UsedIdentityItem
): UsedIdentityItem[] {
  return [entry, ...list.filter((item) => item.uid !== entry.uid)];
}

export function deriveTier(points: number): TierConfig {
  let cur = TIERS[0];
  for (const t of TIERS) {
    if (points >= t.min) cur = t;
  }
  return cur;
}

export function getCouponFace(c: CouponItem): { val: string; prefix: string; sub: string } {
  if (c.title.includes('¥20')) return { val: '20', prefix: '¥', sub: '满99减' };
  if (c.title.includes('¥15')) return { val: '15', prefix: '¥', sub: '满80减' };
  if (c.title.includes('¥10')) return { val: '10', prefix: '¥', sub: '满58减' };
  if (c.title.includes('¥8')) return { val: '8', prefix: '¥', sub: '首单减' };
  if (c.title.includes('免邮')) return { val: '免邮', prefix: '', sub: '配送券' };
  if (c.title.includes('升')) return { val: '升杯', prefix: '', sub: '特饮券' };
  if (c.title.includes('赠饮')) return { val: '赠饮', prefix: '', sub: '扫码礼' };
  return { val: '券', prefix: '', sub: '礼遇' };
}

export function maskPhone(phone: string): string {
  return phone && phone.length === 11
    ? `${phone.slice(0, 3)}****${phone.slice(7)}`
    : '138****8001';
}

export function getLatencyMs(latency: DevLatency): number {
  if (latency === '600ms') return 600;
  if (latency === '2000ms') return 2000;
  return 0;
}

export function getActionDelayMs(latency: DevLatency, minMs = 320): number {
  return Math.max(minMs, getLatencyMs(latency));
}

export function waitDelay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}
