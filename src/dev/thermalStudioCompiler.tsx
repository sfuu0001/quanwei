/**
 * thermalStudioCompiler.tsx — dev-only 编译器直连页
 * thermal-studio-compiler.html 入口：按 URL 参数 ?suite=5 载入对应套系，
 * 把每联编译为 BridgeLayoutLine[] 挂到 window.__compiledCopies，供脚本直取/POST 打印桥。
 */
import { compileReceiptCopyToLayoutLines } from '../components/thermal-studio/utils/receiptCompiler';
import { TEMPLATE_SUITES, INITIAL_MECHANICAL_SETTINGS } from '../components/thermal-studio/data/receiptTemplates';
import '../index.css';

const params = new URLSearchParams(location.search);
const suiteIdx = Math.max(1, parseInt(params.get('suite') || '5', 10));
const suite = TEMPLATE_SUITES[suiteIdx - 1];

// 允许 URL 覆盖机械参数（与设计器默认一致）
const settings = {
  ...INITIAL_MECHANICAL_SETTINGS,
  fontType: (params.get('font') as any) || suite.fontType,
  fontSizePt: suite.fontSizePt || INITIAL_MECHANICAL_SETTINGS.fontSizePt,
  tableScale: (suite.tableScale as any) || INITIAL_MECHANICAL_SETTINGS.tableScale,
};

const copies = suite.copies.map((copy) => ({
  id: copy.id,
  number: copy.number,
  title: copy.title,
  lines: compileReceiptCopyToLayoutLines(copy, suite, settings, { mode: 'production' }),
}));

(window as any).__suite = suite;
(window as any).__copies = copies;

const el = document.createElement('pre');
el.style.cssText = 'font:11px/1.4 monospace;padding:12px;white-space:pre-wrap;';
el.textContent = `suite: ${suite.title}\ncopies: ${copies.map(c => `#${c.number} ${c.title} (${c.lines.length} lines)`).join('\n        ')}`;
document.body.appendChild(el);
