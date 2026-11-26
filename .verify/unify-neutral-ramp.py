import io, glob, re

# Tailwind neutral 色阶 → 模块磁贴基准令牌（保持明暗层级）
#   ink #111827 · body #5A5854 · label #71767B · weak #8A9096
#   line #E2E2DF · light #F6F6F4 · card #FCFCFB · deep #001020
MAP = [
    ('neutral-950', '#001020'),
    ('neutral-900', '#111827'),
    ('neutral-800', '#111827'),
    ('neutral-700', '#5A5854'),
    ('neutral-600', '#5A5854'),
    ('neutral-500', '#71767B'),
    ('neutral-400', '#8A9096'),
    ('neutral-300', '#E2E2DF'),
    ('neutral-200', '#E2E2DF'),
    ('neutral-100', '#F6F6F4'),
    ('neutral-50',  '#FCFCFB'),
]
PREFIXES = ['bg', 'text', 'border', 'ring', 'divide', 'placeholder', 'from', 'to', 'via', 'outline', 'decoration']

files = sorted(glob.glob('src/components/merchant/**/*.tsx', recursive=True))
total = 0
touched = []

for f in files:
    s = io.open(f, encoding='utf-8').read()
    orig = s
    hits = 0
    for tok, hexv in MAP:
        # 逐前缀替换，带词边界，避免 neutral-50 命中 neutral-500
        for p in PREFIXES:
            pat = re.compile(r'\b' + p + r'-' + tok + r'\b')
            s, n = pat.subn(f'{p}-[{hexv}]', s)
            hits += n
    if hits:
        io.open(f, 'w', encoding='utf-8', newline='').write(s)
        touched.append((f.replace('src/components/merchant/', ''), hits))
        total += hits

touched.sort(key=lambda x: -x[1])
for name, n in touched[:15]:
    print(f'{n:5d}  {name}')
print(f'...\n合计 {total} 处，涉及 {len(touched)} 个文件')
