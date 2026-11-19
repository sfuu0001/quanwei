import type { ReceiptCopy, ReceiptContainer, ReceiptNode, TemplateSuite, MechanicalSettings } from '../types/receipt';
import type { BridgeLayoutLine } from '../../../utils/localPrintBridge';
import { textToQrMatrix } from '../../../utils/escpos';

/**
 * 结构树 → 出票行编译器 v3（出票引擎）
 * ---------------------------------------------------------------------------
 * v3 升级（2026-09-30 视口↔纸面偏差排查 30 项收敛后）：
 *   ① 多联别出纸：compileSuiteToLayoutLines 按套系 copies 顺序编译全套联别，
 *      联间走纸分隔（偏差 25）；
 *   ② 正式票模式：{ mode: 'test' | 'production' } —— test 保留测试标注行，
 *      production 去标注（真实交易出票用，偏差 26）；
 *   ③ 纯 rule 行：分割线不再携带 t 字符文本（t+rule 混合是偏差 2 残留），
 *      显式 w:2.5 保证热敏纸上可见（偏差 27）；
 *   ④ 节点级 fontSizePt 优先于 scale 倍率（偏差 16）；
 *   ⑤ textTransform 编译期文本变换 + charSpacingDots 空格模拟（偏差 8）；
 *   ⑥ qrEcc/qrSize 节点参数透传（偏差 19）；
 *   ⑦ 双轨归属：nodeIds.includes || containerId === c.id 与视口对齐（偏差 20）；
 *   ⑧ 套系级 invertTable/tableScale 作用于 GRID（偏差 17）；
 *   ⑨ 容器 2-col row 布局：row 方向节点对折成 l/r 两栏（偏差 15 部分）。
 * v2（meta.lines/subtext/note/price 富数据消费）保持不变。
 * 设计原则：预览里演示的内容必须落进数据，编译器只编数据不编装饰。
 */

const SCALE_TO_SIZE: Record<string, number> = {
  '1x': 1,
  '2x': 1.5,
  '3x': 2,
  '4x': 2,
  '6x': 2.5,
  '8x': 3,
};

const DIVIDER_RULE: Record<string, 'solid' | 'dashed' | 'double'> = {
  solid_1px: 'solid',
  dashed_2x: 'dashed',
  dotted: 'dashed', // 桥端 rule 枚举无点线，点线以虚线表达
  sawtooth: 'dashed',
  none: 'solid',
};

/** 分割线行（纯 rule，无 t 字符文本；w:2.5 @203dpi ≈ 0.31mm 热敏纸上清晰可见） */
function dividerLine(rule: 'solid' | 'dashed' | 'double'): BridgeLayoutLine {
  return { rule, w: 2.5 };
}

/** 节点字号：节点级 fontSizePt 优先（pt），其次 scale 倍率 × 全局基准（偏差 16）
 *  样张保真（2026-09-30）：支持 <1 缩小字号（小标签行），偏差 >5% 即生效 */
function sizeOf(n: ReceiptNode, settings?: MechanicalSettings): number | undefined {
  if (n.fontSizePt && settings?.fontSizePt) {
    const ratio = n.fontSizePt / settings.fontSizePt;
    return Math.abs(ratio - 1) > 0.05 ? ratio : undefined;
  }
  const s = SCALE_TO_SIZE[n.scale] || 1;
  return s > 1 ? s : undefined;
}

/** 字重两级坍缩（偏差 7）：视口同步坍缩，保证所见=所得 */
function weightOf(n: ReceiptNode): boolean | undefined {
  if (n.fontWeight === 'bold' || n.fontWeight === 'black' || n.doubleStrike || n.doubleStrikeG) return true;
  return undefined;
}

/** textTransform 编译期文本变换（偏差 8） */
function applyTransform(text: string, n: ReceiptNode): string {
  switch (n.textTransform) {
    case 'uppercase': return text.toUpperCase();
    case 'lowercase': return text.toLowerCase();
    case 'capitalize': return text.replace(/\b\w/g, (c) => c.toUpperCase());
    default: return text;
  }
}

/** charSpacingDots 空格模拟（偏差 8）：dots@203dpi ≈ 0.125mm，半角空格 ≈ 2 dots */
function applyCharSpacing(text: string, n: ReceiptNode): string {
  if (!n.charSpacingDots || n.charSpacingDots <= 0) return text;
  const spaces = ' '.repeat(Math.min(8, Math.round(n.charSpacingDots / 2)));
  return text.split('').join(spaces);
}

const decorated = (n: ReceiptNode): string =>
  applyCharSpacing(applyTransform(`${n.prefixText || ''}${n.text || ''}${n.suffixText || ''}`.trim(), n), n);

let lines: BridgeLayoutLine[] = [];
const pushLine = (l: BridgeLayoutLine) => lines.push(l);
const pushNode = (l: BridgeLayoutLine, n: ReceiptNode) => lines.push({ ...l, nodeId: n.id });

/** meta 副文案：subtext（随对齐，右对齐节点也右对齐——样张保真 2026-09-30）→ note（跟随其后） */
function renderMetaLines(n: ReceiptNode): void {
  const a = n.align === 'center' ? 'center' : n.align === 'right' ? 'right' : 'left';
  if (n.meta?.subtext) pushNode({ t: n.meta.subtext, a }, n);
  if (n.meta?.note) pushNode({ t: n.meta.note, a }, n);
}

function renderNode(n: ReceiptNode, W: number, suite?: TemplateSuite, settings?: MechanicalSettings): void {
  const bold = weightOf(n);
  const size = sizeOf(n, settings);
  const raw = (n.text || '').trim();
  const text = applyTransform(raw, n);

  if (n.type === 'QR2D') {
    if (text) {
      // 样张保真（2026-09-30）：QR 节点带 meta.lines 时编译为「左文右码」组合行（样张底部签名区版式）
      if (n.meta?.lines?.length) {
        pushNode({
          l: n.meta.lines.map((row) => row.l).filter(Boolean).join('\n'),
          qr: textToQrMatrix(text, n.qrEcc || 'M'),
          qrScale: n.qrSize && n.qrSize > 0 ? n.qrSize : 4,
        }, n);
      } else {
        pushNode({
          qr: textToQrMatrix(text, n.qrEcc || 'M'),
          a: 'center',
          qrScale: n.qrSize && n.qrSize > 0 ? n.qrSize : 4, // 偏差 19：节点 qrSize 透传
        }, n);
      }
    }
    renderMetaLines(n);
    return;
  }
  if (n.type === 'BARCODE') {
    if (text) pushNode({ t: `[ 条码: *${text}* ]`, a: 'center', b: bold }, n); // 偏差 13：条码能力待桥专项
    renderMetaLines(n);
    return;
  }
  if (n.type === 'BMP') {
    pushNode({ t: text || '[ 图示位 ]', a: n.align === 'center' ? 'center' : 'left', b: bold, size, invert: n.invertPrint || undefined }, n); // 偏差 14：图片能力待桥专项
    renderMetaLines(n);
    return;
  }
  if (n.type === 'STAMP') {
    pushNode({ box: true, boxFit: true, boxPadX: 6, boxPadY: 2, radius: 6, t: text || '印章', a: 'center', b: bold, ...styleOf(n) }, n);
    if (n.meta?.price) pushNode({ t: n.meta.price, a: 'right', b: true }, n);
    renderMetaLines(n);
    return;
  }
  if (!text && !n.meta?.lines?.length) return;

  // 结构化子行（meta.lines）：l/r 两栏 + note 小字 + dots 引导点线 —— 预览演示内容已落进数据
  if (n.meta?.lines?.length) {
    if (text) pushNode({ t: text, a: n.align === 'center' ? 'center' : n.align === 'right' ? 'right' : 'left', b: true, size }, n);
    n.meta.lines.forEach((row) => {
      pushNode({ l: row.l, r: row.r, b: row.bold || undefined, dots: row.dots || undefined }, n);
      if (row.note) pushNode({ t: `  ${row.note}`, a: 'left' }, n);
    });
    renderMetaLines(n);
    return;
  }
  if (n.type === 'GRID' && text.includes('\n')) {
    const gridBold = suite?.invertTable ? true : bold; // 偏差 17：套系表格反白令牌
    const gridSize = suite?.tableScale && suite.tableScale !== '1x' ? SCALE_TO_SIZE[suite.tableScale] : undefined;
    text.split('\n').map((s) => s.trim()).filter(Boolean).forEach((row) => {
      const parts = row.split(/\s{2,}|\t/);
      if (parts.length >= 2) pushNode({ l: parts[0], r: parts.slice(1).join('  '), b: gridBold, size: gridSize }, n);
      else pushNode({ t: row, a: 'left', invert: suite?.invertTable || undefined }, n);
    });
    renderMetaLines(n);
    return;
  }
  if (n.meta?.price && n.align !== 'center') {
    pushNode({ l: `${n.prefixText || ''}${text}`, r: n.meta.price, b: bold }, n);
    renderMetaLines(n);
    return;
  }
  if (n.leaderDots) {
    pushNode({ l: `${n.prefixText || ''}${text}`, r: '········', b: bold }, n);
    renderMetaLines(n);
    return;
  }
  if (n.align === 'center') {
    pushNode({ t: decorated(n), a: 'center', b: bold, size, invert: n.invertPrint || undefined, ...styleOf(n) }, n);
  } else if (n.align === 'right') {
    pushNode({ l: n.prefixText || '', r: text, b: bold, size, ...styleOf(n) }, n);
  } else {
    pushNode({ t: decorated(n), a: 'left', b: bold, size, ...styleOf(n) }, n);
  }
  renderMetaLines(n);
}

/**
 * 美学令牌注入（把 7 套模板的「纸面可表达美学」编译为行属性，双通道同时呈现）：
 *   vip_black_gold / black_invert_banner → 反白 + 放大 + 居中（黑金横幅）
 *   stamp_voucher → 虚线描边胶囊（邮票券/副券）
 *   standard_border → 实线描边胶囊
 *   dashed_divider → 虚线分割框
 * CSS 独有效果（渐变/阴影/圆角阴影/serif 视觉差）不在纸面表达域，刻意不注入。
 */
function styleOf(n: ReceiptNode): Partial<BridgeLayoutLine> {
  // 样张保真（2026-09-30）：盒装上下小字随盒注入
  const boxText = {
    ...(n.meta?.boxTop ? { boxTop: n.meta.boxTop } : {}),
    ...(n.meta?.boxBottom ? { boxBottom: n.meta.boxBottom } : {}),
  };
  switch (n.wrapStyle) {
    case 'vip_black_gold':
    case 'black_invert_banner':
      return { invert: true, b: true, a: 'center', size: SCALE_TO_SIZE[n.scale] && SCALE_TO_SIZE[n.scale] > 1.5 ? SCALE_TO_SIZE[n.scale] : 1.5 };
    case 'stamp_voucher':
      return { box: true, boxFit: true, boxPadX: 5, boxPadY: 2, dash: true, radius: 4, a: 'center', ...boxText };
    case 'standard_border':
      return { box: true, boxFit: true, boxPadX: 5, boxPadY: 2, radius: 0, a: 'center', ...boxText };
    case 'dashed_divider':
      return { box: true, boxFit: true, boxPadX: 5, boxPadY: 2, dash: true, radius: 0, a: 'center', ...boxText };
    default:
      return {};
  }
}

function renderContainer(c: ReceiptContainer, nodes: ReceiptNode[], W: number, suite?: TemplateSuite, settings?: MechanicalSettings): void {
  if (c.dividerStyle && c.dividerStyle !== 'none') {
    pushLine(dividerLine(DIVIDER_RULE[c.dividerStyle] || 'solid')); // 偏差 27：纯 rule
  }
  // 偏差 20：双轨归属与视口对齐（nodeIds.includes || containerId）
  const group = nodes.filter((n) => (c.nodeIds ? c.nodeIds.includes(n.id) : false) || n.containerId === c.id);
  // 偏差 15（部分）：2-col row 容器 → 相邻节点对折成 l/r 两栏
  if (c.layoutDirection === 'row' && (c.columnLayout === '2-col-kv' || c.layoutJustify) && group.length >= 2) {
    for (let i = 0; i < group.length; i += 2) {
      const left = group[i];
      const right = group[i + 1];
      pushLine({
        l: applyCharSpacing(applyTransform(left.text || left.name, left), left),
        r: right ? applyCharSpacing(applyTransform(right.text || right.name, right), right) : '',
        b: weightOf(left),
      });
    }
    return;
  }
  group.forEach((n) => renderNode(n, W, suite, settings));
}

export interface CompileOptions {
  /** test = 保留「不作为交易凭证」标注（默认）；production = 真实交易出票（去标注） */
  mode?: 'test' | 'production';
}

export function compileReceiptCopyToLayoutLines(
  copy: ReceiptCopy,
  suite?: TemplateSuite,
  settings?: MechanicalSettings,
  opts: CompileOptions = {}
): BridgeLayoutLine[] {
  lines = [];
  const W = Number(settings?.rollWidth || '80') === 58 ? 32 : 44;
  void W;

  // 样张保真模式（WYSIWYG，2026-09-30）：数据即全部版面，不注入通用票头；
  // 页脚（打印时间/模拟标注）仅在非保真或测试模式保留。
  const isFidelity = !!(copy as { fidelity?: boolean }).fidelity;
  if (!isFidelity) {
    // 票头：联别标题 + 副标题 + 套系徽标
    pushLine({ t: copy.title, a: 'center', b: true, size: 1.5 });
    if (copy.subtitle) pushLine({ t: copy.subtitle, a: 'center' });
    if (suite) pushLine({ t: `「${suite.title}」· ${suite.category}`, a: 'center' });
    pushLine(dividerLine('double'));
  }

  // 结构树直出：按容器分组（保持设计器树序），组间按容器分割线风格
  if (copy.containers && copy.containers.length > 0) {
    copy.containers.forEach((c) => renderContainer(c, copy.nodes, W, suite, settings));
  } else {
    copy.nodes.forEach((n) => renderNode(n, W, suite, settings));
  }

  if (!isFidelity) {
    pushLine(dividerLine('double'));
    pushLine({ t: `打印时间: ${new Date().toLocaleString('zh-CN', { hour12: false })}`, a: 'center' });
    if ((opts.mode || 'test') === 'test') {
      pushLine({ t: '· 模拟出票 · 非交易凭证 ·', a: 'center' });
    }
  }
  return lines;
}

/**
 * 偏差 25 · 多联别出纸引擎：按套系 copies 顺序编译全套联别，
 * 联间走纸分隔（feedLines 空行 + 双分割线 + 下一联标题自然衔接）。
 */
export function compileSuiteToLayoutLines(
  suite: TemplateSuite,
  settings: MechanicalSettings,
  opts: CompileOptions & { activeCopyId?: string } = {}
): BridgeLayoutLine[] {
  const out: BridgeLayoutLine[] = [];
  suite.copies.forEach((copy, idx) => {
    if (idx > 0) {
      // 联间分隔：走纸空行 + 裁切参照双线
      const feed = Math.min(6, Math.max(1, settings.cutFeedRows ?? 4));
      for (let i = 0; i < feed; i++) out.push({ t: ' ' });
      out.push(dividerLine('double'));
      out.push({ t: ' ' });
    }
    const isActive = copy.id === opts.activeCopyId;
    out.push(...compileReceiptCopyToLayoutLines(copy, suite, settings, opts));
    void isActive;
  });
  return out;
}

/** 联别/套系标题 → 出票票别（接线工具条自动联动用） */
export function copyTicketTypeOf(title: string): string {
  const t = title || '';
  if (/对账|交班|班次/.test(t)) return 'shift_settle';
  if (/档口|出品|灶台/.test(t)) return 'kitchen_station';
  if (/后厨|备餐/.test(t)) return 'kitchen';
  if (/传菜|复核|划单/.test(t)) return 'pass_check';
  if (/自提|取餐柜/.test(t)) return 'pickup';
  if (/外卖|配送|专送/.test(t)) return 'delivery';
  if (/堂食|桌台|台位/.test(t)) return 'dine_in';
  return 'customer';
}

export function suiteTicketTypeOf(suiteTitle: string, firstCopyTitle?: string): string {
  return copyTicketTypeOf(firstCopyTitle || suiteTitle);
}
