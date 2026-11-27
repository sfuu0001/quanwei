# -*- coding: utf-8 -*-
FILES = ['src/components/merchant/MerchantAnalytics.tsx','src/components/merchant/MerchantPaymentChannels.tsx',
         'src/components/merchant/MerchantShiftRefund.tsx','src/components/merchant/MerchantMarketingHub.tsx',
         'src/components/merchant/MerchantMemberCRM.tsx','src/components/merchant/MerchantUserDataCenter.tsx',
         'src/components/merchant/MerchantCategoryBrandSettings.tsx','src/components/merchant/MerchantStallGPS.tsx']
RULES = [
  ('bg-[#d44333] hover:bg-[#b03022] text-white', 'bg-card-bg hover:bg-signal-critical-surface text-signal-critical-text border border-signal-critical-border-soft'),
  ('bg-[#d44333] hover:bg-[#b03527] text-white', 'bg-card-bg hover:bg-signal-critical-surface text-signal-critical-text border border-signal-critical-border-soft'),
  ('bg-[#1c5598] hover:bg-[#143e70] text-white', 'bg-card-bg hover:bg-deck-info-bg text-deck-info border border-[#c9d8ec]'),
  ('bg-[#001020] hover:bg-[#001c38]', 'bg-dark-container hover:bg-dark-container-hover'),
  ('bg-[#111827] hover:bg-[#37352F]', 'bg-dark-container hover:bg-dark-container-hover'),
  ('bg-[#37352f] hover:bg-black text-white', 'bg-dark-container hover:bg-dark-container-hover text-white'),
  ('bg-[#fdf6e3] border-[#ecd9a8]', 'bg-signal-amber-bg border-signal-amber-border'),
  ('bg-[#fdf6e3]/30', 'bg-signal-amber-bg/40'),
  ('bg-[#fdf6e3]/40', 'bg-page-bg'),
  ('bg-[#fdf6e3] hover:bg-[#f7e9c9] border border-[#dcbd7e]', 'bg-signal-amber-bg hover:bg-signal-amber-bg/70 border border-signal-amber-border'),
  ('bg-[#fdf6e3]', 'bg-signal-amber-bg'),
  ('border-[#ecd9a8] hover:border-[#c99b3a]', 'border-signal-amber-border hover:border-signal-amber-strong'),
  ('border-[#ecd9a8]', 'border-signal-amber-border'),
  ('border-[#dcbd7e]', 'border-signal-amber-border'),
  ('border-[#c99b3a]', 'border-signal-amber-strong'),
  ('hover:bg-[#f7e9c9]', 'hover:bg-signal-amber-bg/70'),
  ('text-[#6b3900]', 'text-signal-amber-strong'),
  ('text-[#7a4200]', 'text-signal-amber-strong'),
  ('text-[#a85b00]', 'text-signal-amber-strong'),
  ('bg-[#eef3fa] hover:bg-[#dbe6f5]', 'bg-deck-info-bg hover:bg-deck-info-bg/70'),
  ('bg-[#eef3fa]', 'bg-deck-info-bg'),
  ('border-[#1a4d88]', 'border-deck-info'),
  ('text-[#143c68]', 'text-deck-info'),
  ('hover:bg-[#dfe9dc]', 'hover:bg-signal-live-border/50'),
  ('border-[#a3c79a]', 'border-signal-live-border-strong'),
  ('text-[#1f4230]', 'text-signal-live-text'),
  ('text-[#1a3b29]', 'text-signal-live-text'),
  ('hover:border-[#7fae76]', 'hover:border-signal-live-border-strong'),
  ('hover:bg-[#f7dcda]', 'hover:bg-signal-critical-surface/70'),
  ('border-[#a01616]', 'border-signal-critical'),
  ('text-[#a01616]', 'text-signal-critical-text'),
  ('text-[#751010]', 'text-signal-critical-strong'),
  ('bg-[#c26d00] text-white', 'bg-signal-amber-strong text-white'),
  ("h.isPeak ? 'bg-[#d9730d]'", "h.isPeak ? 'bg-signal-amber-strong'"),
  ("h.amount > 0 ? 'bg-[#37352f]'", "h.amount > 0 ? 'bg-dark-container'"),
  ('bg-[#e2e2df]', 'bg-border-main'),
  ('bg-[#f5f5f4]', 'bg-page-bg'),
  ('bg-[#f7dcda]', 'bg-signal-critical-surface'),
]
tot = {}
for f in FILES:
    s = open(f, encoding='utf-8').read()
    n = 0
    for a, b in RULES:
        c = s.count(a)
        if c and a != b:
            s = s.replace(a, b); n += c
    if n:
        open(f, 'w', encoding='utf-8').write(s)
    tot[f[30:-4].replace('Merchant', '')] = n
print(tot)
