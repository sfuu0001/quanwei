/**
 * 食客端入口页（landing）可配置数据 —— 商家端编辑、食客端读取
 * ----------------------------------------------------------------------------
 * 修复审计发现的「商家端改了、入口页根本不读」断层：
 *  - 出摊排期（休摊/延时/备注）
 *  - Hero 卖点、营业时间、主图
 * 全部按 truckId 隔离，落 localStorage 并经 publishDomainChange('truck') 广播，
 * 同页 / 跨标签 / 跨设备均可联动。
 *
 * 2026-12-01 越权审计增强（V4 + V6）：
 *  - V4 写路径鉴权：saveTruckEntryConfig 内嵌 guardTruckWrite（未登录/非归属车拒写并留痕）；
 *  - V6 读路径防御：读出配置统一过 normalizeEntryConfig —— 文案长度钳制、
 *    主图 URL 白名单（https / blob: / 相对路径，禁 javascript: / data:）、
 *    排期数字数组与备注逐项清洗，防 CSS 注入与破版。
 */
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { publishDomainChange } from './realtimeSync';
import { guardTruckWrite } from './truckWriteGuard';
import type { ScheduleMonth } from '../data/truckSchedules';

const ENTRY_CONFIG_KEY = 'obsidian_truck_entry_config';

export interface TruckEntryConfig {
  /** Hero 卖点短语（竖线分隔展示） */
  sellingPoints?: string[];
  /** Hero 营业时间文案 */
  openHours?: string;
  /** Hero 主图 URL（空 = 用默认图） */
  heroImage?: string;
  /** 出摊排期月表（空 = 用静态默认数据） */
  schedule?: ScheduleMonth[];
  /** 今日限量碗数（1-9999；空 = 不展示剩余碗数条，避免假数据） */
  dailyLimit?: number;
  /** 堂食角标随排班自动（P3 显式开关，默认关——现有 businessStatus 手动引擎不受影响） */
  autoStatusFromSchedule?: boolean;
}

/* ---------------- V6 读/写 normalize 防御层 ---------------- */

/** 文案钳制：去控制字符 + 截断（默认 40 字） */
function sanitizeText(raw: unknown, maxLen = 40): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, maxLen);
}

/** 主图 URL 白名单：https / blob: / 站内相对路径；禁 javascript: 与 data:（防注入） */
function sanitizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const s = raw.trim();
  if (!s) return '';
  if (/^https:\/\//i.test(s) || /^blob:/i.test(s)) return s.slice(0, 2048);
  if (/^\/|^\.\//.test(s)) return s.slice(0, 2048);
  return ''; /* 其余协议（javascript:/data:/http: 混合内容等）一律拒绝 */
}

/** 数字日期数组清洗：仅保留 1-31 的整数 */
function sanitizeDayList(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const out = raw
    .map((n) => (typeof n === 'number' && Number.isFinite(n) ? Math.trunc(n) : Number.NaN))
    .filter((n) => n >= 1 && n <= 31);
  return [...new Set(out)];
}

/** 月表清洗：数字字段钳制 + 备注逐条 sanitizeText */
function sanitizeScheduleMonth(raw: unknown): ScheduleMonth | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Partial<ScheduleMonth>;
  const year = Math.trunc(Number(m.year));
  const month = Math.trunc(Number(m.month));
  if (!Number.isFinite(year) || year < 2000 || year > 2100) return null;
  if (!Number.isFinite(month) || month < 1 || month > 12) return null;
  const days = Math.min(Math.max(Math.trunc(Number(m.days)) || 31, 28), 31);
  const firstWeekday = Math.min(Math.max(Math.trunc(Number(m.firstWeekday)) || 1, 1), 7);
  const notes: Record<number, string> = {};
  if (m.notes && typeof m.notes === 'object') {
    for (const [k, v] of Object.entries(m.notes as Record<string, unknown>)) {
      const day = Math.trunc(Number(k));
      const text = sanitizeText(v, 30);
      if (day >= 1 && day <= days && text) notes[day] = text;
    }
  }
  return {
    year, month, days, firstWeekday,
    restDays: sanitizeDayList(m.restDays),
    extendedDays: sanitizeDayList(m.extendedDays),
    notes
  };
}

/** 入口配置 normalize（V6）：读出与写入双端统一走此函数 */
export function normalizeEntryConfig(cfg: unknown): TruckEntryConfig {
  if (!cfg || typeof cfg !== 'object') return {};
  const c = cfg as Partial<TruckEntryConfig>;
  const out: TruckEntryConfig = {};
  if (Array.isArray(c.sellingPoints)) {
    out.sellingPoints = c.sellingPoints.map((s) => sanitizeText(s, 20)).filter(Boolean).slice(0, 6);
  }
  if (c.openHours) out.openHours = sanitizeText(c.openHours, 40);
  if (c.heroImage) {
    const img = sanitizeImageUrl(c.heroImage);
    if (img) out.heroImage = img;
  }
  if (Array.isArray(c.schedule)) {
    const months = c.schedule.map(sanitizeScheduleMonth).filter((m): m is ScheduleMonth => !!m);
    if (months.length) out.schedule = months.slice(0, 24);
  }
  if (c.dailyLimit !== undefined && c.dailyLimit !== null) {
    const n = Math.trunc(Number(c.dailyLimit));
    if (Number.isFinite(n) && n >= 1 && n <= 9999) out.dailyLimit = n;
  }
  if (c.autoStatusFromSchedule === true) out.autoStatusFromSchedule = true;
  return out;
}

/** 排期推算状态（P3 自动档位；仅在商家显式开启时被 LandingPage 采用） */
export interface DerivedDayStatus {
  isOpen: boolean;
  statusLabel: string;
  reopenTime: string;
  /** 当日延时出摊（夜宵延长日） */
  extended: boolean;
}

/**
 * 由出摊排期月表推算当日营业状态：休摊日 → 打烊（明日恢复）；出摊日 → 营业中。
 * 渠道开关（dineInOpen 等）不由排期推算，仍走商家手动引擎。
 */
export function deriveStatusFromSchedule(
  schedule: ScheduleMonth[] | undefined,
  now: Date = new Date()
): DerivedDayStatus | null {
  if (!schedule || !schedule.length) return null;
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const m = schedule.find((s) => s.year === year && s.month === month);
  if (!m) return null;
  const isRest = m.restDays.includes(day);
  const extended = m.extendedDays.includes(day);
  if (isRest) {
    return { isOpen: false, statusLabel: `今日休摊 · 明日恢复`, reopenTime: '明日 10:30 恢复', extended: false };
  }
  return {
    isOpen: true,
    statusLabel: extended ? '今日出摊 · 夜宵延时' : '今日出摊',
    reopenTime: extended ? '延时至 23:30' : '',
    extended
  };
}

/* ---------------- 读取（含 V6 normalize） ---------------- */

/** 读取全部餐车首屏配置（读路径已过 normalize 防御） */
export function getTruckEntryConfigs(): Record<string, TruckEntryConfig> {
  const raw = safeGetStorage<Record<string, TruckEntryConfig>>(ENTRY_CONFIG_KEY, {});
  const out: Record<string, TruckEntryConfig> = {};
  for (const [truckId, cfg] of Object.entries(raw)) {
    out[truckId] = normalizeEntryConfig(cfg);
  }
  return out;
}

/** 读取指定餐车首屏配置（读路径已过 normalize 防御） */
export function getTruckEntryConfig(truckId: string): TruckEntryConfig {
  return getTruckEntryConfigs()[truckId] || {};
}

/** 保存指定餐车首屏配置并广播（商家端调用；V4 写鉴权：未登录/非归属车拒写并审计留痕） */
export function saveTruckEntryConfig(truckId: string, config: TruckEntryConfig): boolean {
  if (!guardTruckWrite(truckId, '餐车首屏配置写入')) return false;
  const all = getTruckEntryConfigs();
  all[truckId] = normalizeEntryConfig(config);
  safeSetStorage(ENTRY_CONFIG_KEY, all);
  publishDomainChange('truck', { scope: 'entryConfig', truckId, config: all[truckId] });
  return true;
}
