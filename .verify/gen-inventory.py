import os, io, pathlib

base = pathlib.Path('.')
rows = []
for root in ('opsDeck', 'tokens', 'showcase'):
    for p in sorted((base / root).rglob('*')):
        if not p.is_file():
            continue
        rel = p.as_posix()
        kb = p.stat().st_size / 1024
        if p.suffix.lower() in ('.jpg', '.png'):
            rows.append((rel, '-', f'{kb:.0f}'))
            continue
        try:
            txt = io.open(p, encoding='utf-8', errors='ignore').read()
            n = txt.count('\n') + (0 if txt.endswith('\n') else 1)
        except Exception:
            n = '-'
        rows.append((rel, str(n), f'{kb:.1f}'))

rows.sort()
out = ['file,lines,kb'] + [f'{a},{b},{c}' for a, b, c in rows]
io.open('INVENTORY.csv', 'w', encoding='utf-8', newline='').write('\n'.join(out) + '\n')
print('\n'.join(out))
