/**
 * 同步广播缺口扫描（2026-11-09）
 *
 * 目的：找出「写入了共享数据，但没有广播出去」的位置 ——
 *   这些地方商家改了，其它标签页/其它设备不会热更新，只能手动刷新。
 *
 * 判定口径：
 *   1. 扫出所有 safeSetStorage('KEY') / localStorage.setItem('KEY') 写入点
 *   2. 取该写入点所在的函数体（向上找最近的 const/function 定义）
 *   3. 函数体内含 publishDomainChange 或在其调用链上游也算「已接」
 *      —— 这里只做 1 层静态检查，人工复核时再看调用链
 *
 * 用法：node scripts/realtime-broadcast-audit.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'C:/Users/Public/wb-p0-ws';
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, '.verify/realtime-broadcast-audit.md');

const files = [];
const walk = (d) => {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n);
    const st = fs.statSync(p);
    if (st.isDirectory()) { if (!/node_modules|\.tmp/.test(n)) walk(p); continue; }
    if (/\.(ts|tsx)$/.test(n)) files.push(p);
  }
};
walk(SRC);

/** 向上找最近的函数定义起点 */
function findEnclosingFn(code, idx) {
  const before = code.slice(0, idx);
  const patterns = [
    /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:useCallback\s*\(\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*\{/g,
    /function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*(?::[^\{]+)?\{/g,
    /^\s{2}([A-Za-z_$][\w$]*)\s*:\s*(?:async\s*)?\([^)]*\)\s*=>\s*\{/gm,
  ];
  let best = null;
  for (const re of patterns) {
    let m;
    while ((m = re.exec(before))) {
      const start = m.index;
      if (!best || start > best.start) best = { start, name: m[1] };
    }
  }
  if (!best) return { name: '(模块顶层)', start: 0, end: code.length };
  let depth = 0, end = best.start;
  for (let i = code.indexOf('{', best.start); i < code.length; i++) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  return { name: best.name, start: best.start, end };
}

// 同时匹配字面量 key 与「常量 key」（如 safeSetStorage(OVERRIDE_KEY, ...)）
const WRITE_RE = /(?:safeSetStorage|localStorage\.setItem)\s*\(\s*(?:['"`]([\w.:-]+)['"`]|([A-Z][A-Z0-9_]+))/g;

/** 解析文件内的常量 key 定义：const FOO_KEY = 'obsidian_xxx' */
function collectConstKeys(code) {
  const map = new Map();
  const re = /(?:const|let|var)\s+([A-Z][A-Z0-9_]+)\s*(?::[^=]+)?=\s*['"`]([\w.:-]+)['"`]/g;
  let m;
  while ((m = re.exec(code))) map.set(m[1], m[2]);
  return map;
}

/**
 * 是否需要跨端广播。
 * true  = 业务数据：A 处改了，B 处（另一个标签页/另一台设备）必须看到
 * false = 本机/本端偏好：主题、侧栏、分页、视图、登录态、设备指纹等，各端应各自独立
 */
function needsBroadcast(key) {
  // UI 偏好 / 本端状态：不该广播
  if (/^(theme|obsidian_sidebar|obsidian_bottom_nav_locked|obsidian_active_truck_id|obsidian_merchant_selected_truck|obsidian_merchant_active_tab|obsidian_orders_view_mode|obsidian_orders_grid_cols|obsidian_orders_version|obsidian_merchant_marketing_subtab|obsidian_merchant_sidebar_collapsed|urban_radar_feeds_view_mode|obsidian_gear_guide_dismissed|obsidian_quick_call_history|obsidian_user_role|obsidian_user_profile|obsidian_merchant_auto_accept|obsidian_merchant_voice_broadcast|obsidian_kds_auto_voice|obsidian_anti_abuse|obsidian_dispatch_audit)/.test(key)) {
    return false;
  }
  // 其余按业务数据看待
  return true;
}

/** 需要广播的「共享数据」key 分类 */
const DOMAIN_OF = (key) => {
  if (/^obsidian_dish_|^obsidian_truck_dishes/.test(key)) return 'dishes';
  if (/truck_(config|location|business)|business_status/.test(key)) return 'truck';
  if (/order/.test(key)) return 'orders';
  if (/material/.test(key)) return 'materials';
  if (/member|crm/.test(key)) return 'members';
  if (/shift|reservation|refund/.test(key)) return 'shifts';
  if (/inventory|loss|processing/.test(key)) return 'inventory';
  if (/staff|auth|permission/.test(key)) return 'staff';
  if (/coupon|promo|marketing/.test(key)) return 'marketing';
  if (/printer|print_/.test(key)) return 'printer';
  if (/kds|ticket/.test(key)) return 'kds';
  return 'other';
};

const results = [];
for (const f of files) {
  const code = fs.readFileSync(f, 'utf8');
  if (!/safeSetStorage|localStorage\.setItem/.test(code)) continue;
  const constKeys = collectConstKeys(code);
  let m;
  WRITE_RE.lastIndex = 0;
  while ((m = WRITE_RE.exec(code))) {
    const key = m[1] || constKeys.get(m[2]) || `(常量:${m[2]})`;
    const line = code.slice(0, m.index).split('\n').length;
    const fn = findEnclosingFn(code, m.index);
    const body = code.slice(fn.start, fn.end);
    const hasBroadcast = /publishDomainChange/.test(body);
    const need = needsBroadcast(key);
    results.push({
      key,
      domain: DOMAIN_OF(key),
      rel: path.relative(ROOT, f).split(path.sep).join('/'),
      line,
      fn: fn.name,
      broadcast: hasBroadcast,
      need,
    });
  }
}

/* ---------------- 汇总 ---------------- */
const byKey = new Map();
for (const r of results) {
  if (!byKey.has(r.key)) byKey.set(r.key, []);
  byKey.get(r.key).push(r);
}

const missing = results.filter((r) => !r.broadcast && r.need);
const covered = results.filter((r) => r.broadcast);
const localOnly = results.filter((r) => !r.need);

const md = [];
md.push('# 同步广播缺口扫描\n');
md.push(`扫描时间：${new Date().toLocaleString('zh-CN')}`);
md.push(`写入点总数：**${results.length}** ｜ 已广播：**${covered.length}** ｜ **缺失：${missing.length}**\n`);

md.push('## 一、缺失广播的写入点（按业务域分组）\n');
const domains = [...new Set(missing.map((r) => r.domain))].sort();
for (const d of domains) {
  const rows = missing.filter((r) => r.domain === d);
  const keys = [...new Set(rows.map((r) => r.key))];
  md.push(`### ${d}（${rows.length} 处 / ${keys.length} 个 key）`);
  md.push('| key | 文件 | 行 | 所在函数 |');
  md.push('|---|---|---|---|');
  for (const r of rows.slice(0, 40)) md.push(`| \`${r.key}\` | ${r.rel} | ${r.line} | ${r.fn} |`);
  if (rows.length > 40) md.push(`| … | 另有 ${rows.length - 40} 处 | | |`);
  md.push('');
}

md.push('## 二、已接广播的写入点（对照）\n');
md.push('| key | 文件 | 行 | 所在函数 |');
md.push('|---|---|---|---|');
for (const r of covered) md.push(`| \`${r.key}\` | ${r.rel} | ${r.line} | ${r.fn} |`);

md.push('\n## 三、全部 storage key 清单\n');
md.push('| key | 业务域 | 写入点数 | 是否已广播 |');
md.push('|---|---|---|---|');
for (const [key, rows] of [...byKey.entries()].sort()) {
  const anyB = rows.some((r) => r.broadcast);
  md.push(`| \`${key}\` | ${rows[0].domain} | ${rows.length} | ${anyB ? '✓' : '✗'} |`);
}

fs.writeFileSync(OUT, md.join('\n'));
console.log('报告：', OUT);
console.log(`写入点 ${results.length} ｜ 已广播 ${covered.length} ｜ 缺失 ${missing.length}`);
console.log('\n=== 缺失广播的 key（去重）===');
const uniq = [...new Set(missing.map((r) => r.key))];
for (const k of uniq) {
  const n = missing.filter((r) => r.key === k).length;
  console.log(`  ${k.padEnd(46)} ${DOMAIN_OF(k).padEnd(10)} ${n} 处`);
}
