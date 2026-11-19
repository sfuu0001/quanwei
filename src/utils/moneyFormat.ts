/**
 * moneyFormat —— 全站金额格式化与「金额字段条件」唯一真源
 * ============================================================================
 * 为什么需要它：全站 1290 处 `¥` 由 13 种互不统一的写法拼装（`toFixed(2)` 322 处、
 * 裸插值 89 处、`toFixed(1)` 61 处…），且没有任何统一入口。任何「全局金额动效」
 * 都必须先有一个可复用的金额解析/格式化内核，否则只会把 13 种写法固化成 13 种动效。
 *
 * 本文件只含**纯函数**（无 React、无 DOM 副作用；DOM 判定函数做了环境守卫），
 * 因此可直接被 node 单测：`node src/utils/moneyFormat.ts` 之外的测试脚本。
 *
 * 铁律遵循（AGENTS.md）：
 *   - 零等宽：金额使用 Space Grotesk + tabular-nums（见 index.css:426-456），
 *     本文件不引入任何等宽字体；
 *   - 不与金额计算/写回路径耦合：本文件**只读**数值，绝不修改金额。
 * ============================================================================
 */

/* ============================================================================
   一、金额字段条件（结构 + 内容 + 排除）—— 与 index.css 的自动字体规则同源
   ============================================================================ */

/** 结构条件：与 `src/index.css:426-456` 的金额字体自动匹配规则保持一致 */
export const MONEY_FIELD_SELECTOR = [
  '.amount-text',
  '.font-amount',
  '.font-price',
  '.price-text',
  '.price-tag',
  '.price-value',
  '.currency-amount',
  '.font-price-grotesk',
  '[data-amount="true"]',
  '[data-amount="roll"]',
  '[id*="Amount"]',
  '[id*="amount"]',
  '[id*="Price"]',
  '[id*="price"]',
  '[id*="Subtotal"]',
  '[id*="subtotal"]',
  '[id*="DeliveryFee"]',
  '[id*="deliveryFee"]',
  '[id*="Discount"]',
  '[id*="discount"]',
  '[id*="Balance"]',
  '[id*="balance"]',
  '[id*="Revenue"]',
  '[id*="revenue"]'
].join(',');

/** 排除条件：这些子树永不参与（输入框/代码/显式关闭/我们自己产出的视图） */
export const MONEY_SKIP_SELECTOR = [
  '[data-money-counter="off"]',
  'input',
  'textarea',
  'select',
  'option',
  'script',
  'style',
  'code',
  'pre',
  'kbd',
  '[contenteditable="true"]',
  '[data-mc-view]'
].join(',');

/**
 * 内容条件 A：整段文本就是一个金额（允许两侧空白与常见前后缀）。
 * 使用场景：判定「这个节点是不是金额字段」。
 */
export const MONEY_TEXT_RE =
  /^\s*([+\-±])?\s*([¥￥])?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s*(元)?\s*$/;

/**
 * 内容条件 B：整段文本只是一个数字（金额的数字核心，可能是 `¥` 与数字被拆成
 * 两个节点时的那一半）。这是全局动效真正改写的目标节点。
 */
export const NUMERIC_TEXT_RE = /^([+\-±]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;

/** 解析结果 */
export interface MoneyParts {
  /** 显示用前缀（货币符号，如 ¥ / ￥） */
  currency: string;
  /** 显示用符号（+ / - / ±），无则空串 */
  sign: string;
  /** 原文本是否千分位分组 */
  thousands: boolean;
  /** 原文本小数位（0~2） */
  decimals: number;
  /** 显示用后缀（如 元） */
  suffix: string;
  /** 数值（含符号） */
  value: number;
}

/** 解析一段金额文本 → 结构；不是金额返回 null。 */
export function parseMoneyText(raw: string): MoneyParts | null {
  const text = (raw ?? '').trim();
  if (!text) return null;
  const m = MONEY_TEXT_RE.exec(text) ?? NUMERIC_TEXT_RE.exec(text);
  if (!m) return null;

  const sign = m[1] ?? '';
  const currency = m[2] ?? '';
  const intPart = m[3] ?? '0';
  const decimals = m[4] ? m[4].length : 0;
  const suffix = (m[5] ?? '').trim();
  const bare = intPart.replace(/,/g, '');
  const value = Number(`${sign === '-' ? '-' : ''}${bare}${m[4] ? `.${m[4]}` : ''}`);
  if (!Number.isFinite(value)) return null;

  return {
    currency,
    sign,
    thousands: intPart.includes(','),
    decimals,
    suffix,
    value
  };
}

/* ============================================================================
   二、格式化内核（全站唯一入口）
   ============================================================================ */

/** 分位安全取整：Counter 的滚轮是 floor 语义，必须在入口先落到分。
 *  用 e 记数法位移规避 `1.005 * 100 = 100.49999999999999` 这类浮点陷阱
 *  （裸 `Math.round(x*100)/100` 会把 1.005 变成 1.00）。 */
export function roundToCents(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (Math.abs(n) >= 1e15) return n; // 超出分精度意义，原样返回
  return Number(`${Math.round(Number(`${n}e2`))}e-2`);
}

function group(intText: string): string {
  return intText.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export interface FormatMoneyOptions {
  /** 小数位，默认 2 */
  decimals?: number;
  /** 千分位，默认 true */
  thousands?: boolean;
  /** 货币前缀，默认 '¥'；传 '' 不渲染 */
  currency?: string;
  /** 符号策略，默认 'auto'（负数带 -, 正数不带 +） */
  sign?: 'auto' | 'always' | 'never';
  /** 后缀（如 元） */
  suffix?: string;
}

/**
 * 统一金额格式化：`¥1,280.50`。
 * 这是全站**唯一**应收敛到的格式化入口（替代 13 种内联写法）。
 */
export function formatMoney(value: number, options: FormatMoneyOptions = {}): string {
  const { decimals = 2, thousands = true, currency = '¥', sign = 'auto', suffix = '' } = options;
  const safe = roundToCents(value);
  const abs = Math.abs(safe);
  const [intRaw, decRaw = ''] = abs.toFixed(Math.max(0, Math.min(2, decimals))).split('.');
  const intText = thousands ? group(intRaw) : intRaw;
  const decText = decimals > 0 ? `.${(decRaw + '0'.repeat(decimals)).slice(0, decimals)}` : '';
  const signText = safe < 0 ? '-' : sign === 'always' && safe > 0 ? '+' : '';
  return `${signText}${currency}${intText}${decText}${suffix}`;
}

/**
 * 「按原位样式」格式化：保持该字段原本的货币符号 / 千分位 / 小数位 / 后缀，
 * 只替换数字本身。全局动效逐帧调用它，因此绝不能改变原有排版。
 */
export function formatMoneyLike(value: number, like: MoneyParts): string {
  const safe = roundToCents(value);
  const decimals = Math.max(like.decimals, decimalsNeeded(safe));
  const abs = Math.abs(safe);
  const [intRaw, decRaw = ''] = abs.toFixed(Math.min(2, decimals)).split('.');
  const intText = like.thousands ? group(intRaw) : intRaw;
  const decText = decimals > 0 ? `.${(decRaw + '0'.repeat(decimals)).slice(0, decimals)}` : '';
  // 符号随动画值变化（-5 → 5 时负号必须消失）；货币符号恒随原样保留
  const signText = safe < 0 ? '-' : like.sign === '+' ? '+' : '';
  return `${signText}${like.currency}${intText}${decText}${like.suffix}`;
}

/** 该数值至少需要几位小数才不丢精度（最多 2 位）；按字符串判定，规避浮点误差 */
export function decimalsNeeded(value: number): number {
  const text = Math.abs(roundToCents(value)).toFixed(2);
  if (text.endsWith('00')) return 0;
  if (text.endsWith('0')) return 1;
  return 2;
}

/* ============================================================================
   三、DOM 判定（环境守卫，服务端/测试环境安全返回 false）
   ============================================================================ */

const hasDom = () => typeof window !== 'undefined' && typeof document !== 'undefined';

/** 该元素是否**满足金额字段条件**（结构 + 内容 + 未被排除） */
export function isMoneyFieldElement(el: Element | null): boolean {
  if (!hasDom() || !el || !(el instanceof Element)) return false;
  if (!el.matches(MONEY_FIELD_SELECTOR)) return false;
  if (el.closest(MONEY_SKIP_SELECTOR)) return false;
  const text = el.textContent ?? '';
  // 内容条件：整段文本就是一个金额（拒绝「订单 ¥128.50 已支付」这类散文）
  return MONEY_TEXT_RE.test(text);
}

/**
 * 找出该金额字段里**唯一的数字文本节点**（全局动效的改写目标）。
 * 只认「一个文本节点」，从而天然避开跨节点拆分的复杂结构：
 *   `¥<span>{x}</span>`  → 命中 span 内的数字节点（¥ 保持原位不动）
 *   `{`¥${x.toFixed(2)}`}` → 命中整个文本节点（含 ¥，前缀被保留）
 * 返回 null 表示结构不安全，跳过（绝不为了动效去重排 React 的 DOM）。
 */
export function findMoneyTextNode(el: Element): Text | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let hit: Text | null = null;
  let node = walker.nextNode() as Text | null;
  while (node) {
    // 用 parseMoneyText 统一判定：既能吃下 `¥128.50`（单节点整串），
    // 也能吃下 `88.00`（`¥` 与数字被拆成两个节点时的数字半边）；
    // 纯符号节点（如单独的 `¥`）解析为 null，天然被排除。
    if (parseMoneyText(node.data ?? '') !== null) {
      if (hit) return null; // 多个金额文本节点 → 结构不确定，放弃（宁可不动效，不可乱改）
      hit = node;
    }
    node = walker.nextNode() as Text | null;
  }
  return hit;
}

/** 是否应当使用「静态文本」（用户偏好减少动效 / 环境显式关闭） */
export function prefersStaticMoney(): boolean {
  if (!hasDom()) return true;
  const w = window as unknown as { __DISABLE_MONEY_COUNTER__?: boolean };
  if (w.__DISABLE_MONEY_COUNTER__) return true;
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
