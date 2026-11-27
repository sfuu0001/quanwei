# -*- coding: utf-8 -*-
"""把 Stitch 导出的 code.html 拆成可被 React 复用的三件套。

产物：
  src/components/customer/dishSpecSheet/markup.ts   页面结构（字符串，忠实保留 DOM）
  src/components/customer/dishSpecSheet/sheet.css   设计自带样式（仅作用域化图标类）
  src/components/customer/dishSpecSheet/engine.ts   交互脚本（包成 init + 可清理）

设计稿位于 Downloads，图片全部走 Google 图床（内地不可达），此处按 alt 逐一换成项目本地素材。
"""
import os
import re

SRC = r'C:/Users/sfuu0/Downloads/stitch_ui_layout_analyzer/code.html'
OUT = r'C:/Users/Public/wb-p0-ws/src/components/customer/dishSpecSheet'

# 设计稿图片 → 项目本地素材（按 alt 语义就近匹配）
IMG_BY_ALT = {
    '红烧牛肉面': '/img/dish-noodle-braised-beef.webp',
    '碱水面': '/img/dish-noodle-zhajiang.webp',
    '炖牛腩': '/img/dish-braised-pork-chop.webp',
    '牛骨汤': '/img/dish-noodle-beef-offal.webp',
    '小青菜': '/img/dish-braised-kelp.webp',
    '秘制卤蛋': '/img/dish-braised-egg.webp',
    '辣椒': '/img/dish-noodle-zhajiang.webp',
    '葱花': '/img/dish-noodle-pea.webp',
    '香菜': '/img/dish-braised-kelp.webp',
    '酱汁': '/img/dish-noodle-braised-beef.webp',
    '蒜泥': '/img/dish-braised-pork-chop.webp',
}
PORTION_IMG = {
    '小份红烧牛肉面': '/img/dish-noodle-braised-beef.webp',
    '迷你碗红烧牛肉面': '/img/dish-noodle-braised-beef.webp',
    '标准份红烧牛肉面': '/img/dish-noodle-braised-beef.webp',
    '大份红烧牛肉面': '/img/dish-noodle-beef-offal.webp',
    '加肉双拼红烧牛肉面': '/img/dish-noodle-beef-offal.webp',
    '豪华霸王碗红烧牛肉面': '/img/dish-noodle-beef-offal.webp',
}
ALL_ALT = dict(IMG_BY_ALT)
ALL_ALT.update(PORTION_IMG)

src = open(SRC, encoding='utf-8').read()

body_start = src.find('<body')
inner = src[src.find('>', body_start) + 1: src.rfind('</body>')]

# 1) 去掉脚本与注释
inner = re.sub(r'<script[\s\S]*?</script>', '', inner)
inner = re.sub(r'<!--[\s\S]*?-->', '', inner)

# 2) 图片改成项目本地素材
def fix_img(m):
    tag = m.group(0)
    alt = re.search(r'alt="([^"]*)"', tag)
    alt = alt.group(1) if alt else ''
    local = ALL_ALT.get(alt)
    if not local:
        return tag
    return re.sub(r'src="[^"]*"', 'src="%s"' % local, tag)

inner = re.sub(r'<img\b[^>]*>', fix_img, inner)

# 3) 主图轮播在脚本里另有一份 src 列表，一并落到本地
inner = inner.replace('\n', '\n')
# 3.1) 零等宽铁律（AGENTS.md §4）：设计稿的 font-mono 一律换成语义类
inner = re.sub(r'\bfont-mono\b', 'font-customer-mono', inner)
markup = inner.strip()

# 4) 写成 TS 字符串
def ts_string(text):
    return text.replace('\\', '\\\\').replace('`', '\\`').replace('${', '\\${')

markup_ts = (
    '/* 由设计稿 code.html 逐字转换而来（scripts/../dishSpecSheet/build 说明见提交信息）。\n'
    '   DOM 结构与 class 保持原样，便于后续接线时逐块替换；图片已换成本地素材。 */\n'
    'export const DISH_SPEC_SHEET_HTML = `' + ts_string(markup) + '`;\n'
)
os.makedirs(OUT, exist_ok=True)
open(os.path.join(OUT, 'markup.ts'), 'w', encoding='utf-8', newline='\n').write(markup_ts)

# 5) 样式：仅把图标类作用域化，避免污染全站
style = re.search(r'<style>([\s\S]*?)</style>', src).group(1)
style = style.replace('.material-symbols-outlined {', '.dish-spec-sheet .material-symbols-outlined {')
style = style.replace('.no-scrollbar::-webkit-scrollbar', '.dish-spec-sheet .no-scrollbar::-webkit-scrollbar')
style = style.replace('.no-scrollbar {', '.dish-spec-sheet .no-scrollbar {')
css = ('/* 菜品规格选择界面（设计稿自带样式）\n'
       '   仅 .material-symbols-outlined / .no-scrollbar 作用域化，其余类名本就唯一。 */\n'
       + style.strip() + '''

/* ---- 字体归一到食客端四层体系 ----
   设计稿用「正文 / 金额 / 等宽」三档字体族，
   在本项目里分别对应 正文(Reddit Sans + MiSans) / 金额(Space Grotesk) / 等宽(Source Code Pro)。
   全局 font-display 已被固定为系统栈，故在此按作用域重新指回；
   等宽一档在 markup 生成阶段已整体改写为语义类 .font-customer-mono（AGENTS.md §4 零等宽铁律）。 */
.dish-spec-sheet .font-sans {
  font-family: var(--font-customer-body, inherit) !important;
}
.dish-spec-sheet .font-display {
  font-family: var(--font-customer-amount, inherit) !important;
}
''')
open(os.path.join(OUT, 'sheet.css'), 'w', encoding='utf-8', newline='\n').write(css)

# 6) 交互脚本：包成 init，登记监听与定时器以便卸载时清理
js = re.findall(r'<script([^>]*)>([\s\S]*?)</script>', src)[2][1]
for alt, local in (('主图', '/img/dish-noodle-braised-beef.webp'),
                   ('现熬骨汤', '/img/dish-noodle-beef-offal.webp')):
    js = re.sub(r"\{ src: 'https://lh3\.googleusercontent\.com[^']*', caption: '%s'" % alt,
                "{ src: '%s', caption: '%s'" % (local, alt), js)

# 去掉最外层 IIFE 包裹
js = js.strip()
js = re.sub(r'^\(function \(\) \{', '', js, count=1)
js = re.sub(r'\}\)\(\);\s*$', '', js)
js = re.sub(r'^\s*\}\)\(\);\s*$', '', js, flags=re.M)

# 监听与定时器改写
js = re.sub(r'([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\.addEventListener\(', r'listen(\1, ', js)
js = js.replace('window.setTimeout(', 'later(')
js = js.replace('setTimeout(', 'later(')
js = js.replace('requestAnimationFrame(', 'frame(')

# 原脚本是浏览器 JS，DOM 取值全是隐式 any；换成宽松助手，避免逐个断言
js = js.replace('document.getElementById(', 'byId(')
js = js.replace('document.querySelectorAll(', 'all(')
js = js.replace('document.querySelector(', 'one(')

# 形参统一 optional：原脚本存在「声明 3 参、调用只传 2 参」的写法
def optional_params(m):
    head, params = m.group(1), m.group(2).strip()
    if not params:
        return m.group(0)
    parts = []
    for p in params.split(','):
        name = p.split('=')[0].strip()
        parts.append('%s?: any' % name)
    return '%s(%s)' % (head, ', '.join(parts))

js = re.sub(r'(function\s+[A-Za-z_$][\w$]*)\s*\(([^)]*)\)', optional_params, js)

engine = '''/* 菜品规格选择界面 —— 交互引擎
   来源：设计稿内置脚本（原 IIFE），此处包成 init 函数：
     · addEventListener 统一登记，卸载时成对移除
     · setTimeout / requestAnimationFrame 统一登记，卸载时取消
   仅运行本组件内的 DOM 逻辑，不接任何业务数据。 */
import { useEffect } from 'react';

type Disposer = () => void;

export function mountDishSpecSheetEngine(): Disposer {
  const listeners: Array<() => void> = [];
  const timers: number[] = [];
  const frames: number[] = [];

  function listen(target: any, type: string, handler: any, options?: any) {
    target.addEventListener(type, handler, options);
    listeners.push(() => target.removeEventListener(type, handler, options));
  }
  function later(fn: () => void, ms?: number) {
    const id = window.setTimeout(fn, ms);
    timers.push(id);
    return id;
  }
  function frame(fn: FrameRequestCallback) {
    const id = window.requestAnimationFrame(fn);
    frames.push(id);
    return id;
  }
  // DOM 取值助手：原脚本按浏览器 JS 写，属性访问不做类型收敛
  const byId = (id: string): any => document.getElementById(id);
  const one = (sel: string): any => document.querySelector(sel);
  const all = (sel: string): any[] => Array.from(document.querySelectorAll(sel));

''' + '\n'.join('  ' + line if line.strip() else line for line in js.strip().split('\n')) + '''

  return function dispose() {
    listeners.forEach((off) => off());
    timers.forEach((id) => window.clearTimeout(id));
    frames.forEach((id) => window.cancelAnimationFrame(id));
  };
}

/** 组件内使用：挂载后初始化，卸载时清理 */
export function useDishSpecSheetEngine(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let dispose: Disposer | undefined;
    // 等 DOM 真正插入后再跑（dangerouslySetInnerHTML 在 commit 阶段完成）
    const id = window.setTimeout(() => {
      try {
        dispose = mountDishSpecSheetEngine();
      } catch (err) {
        console.error('[DishSpecSheet] 引擎初始化失败', err);
      }
    }, 0);
    return () => {
      window.clearTimeout(id);
      dispose?.();
    };
  }, [active]);
}
'''
open(os.path.join(OUT, 'engine.ts'), 'w', encoding='utf-8', newline='\n').write(engine)

print('markup.ts  %.0f KB' % (os.path.getsize(os.path.join(OUT, 'markup.ts')) / 1024))
print('sheet.css  %.0f KB' % (os.path.getsize(os.path.join(OUT, 'sheet.css')) / 1024))
print('engine.ts  %.0f KB' % (os.path.getsize(os.path.join(OUT, 'engine.ts')) / 1024))
print('剩余外链图片引用：', len(re.findall(r'lh3\.googleusercontent', markup)) + js.count('lh3.googleusercontent'))
