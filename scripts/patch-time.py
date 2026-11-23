# -*- coding: utf-8 -*-
import io

p = 'src/components/merchant/MerchantAnalytics.tsx'
s = io.open(p, encoding='utf-8', newline='').read()

def rep(old, new, n=1):
    global s
    for v in ('\r\n', '\n'):
        o = old.replace('\n', v)
        nn = new.replace('\n', v)
        if o in s:
            s = s.replace(o, nn, n)
            return True
    return False

# ---------- 1) 手机号脱敏 ----------
ok1 = rep("""  // 日期模式：'specific_day' (指定具体某天) | 'today' | 'yesterday' | 'week' | 'month'""",
"""  // 手机号脱敏：店内屏幕公开可见，只留前三后四（138****1234）
  const maskPhone = (raw?: string): string => {
    if (!raw) return '-';
    const digits = raw.replace(/\\D/g, '');
    if (digits.length >= 7) {
      const prefix = raw.startsWith(digits) ? '' : raw.slice(0, raw.indexOf(digits));
      const suffix = raw.slice(raw.indexOf(digits) + digits.length);
      return `${prefix}${digits.slice(0, 3)}****${digits.slice(-4)}${suffix}`;
    }
    return raw;
  };

  // 日期模式：'specific_day' (指定具体某天) | 'today' | 'yesterday' | 'week' | 'month'""")

ok2 = rep("""      phone: o.userPhone || '-',""", """      phone: maskPhone(o.userPhone),""")

ok3 = rep("""                        <span className="font-mono text-[10px] text-[#787774]">
                          {order.userPhone || '-'}
                        </span>""",
"""                        <span className="font-mono text-[10px] text-[#787774]">
                          {maskPhone(order.userPhone)}
                        </span>""")

# ---------- 2) 自定义区间状态 + 记忆 ----------
ok4 = rep("""  const [dateMode, setDateMode] = useState<'today' | 'yesterday' | 'specific_day' | 'week' | 'month'>('today');""",
"""  const [dateMode, setDateMode] = useState<'today' | 'yesterday' | 'specific_day' | 'week' | 'month' | 'custom'>('today');
  // 2026-11-23 自定义区间（营收按菜品/时间细化的前置）：[from, to] 为 YYYY-MM-DD，含首尾
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  // 记住上次选择（spec 4.4：筛选记忆）
  useEffect(() => {
    try {
      const saved = localStorage.getItem('obsidian_analytics_time_v1');
      if (saved) {
        const j = JSON.parse(saved) as { dateMode?: string; customFrom?: string; customTo?: string };
        if (j.dateMode === 'custom' && j.customFrom && j.customTo) {
          setDateMode('custom');
          setCustomFrom(j.customFrom);
          setCustomTo(j.customTo);
        }
      }
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    if (dateMode === 'custom' && customFrom && customTo) {
      try { localStorage.setItem('obsidian_analytics_time_v1', JSON.stringify({ dateMode, customFrom, customTo })); } catch { /* ignore */ }
    }
  }, [dateMode, customFrom, customTo]);""")

# ---------- 3) targetDateBounds 支持 custom ----------
ok5 = rep("""    // specific_day: 指定具体任意一天""",
"""    // custom: 自定义区间（含首尾），对比期 = 等长的前一段
    if (dateMode === 'custom' && customFrom && customTo) {
      const parse = (str: string): number | null => {
        const parts = str.split('-');
        if (parts.length !== 3) return null;
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const d = parseInt(parts[2], 10);
        if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
        return new Date(y, m, d).getTime();
      };
      const fromTs = parse(customFrom);
      const toTs = parse(customTo);
      if (fromTs !== null && toTs !== null) {
        const start = Math.min(fromTs, toTs);
        const endExclusive = Math.max(fromTs, toTs) + 86400000;
        const span = endExclusive - start;
        return {
          start,
          end: endExclusive,
          prevStart: start - span,
          prevEnd: start,
          label: `${customFrom} ~ ${customTo}`
        };
      }
    }

    // specific_day: 指定具体任意一天""")

# ---------- 4) 预设与输入 ----------
ok6 = rep("""                { id: 'today', label: '今日实时' },
                { id: 'yesterday', label: '昨日' },
                { id: 'week', label: '近 7 日' },
                { id: 'month', label: '本月累计' },
                { id: 'specific_day', label: '📅 自选指定日期' }""",
"""                { id: 'today', label: '今日实时' },
                { id: 'yesterday', label: '昨日' },
                { id: 'week', label: '近 7 日' },
                { id: 'month', label: '本月累计' },
                { id: 'specific_day', label: '📅 自选指定日期' },
                { id: 'custom', label: '区间' }""")

ok7 = rep("""            {/* 自选指定具体某一天的日历选择器 (Specific Date Picker) */}""",
"""            {/* 自定义区间：开始 — 结束（含首尾） */}
            {dateMode === 'custom' && (
              <div className="flex items-center gap-1.5 bg-[#edf6f1] px-2.5 py-0.5 rounded-[2px] border border-[#cbe4d7]">
                <span className="text-[11px] text-[#2b593f] font-medium">区间:</span>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="bg-white border border-[#e6e6e4] rounded-[2px] px-2 py-0.5 text-xs text-[#37352f] font-mono focus:outline-hidden focus:border-[#2b593f]"
                />
                <span className="text-[11px] text-[#787774]">~</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="bg-white border border-[#e6e6e4] rounded-[2px] px-2 py-0.5 text-xs text-[#37352f] font-mono focus:outline-hidden focus:border-[#2b593f]"
                />
                {customFrom && customTo && customFrom > customTo && (
                  <span className="text-[10px] text-[#ba1a1a]">起止反了</span>
                )}
              </div>
            )}

            {/* 自选指定具体某一天的日历选择器 (Specific Date Picker) */}""")

print('脱敏:', ok1, ok2, ok3, '| 状态:', ok4, '| 区间:', ok5, '| 预设:', ok6, '| 输入:', ok7)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
