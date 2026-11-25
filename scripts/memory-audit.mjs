#!/usr/bin/env node
/**
 * memory-audit.mjs — 记忆单一真源自检
 *
 * 检查项：
 *   1. 唯一性：除项目外，其他工作区的 MEMORY.md 必须是「指针/已迁移」形态
 *   2. 凭证：记忆与文档里不得出现明文 wbpk_ / LTAI
 *   3. 版本控制：项目记忆必须已被 git 跟踪（且未被忽略）
 *   4. 工作树：脏树会导致 deploy-prod.sh 拒发
 *   5. 日志日期：文件名与内容跨天过多 → 提示拆分
 *
 * 用法：node scripts/memory-audit.mjs [--quiet]
 * 退出码：0 = 全部通过（可含 WARN）；1 = 存在 FAIL
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(__dirname, '..');
const projectMemory = path.join(project, '.workbuddy', 'memory');
const home = process.env.USERPROFILE || process.env.HOME || '';
const wbRoot = path.join(home, 'WorkBuddy');
const archiveDocs = 'C:/Users/Public/WBShared/流动餐车-UrbanRadar-3210基准版/03-文档';

const results = [];
const add = (level, name, detail) => results.push({ level, name, detail });
const ok = (n, d = '') => add('PASS', n, d);
const warn = (n, d = '') => add('WARN', n, d);
const fail = (n, d = '') => add('FAIL', n, d);

const CRED = /(wbpk_[A-Za-z0-9]{8,})|(LTAI[A-Za-z0-9]{8,})/g;
const isStub = (text) => /已迁移|勿写|指针|不再保存/.test(text.slice(0, 1200));

function readHead(p, n = 1500) {
  try { return fs.readFileSync(p, 'utf8').slice(0, n); } catch { return ''; }
}

function walk(dir, out = [], depth = 0) {
  if (depth > 6 || !fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out, depth + 1);
    else if (/\.md$/i.test(e.name)) out.push(p);
  }
  return out;
}

// ---------- 1. 唯一性 ----------
const candidates = [];
if (fs.existsSync(projectMemory)) candidates.push({ label: '项目（真源）', dir: projectMemory });

for (const base of [wbRoot, path.join(wbRoot, 'spaces')]) {
  if (!fs.existsSync(base)) continue;
  for (const name of fs.readdirSync(base)) {
    const dir = path.join(base, name, '.workbuddy', 'memory');
    if (fs.existsSync(dir)) {
      candidates.push({ label: `${base.endsWith('spaces') ? 'spaces/' : ''}${name}`, dir });
    }
  }
}

let activeOthers = [];
for (const c of candidates) {
  const mf = path.join(c.dir, 'MEMORY.md');
  if (!fs.existsSync(mf)) continue;
  const head = readHead(mf);
  const size = fs.statSync(mf).size;
  const stub = isStub(head);
  if (c.dir === projectMemory) {
    ok('项目记忆存在', `${(size / 1024).toFixed(1)}KB · ${c.dir}`);
  } else if (stub) {
    ok(`非项目记忆已降级为指针`, `${c.label} (${size}B)`);
  } else {
    activeOthers.push(c.label);
    fail('存在第二份活记忆', `${c.label} · ${c.dir}（应改为指针）`);
  }
}
if (activeOthers.length === 0 && candidates.length > 1) {
  ok('记忆唯一性', `共扫描 ${candidates.length} 处，仅项目内为活记忆`);
}

// ---------- 2. 凭证 ----------
const scanTargets = [
  ...walk(projectMemory),
  ...walk(path.join(project, 'docs')),
  ...walk(archiveDocs),
];
let hits = [];
for (const f of scanTargets) {
  const text = fs.readFileSync(f, 'utf8');
  const m = text.match(CRED);
  if (m) hits.push(`${path.basename(f)} × ${m.length}`);
}
if (hits.length === 0) ok('凭证扫描', `扫描 ${scanTargets.length} 个 md，无明文 wbpk_/LTAI`);
else fail('发现明文凭证', hits.join('; '));

// ---------- 3. 版本控制 ----------
function git(args) {
  return execFileSync('git', args, { cwd: project, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}
try {
  let ignored = false;
  try {
    git(['check-ignore', '.workbuddy/memory/MEMORY.md']);
    ignored = true;
  } catch { ignored = false; }
  if (ignored) fail('记忆被 gitignore 排除', '需要 .workbuddy/* + !.workbuddy/memory/');

  try {
    git(['ls-files', '--error-unmatch', '.workbuddy/memory/MEMORY.md']);
    ok('记忆已入库', 'MEMORY.md 已被 git 跟踪');
  } catch {
    fail('记忆未入库', 'git add .workbuddy/memory/ 后提交');
  }
} catch (e) {
  warn('git 检查跳过', String(e.message).split('\n')[0]);
}

// ---------- 4. 工作树 ----------
try {
  const dirty = git(['status', '--porcelain']).trim();
  if (dirty) {
    const n = dirty.split('\n').length;
    warn('工作树有未提交改动', `${n} 项 —— deploy-prod.sh 会拒发，收尾请 commit`);
  } else {
    ok('工作树干净');
  }
} catch { /* 已在上方告警 */ }

// ---------- 5. 日志日期 ----------
const logs = fs.existsSync(projectMemory)
  ? fs.readdirSync(projectMemory).filter((f) => /^\d{4}-\d{2}-\d{2}.*\.md$/.test(f))
  : [];
for (const f of logs) {
  const text = fs.readFileSync(path.join(projectMemory, f), 'utf8');
  const dates = new Set((text.match(/^##\s+(\d{1,2}-\d{1,2})/gm) || [])
    .map((s) => s.replace(/^##\s+/, '')));
  if (dates.size > 3) {
    warn('日志跨天过多', `${f} 含 ${dates.size} 个不同日期标题，建议按日拆分`);
  }
}
ok('日志文件数', `${logs.length} 个（${logs.join(', ') || '无'}）`);

// ---------- 输出 ----------
const order = { FAIL: 0, WARN: 1, PASS: 2 };
results.sort((a, b) => order[a.level] - order[b.level]);
const width = Math.max(...results.map((r) => r.name.length)) + 2;
console.log('\n记忆单一真源自检 · ' + new Date().toLocaleString('zh-CN'));
console.log('='.repeat(64));
for (const r of results) {
  console.log(`[${r.level}] ${r.name.padEnd(width)} ${r.detail}`);
}
const fails = results.filter((r) => r.level === 'FAIL').length;
const warns = results.filter((r) => r.level === 'WARN').length;
console.log('='.repeat(64));
console.log(`结论：${fails === 0 ? 'PASS' : 'FAIL'}（FAIL ${fails} / WARN ${warns} / PASS ${results.length - fails - warns}）\n`);
process.exit(fails === 0 ? 0 : 1);
