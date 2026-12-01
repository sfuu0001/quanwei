/**
 * EntryExtraSections.tsx —— 入口页新增区块（2026-12-01 P0，remix-untitled 真实现迁移）
 * ----------------------------------------------------------------------------
 * 三个区块全部只用真实数据，无演示占位：
 *  1. EntryPosterCard    门店主题海报（3 风格；数据=当前车 entryConfig 真实字段；Canvas 导出 P3）
 *  2. EntryOrderQueueCard 订单队列（只读映射真实 orders，按 truckId 过滤；叫号/核销走商家端，本卡不放按钮）
 *  3. EntryLocationCard  摊位位置（真实地址 + 营业状态；SVG 互动地图与步行指引编辑 P1/P3）
 * 区块显隐/排序由 entrySectionLayout 驱动（P1 装修面板接入）。
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Gift, MapPin, ReceiptText, Stamp } from 'lucide-react';
import type { Order } from '../../../types';
import { getEntryStamps, redeemStamps, syncStampsWithOrders } from '../../../utils/entryStamps';
import { getTruckPromotions } from '../../../data/truckPromotions';

/* ================= 1. 门店主题海报 ================= */

type PosterStyle = 'editorial' | 'minimal' | 'dark';

const POSTER_STYLES: Array<{ id: PosterStyle; label: string }> = [
  { id: 'editorial', label: '人文刊物' },
  { id: 'minimal', label: '极简留白' },
  { id: 'dark', label: '黑金夜摊' }
];

/** Canvas 960×1280 纯排版海报导出（不绘外链图，无 CORS 假回退；P3 真实现） */
function downloadPosterPng(
  style: PosterStyle,
  data: { truckName: string; truckId: string; locationLabel?: string; openHours?: string; sellingPoints?: string[] }
): void {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const skin = style === 'editorial'
    ? { bg: '#F6F1E7', ink: '#2A2118', muted: 'rgba(42,33,24,0.75)', line: 'rgba(42,33,24,0.3)', kicker: 'URBAN RADAR · 街头食刊' }
    : style === 'minimal'
      ? { bg: '#FFFFFF', ink: '#0F131A', muted: 'rgba(15,19,26,0.6)', line: 'rgba(15,19,26,0.16)', kicker: 'URBAN RADAR' }
      : { bg: '#0F0D09', ink: '#F3DFA8', muted: 'rgba(231,200,120,0.85)', line: 'rgba(231,200,120,0.3)', kicker: 'NIGHT STALL EDITION' };

  ctx.fillStyle = skin.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  /* kicker 顶栏 */
  ctx.fillStyle = skin.ink;
  ctx.font = '700 26px "Source Code Pro", monospace';
  ctx.textAlign = style === 'minimal' ? 'center' : 'left';
  ctx.fillText(skin.kicker, style === 'minimal' ? 480 : 72, 96);
  ctx.strokeStyle = skin.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(72, 130);
  ctx.lineTo(888, 130);
  ctx.stroke();

  /* 主标题（超 8 字拆两行居中） */
  ctx.textAlign = 'center';
  ctx.fillStyle = skin.ink;
  ctx.font = '800 88px "Noto Serif SC", "Songti SC", Georgia, serif';
  const name = data.truckName || '门店海报';
  const mid = Math.ceil(name.length / 2);
  const lines = name.length > 8 ? [name.slice(0, mid), name.slice(mid)] : [name];
  const startY = 420;
  lines.slice(0, 2).forEach((ln, i) => {
    ctx.fillText(ln, 480, startY + i * 110);
  });

  /* 卖点行 */
  ctx.font = '600 30px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText((data.sellingPoints || []).slice(0, 3).join(' · ') || '当日现制 · 售完即止', 480, startY + lines.length * 110 + 30);

  /* 底注 + 虚线装饰 */
  ctx.strokeStyle = skin.line;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(72, 1130);
  ctx.lineTo(888, 1130);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = '500 26px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = skin.muted;
  const foot = [data.openHours, data.locationLabel].filter(Boolean).join(' · ') || '营业时间与地点以现场公告为准';
  ctx.fillText(foot, 480, 1185);

  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `poster-${style}-${data.truckId || 'truck'}.png`;
  a.click();
}

export const EntryPosterCard: React.FC<{
  truckName: string;
  truckId?: string;
  locationLabel?: string;
  openHours?: string;
  sellingPoints?: string[];
}> = ({ truckName, truckId, locationLabel, openHours, sellingPoints }) => {
  const [style, setStyle] = useState<PosterStyle>('editorial');
  const points = (sellingPoints || []).slice(0, 3);
  const foot = [openHours, locationLabel].filter(Boolean).join(' · ') || '营业时间与地点以现场公告为准';

  const handleSave = () => {
    downloadPosterPng(style, { truckName, truckId: truckId || 'truck', locationLabel, openHours, sellingPoints });
  };

  return (
    <section data-entry-section="poster" className="px-4 py-4 border-b border-obs-border flex flex-col gap-2.5 obs-live-section">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-obs-ink tracking-tight">门店主题海报</h2>
        <div className="inline-flex items-center rounded-sm border border-obs-border bg-obs-surface overflow-hidden">
          {POSTER_STYLES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStyle(s.id)}
              className={`px-2 py-1 text-[10.5px] font-semibold cursor-pointer transition-colors ${style === s.id ? 'bg-obs-ink text-white' : 'text-obs-muted hover:text-obs-ink hover:bg-obs-bg'}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleSave}
          className="px-2 py-1 rounded-sm border border-obs-border bg-obs-bg text-[10.5px] font-semibold text-obs-ink hover:border-obs-ink cursor-pointer"
          title="Canvas 绘制 960×1280 高清海报并下载 PNG"
          data-testid="poster-save-btn"
        >
          保存图片
        </button>
      </div>

      {style === 'editorial' && (
        <div className="rounded-sm border border-obs-border bg-[#F6F1E7] px-5 py-6 text-[#2A2118]">
          <div className="flex items-center justify-between border-b border-[#2A2118]/25 pb-2">
            <span className="text-[9.5px] font-bold tracking-[0.2em] uppercase">Urban Radar · 街头食刊</span>
            <span className="font-customer-mono text-[9.5px]">ISSUE-{truckName.slice(0, 2) || 'UR'}</span>
          </div>
          <h3 className="font-display text-[20px] font-bold leading-tight mt-4">{truckName}</h3>
          <p className="text-[11px] mt-1.5 text-[#2A2118]/75">
            {points.length ? points.join(' · ') : '当日现制 · 售完即止'}
          </p>
          <div className="mt-5 pt-2.5 border-t border-dashed border-[#2A2118]/30 flex items-center justify-between text-[10px] text-[#2A2118]/70">
            <span>{foot}</span>
            <Flame className="w-3.5 h-3.5 text-[#B45309]" aria-hidden />
          </div>
        </div>
      )}

      {style === 'minimal' && (
        <div className="rounded-sm border border-obs-border bg-white px-5 py-8 text-center text-obs-ink">
          <p className="text-[9.5px] font-semibold tracking-[0.3em] uppercase text-obs-muted">URBAN RADAR</p>
          <h3 className="font-display text-[22px] font-bold leading-tight mt-3">{truckName}</h3>
          <div className="w-8 h-px bg-obs-border mx-auto my-3" />
          <p className="text-[11px] text-obs-muted">{points.length ? points[0] : '当日现制 · 售完即止'}</p>
          <p className="text-[10px] text-obs-muted mt-1 tabular-nums">{foot}</p>
        </div>
      )}

      {style === 'dark' && (
        <div className="rounded-sm border border-[#3a3325] bg-gradient-to-br from-[#16130d] via-[#0f0d09] to-black px-5 py-7 text-center text-[#E7C878]">
          <p className="font-customer-mono text-[9.5px] font-bold tracking-[0.25em] uppercase text-[#E7C878]/70">NIGHT STALL EDITION</p>
          <h3 className="font-display text-[22px] font-bold leading-tight mt-3 text-[#F3DFA8]">{truckName}</h3>
          <p className="text-[11px] mt-1.5 text-[#E7C878]/85">
            {points.length ? points.join(' · ') : '炭火不熄 · 夜宵照常'}
          </p>
          <div className="mt-4 pt-2.5 border-t border-[#E7C878]/25 text-[10px] text-[#E7C878]/70 tabular-nums">{foot}</div>
        </div>
      )}
    </section>
  );
};

/* ================= 2. 订单队列（只读映射真实订单） ================= */

/** 现煮中：待接单/制作中；待取餐：已出餐待取 */
const COOKING_STATUSES = new Set<Order['status']>(['pending', 'cooking', 'cancel_requested']);
const READY_STATUSES = new Set<Order['status']>(['ready', 'waiting_pickup']);

const QueueGroup: React.FC<{ title: string; count: number; orders: Order[]; tone: 'amber' | 'green' }> = ({ title, count, orders, tone }) => (
  <div>
    <div className="flex items-center justify-between mb-1.5">
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-obs-ink">
        <span className={`w-1.5 h-1.5 rounded-full ${tone === 'amber' ? 'bg-obs-amber obs-live-dot' : 'bg-obs-green obs-live-dot'}`} />
        {title}
      </span>
      <span className="font-customer-mono text-[9.5px] font-bold text-obs-muted tabular-nums">{count} 单</span>
    </div>
    {orders.length === 0 ? (
      <p className="text-[10.5px] text-obs-muted py-1">暂无</p>
    ) : (
      <div className="flex flex-col gap-1">
        {orders.slice(0, 3).map((o) => {
          const first = o.items?.[0];
          const more = (o.items?.length || 0) > 1 ? ` 等${o.items?.length}项` : '';
          return (
            <div key={o.id} className="rounded-sm border border-obs-border bg-obs-bg px-2 py-1.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="font-customer-mono text-[10px] font-bold text-obs-ink">#{(o.orderNo || o.id).slice(-4)}</span>
                <span className="text-[10.5px] text-obs-muted ml-1.5 truncate">
                  {first ? `${first.name} ×${first.quantity}${more}` : '订单明细见小票'}
                </span>
              </div>
              <span className="text-[9.5px] font-semibold text-obs-muted shrink-0 tabular-nums">{o.statusText}</span>
            </div>
          );
        })}
      </div>
    )}
  </div>
);

export const EntryOrderQueueCard: React.FC<{ orders: Order[] }> = ({ orders }) => {
  const { cooking, ready } = useMemo(() => ({
    cooking: orders.filter((o) => COOKING_STATUSES.has(o.status)),
    ready: orders.filter((o) => READY_STATUSES.has(o.status))
  }), [orders]);
  const total = cooking.length + ready.length;

  return (
    <section data-entry-section="orderQueue" className="px-4 py-4 border-b border-obs-border flex flex-col gap-2.5 obs-live-section">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-obs-ink tracking-tight">订单队列</h2>
        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[10.5px] font-semibold tabular-nums ${total > 0 ? 'bg-emerald-50 border border-emerald-200/80 text-obs-green' : 'bg-obs-chip border border-obs-border text-obs-muted'}`}>
          <ReceiptText className="w-3 h-3" aria-hidden />
          {total > 0 ? `进行中 ${total} 单` : '暂无进行中订单'}
        </span>
      </div>
      <div className="rounded-sm border border-obs-border bg-obs-surface/60 p-2.5 flex flex-col gap-2.5">
        <QueueGroup title="现煮中" count={cooking.length} orders={cooking} tone="amber" />
        <QueueGroup title="待取餐" count={ready.length} orders={ready} tone="green" />
      </div>
    </section>
  );
};

/* ================= 3. 摊位位置 ================= */

export const EntryLocationCard: React.FC<{
  address?: string;
  open: boolean;
  statusLabel?: string;
}> = ({ address, open, statusLabel }) => (
  <section data-entry-section="location" className="px-4 py-4 border-b border-obs-border flex flex-col gap-2.5 obs-live-section">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-[15px] font-bold text-obs-ink tracking-tight">摊位位置</h2>
      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[10.5px] font-semibold ${open ? 'bg-emerald-50 border border-emerald-200/80 text-obs-green' : 'bg-obs-chip border border-obs-border text-obs-muted'}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${open ? 'bg-obs-green obs-live-dot' : 'bg-obs-muted'}`} />
        {statusLabel || (open ? '出摊中' : '已收摊')}
      </span>
    </div>
    <div className="rounded-sm border border-obs-border bg-obs-bg p-3 flex items-start gap-2.5">
      <MapPin className="w-4 h-4 text-obs-muted shrink-0 mt-0.5" aria-hidden />
      <div className="min-w-0">
        <p className="text-[12.5px] font-semibold text-obs-ink leading-snug">
          {address || '商家未配置出摊地址'}
        </p>
        <p className="text-[10px] text-obs-muted mt-1">互动地图与步行指引将在商家配置后展示</p>
      </div>
    </div>
  </section>
);

/* ================= 4. 活动与福利（P3：套餐卡 + 按车集章，真实订单完成幂计章） ================= */

const StampDot: React.FC<{ filled: boolean }> = ({ filled }) => (
  <span
    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${filled ? 'bg-obs-ink text-white obs-pop' : 'border border-dashed border-obs-border text-transparent'}`}
  >
    <Stamp className="w-3.5 h-3.5" aria-hidden />
  </span>
);

export const EntryActivityCard: React.FC<{
  truckId: string;
  orders: Order[];
  showToast?: (msg: string) => void;
}> = ({ truckId, orders, showToast }) => {
  /* 订单完成 → 幂等计章（countedOrderIds 防重，跨刷新安全） */
  const [stamps, setStamps] = useState(() => getEntryStamps(truckId));
  useEffect(() => {
    syncStampsWithOrders(truckId, orders);
    setStamps(getEntryStamps(truckId));
    /* 切车重读（truckId 参数化，防残留上一车进度） */
  }, [truckId, orders]);

  useEffect(() => {
    const onChanged = () => setStamps(getEntryStamps(truckId));
    window.addEventListener('entry-stamps-changed', onChanged);
    return () => window.removeEventListener('entry-stamps-changed', onChanged);
  }, [truckId]);

  /* 套餐卡：取商家券域的套餐/组合类 promo（无则整卡不渲染，避免假套餐） */
  const combo = useMemo(() => {
    const bundle = getTruckPromotions(truckId);
    return bundle.promos.find((p) => p.kind.includes('套餐') || p.kind.includes('组合')) || null;
  }, [truckId]);

  const handleRedeem = () => {
    const r = redeemStamps(truckId);
    showToast?.(r.message);
    setStamps(getEntryStamps(truckId));
  };

  const canRedeem = stamps.count >= stamps.goal;

  return (
    <section data-entry-section="activity" className="px-4 py-4 border-b border-obs-border flex flex-col gap-2.5 obs-live-section">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-obs-ink tracking-tight">活动与福利</h2>
        <span className="font-customer-mono text-[9.5px] font-bold text-obs-muted uppercase tracking-wider"> perks</span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {/* 套餐特惠卡：无真实套餐券时不渲染 */}
        {combo ? (
          <button
            type="button"
            onClick={() => showToast?.(`${combo.title}：${combo.amountLabel}，领券后结算自动抵扣`)}
            className="rounded-sm border border-obs-border bg-obs-bg p-3 text-left cursor-pointer hover:border-obs-ink obs-btn-press"
          >
            <span className="font-customer-mono text-[9px] font-bold text-obs-amber uppercase tracking-wider">套餐特惠</span>
            <h3 className="text-[13px] font-bold text-obs-ink leading-tight mt-1 truncate">{combo.title}</h3>
            <p className="text-[10.5px] text-obs-muted mt-1 tabular-nums">{combo.amount} · {combo.amountLabel}</p>
          </button>
        ) : (
          <div className="rounded-sm border border-dashed border-obs-border p-3 text-left opacity-60">
            <span className="font-customer-mono text-[9px] font-bold text-obs-muted uppercase tracking-wider">套餐特惠</span>
            <p className="text-[11px] text-obs-muted mt-1.5">商家暂未上架套餐</p>
          </div>
        )}

        {/* 集章卡：真实订单完成计数，集满兑礼 */}
        <div className="rounded-sm border border-obs-border bg-obs-bg p-3" data-testid="stamp-card">
          <div className="flex items-center justify-between">
            <span className="font-customer-mono text-[9px] font-bold text-obs-amber uppercase tracking-wider">集章福利</span>
            <span className="text-[9.5px] font-semibold text-obs-muted tabular-nums">{stamps.count}/{stamps.goal} 章</span>
          </div>
          <div className="flex gap-1.5 mt-2" data-testid="stamp-dots">
            {Array.from({ length: stamps.goal }).map((_, i) => (
              <StampDot key={i} filled={i < stamps.count} />
            ))}
          </div>
          <button
            type="button"
            onClick={handleRedeem}
            className={`mt-2 w-full px-2 py-1.5 rounded-sm text-[10.5px] font-bold cursor-pointer obs-btn-press ${canRedeem ? 'bg-obs-ink text-white hover:bg-obs-ink/85' : 'bg-obs-chip text-obs-muted cursor-not-allowed'}`}
            data-testid="stamp-redeem-btn"
          >
            {canRedeem ? `立即兑换「${stamps.rewardName}」` : `完成 ${stamps.goal - stamps.count} 单解锁兑礼`}
          </button>
          {stamps.redeemedHistory[0] && (
            <p className="text-[9px] text-obs-muted mt-1.5 font-customer-mono">
              最近凭号：{stamps.redeemedHistory[0].code} · 请至窗口核销
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
