import io, glob, re

GRAY = ['#FCFCFB','#F6F6F4','#E2E2DF','#D3D1CB','#A8A6A1','#8A9096','#71767B','#5A5854','#37352F','#111827','#001020']
BRAND = ['#edf3ec','#dfe9dc','#c4dcbc','#a3c79a','#7fae76','#4d7a45','#2b593f','#244c35','#1f4230','#1a3b29','#16301f']
WARN = ['#fdf6e3','#f7e9c9','#ecd9a8','#dcbd7e','#c99b3a','#c26d00','#a85b00','#8f4d00','#7a4200','#6b3900','#5e3200']
DANGER = ['#fdf0ef','#f7dcda','#f0c9c6','#e5aba6','#d4736d','#ba1a1a','#a01616','#881313','#751010','#66100d','#570c0a']
INFO = ['#eef3fa','#dbe6f5','#c9d8ec','#adc4dd','#7f9fc4','#1c5598','#1a4d88','#174578','#143c68','#113258','#0e2847']
SLATEBLUE = ['#eef3fa','#dbe6f5','#c9d8ec','#adc4dd','#8a99ad','#4a5568','#3f4a5b','#35404e','#2b3440','#232b35','#1c232b']

FAMILY_RAMP = {
    'slate': GRAY, 'zinc': GRAY, 'gray': GRAY, 'stone': GRAY, 'neutral': GRAY,
    'emerald': BRAND, 'green': BRAND, 'lime': BRAND,
    'amber': WARN, 'orange': WARN, 'yellow': WARN,
    'rose': DANGER, 'red': DANGER, 'pink': DANGER,
    'blue': INFO, 'sky': INFO, 'indigo': INFO, 'cyan': INFO, 'teal': INFO,
    'purple': SLATEBLUE, 'violet': SLATEBLUE,
}
SHADES = ['50','100','200','300','400','500','600','700','800','900','950']

PAT = re.compile(
    r'\b(?P<prefix>[a-z-]+)-(?P<family>[a-z]+)-(?P<shade>50|100|200|300|400|500|600|700|800|900|950)\b'
)

files = sorted(glob.glob('src/components/merchant/**/*.tsx', recursive=True))
total = 0
per_family = {}
touched = []

for f in files:
    s = io.open(f, encoding='utf-8').read()
    cnt = {}

    def sub(m):
        fam = m.group('family')
        ramp = FAMILY_RAMP.get(fam)
        if not ramp:
            return m.group(0)
        idx = SHADES.index(m.group('shade'))
        if idx >= len(ramp):
            return m.group(0)
        cnt[fam] = cnt.get(fam, 0) + 1
        return f"{m.group('prefix')}-[{ramp[idx]}]"

    s2 = PAT.sub(sub, s)
    if s2 != s:
        io.open(f, 'w', encoding='utf-8', newline='').write(s2)
        touched.append((f.replace('src/components/merchant/', ''), sum(cnt.values())))
        for k, v in cnt.items():
            per_family[k] = per_family.get(k, 0) + v
        total += sum(cnt.values())

for k, v in sorted(per_family.items(), key=lambda x: -x[1]):
    print(f'  {k:9s} {v:5d}')
print(f'合计 {total} 处，涉及 {len(touched)} 个文件')
