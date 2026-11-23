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

# ---------- 1) 抽屉状态与数据派生（放在 displayedDishesRank 之后） ----------
ok1 = rep("""  const displayedDishesRank = showAllDishes ? allDishesRankList : allDishesRankList.slice(0, 5);""",
"""  const displayedDishesRank = showAllDishes ? allDishesRankList : allDishesRankList.slice(0, 5);

  // -------------------------------------------------------------
  // 单品抽屉（2026-11-23）：点菜品行 → 该菜品的日/月曲线 + 分端构成 + 订单列表
  // 数据只在打开时派生一次（useMemo 依赖 drawerDish 与区间）
  // -------------------------------------------------------------
  const [drawerDish, setDrawerDish] = useState<string | null>(null);
  const drawerData = useMemo(() => {
    if (!drawerDish) return null;
    const localKey = (ts: number): string => {
      const d = new Date(ts);
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${d.getFullYear()}-${mm}-${dd}`;
    };
    const dayMap: Record<string, { date: string; qty: number; revenue: number; delivery: number; dine_in: number; pickup: number }> = {};
    const orders: { orderNo: string; at: number; channel: string; qty: number; amount: number }[] = [];
    const chanAgg = { delivery: 0, dine_in: 0, pickup: 0 };

    for (const o of currentRangeOrders) {
      const matched = o.items.filter((it) => it.name === drawerDish);
      if (!matched.length) continue;
      const qty = matched.reduce((a, it) => a + it.quantity, 0);
      const amount = matched.reduce((a, it) => a + it.price * it.quantity, 0);
      const key = localKey(orderTs(o));
      if (!dayMap[key]) dayMap[key] = { date: key, qty: 0, revenue: 0, delivery: 0, dine_in: 0, pickup: 0 };
      dayMap[key].qty += qty;
      dayMap[key].revenue += amount;
      if (o.channelType === 'delivery' || o.channelType === 'dine_in' || o.channelType === 'pickup') {
        chanAgg[o.channelType] += qty;
        dayMap[key][o.channelType] += qty;
      }
      orders.push({
        orderNo: o.orderNo,
        at: orderTs(o),
        channel: o.channelType === 'delivery' ? '外卖' : o.channelType === 'dine_in' ? '堂食' : o.channelType === 'pickup' ? '自提' : '未标记',
        qty,
        amount
      });
    }

    const byDay = Object.values(dayMap).sort((a, b) => a.date.localeCompare(b.date));
    orders.sort((a, b) => b.at - a.at);
    const totalQty = byDay.reduce((a, d) => a + d.qty, 0);
    const totalRevenue = byDay.reduce((a, d) => a + d.revenue, 0);
    return { byDay, orders: orders.slice(0, 30), chanAgg, totalQty, totalRevenue };
  }, [drawerDish, currentRangeOrders]);""", 1)

# ---------- 2) 菜品行可点：打开抽屉 ----------
ok2 = rep("""                return (
                  <div key={dish.name} className="space-y-1 p-2 rounded-[2px] hover:bg-[#fafaf8] transition-colors border border-transparent hover:border-[#e6e6e4]">""",
"""                return (
                  <div
                    key={dish.name}
                    role="button"
                    tabIndex={0}
                    aria-label={`查看 ${dish.name} 的单品分析`}
                    onClick={() => setDrawerDish(dish.name)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setDrawerDish(dish.name);
                      }
                    }}
                    className="space-y-1 p-2 rounded-[2px] hover:bg-[#fafaf8] transition-colors border border-transparent hover:border-[#e6e6e4] cursor-pointer"
                    title="点击查看单品分析"
                  >""", 1)

# ---------- 3) 抽屉 UI（插在主 return 的最后一个 } 之前） ----------
drawer_jsx = """
      {/* 单品分析抽屉（2026-11-23）：菜品 × 时间 × 三端 */}
      {drawerDish && drawerData && (
        <div className="fixed inset-0 z-[70] flex justify-end" role="dialog" aria-label={`单品分析：${drawerDish}`}>
          <div className="absolute inset-0 bg-[rgba(26,26,23,0.32)]" onClick={() => setDrawerDish(null)} />
          <aside className="relative w-full max-w-[420px] h-full bg-white border-l border-[#d3d1cb] flex flex-col overflow-hidden">
            <header className="px-4 py-3 bg-[#fbfbfa] border-b border-[#e6e6e4] flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <h3 className="font-semibold text-sm text-[#37352f] truncate">{drawerDish}</h3>
                <p className="text-[10px] text-[#787774]">
                  单品分析 · 当前区间 {targetDateBounds.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerDish(null)}
                className="w-7 h-7 grid place-items-center rounded-[2px] cursor-pointer text-[#787774] hover:text-[#37352f]"
                aria-label="关闭单品分析"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
              {/* 汇总 */}
              <div className="grid grid-cols-3 gap-2">
                <div className="border border-[#e6e6e4] rounded-[4px] p-2.5">
                  <div className="text-[9.5px] uppercase tracking-[0.06em] text-[#787774]">销量</div>
                  <div className="text-[22px] font-semibold text-[#37352f] tabular-nums leading-tight">
                    {drawerData.totalQty}<span className="text-[11px] font-normal text-[#787774] ml-1">份</span>
                  </div>
                </div>
                <div className="border border-[#e6e6e4] rounded-[4px] p-2.5">
                  <div className="text-[9.5px] uppercase tracking-[0.06em] text-[#787774]">营收</div>
                  <div className="text-[22px] font-semibold text-[#37352f] tabular-nums leading-tight">
                    ¥{drawerData.totalRevenue.toFixed(0)}
                  </div>
                </div>
                <div className="border border-[#e6e6e4] rounded-[4px] p-2.5">
                  <div className="text-[9.5px] uppercase tracking-[0.06em] text-[#787774]">笔单价</div>
                  <div className="text-[22px] font-semibold text-[#37352f] tabular-nums leading-tight">
                    {drawerData.totalQty ? `¥${(drawerData.totalRevenue / drawerData.totalQty).toFixed(1)}` : '—'}
                  </div>
                </div>
              </div>

              {/* 分端构成 */}
              <div>
                <div className="text-[9.5px] uppercase tracking-[0.06em] text-[#787774] mb-1.5">三端构成（按份）</div>
                {(() => {
                  const c = drawerData.chanAgg;
                  const total = c.delivery + c.dine_in + c.pickup;
                  const rows: [string, number, string][] = [
                    ['外卖', c.delivery, '#1c5598'],
                    ['堂食', c.dine_in, '#2b593f'],
                    ['自提', c.pickup, '#965400']
                  ];
                  return (
                    <div className="space-y-1.5">
                      {rows.map(([label, v, color]) => (
                        <div key={label} className="flex items-center gap-2">
                          <span className="w-8 text-[10.5px] text-[#5a5854]">{label}</span>
                          <div className="flex-1 h-2 bg-[#efefed] rounded-[1px] overflow-hidden">
                            <div
                              className="h-full rounded-[1px]"
                              style={{ width: `${total ? (v / total) * 100 : 0}%`, background: color }}
                            />
                          </div>
                          <span className="text-[10px] text-[#787774] tabular-nums w-16 text-right">
                            {v} 份 · {total ? Math.round((v / total) * 100) : 0}%
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* 日曲线 */}
              <div>
                <div className="text-[9.5px] uppercase tracking-[0.06em] text-[#787774] mb-1.5">
                  逐日销量（{drawerData.byDay.length} 天）
                </div>
                {drawerData.byDay.length === 0 ? (
                  <div className="text-[11px] text-[#787774] py-4 text-center border border-dashed border-[#d3d1cb] rounded-[2px]">
                    当前区间该菜品无销售
                  </div>
                ) : (
                  <div className="flex items-end gap-1 h-24 border-b border-[#e6e6e4] pb-0.5" title="柱高=当日销量">
                    {(() => {
                      const maxQ = Math.max(...drawerData.byDay.map((d) => d.qty), 1);
                      return drawerData.byDay.map((d) => (
                        <div
                          key={d.date}
                          className="flex-1 min-w-[6px] bg-[#2b593f] rounded-t-[1px] hover:bg-[#204430] transition-colors"
                          style={{ height: `${(d.qty / maxQ) * 100}%`, minHeight: d.qty > 0 ? 2 : 1 }}
                          title={`${d.date}：${d.qty} 份 · ¥${d.revenue.toFixed(0)}（外${d.delivery}/堂${d.dine_in}/提${d.pickup}）`}
                        />
                      ));
                    })()}
                  </div>
                )}
                <div className="text-[9.5px] text-[#787774] mt-1">
                  {drawerData.byDay.length > 0 &&
                    `${drawerData.byDay[0].date} ~ ${drawerData.byDay[drawerData.byDay.length - 1].date}`}
                </div>
              </div>

              {/* 订单列表 */}
              <div>
                <div className="text-[9.5px] uppercase tracking-[0.06em] text-[#787774] mb-1.5">
                  该菜品订单（近 30 条）
                </div>
                <div className="space-y-1">
                  {drawerData.orders.length === 0 && (
                    <div className="text-[11px] text-[#787774] py-2 text-center">无记录</div>
                  )}
                  {drawerData.orders.map((o) => {
                    const d = new Date(o.at);
                    const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                    return (
                      <div key={o.orderNo + o.at} className="flex items-center gap-2 text-[10.5px] py-1 border-b border-[#efefed] last:border-b-0">
                        <span className="text-[#787774] tabular-nums w-10">{hhmm}</span>
                        <span className="text-[#5a5854] truncate flex-1">{o.orderNo}</span>
                        <span className="text-[9.5px] px-1 rounded-[2px] bg-[#f7f7f5] border border-[#e6e6e4] text-[#787774]">
                          {o.channel}
                        </span>
                        <span className="tabular-nums text-[#5a5854]">{o.qty} 份</span>
                        <span className="tabular-nums text-[#37352f] font-medium w-14 text-right">¥{o.amount.toFixed(0)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};"""

ok3 = rep("""      )}
    </div>
  );
};""", drawer_jsx, 1)

# ---------- 4) 需要 X 图标 ----------
ok4 = rep("} from 'lucide-react';", "  X\n} from 'lucide-react';", 1) if 'X,' not in s.split("from 'lucide-react'")[0] else (True, '已有X')

print('状态与数据:', ok1, '| 行可点:', ok2, '| 抽屉UI:', ok3, '| 图标:', ok4)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
