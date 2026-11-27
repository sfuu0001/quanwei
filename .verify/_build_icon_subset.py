# -*- coding: utf-8 -*-
"""重新生成 Material Symbols 图标子集（裁剪连字表版）。

背景（踩坑记录）：
1. 这套字体连字 feature 标签是 `rlig`，不是 `liga`。用 --layout-features=liga
   会把 GSUB 连字表整个丢掉 -> 产物 2KB、图标全变字母。
2. 但直接保留 rlig 也不行：完整连字表有 4019 条，子集布局闭包会把所有连字字形
   及其组件字形全拉进来 -> 产物 3800KB（几乎等于全量）。
3. 正确做法：先在源字体里把 ligatures 表裁剪到「只保留本项目用到的图标」，
   再交给 pyftsubset。这样闭包只会拉进需要的字形。
4. 子集化后 post 表会丢字形名，回读校验必须按码位/连字数量判断，不能按名比对。

用法：python .verify/_build_icon_subset.py
"""
import glob
import os
import re
import subprocess
import sys

from fontTools.ttLib import TTFont

ROOT = 'src'
FULL = '.verify/_ms-full.woff2'
PRUNED = '.verify/_ms-pruned.ttf'
OUT = 'public/fonts/material-symbols-outlined-subset.woff2'
EXTRA_DIRS = ['.verify/_sheet_demo']

# 全量字体里名字对不上的历史图标 -> 实际字形名（人工核对）
ALIAS = {
    '3d_rotation': '_3d_rotation',
}

names = set()
pat = re.compile(r'material-symbols-outlined[^>]*>\s*([a-z0-9_]{2,60})\s*<')
# 动态图标名：数据对象里的 icon / iconName / symbol / glyph 字段
pat_dyn = re.compile(r'(?:icon|iconName|symbol|glyph)\s*[:=]\s*[\'"]([a-z0-9_]{2,60})[\'"]')
# 引擎里运行时写入的图标名（textContent = 'xxx' / textContent = "xxx"）
pat_txt = re.compile(r'textContent\s*=\s*[\'"]([a-z0-9_]{2,60})[\'"]')
# 兜底：交互过程中会换的图标，静态扫不到的在这里显式列出
MANUAL_ICONS = {'progress_activity', 'check_circle', 'shopping_bag', 'block', 'storefront', 'image'}

files = []
for ext in ('tsx', 'ts', 'jsx', 'js'):
    files += glob.glob(os.path.join(ROOT, '**', '*.' + ext), recursive=True)
for d in EXTRA_DIRS:
    files += glob.glob(os.path.join(d, '**', '*.html'), recursive=True)

stat = dyn = 0
for f in files:
    try:
        text = open(f, encoding='utf-8').read()
    except (UnicodeDecodeError, OSError):
        continue
    found = pat.findall(text)
    stat += len(found)
    names.update(found)
    d2 = pat_dyn.findall(text)
    dyn += len(d2)
    names.update(d2)
    names.update(pat_txt.findall(text))

names.update(MANUAL_ICONS)

print('扫描文件 %d 个，图标名 %d 个（静态 %d / 数据字段 %d）'
      % (len(files), len(names), stat, dyn))

# ---------- 读全量字体 ----------
font = TTFont(FULL)
cmap = font.getBestCmap()
glyph_set = set(font.getGlyphOrder())
cp_by_glyph = {}
for cp, gname in cmap.items():
    cp_by_glyph.setdefault(gname, cp)

gsub = font['GSUB'].table
lig_names = set()
for lk in gsub.LookupList.Lookup:
    for st in lk.SubTable:
        inner = getattr(st, 'ExtSubTable', st)
        if hasattr(inner, 'ligatures'):
            for _f, arr in inner.ligatures.items():
                for lg in arr:
                    lig_names.add(lg.LigGlyph)

print('全量字体：字形 %d / cmap %d / 连字 %d'
      % (len(glyph_set), len(cmap), len(lig_names)))

# ---------- 解析图标名 ----------
resolved = {}
missing = []
for raw in sorted(names):
    n = ALIAS.get(raw, raw)
    cp = cp_by_glyph.get(n) or cp_by_glyph.get(n + '.fill')
    has_lig = n in lig_names
    if cp is not None or has_lig:
        resolved[raw] = {'glyph': n, 'cp': cp, 'lig': has_lig}
    else:
        missing.append(raw)

both = sum(1 for v in resolved.values() if v['lig'] and v['cp'] is not None)
only_cp = sum(1 for v in resolved.values() if not v['lig'])
print('解析：可用 %d（双路 %d / 仅码位 %d）/ 缺失 %d'
      % (len(resolved), both, only_cp, len(missing)))
if missing:
    print('缺失（现网同样缺失，历史遗留）：' + ' '.join(missing))

# ---------- 裁剪连字表 ----------
keep_glyphs = {v['glyph'] for v in resolved.values()}
pruned = 0
for lk in gsub.LookupList.Lookup:
    for st in lk.SubTable:
        inner = getattr(st, 'ExtSubTable', st)
        if not hasattr(inner, 'ligatures'):
            continue
        new_tab = {}
        for first, arr in inner.ligatures.items():
            kept = [lg for lg in arr if lg.LigGlyph in keep_glyphs]
            if kept:
                new_tab[first] = kept
                pruned += len(kept)
        inner.ligatures = new_tab
        inner.ligatureSets = [new_tab[k] for k in new_tab]
print('裁剪后保留连字 %d 条（原 %d）' % (pruned, len(lig_names)))

font.save(PRUNED)

# ---------- 组 subset 参数 ----------
cps = sorted({v['cp'] for v in resolved.values() if v['cp'] is not None})
unicode_arg = ','.join('U+%04X' % cp for cp in cps)
letters = set('_')
for n in list(names) + list(ALIAS.values()):
    letters.update(n)
text_arg = ''.join(sorted(ch for ch in letters if 0x20 <= ord(ch) < 0x7F))

cmd = [sys.executable, '-m', 'fontTools.subset', PRUNED,
       '--unicodes=' + unicode_arg,
       '--text=' + text_arg,
       '--layout-features=rlig,rclt',
       '--layout-scripts=DFLT,latn',
       '--flavor=woff2',
       '--no-hinting',
       '--desubroutinize',
       '--output-file=' + OUT]
r = subprocess.run(cmd, capture_output=True, text=True)
if r.returncode != 0:
    print('subset 失败:\n' + (r.stderr or r.stdout)[-2000:])
    sys.exit(1)

# ---------- 回读校验（按码位，不按字形名） ----------
out = TTFont(OUT)
out_cmap = out.getBestCmap()
out_lig_count = 0
for lk in out['GSUB'].table.LookupList.Lookup:
    for st in lk.SubTable:
        inner = getattr(st, 'ExtSubTable', st)
        if hasattr(inner, 'ligatures'):
            out_lig_count += sum(len(v) for v in inner.ligatures.values())

bad_cp = [n for n, v in resolved.items()
          if v['cp'] is not None and v['cp'] not in out_cmap]
size_kb = os.path.getsize(OUT) / 1024
print('产物 %s  %.0f KB（全量 3931 KB）' % (OUT, size_kb))
print('回读：码位 %d / 连字 %d' % (len(out_cmap), out_lig_count))

if bad_cp:
    print('码位缺失 %d 个：%s' % (len(bad_cp), ' '.join(bad_cp[:30])))
    sys.exit(2)
if out_lig_count < pruned * 0.9:
    print('警告：连字保留不足（%d/%d）' % (out_lig_count, pruned))
print('校验通过：%d 个图标码位齐全，连字 %d 条' % (len(resolved), out_lig_count))
