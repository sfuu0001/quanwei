# -*- coding: utf-8 -*-
import re, os
os.chdir(r'C:\Users\Public\wb-p0-ws\src\components\merchant')
FILES = ['MerchantAnalytics.tsx','MerchantPaymentChannels.tsx','MerchantShiftRefund.tsx',
         'MerchantMarketingHub.tsx','MerchantMemberCRM.tsx','MerchantUserDataCenter.tsx',
         'MerchantCategoryBrandSettings.tsx','MerchantStallGPS.tsx']
SUSPECT = ['bg-signal-live"', "bg-signal-live'", 'bg-[#fdf6e3]', 'bg-[#eef3fa]', 'bg-[#f7dcda]',
           'bg-[#f7e9c9]', 'bg-[#d44333]', 'bg-[#c26d00]', 'bg-[#1c5598]', 'bg-[#143e70]',
           'bg-[#b03022]', 'bg-[#001c38]', 'bg-[#111827]', 'bg-[#37352F]', 'bg-[#37352f]',
           'bg-signal-critical-surface/80', 'bg-signal-sky-surface', 'bg-[#edf3ec]',
           'bg-signal-live-surface/70', 'bg-signal-live-surface/50', 'bg-signal-critical-surface/30',
           'bg-[#dfe9dc]', 'bg-signal-live-surface ', 'bg-signal-critical-surface ',
           'bg-signal-amber-bg', 'bg-signal-amber-strong', 'bg-[#d9730d]', 'bg-[#dcbd7e]']
for f in FILES:
    lines = open(f, encoding='utf-8').read().split('\n')
    for i, ln in enumerate(lines, 1):
        for pat in SUSPECT:
            if pat in ln:
                cls = re.search(r'className="?[`\'{]([^`\'"}]*)', ln)
                cn = (cls.group(1) if cls else ln)[:110]
                print(f'{f[:22]:22s}:{i:4d} [{pat[3:][:26]:26s}] {cn}')
                break
