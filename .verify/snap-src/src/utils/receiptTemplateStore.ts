/**
 * 打印小票 · 自定义模板存储 (所见即所得元素级调校)
 * ---------------------------------------------------------------------------
 * 模型：模板 = 一组「元素 key → 覆盖项」。
 *   · 元素 key 由「票别 + 排版行序号」生成，同一票别的排版构建是确定性的，
 *     因此 key 稳定，模板可跨会话复用。
 *   · 覆盖项只记录被改动的字段，未改动的元素沿用美化版排版原值。
 *
 * 持久化：本地即时 (localStorage) + 云端异步 (Tencent CloudBase
 *   obsidian_print_templates, 按 merchantId 归属)，沿用项目既有熔断降级。
 */
import { getCloudbaseApp, ensureCloudbaseAuth, TCB_COLLECTIONS, isBackendCircuitOpen, reportBackendUnavailable } from './cloudbase';
import type { BridgeLayoutLine, BridgePrintStyle } from './localPrintBridge';

export const RECEIPT_TEMPLATE_LOCAL_KEY = 'obsidian_receipt_custom_templates';
export const RECEIPT_ACTIVE_TEMPLATE_KEY = 'obsidian_receipt_active_template';

/** 单个元素的调校覆盖项 */
export interface ReceiptElementOverride {
  /** 字号倍率 (1 = 排版原值) */
  size?: number;
  /** 加粗 */
  b?: boolean;
  /** 对齐 */
  a?: 'left' | 'center' | 'right';
  /** 行距倍率 (1 = 全局行距) */
  lh?: number;
  /** 段前留白 (行高倍数) */
  gapBefore?: number;
  /** 隐藏该元素 */
  hidden?: boolean;
  /** 文案覆盖 */
  text?: string;

  // ---- 外框线 (描边框) ----
  /** 给本来没有外框的元素加上外框线 */
  boxAdd?: boolean;
  /** 去掉该元素已有的外框线 */
  boxRemove?: boolean;
  /** 框线样式 */
  borderStyle?: 'solid' | 'dashed' | 'double';
  /** 框线粗细倍率 (1 = 默认 1.4px) */
  borderWidth?: number;
  /** 圆角半径 (px@203dpi) */
  radius?: number;
  /** 框内左右内边距 (px@203dpi) */
  boxPadX?: number;
  /** 框内上下内边距 (px@203dpi) */
  boxPadY?: number;
  /** 框宽贴合文字 */
  boxFit?: boolean;
  /** 保存时的结构指纹：排版结构变动后可据此重新定位到正确元素，避免静默套错 */
  _fp?: string;
}

export interface ReceiptCustomTemplate {
  id: string;
  name: string;
  /** 所属票别 */
  ticketType: string;
  paperWidthMm: 58 | 80;
  overrides: Record<string, ReceiptElementOverride>;
  /** 该模板绑定的基础排版样式 (字号/边距/纸宽等) */
  baseStyle?: Partial<BridgePrintStyle>;
  /** 归属商家 (云端按此隔离) */
  merchantId?: string;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// 排版行 → 可选元素清单
// ---------------------------------------------------------------------------
export interface ReceiptElementInfo {
  key: string;
  index: number;
  label: string;
  kind: 'text' | 'pair' | 'rule' | 'qr' | 'box' | 'gap' | 'invert';
  preview: string;
  line: BridgeLayoutLine;
}

export function elementKeyOf(ticketType: string, index: number): string {
  return `${ticketType}#${index}`;
}

const slug = (s: string) =>
  s
    .replace(/\n/g, ' ')
    .replace(/[#¥$€\d.,:：%()（）\[\]【】★☆\s]/g, '')
    .slice(0, 10)
    .replace(/[^\w\u4e00-\u9fa5]/g, '') || 'x';

const QTY_RIGHT = /^x\d/;

/**
 * 语义 key —— 内容寻址，而不是位置寻址。
 *   box.堂食桌台联 / pair.商品小计 / text.堂食就餐席位 / items.row~2 / qr / rule.dashed
 * 意义：我改动美化版排版结构（增删行）时，key 不会整体错位；
 *      同指纹的重复元素（多道菜品）用 ~n 序号区分。
 */
export function semanticKeyOf(line: BridgeLayoutLine, counters: Map<string, number>): string {
  let base: string;
  if (line.qr) base = 'qr';
  else if (line.rule) base = `rule.${line.rule}`;
  else if (line.gap !== undefined && line.t === undefined && line.l === undefined && line.qr === undefined) base = 'gap';
  else if (line.invert) base = `invert.${slug(String(line.t ?? ''))}`;
  else if (line.box) base = `box.${slug(String(line.t ?? ''))}`;
  else if (line.l !== undefined || line.r !== undefined) {
    base = QTY_RIGHT.test(String(line.r ?? '')) ? 'items.row' : `pair.${slug(String(line.l ?? ''))}`;
  } else {
    const txt = String(line.t ?? '');
    base = txt.trim().startsWith('↳') ? 'items.opt' : `text.${slug(txt)}`;
  }
  const n = counters.get(base) ?? 0;
  counters.set(base, n + 1);
  return n === 0 ? base : `${base}~${n}`;
}

export function ensureElementKeys(ticketType: string, lines: BridgeLayoutLine[]): BridgeLayoutLine[] {
  const counters = new Map<string, number>();
  return lines.map((ln, i) => (ln.key ? ln : { ...ln, key: semanticKeyOf(ln, counters) }));
}

const clip = (s: string, n = 16) => (s.length > n ? `${s.slice(0, n)}…` : s);

export function describeElements(ticketType: string, lines: BridgeLayoutLine[]): ReceiptElementInfo[] {
  return lines.map((ln, index) => {
    const key = ln.key || elementKeyOf(ticketType, index);
    let kind: ReceiptElementInfo['kind'] = 'text';
    let label = '文本行';
    let preview = '';

    if (ln.qr) {
      kind = 'qr';
      label = '二维码';
      preview = `模块 ${Array.isArray(ln.qr) ? ln.qr.length : 0}×${Array.isArray(ln.qr) ? ln.qr.length : 0}`;
    } else if (ln.rule) {
      kind = 'rule';
      label = '分割线';
      preview = ln.rule === 'double' ? '双线' : ln.rule === 'dashed' ? '虚线' : '实线';
    } else if (ln.gap !== undefined && ln.t === undefined && ln.l === undefined) {
      kind = 'gap';
      label = '留白';
      preview = `${ln.gap} 行高`;
    } else if (ln.box) {
      kind = 'box';
      label = '描边区块';
      preview = clip(String(ln.t || '').replace(/\n/g, ' / '));
    } else if (ln.invert) {
      kind = 'invert';
      label = '反白块';
      preview = clip(String(ln.t || ''));
    } else if (ln.l !== undefined || ln.r !== undefined) {
      kind = 'pair';
      label = '两栏行';
      preview = clip(`${ln.l ?? ''}  ${ln.r ?? ''}`);
    } else {
      kind = 'text';
      label = '文本行';
      preview = clip(String(ln.t || ''));
    }

    return { key, index, label, kind, preview, line: ln };
  });
}

// ---------------------------------------------------------------------------
// 覆盖应用
// ---------------------------------------------------------------------------
/**
 * 结构指纹：描述「这一行是什么」，刻意剔除会随数据变化的内容
 * (单号/金额/时间/数量)，从而在排版结构变动后仍能认出同一元素。
 */
export function lineFingerprint(line: BridgeLayoutLine): string {
  const firstTok = (s: string) =>
    s
      .replace(/\n/g, ' ')
      .replace(/[#¥$€\d.,:：%()（）\[\]【】]/g, '')
      .trim()
      .split(/\s+/)[0]
      .slice(0, 8);
  if (line.qr) return 'qr';
  if (line.rule) return `rule:${line.rule}`;
  if (line.gap !== undefined && line.t === undefined && line.l === undefined) return 'gap';
  if (line.invert) return `invert:${firstTok(String(line.t ?? ''))}`;
  if (line.box) return `box:${firstTok(String(line.t ?? ''))}`;
  if (line.l !== undefined || line.r !== undefined) return `pair:${String(line.l ?? '').slice(0, 10)}`;
  return `text:${firstTok(String(line.t ?? ''))}`;
}

/** 索引 key 在结构变动后可能指向别的元素；用指纹把它搬回正确位置 */
function relocateByFingerprint(
  ticketType: string,
  lines: BridgeLayoutLine[],
  overrides: Record<string, ReceiptElementOverride>
): Record<string, ReceiptElementOverride> {
  const fps = lines.map((l, i) => ({ key: l.key || elementKeyOf(ticketType, i), fp: lineFingerprint(l) }));
  const claimed = new Set<string>();
  const out: Record<string, ReceiptElementOverride> = {};

  for (const [oldKey, ov] of Object.entries(overrides)) {
    const direct = fps.find((f) => f.key === oldKey);
    if (!ov._fp || (direct && direct.fp === ov._fp)) {
      if (direct) claimed.add(direct.key);
      out[oldKey] = ov;
      continue;
    }
    const match = fps.find((f) => f.fp === ov._fp && !claimed.has(f.key));
    if (match) {
      claimed.add(match.key);
      out[match.key] = ov;
    }
    // 找不到同指纹元素 → 丢弃该覆盖，绝不套到错误元素上
  }
  return out;
}
export function applyElementOverrides(
  ticketType: string,
  lines: BridgeLayoutLine[],
  overrides: Record<string, ReceiptElementOverride> | null | undefined
): BridgeLayoutLine[] {
  if (!overrides || Object.keys(overrides).length === 0) return lines;
  const safeOverrides = relocateByFingerprint(ticketType, lines, overrides);
  const out: BridgeLayoutLine[] = [];

  lines.forEach((ln, index) => {
    const key = ln.key || elementKeyOf(ticketType, index);
    const ov = safeOverrides[key];
    if (!ov) {
      out.push(ln);
      return;
    }
    if (ov.hidden) return;
    if (ov.gapBefore && ov.gapBefore > 0) out.push({ gap: ov.gapBefore });

    const merged: BridgeLayoutLine = { ...ln };
    if (ov.size !== undefined) merged.size = ov.size;
    if (ov.b !== undefined) merged.b = ov.b;
    if (ov.a !== undefined) merged.a = ov.a;
    if (ov.lh !== undefined) merged.lh = ov.lh;
    if (ov.text !== undefined) {
      // 只允许改写文本型元素 (分割线/二维码/留白不参与)
      if (merged.t !== undefined) merged.t = ov.text;
      else if (merged.l !== undefined) merged.l = ov.text;
      else if (merged.r !== undefined) merged.r = ov.text;
    }

    // ---- 外框线增删与样式 (作用于任何有文本内容的行) ----
    const canBox = merged.qr === undefined && merged.rule === undefined && (merged.t !== undefined || merged.l !== undefined);
    if (canBox) {
      if (ov.boxRemove) merged.box = false;
      else if (ov.boxAdd) merged.box = true;
      if (merged.box) {
        if (ov.borderStyle === 'dashed') { merged.dash = true; (merged as any).doubleBox = false; }
        else if (ov.borderStyle === 'double') { merged.dash = false; (merged as any).doubleBox = true; }
        else if (ov.borderStyle) { merged.dash = false; (merged as any).doubleBox = false; }
        if (ov.borderWidth !== undefined) merged.w = ov.borderWidth * 1.4;
        if (ov.radius !== undefined) merged.radius = ov.radius;
        if (ov.boxPadX !== undefined) merged.boxPadX = ov.boxPadX;
        if (ov.boxPadY !== undefined) merged.boxPadY = ov.boxPadY;
        if (ov.boxFit !== undefined) merged.boxFit = ov.boxFit;
      }
    }
    out.push(merged);
  });

  return out;
}

// ---------------------------------------------------------------------------
// 本地持久化
// ---------------------------------------------------------------------------
export function loadLocalTemplates(): ReceiptCustomTemplate[] {
  try {
    const raw = localStorage.getItem(RECEIPT_TEMPLATE_LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalTemplates(list: ReceiptCustomTemplate[]): void {
  try {
    localStorage.setItem(RECEIPT_TEMPLATE_LOCAL_KEY, JSON.stringify(list));
  } catch {
    // 隐私模式等写入受限场景静默降级
  }
}

export function getActiveTemplateId(): string | null {
  try {
    return localStorage.getItem(RECEIPT_ACTIVE_TEMPLATE_KEY);
  } catch {
    return null;
  }
}

export function setActiveTemplateId(id: string | null): void {
  try {
    if (id) localStorage.setItem(RECEIPT_ACTIVE_TEMPLATE_KEY, id);
    else localStorage.removeItem(RECEIPT_ACTIVE_TEMPLATE_KEY);
  } catch {
    /* ignore */
  }
}

export function makeTemplateId(): string {
  return `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// ---------------------------------------------------------------------------
// 云端持久化 (Tencent CloudBase · obsidian_print_templates)
// ---------------------------------------------------------------------------
const COLLECTION = TCB_COLLECTIONS.PRINT_TEMPLATES;

interface CloudResult {
  ok: boolean;
  error?: string;
  data?: ReceiptCustomTemplate[];
}

/** 拉取该商家名下的全部自定义模板 */
export async function fetchTemplatesFromCloud(merchantId?: string): Promise<CloudResult> {
  if (isBackendCircuitOpen()) return { ok: false, error: '后端熔断中，已跳过云端拉取' };
  try {
    const auth = await ensureCloudbaseAuth();
    if (!auth.success) return { ok: false, error: '云端鉴权失败: ' + (auth.error || '未登录') };
    const app: any = getCloudbaseApp();
    if (!app) return { ok: false, error: '云开发未初始化' };
    const db = app.database();
    let query = db.collection(COLLECTION);
    if (merchantId) query = query.where({ merchantId });
    const res = await query.limit(200).get();
    const data = (res?.data || []) as ReceiptCustomTemplate[];
    return { ok: true, data };
  } catch (err) {
    reportBackendUnavailable(`collections/${COLLECTION}`, err);
    const msg = (err as any)?.message || (err as any)?.errMsg || String(err);
    return { ok: false, error: '拉取失败: ' + msg + '（集合 ' + COLLECTION + ' 可能未创建或未授权）' };
  }
}

/** 保存/更新单个模板 (存在即覆盖，不存在则新增) */
export async function saveTemplateToCloud(tpl: ReceiptCustomTemplate): Promise<CloudResult> {
  if (isBackendCircuitOpen()) return { ok: false, error: '后端熔断中，已仅写入本地' };
  try {
    const auth = await ensureCloudbaseAuth();
    if (!auth.success) return { ok: false, error: '云端鉴权失败: ' + (auth.error || '未登录') };
    const app: any = getCloudbaseApp();
    if (!app) return { ok: false, error: '云开发未初始化' };
    const db = app.database();
    const col = db.collection(COLLECTION);
    const payload = { ...tpl, updatedAt: new Date().toISOString() };

    const existing = await col.where({ id: tpl.id }).limit(1).get();
    if (existing?.data?.length) {
      await col.doc(existing.data[0]._id).update(payload);
    } else {
      await col.add(payload);
    }
    return { ok: true, data: [payload] };
  } catch (err) {
    reportBackendUnavailable('collections/' + COLLECTION + '.save', err);
    const msg = (err as any)?.message || (err as any)?.errMsg || String(err);
    return { ok: false, error: '保存失败: ' + msg };
  }
}

export async function deleteTemplateFromCloud(id: string): Promise<CloudResult> {
  if (isBackendCircuitOpen()) return { ok: false, error: '后端熔断中，已仅删除本地' };
  try {
    const auth = await ensureCloudbaseAuth();
    if (!auth.success) return { ok: false, error: '云端鉴权失败: ' + (auth.error || '未登录') };
    const app: any = getCloudbaseApp();
    if (!app) return { ok: false, error: '云开发未初始化' };
    const col = app.database().collection(COLLECTION);
    const existing = await col.where({ id }).limit(1).get();
    if (existing?.data?.length) {
      await col.doc(existing.data[0]._id).remove();
    }
    return { ok: true };
  } catch (err) {
    reportBackendUnavailable(`collections/${COLLECTION}.delete`, err);
    return { ok: false, error: (err as Error)?.message || '云端模板删除失败' };
  }
}
