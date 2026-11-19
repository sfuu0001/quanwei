/**
 * 极简 HTML 白名单清洗（2026-11-19）
 *
 * 用途：券模板 customHtmlCode 在保存前清洗，渲染时再包一层 iframe sandbox 双保险。
 * 策略：只用 DOMParser 走一遍 → 移除危险标签/属性/协议 → 序列化回来。
 * 不追求完美（浏览器端无法做到服务端级隔离），重在拦掉 script 标签、on 事件属性、javascript 协议三大类。
 */

const ALLOWED_TAGS = new Set([
  'DIV', 'SPAN', 'P', 'STRONG', 'B', 'EM', 'I', 'U', 'BR', 'HR',
  'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'SMALL', 'SUB', 'SUP',
  'SVG', 'G', 'PATH', 'CIRCLE', 'RECT', 'LINE', 'POLYGON', 'POLYLINE', 'TEXT', 'DEFS', 'LINEARGRADIENT', 'STOP'
]);

const ALLOWED_ATTR_PREFIX = ['class', 'style', 'viewBox', 'd', 'fill', 'stroke', 'stroke-width',
  'cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'rx', 'ry', 'points', 'xmlns',
  'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'opacity', 'transform',
  'stroke-linecap', 'stroke-linejoin', 'x1', 'x2', 'y1', 'y2', 'offset', 'stop-color'];

const DANGEROUS_URL = /^(javascript|data:text\/html|vbscript):/i;

export function sanitizeCouponHtml(input: string): string {
  const raw = String(input || '').slice(0, 20000); // 20KB 上限
  if (!raw.trim()) return '';
  try {
    const doc = new DOMParser().parseFromString(`<div id="__root">${raw}</div>`, 'text/html');
    const root = doc.getElementById('__root');
    if (!root) return '';

    const walk = (node: Element) => {
      [...node.children].forEach((child) => {
        if (!ALLOWED_TAGS.has(child.tagName.toUpperCase())) {
          // 危险/未知标签：保留文本，丢弃标签
          const text = child.textContent || '';
          if (text.trim()) child.replaceWith(doc.createTextNode(text));
          else child.remove();
          return;
        }
        // 属性白名单
        [...child.attributes].forEach((attr) => {
          const name = attr.name.toLowerCase();
          const ok = ALLOWED_ATTR_PREFIX.some((p) => name === p.toLowerCase()) && !name.startsWith('on');
          if (!ok) { child.removeAttribute(attr.name); return; }
          if ((name === 'fill' || name === 'stroke' || name === 'style') && DANGEROUS_URL.test(attr.value.trim())) {
            child.removeAttribute(attr.name);
          }
        });
        walk(child);
      });
    };
    walk(root);
    return root.innerHTML;
  } catch {
    return '';
  }
}

/** 是否包含会被清洗掉的危险内容（用于 UI 提示） */
export function hasDangerousHtml(input: string): boolean {
  const s = String(input || '');
  return /<script|on\w+\s*=|javascript:/i.test(s);
}
