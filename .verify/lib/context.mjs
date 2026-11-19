/**
 * 生产上下文派生库（共享）
 * 编号: MTH-FE-2026-001 第一定律「上下文保真」的公共实现
 *
 * 被 context-probe.mjs 与 action-audit.mjs 共用，避免派生逻辑复制粘贴后各自漂移。
 * 核心原则：**生产上下文一律从生产源码派生，禁止手工抄写。**
 */
import * as fs from 'fs';
import * as path from 'path';

/** 从 index.html 派生 <head> 上下文（字体/样式外链 + viewport） */
export function deriveHeadContext(root) {
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const links = [...indexHtml.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const keep = links.filter(
    (l) => /fonts\.(googleapis|gstatic)\.com/i.test(l) || /rel=["']stylesheet["']/i.test(l)
  );
  const viewport = indexHtml.match(/<meta\s+name=["']viewport["'][^>]*>/i);
  return {
    links: keep,
    viewport: viewport ? viewport[0] : '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
  };
}

/**
 * 从 MerchantSystemView 派生祖先容器类名链。
 * 注意：wrapper 的 className 模板字符串**跨行**，必须全文件跨行匹配。
 */
export function deriveWrapperClass(root) {
  const msvPath = path.join(root, 'src/components/merchant/MerchantSystemView.tsx');
  if (!fs.existsSync(msvPath)) return null;
  const src = fs.readFileSync(msvPath, 'utf8');
  const tpl = src.match(/className=\{`([^`]*merchant-workspace-readable[^`]*)`\}/s);
  if (tpl) return tpl[1].replace(/\$\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
  const lit = src.match(/className="([^"]*merchant-workspace-readable[^"]*)"/);
  return lit ? lit[1].trim() : null;
}

/** 发现可用的无头浏览器 */
export function findBrowser() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('未找到 Chrome/Edge。请设置环境变量 CHROME_PATH。');
}

/** 生成生产保真的临时入口 HTML */
export function buildProbeHtml({ title, scriptSrc, headScript = '' }) {
  const { links, viewport } = deriveHeadContext(process.cwd());
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    ${viewport}
    <title>${title}</title>
    <!-- 以下外链由 .verify/lib/context.mjs 自动提取自 index.html，禁止手工维护 -->
${links.map((l) => '    ' + l).join('\n')}
    <style>html,body{margin:0;padding:0;background:#f9f9f9}</style>
${headScript ? '    ' + headScript : ''}
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/${scriptSrc}"></script>
  </body>
</html>
`;
}
