/**
 * 商家端 33 个页签 · 接线审计器（v2 · 解析本地 handler 函数体）
 *
 * v1 缺陷：只扫 onClick 那一行，而多数页面写 `onClick={handleX}`，
 * 真正的宿主回调在 `const handleX = () => {...}` 里 → 全部误判为「仅state」。
 *
 * v2：建立本地函数体索引，把 JSX 事件属性 → 被调用函数体（追 2 层）合并取证。
 * 用法：node scripts/merchant-wiring-audit.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'C:/Users/Public/wb-p0-ws';
const SRC = path.join(ROOT, 'src');
const ENTRY = path.join(SRC, 'components/merchant/MerchantSystemView.tsx');
const read = (p) => fs.readFileSync(p, 'utf8');

function matchBrace(code, openIdx, open = '{', close = '}') {
  let depth = 0;
  for (let i = openIdx; i < code.length; i++) {
    const c = code[i];
    if (c === "'" || c === '"' || c === '`') {
      const q = c; i++;
      while (i < code.length && code[i] !== q) { if (code[i] === '\\') i++; i++; }
      continue;
    }
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return i; }
  }
  return -1;
}

function parseTabs(entryCode) {
  const tabs = [];
  const cfg = entryCode.match(/const allTabsConfig[\s\S]*?\n  \];/);
  if (cfg) {
    const re = /\{\s*id:\s*'([^']+)',\s*label:\s*'([^']+)',\s*category:\s*'([^']+)'/g;
    let m;
    while ((m = re.exec(cfg[0]))) tabs.push({ id: m[1], label: m[2], category: m[3], component: null });
  }
  for (const t of tabs) {
    // 同一 tab id 在文件里可能出现多次（className 条件、JSX 渲染块）。
    // 策略：先逐命中点找「紧跟 && <组件」，找不到再用 6000 字窗口兜底。
    let from = 0;
    for (let k = 0; k < 40; k++) {
      const i = entryCode.indexOf(`activeTab === '${t.id}'`, from);
      if (i < 0) break;
      from = i + 1;
      const seg = entryCode.slice(i, i + 800);
      const m = seg.match(/&&\s*\(?\s*<([A-Z][A-Za-z0-9_]*)/);
      if (m) { t.component = m[1]; break; }
    }
    if (!t.component) {
      const i = entryCode.indexOf(`activeTab === '${t.id}'`);
      if (i >= 0) {
        const seg = entryCode.slice(i, i + 6000);
        const m = seg.match(/<([A-Z][A-Za-z0-9_]*)/);
        if (m) t.component = m[1];
      }
    }
  }
  return tabs;
}

function buildComponentIndex(dir) {
  const idx = new Map();
  const walk = (d) => {
    for (const name of fs.readdirSync(d)) {
      const p = path.join(d, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) { if (!/node_modules|\.tmp/.test(name)) walk(p); continue; }
      if (!/\.(tsx|ts)$/.test(name)) continue;
      const base = path.basename(name, path.extname(name));
      if (!idx.has(base)) idx.set(base, p);
    }
  };
  walk(dir);
  return idx;
}

/** 提取 useState 的 setter 名（用于区分本地 state 与外部持久化调用） */
function buildStateSetters(code) {
  const setters = new Set();
  const re = /const\s*\[\s*([A-Za-z_$][\w$]*)\s*,\s*(set[A-Za-z0-9_$]+)\s*\]\s*=\s*useState/g;
  let m;
  while ((m = re.exec(code))) setters.add(m[2]);
  return setters;
}

function buildFuncIndex(code) {
  const fns = new Map();
  const re1 = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*\{/g;
  let m;
  while ((m = re1.exec(code))) {
    const open = code.indexOf('{', m.index);
    const end = matchBrace(code, open);
    if (end > 0) fns.set(m[1], code.slice(open, end + 1));
  }
  const re2 = /function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*(?::[^\{]+)?\{/g;
  while ((m = re2.exec(code))) {
    const open = code.indexOf('{', m.index + m[0].length - 1);
    const end = matchBrace(code, open);
    if (end > 0) fns.set(m[1], code.slice(open, end + 1));
  }
  return fns;
}

const RE_HOST = /\b(on[A-Z][A-Za-z0-9]*)\s*\(/g;
const RE_WRITE = /safeSetStorage\s*\(|localStorage\.setItem\s*\(|\.from\(['"]\w+['"]\)\s*\.(?:insert|update|upsert|delete)|fetch\s*\(/g;
const RE_READ = /safeGetStorage\s*\(|localStorage\.getItem\s*\(/g;
const RE_TOAST = /showToast\s*\(|toast\.(?:info|success|error|warn)\s*\(/g;
const EXCLUDE = new Set(['onClick', 'onChange', 'onSubmit', 'onConfirm', 'onSave', 'onDelete', 'onClose', 'onInput', 'onBlur', 'onFocus', 'onKeyDown']);

/**
 * 业务语义关键词 —— 命中即说明这个动作「应该」改变真实数据。
 * 只改本地 state 就是缺陷；纯开关弹窗/切页/排序属正常 UI 交互。
 */
const RE_BIZ = /保存|提交|删除|确认|沽清|上架|下架|退款|接单|拒单|改价|发放|核销|同步|结算|对账|审批|通过|驳回|入库|出库|盘点|补货|停售|启用|禁用|重置|清空|导入|导出|save|submit|delete|confirm|update|create|publish|approve|reject|refund|settle|sync/i;
/** 纯 UI 交互关键词 */
const RE_UI = /set[A-Z][A-Za-z0-9]*(Modal|Open|Visible|Tab|Page|Filter|Sort|Expand|Collapse|View|Drawer|Active|Selected|Hover|Focus|Index|Query|Search|Keyword)[A-Za-z0-9]*\s*\(/;


function resolveBodies(expr, fns, depth = 2) {
  let text = expr;
  const seen = new Set();
  // 裸标识符（onClick={handleSave}）：先直接取函数体
  const bare = expr.trim().match(/^([A-Za-z_$][\w$]*)$/);
  if (bare && fns.has(bare[1])) {
    seen.add(bare[1]);
    text += '\n' + fns.get(bare[1]);
  }
  for (let d = 0; d < depth; d++) {
    const ids = [...new Set([...text.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]))];
    let added = false;
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const body = fns.get(id);
      if (body) { text += '\n' + body; added = true; }
    }
    if (!added) break;
  }
  return text;
}

function classify(text, expr, stateSetters) {
  const host = [...new Set([...text.matchAll(RE_HOST)].map((m) => m[1]))].filter((n) => !EXCLUDE.has(n));
  const explicitWrites = (text.match(RE_WRITE) || []).length;
  const toasts = (text.match(RE_TOAST) || []).length;
  const allSets = [...new Set([...text.matchAll(/\b(set[A-Z][A-Za-z0-9]*)\s*\(/g)].map((m) => m[1]))];
  const stateSets = allSets.filter((n) => stateSetters.has(n));
  // 不在 useState setter 名单里的 set*/update*/save*/record* 调用 = 外部副作用（业务引擎/持久化）
  const engineWrites = allSets.filter((n) => !stateSetters.has(n)).length;
  // 服务型写入：sync/push/pull/save/upload/submit/execute/... 等动词开头的调用，同样是真实副作用
  const serviceWrites = [...new Set([...text.matchAll(/\b((?:sync|push|pull|save|persist|commit|upload|download|submit|record|dispatch|execute|apply|update|write|store|migrate|restore|backup|deploy|publish|create|delete|remove|insert|upsert|send|notify|handoff|transfer)[A-Z][\w$]*)\s*\(/gi)].map((m) => m[1]))].length;
  const externalWrites = engineWrites + serviceWrites;
  const writes = explicitWrites + externalWrites;
  const sets = stateSets.length;
  const isUiOnly = RE_UI.test(text) && !RE_BIZ.test(text);

  let kind;
  if (host.length > 0) kind = 'host';
  else if (writes > 0) kind = 'persist';
  else if (RE_BIZ.test(text) || (!/^[A-Za-z_$][\w$]*$/.test(expr.trim()) && RE_BIZ.test(expr))) {
    kind = toasts > 0 ? 'toastOnly' : sets > 0 ? 'bizStateOnly' : 'noop';
  } else if (toasts > 0) kind = 'toastOnly';
  else if (sets > 0) kind = isUiOnly ? 'ui' : 'stateOnly';
  else if (/^[A-Za-z_$][\w$]*$/.test(expr.trim())) kind = 'propRef';
  else kind = 'noop';

  return { host, writes, toasts, sets, kind };
}

function auditFile(file) {
  const code = read(file);
  const lines = code.split('\n');
  const fns = buildFuncIndex(code);
  const stateSetters = buildStateSetters(code);
  const rel = path.relative(ROOT, file).split(path.sep).join('/');

  const imports = [...code.matchAll(/import[^;]*?from\s+'(\.\.?\/[^']+)'/g)].map((m) => m[1]);
  const mockImports = [...new Set(imports.filter((s) => /\/data\/|mock/i.test(s)))];
  const storageReads = (code.match(RE_READ) || []).length;
  const storageWrites = (code.match(RE_WRITE) || []).length;
  const useStateCount = (code.match(/useState\s*(<[^>]*>)?\s*\(/g) || []).length;

  const handlers = [];
  const attrRe = /\b(on(?:Click|Change|Submit|Confirm|Save|Delete|Input|Blur|Focus|KeyDown))\s*=\s*\{/g;
  let m;
  while ((m = attrRe.exec(code))) {
    const open = code.indexOf('{', m.index);
    const end = matchBrace(code, open);
    if (end < 0) continue;
    const expr = code.slice(open + 1, end);
    const c = classify(resolveBodies(expr, fns), expr, stateSetters);
    handlers.push({ line: code.slice(0, m.index).split('\n').length, attr: m[1], expr: expr.trim().replace(/\s+/g, ' ').slice(0, 70), ...c });
  }

  const by = (k) => handlers.filter((h) => h.kind === k);
  const flags = [];
  for (const h of by('toastOnly')) flags.push({ type: '假成功（只提示不写入）', line: h.line, detail: `${h.attr}={${h.expr}}` });
  for (const h of by('noop')) {
    if (/stopPropagation|preventDefault/.test(h.expr)) continue;
    flags.push({ type: '空操作', line: h.line, detail: `${h.attr}={${h.expr}}` });
  }
  for (const h of by('bizStateOnly')) flags.push({ type: '业务动作只改本地state', line: h.line, detail: `${h.attr}={${h.expr}}` });
  for (let i = 0; i < lines.length; i++) {
    if (/[¥￥]\s*\{?\s*\d+(\.\d+)?/.test(lines[i]) && !/mock|INITIAL|DEMO|placeholder|示例/i.test(lines[i])) {
      flags.push({ type: '硬编码金额', line: i + 1, detail: lines[i].trim().slice(0, 78) });
    }
  }
  if (storageReads > 0 && handlers.length > 0 && by('host').length === 0 && by('persist').length === 0) {
    flags.push({ type: '只读不写', line: 0, detail: `storage 读 ${storageReads} 次，无任何写出口` });
  }

  return {
    rel, lines: lines.length, mockImports, storageReads, storageWrites, useStateCount,
    total: handlers.length,
    host: by('host').length, persist: by('persist').length,
    stateOnly: by('stateOnly').length, toastOnly: by('toastOnly').length, noop: by('noop').length,
    bizStateOnly: by('bizStateOnly').length, ui: by('ui').length, propRef: by('propRef').length,
    hostNames: [...new Set(by('host').flatMap((h) => h.host))].sort(),
    flags, flagTotal: flags.length,
  };
}

const tabs = parseTabs(read(ENTRY));
const index = buildComponentIndex(path.join(SRC, 'components'));
const results = tabs.map((t) => {
  const file = t.component ? index.get(t.component) : null;
  return { tab: t, file, audit: file ? auditFile(file) : null };
});

const out = [];
out.push('# 商家端 33 页签 · 功能接线审计台账\n');
out.push('生成脚本：`scripts/merchant-wiring-audit.mjs`（静态取证 · 含本地 handler 函数体解析）\n');
out.push('| 判定 | 含义 |');
out.push('|---|---|');
out.push('| 宿主回调 | 最终调到 MerchantSystemView 传入的 `on*`，写真实数据 |');
out.push('| 持久化 | 自己写 localStorage / 云 API |');
out.push('| 仅state | 只改组件内 useState，刷新即丢、不影响其它页面 |');
out.push('| **仅toast** | 只弹提示无任何写入 = **假成功** |');
out.push('| 空操作 | 处理函数既无写入也无提示 |\n');
out.push('| # | 页签 | 组件 | 行数 | 交互 | 宿主回调 | 持久化 | 仅state | **仅toast** | 空操作 | 红旗 |');
out.push('|---|---|---|---|---|---|---|---|---|---|---|');
results.forEach((r, i) => {
  const a = r.audit;
  if (!a) { out.push(`| ${i + 1} | ${r.tab.label} \`${r.tab.id}\` | ⚠未定位 | | | | | | | | |`); return; }
  out.push(`| ${i + 1} | ${r.tab.label} \`${r.tab.id}\` | ${path.basename(a.rel).replace(/\.tsx?$/, '')} | ${a.lines} | ${a.total} | ${a.host} | ${a.persist} | ${a.bizStateOnly > 0 ? '**' + a.bizStateOnly + '**' : 0} | ${a.toastOnly > 0 ? '**' + a.toastOnly + '**' : 0} | ${a.noop} | ${a.ui} | ${a.flagTotal} |`);
});

out.push('\n## 各页实际接到的宿主回调\n');
results.forEach((r) => {
  const a = r.audit;
  if (!a || a.hostNames.length === 0) return;
  out.push(`- **${r.tab.label}**：${a.hostNames.map((n) => '`' + n + '`').join('、')}`);
});

out.push('\n## 红旗明细\n');
for (const r of results) {
  const a = r.audit;
  if (!a || a.flagTotal === 0) continue;
  out.push(`### ${r.tab.label} \`${r.tab.id}\` — \`${a.rel}\`（${a.flagTotal} 项）`);
  for (const f of a.flags.slice(0, 15)) out.push(`- **${f.type}**${f.line ? ` L${f.line}` : ''}：\`${f.detail}\``);
  if (a.flagTotal > 15) out.push(`- …另有 ${a.flagTotal - 15} 项`);
  out.push('');
}

const outPath = path.join(ROOT, '.verify/merchant-wiring-audit.md');
fs.writeFileSync(outPath, out.join('\n'));
console.log('台账:', outPath, '\n');
results.forEach((r, i) => {
  const a = r.audit;
  if (!a) { console.log(String(i + 1).padStart(2) + ' ' + r.tab.label + '  ⚠组件未定位'); return; }
  console.log(
    String(i + 1).padStart(2) + ' ' + r.tab.label.padEnd(9) +
    ' 交互' + String(a.total).padStart(3) +
    ' 宿主' + String(a.host).padStart(3) +
    ' 持久' + String(a.persist).padStart(2) +
    ' state' + String(a.stateOnly).padStart(2) +
    ' toast' + String(a.toastOnly).padStart(2) +
    ' 空' + String(a.noop).padStart(2) +
    ' 红旗' + String(a.flagTotal).padStart(3),
  );
});
