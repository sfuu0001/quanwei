import io

# 目标色板 = 沽清（MerchantMenuChannel）自己的色板
#   强调 #3f4a5b · 浅蓝 #eef3fa/#c9d8ec/#adc4dd
#   线 #d3d1cb/#e2e2df · 正文 #5a5854 · 弱 #71767b/#8a9096
#   墨 #1a1a17/#111827/#37352f · 底 #fcfcfb/#f6f6f4/#f7f7f5
#   语义 #2b593f/#ba1a1a/#c26d00 · 浅底 #edf3ec/#fdf0ef/#fdf6e3
MAP = {
    # 冷蓝 → 沽清灰蓝强调
    '#006494': '#3f4a5b',
    '#006699': '#35404e',
    '#0284c7': '#3f4a5b',
    '#0ea5e9': '#4a5568',
    '#38bdf8': '#8a99ad',
    '#2563eb': '#3f4a5b',
    '#1d4ed8': '#35404e',
    '#3b82f6': '#4a5568',
    '#60a5fa': '#8a99ad',
    '#93c5fd': '#c9d8ec',
    '#bfdbfe': '#c9d8ec',
    '#dbeafe': '#eef3fa',
    '#eff6ff': '#eef3fa',
    '#c7d2fe': '#c9d8ec',
    '#a5b4fc': '#adc4dd',
    '#818cf8': '#8a99ad',
    '#6366f1': '#4a5568',
    '#4f46e5': '#3f4a5b',
    '#22d3ee': '#8a99ad',
    '#06b6d4': '#4a5568',
    '#0891b2': '#3f4a5b',
    '#0e7490': '#35404e',
    '#14b8a6': '#4a5568',
    '#0d9488': '#3f4a5b',
    # 线与底
    '#e6e6e4': '#e2e2df',
    '#f1f1ef': '#f6f6f4',
    '#fbfbfa': '#fcfcfb',
    '#fafaf8': '#fcfcfb',
    '#fafaf9': '#fcfcfb',
    '#f9f9f7': '#fcfcfb',
    '#f4f4f2': '#f6f6f4',
    '#e2e3e1': '#e2e2df',
    '#d1d5db': '#d3d1cb',
    '#c4c7c8': '#d3d1cb',
    '#a8a6a1': '#8a9096',
    '#e5e5e2': '#e2e2df',
    # 文字
    '#787774': '#71767b',
    '#787770': '#71767b',
    '#64748b': '#71767b',
    '#767670': '#8a9096',
    '#444748': '#5a5854',
    '#0f172a': '#111827',
    '#111110': '#111827',
    '#1a1c1b': '#111827',
    '#1a1c1c': '#111827',
    '#201f1d': '#1a1a17',
    '#475569': '#5a5854',
    '#334155': '#37352f',
    '#1e293b': '#1a1a17',
    '#94a3b8': '#8a9096',
    '#cbd5e1': '#d3d1cb',
    '#e2e8f0': '#e2e2df',
    '#f1f5f9': '#f6f6f4',
    '#f8fafc': '#fcfcfb',
    # 绿
    '#006d36': '#2b593f',
    '#2c682c': '#2b593f',
    '#15803d': '#2b593f',
    '#10b981': '#2b593f',
    '#059669': '#2b593f',
    '#047857': '#244c35',
    '#22c55e': '#4d7a45',
    '#16a34a': '#2b593f',
    '#4ade80': '#7fae76',
    '#86efac': '#a3c79a',
    '#bbf7d0': '#c4dcbc',
    '#dcfce7': '#dfe9dc',
    '#f0fdf4': '#edf3ec',
    '#a7f3d0': '#c4dcbc',
    '#6ee7b7': '#a3c79a',
    '#34d399': '#7fae76',
    '#d1fae5': '#dfe9dc',
    '#ecfdf5': '#edf3ec',
    # 琥珀 / 橙
    '#d97706': '#c26d00',
    '#f59e0b': '#c26d00',
    '#fbbf24': '#dcbd7e',
    '#fcd34d': '#dcbd7e',
    '#fde68a': '#ecd9a8',
    '#fef3c7': '#f7e9c9',
    '#fffbeb': '#fdf6e3',
    '#fae2a0': '#ecd9a8',
    '#fb923c': '#c99b3a',
    '#fdba74': '#dcbd7e',
    '#fed7aa': '#f7e9c9',
    '#ffedd5': '#fdf6e3',
    '#fff7ed': '#fdf6e3',
    '#ea580c': '#a85b00',
    '#c2410c': '#8f4d00',
    # 红 / 玫红
    '#ef4444': '#ba1a1a',
    '#dc2626': '#a01616',
    '#b91c1c': '#881313',
    '#f87171': '#d4736d',
    '#fca5a5': '#e5aba6',
    '#fecaca': '#f0c9c6',
    '#fee2e2': '#f7dcda',
    '#fef2f2': '#fdf0ef',
    '#f43f5e': '#ba1a1a',
    '#e11d48': '#a01616',
    '#be123c': '#881313',
    '#fb7185': '#d4736d',
    '#fda4af': '#e5aba6',
    '#fecdd3': '#f0c9c6',
    '#ffe4e6': '#f7dcda',
    '#fff1f2': '#fdf0ef',
    # 紫
    '#8b5cf6': '#4a5568',
    '#7c3aed': '#3f4a5b',
    '#a78bfa': '#8a99ad',
    '#c4b5fd': '#adc4dd',
    '#ddd6fe': '#c9d8ec',
    '#ede9fe': '#eef3fa',
    '#f5f3ff': '#eef3fa',
}

FILES = [
    'MerchantMarketingHub', 'MerchantMemberCRM', 'MerchantCategoryBrandSettings',
    'MerchantStallGPS', 'MerchantScannerConsole', 'MerchantCloudSyncView',
    'MerchantVersionTrackingView',
]

total = 0
for name in FILES:
    p = f'src/components/merchant/{name}.tsx'
    s = io.open(p, encoding='utf-8').read()
    hits = 0
    for a, b in MAP.items():
        for v in (a, a.upper()):
            n = s.count(v)
            if n:
                s = s.replace(v, b)
                hits += n
    if hits:
        io.open(p, 'w', encoding='utf-8', newline='').write(s)
    print(f'{name:32s} {hits:5d} 处')
    total += hits
print('合计', total, '处')
