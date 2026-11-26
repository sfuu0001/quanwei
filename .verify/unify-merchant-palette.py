import io, glob

# 统一目标：商家端侧栏（截图基准）的令牌族
#   ink #111827 · label #71767B · line #E2E2DF · card #FCFCFB
#   light #F6F6F4 / #F5F8FA · accent #006494 · beacon #3BB4FE
MAPPING = [
    ('#0f172a', '#111827'),  # slate-900 冷墨 → 侧栏墨
    ('#1e293b', '#1A1A17'),  # slate-800
    ('#334155', '#37352F'),  # slate-700
    ('#475569', '#5A5854'),  # slate-600
    ('#64748b', '#71767B'),  # slate-500 → 侧栏标签
    ('#94a3b8', '#8A9096'),  # slate-400
    ('#cbd5e1', '#E2E2DF'),  # slate-300 → 侧栏线
    ('#e2e8f0', '#E2E2DF'),  # slate-200 → 侧栏线
    ('#f8fafc', '#FCFCFB'),  # slate-50  → 侧栏卡底
    ('#f1f5f9', '#F6F6F4'),  # slate-100 → 项目浅底
    ('#0ea5e9', '#006494'),  # sky-500   → 品牌蓝
    ('#38bdf8', '#3BB4FE'),  # sky-400   → 侧栏信标蓝
    ('#eff6ff', '#F5F8FA'),  # blue-50
    ('#bfdbfe', '#C9D8EC'),  # blue-200
    ('#f0fdf4', '#EDF3EC'),  # green-50
]

files = sorted(glob.glob('src/components/merchant/*.tsx'))
total = 0
touched = []
for f in files:
    s = io.open(f, encoding='utf-8').read()
    orig = s
    hits = 0
    for a, b in MAPPING:
        for variant in (a, a.upper()):
            n = s.count(variant)
            if n:
                s = s.replace(variant, b)
                hits += n
    if hits:
        io.open(f, 'w', encoding='utf-8', newline='').write(s)
        touched.append((f.split('/')[-1], hits))
        total += hits

touched.sort(key=lambda x: -x[1])
for name, n in touched:
    print(f'{n:5d}  {name}')
print(f'合计 {total} 处，涉及 {len(touched)} 个文件')
