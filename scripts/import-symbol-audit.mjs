/**
 * 首屏 import 符号级审计（2026-11-09）
 *
 * 之前的教训：按「模块名.」检测会漏判 —— 大量符号是直接调用的
 * （如 `ensureDishBarcodes()` 来自 barcodeScannerEngine）。必须逐个符号查。
 *
 * 输出：
 *   1. App.tsx 里导入但**完全未使用**的符号（真死 import，删了能减包）
 *   2. 每个 import 模块的符号用量（判断该模块是否只在商家端分支使用）
 */
import fs from 'node:fs';

const FILE = 'C:/Users/Public/wb-p0-ws/src/App.tsx';
const src = fs.readFileSync(FILE, 'utf8');
const lines = src.split('\n');

// 1) 收集所有 import 语句（支持多行）
const importBlocks = [];
let i = 0;
while (i < lines.length) {
  const line = lines[i];
  if (/^import\s/.test(line)) {
    let block = line;
    let j = i;
    while (!/;\s*$/.test(block) && j + 1 < lines.length) { j++; block += '\n' + lines[j]; }
    importBlocks.push({ startLine: i + 1, endLine: j + 1, text: block });
    i = j + 1;
  } else i++;
}

// 2) 代码体 = 去掉 import 行后的全部内容
const codeBody = lines.filter((_, idx) => !importBlocks.some((b) => idx + 1 >= b.startLine && idx + 1 <= b.endLine)).join('\n');

// 3) 逐块解析符号
const report = [];
for (const b of importBlocks) {
  const m = b.text.match(/import\s+(?:type\s+)?(?:([\w$]+)\s*,\s*)?(?:\{([\s\S]*?)\})?\s*(?:(\*\s+as\s+[\w$]+))?\s*from\s*'([^']+)'/);
  if (!m) continue;
  const [, def, named, star, from] = m;
  const symbols = [];
  if (def) symbols.push({ name: def, kind: 'default' });
  if (named) {
    for (const part of named.split(',')) {
      const nm = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop()?.trim();
      if (nm) symbols.push({ name: nm, kind: 'named' });
    }
  }
  if (star) {
    const nm = star.replace(/\*\s+as\s+/, '').trim();
    symbols.push({ name: nm, kind: 'namespace' });
  }

  const unused = [];
  const used = [];
  for (const s of symbols) {
    // 符号级：单词边界匹配（排除 import 行本身）
    const re = new RegExp('\\b' + s.name.replace(/\$/g, '\\$') + '\\b');
    if (re.test(codeBody)) used.push(s.name);
    else unused.push(s.name);
  }
  report.push({ from, line: b.startLine, total: symbols.length, used: used.length, unused });
}

// 4) 汇总
const withUnused = report.filter((r) => r.unused.length > 0);
const fullyUnused = report.filter((r) => r.total > 0 && r.used === 0);

console.log('=== App.tsx import 审计 ===');
console.log(`import 语句: ${report.length} ｜ 含未使用符号: ${withUnused.length} ｜ 整块未使用: ${fullyUnused.length}\n`);

if (fullyUnused.length) {
  console.log('【整块 import 完全未使用】删掉可减少打包：');
  for (const r of fullyUnused) console.log(`  L${r.line}  ${r.from}  (${r.total} 个符号全未用)`);
  console.log('');
}

if (withUnused.length) {
  console.log('【部分符号未使用】：');
  for (const r of withUnused.filter((x) => x.used > 0).slice(0, 25)) {
    console.log(`  L${r.line}  ${r.from}`);
    console.log(`      未用: ${r.unused.join(', ')}`);
  }
}
