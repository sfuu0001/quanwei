# -*- coding: utf-8 -*-
# 主体皮肤批量归一（Round A）：卡片面/描边/阴影/圆角/墨色/语义色 → 母版令牌词汇
# 规则全部来自 0 误差审计结论（ConsoleTopDeck 词汇 + 级联铁律）
import re

FILES = [
  'src/components/merchant/MerchantAnalytics.tsx',
  'src/components/merchant/MerchantPaymentChannels.tsx',
  'src/components/merchant/MerchantShiftRefund.tsx',
  'src/components/merchant/MerchantMarketingHub.tsx',
  'src/components/merchant/MerchantMemberCRM.tsx',
  'src/components/merchant/MerchantUserDataCenter.tsx',
  'src/components/merchant/MerchantCategoryBrandSettings.tsx',
  'src/components/merchant/MerchantStallGPS.tsx',
]

# (旧, 新) 顺序敏感
RULES = [
  # 1) 阴影清零（母版：全页无阴影）
  (' shadow-2xs', ''),
  (' shadow-xs', ''),
  # 2) 卡片面：纯白 → 令牌
  ('bg-white ', 'bg-card-bg '),
  ('bg-white"', 'bg-card-bg"'),
  # 3) 描边统一 #E5E5E5
  ('border-[#e2e2df]', 'border-border-main'),
  ('border-[#E2E2DF]', 'border-border-main'),
  ('border-[#d3d1cb]', 'border-border-main'),
  ('border-[#e9e9e7]', 'border-border-main'),
  ('hover:border-[#D3D1CB]', 'hover:border-border-main'),
  ('border-[#f6f6f4]', 'border-border-main'),      # 分区线弱化过度 → 统一主描边
  ('border-b border-[#efefed]', 'border-b border-border-main'),
  ('border-t border-[#efefed]', 'border-t border-border-main'),
  # 4) 圆角：卡片/面板/控件 → rounded-console(4px)；2px 芯片与 full 保留
  ('rounded-[4px]', 'rounded-console'),
  ('rounded-[3px]', 'rounded-console'),
  # 5) 内嵌条底 → page-bg
  ('bg-[#f7f7f5]', 'bg-page-bg'),
  ('hover:bg-[#f7f7f5]', 'hover:bg-page-bg'),
  ('hover:bg-[#efefed]', 'hover:bg-page-bg'),
  ('hover:bg-[#f6f6f4]', 'hover:bg-page-bg'),
  ('hover:bg-[#fcfcfb]', 'hover:bg-page-bg'),
  ('bg-[#fcfcfb]', 'bg-page-bg'),
  # 6) 墨色四阶 → 令牌
  ('text-[#37352f]', 'text-text-secondary'),
  ('text-[#5a5854]', 'text-text-body'),
  ('text-[#5A5854]', 'text-text-body'),
  ('text-[#71767b]', 'text-text-muted'),
  ('text-[#71767B]', 'text-text-muted'),
  ('text-[#111827]', 'text-text-prominent'),
  ('text-[#9b9a97]', 'text-text-muted'),
  # 7) 主操作墨黑按钮 → dark-container
  ('bg-[#37352f] hover:bg-[#1a1a17]', 'bg-dark-container hover:bg-dark-container-hover'),
  ('bg-[#111827] hover:bg-[#111827]', 'bg-dark-container hover:bg-dark-container-hover'),
  ('bg-[#111827] text-white', 'bg-dark-container text-white'),
  ('bg-[#37352f] text-white', 'bg-dark-container text-white'),
  # 8) 品牌绿 → signal-live 族
  ('bg-[#2b593f] hover:bg-[#204430]', 'bg-signal-live hover:bg-signal-live-strong'),
  ('bg-[#2b593f] hover:bg-[#20432f]', 'bg-signal-live hover:bg-signal-live-strong'),
  ('bg-[#2b593f] hover:bg-[#234732]', 'bg-signal-live hover:bg-signal-live-strong'),
  ('bg-[#2b593f]', 'bg-signal-live'),
  ('text-[#2b593f]', 'text-signal-live-text'),
  ('bg-[#edf3ec]', 'bg-signal-live-surface'),
  ('border-[#c4dcbc]', 'border-signal-live-border'),
  ('hover:bg-[#d6ecdf]', 'hover:bg-signal-live-surface'),
  ('text-[#244c35]', 'text-signal-live-strong'),
  # 9) 危险红 → signal-critical 族
  ('bg-[#fdf0ef]', 'bg-signal-critical-surface'),
  ('bg-[#fdf1f1]', 'bg-signal-critical-surface'),
  ('border-[#f0c9c6]', 'border-signal-critical-border-soft'),
  ('border-[#f8b4b4]', 'border-signal-critical-border'),
  ('border-[#fde8e8]', 'border-signal-critical-border'),
  ('bg-[#fde8e8]', 'bg-signal-critical-surface'),
  ('text-[#881313]', 'text-signal-critical-strong'),
  ('text-[#b3261e]', 'text-signal-critical'),
  ('text-[#d44333]', 'text-signal-critical'),
  ('text-[#7f1d1d]', 'text-signal-critical-strong'),
  ('hover:bg-[#fdf0ef]', 'hover:bg-signal-critical-surface'),
  ('bg-[#ba1a1a]', 'bg-signal-critical'),
  # 10) 警示橙锚点 → lock/warn 令牌
  ('text-[#a85b00]', 'text-signal-amber-strong'),
  ('text-[#c26d00]', 'text-signal-amber-strong'),
  ('text-[#8f4d00]', 'text-signal-amber-strong'),
  ('text-[#d9730d]', 'text-signal-amber-strong'),
  ('bg-[#fef3d6]', 'bg-[#fdf6e3]'),
  ('border-[#ecd9a8]', 'border-signal-amber-border') if False else ('border-[#ecd9a8]', 'border-[#ecd9a8]'),
  # 11) 信息蓝 → deck-info 族
  ('text-[#1c5598]', 'text-[#1c5598]'),
  ('text-[#174578]', 'text-[#174578]'),
  # 12) 裸 9.5px → 语义微标签（提升层外孤例清除，字重/字距同步归位）
  ('text-[9.5px]', 'font-label-micro'),
]

total = {}
for f in FILES:
    s = open(f, encoding='utf-8').read()
    orig = s
    counts = []
    for a, b in RULES:
        if a in s:
            n = s.count(a)
            s = s.replace(a, b)
            if a.strip():
                counts.append((a.strip()[:28], n))
    if s != orig:
        open(f, 'w', encoding='utf-8').write(s)
    total[f.split('/')[-1].replace('.tsx', '').replace('Merchant', '')] = (len(counts), sum(n for _, n in counts))

for k, (rules, n) in total.items():
    print(f'{k:12s} rules-hit={rules:3d} replacements={n}')
