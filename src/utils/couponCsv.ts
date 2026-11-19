/**
 * 优惠券 CSV 导入解析（2026-11-19）
 *
 * 与导出格式严格对齐（见 MerchantCouponsView 的「导出 CSV」按钮）：
 * 券码,标题,类型,面额,门槛,封顶,发行量,已领,已核销,截止日,状态,专属性,允许自助领取,首访弹窗
 *
 * 解析要求：
 *  · 支持 BOM / CRLF / 引号包裹 / 双引号转义
 *  · 逐行校验并回报行号与原因（不静默丢行）
 *  · 券码在库内重复 → 标记为错误（避免静默覆盖）
 */
import type { CouponItem, CouponType } from '../types/coupon';

export const COUPON_CSV_HEADER = [
  '券码', '标题', '类型', '面额', '门槛', '封顶', '发行量',
  '已领', '已核销', '截止日', '状态', '专属性', '允许自助领取', '首访弹窗'
];

export interface CsvCouponRow {
  code: string;
  title: string;
  couponType: CouponType;
  discountValue: number;
  minSpend: number;
  maxDiscountCap?: number;
  totalQuantity: number;
  issuedCount: number;
  usedCount: number;
  expireDate: string;
  status: 'active' | 'paused' | 'ended';
  truckScopeType: 'all_trucks' | 'specific_trucks';
  claimable: boolean;
  showOnFirstVisit: boolean;
}

export interface CsvParseError {
  line: number; // 从 1 开始，表头为第 1 行
  message: string;
}

export interface CsvParseResult {
  rows: CsvCouponRow[];
  errors: CsvParseError[];
  totalLines: number;
}

const TYPE_MAP: Record<string, CouponType> = {
  amount_cut: 'amount_cut',
  no_threshold: 'no_threshold',
  discount_percent: 'discount_percent',
  delivery_free: 'delivery_free',
  满额立减券: 'amount_cut',
  无门槛立减券: 'no_threshold',
  折扣券: 'discount_percent',
  打折: 'discount_percent',
  免配送费券: 'delivery_free'
};

const STATUS_MAP: Record<string, 'active' | 'paused' | 'ended'> = {
  active: 'active', paused: 'paused', ended: 'ended',
  上线: 'active', 发放中: 'active', 在售: 'active',
  暂停: 'paused', 已暂停: 'paused',
  结束: 'ended', 已结束: 'ended'
};

/** 拆分一行 CSV（支持引号包裹与转义） */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; }
        else inQuote = false;
      } else cur += ch;
    } else if (ch === '"') {
      inQuote = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

const isYes = (v: string) => ['是', 'y', 'yes', 'true', '1'].includes(String(v).toLowerCase());

/**
 * 解析 CSV 文本
 * @param existingCodes 库内已有券码（用于重复检测）
 */
export function parseCouponCsv(text: string, existingCodes: string[] = []): CsvParseResult {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const lines = clean.split(/\r\n|\n|\r/).filter((l) => l.trim().length > 0);
  const rows: CsvCouponRow[] = [];
  const errors: CsvParseError[] = [];
  const existing = new Set(existingCodes.map((c) => String(c).toUpperCase()));
  const seenInFile = new Set<string>();

  if (lines.length === 0) {
    return { rows, errors: [{ line: 0, message: '文件为空' }], totalLines: 0 };
  }

  const header = splitCsvLine(lines[0]);
  const idx = (name: string) => header.indexOf(name);
  const need = ['券码', '标题', '类型', '面额'];
  const missing = need.filter((k) => idx(k) < 0);
  if (missing.length > 0) {
    return {
      rows, totalLines: lines.length,
      errors: [{ line: 1, message: `表头缺少必需列：${missing.join('、')}（正确表头：${COUPON_CSV_HEADER.join(',')}）` }]
    };
  }

  for (let i = 1; i < lines.length; i++) {
    const lineNo = i + 1;
    const cells = splitCsvLine(lines[i]);
    const get = (name: string) => {
      const k = idx(name);
      return k >= 0 && k < cells.length ? cells[k] : '';
    };

    const code = get('券码');
    const title = get('标题');
    const rawType = get('类型');
    const rawValue = get('面额');
    const rawMin = get('门槛');
    const rawCap = get('封顶');
    const rawTotal = get('发行量');
    const rawIssued = get('已领');
    const rawUsed = get('已核销');
    const rawExpire = get('截止日');
    const rawStatus = get('状态');
    const rawScope = get('专属性');
    const rawClaimable = get('允许自助领取');
    const rawFirst = get('首访弹窗');

    if (!code) { errors.push({ line: lineNo, message: '券码为空' }); continue; }
    if (!title) { errors.push({ line: lineNo, message: `券【${code}】标题为空` }); continue; }

    const upper = code.toUpperCase();
    if (existing.has(upper)) { errors.push({ line: lineNo, message: `券码【${code}】已存在，跳过` }); continue; }
    if (seenInFile.has(upper)) { errors.push({ line: lineNo, message: `券码【${code}】在本文件内重复` }); continue; }

    const couponType = TYPE_MAP[rawType];
    if (!couponType) { errors.push({ line: lineNo, message: `券码【${code}】类型【${rawType}】无法识别` }); continue; }

    const discountValue = Number(rawValue);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      errors.push({ line: lineNo, message: `券码【${code}】面额【${rawValue}】不是正数` }); continue;
    }
    if (couponType === 'discount_percent' && (discountValue <= 0 || discountValue > 1)) {
      errors.push({ line: lineNo, message: `券码【${code}】折扣需为 0~1 之间的小数（当前 ${rawValue}）` }); continue;
    }

    const minSpend = rawMin === '' ? 0 : Number(rawMin);
    if (!Number.isFinite(minSpend) || minSpend < 0) {
      errors.push({ line: lineNo, message: `券码【${code}】门槛【${rawMin}】不是非负数` }); continue;
    }
    const maxDiscountCap = rawCap === '' ? undefined : Number(rawCap);
    if (maxDiscountCap !== undefined && (!Number.isFinite(maxDiscountCap) || maxDiscountCap < 0)) {
      errors.push({ line: lineNo, message: `券码【${code}】封顶【${rawCap}】不是非负数` }); continue;
    }

    const totalQuantity = rawTotal === '' ? 0 : Math.floor(Number(rawTotal));
    if (!Number.isFinite(totalQuantity) || totalQuantity < 0) {
      errors.push({ line: lineNo, message: `券码【${code}】发行量【${rawTotal}】不是非负整数` }); continue;
    }
    const issuedCount = rawIssued === '' ? 0 : Math.floor(Number(rawIssued));
    const usedCount = rawUsed === '' ? 0 : Math.floor(Number(rawUsed));
    if (!Number.isFinite(issuedCount) || issuedCount < 0 || !Number.isFinite(usedCount) || usedCount < 0) {
      errors.push({ line: lineNo, message: `券码【${code}】已领/已核销计数不是非负整数` }); continue;
    }
    if (usedCount > issuedCount) {
      errors.push({ line: lineNo, message: `券码【${code}】已核销(${usedCount})大于已领(${issuedCount})` }); continue;
    }

    const expireDate = rawExpire || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expireDate)) {
      errors.push({ line: lineNo, message: `券码【${code}】截止日期【${rawExpire}】格式应为 YYYY-MM-DD` }); continue;
    }

    const status = STATUS_MAP[rawStatus] || 'active';
    const truckScopeType = rawScope === '限定餐车' ? 'specific_trucks' : 'all_trucks';

    seenInFile.add(upper);
    rows.push({
      code: upper,
      title,
      couponType,
      discountValue,
      minSpend,
      maxDiscountCap,
      totalQuantity,
      issuedCount,
      usedCount,
      expireDate,
      status,
      truckScopeType,
      claimable: isYes(rawClaimable),
      showOnFirstVisit: isYes(rawFirst)
    });
  }

  return { rows, errors, totalLines: lines.length };
}

/** 导入行 → 券模板对象（补齐模型必填字段） */
export function rowToCouponItem(row: CsvCouponRow): CouponItem {
  return {
    id: `cp-import-${Date.now()}-${row.code.replace(/[^A-Z0-9]/gi, '').slice(0, 8)}-${Math.random().toString(36).slice(2, 6)}`,
    code: row.code,
    title: row.title,
    couponType: row.couponType,
    discountValue: row.discountValue,
    minSpend: row.minSpend,
    maxDiscountCap: row.maxDiscountCap,
    scopeType: 'all_dishes',
    timeSlotType: 'all_day',
    dayRestriction: 'all_week',
    designStyle: 'black_gold',
    truckScopeType: row.truckScopeType,
    applicableTruckIds: row.truckScopeType === 'specific_trucks' ? [] : ['truck-01', 'truck-02', 'truck-03', 'truck-04'],
    applicableTruckNames: [],
    totalQuantity: row.totalQuantity,
    issuedCount: row.issuedCount,
    usedCount: row.usedCount,
    status: row.status,
    allowStackWithActivity: true,
    allowStackWithVIP: true,
    perUserLimit: 3,
    claimable: row.claimable,
    showOnFirstVisit: row.showOnFirstVisit,
    expireDate: row.expireDate,
    createdAt: new Date().toISOString().substring(0, 10)
  } as CouponItem;
}

/** 生成导入模板（表头 + 1 行示例） */
export function buildCouponCsvTemplate(): string {
  const sample: CouponItem = {
    id: 'cp-template', code: 'UR-TEMPLATE', title: '示例券（可删除本行后导入）',
    couponType: 'no_threshold', discountValue: 5, minSpend: 0,
    scopeType: 'all_dishes', timeSlotType: 'all_day', dayRestriction: 'all_week',
    designStyle: 'black_gold', totalQuantity: 500, issuedCount: 0, usedCount: 0,
    status: 'active', expireDate: '2026-12-31', createdAt: '2026-11-19'
  } as CouponItem;
  const row = [
    sample.code, sample.title, sample.couponType, String(sample.discountValue), String(sample.minSpend),
    '', String(sample.totalQuantity), '0', '0', sample.expireDate, sample.status,
    '全车队通用', '否', '否'
  ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',');
  return '\uFEFF' + [COUPON_CSV_HEADER.map((h) => `"${h}"`).join(','), row].join('\n');
}
