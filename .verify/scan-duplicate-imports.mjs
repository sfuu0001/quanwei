// 扫描 src 下的重复导入绑定 (dev 模式下 @vitejs/plugin-react 会以 SyntaxError 拒绝整模块)
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('.', 'src');
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
  }
})(root);

const IMPORT_RE = /^\s*import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]\s*;?/gm;
const problems = [];

for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const declaredInFile = new Map(); // name -> line
  for (const m of src.matchAll(IMPORT_RE)) {
    const clause = m[1];
    const source = m[2];
    const line = src.slice(0, m.index).split('\n').length;
    const brace = clause.match(/\{([\s\S]*)\}/);
    if (!brace) continue;
    const seen = new Set();
    for (const raw of brace[1].split(',')) {
      const spec = raw.trim();
      if (!spec) continue;
      const name = spec.split(/\s+as\s+/).pop().trim();
      if (!/^[A-Za-z_$][\w$]*$/.test(name)) continue;
      if (seen.has(name)) problems.push({ f, line, name, kind: '同一条 import 内重复', source });
      seen.add(name);
      if (declaredInFile.has(name)) {
        problems.push({ f, line, name, kind: `跨 import 重复 (首次于第 ${declaredInFile.get(name)} 行)`, source });
      } else {
        declaredInFile.set(name, line);
      }
    }
  }
}

if (!problems.length) {
  console.log('未发现重复导入绑定 ✅');
} else {
  for (const p of problems) {
    console.log(`${path.relative('.', p.f)}:${p.line}  [${p.kind}] ${p.name}  <- ${p.source}`);
  }
}
console.log(`\n扫描文件数: ${files.length}，问题数: ${problems.length}`);
