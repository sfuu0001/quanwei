import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { Order, TableItem } from '../../../types';
import { DesktopOperationsConsole } from './desktop/DesktopOperationsConsole';
import { MobileOperationsConsole } from './mobile/node04-rtk/MobileOperationsConsole';
import { DeckThemeSwitcher } from './DeckThemeSwitcher';
import { History, Monitor, Smartphone } from 'lucide-react';
import type { RtkHostBridge, RtkHubDomains } from './mobile/node04-rtk/hostOrderAdapter';

interface MerchantOperationsConsoleReplicaProps {
  orders?: Order[];
  tables?: TableItem[];
  selectedTruckId?: string;
  onSelectTruckId?: (truckId: string) => void;
  showToast?: (msg: string, isSuccess?: boolean) => void;
  onSwitchToClassic?: () => void;
  /** 档1 接线（2026-10-15）：宿主订单回写回调束（接单/拒单/删除/退款审核/不可退/划菜同步），
   *  沿链透传至 RtkHubApp；缺省时中枢保持独立演示形态（全部动作仅本地生效）。 */
  hostBridge?: RtkHostBridge;
  /** 档3-lite（2026-10-15）：宿主演示域状态（等位/恒温柜/告警/审计日志），透传至 RtkHubApp。 */
  hubDomains?: RtkHubDomains;
}

export const MerchantOperationsConsoleReplica: React.FC<MerchantOperationsConsoleReplicaProps> = ({
  orders,
  tables,
  selectedTruckId,
  onSelectTruckId,
  showToast,
  onSwitchToClassic,
  hostBridge,
  hubDomains
}) => {
  // Screen width detection (< 768px -> mobile port)
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 768;
    }
    return false;
  });

  // Manual override for debugging or forced desktop inspection
  const [forcedPort, setForcedPort] = useState<'auto' | 'desktop' | 'mobile'>('auto');

  useEffect(() => {
    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 缺陷 F/H 配套（2026-10-15）：① 把宿主顶栏高度注入 --rtk-bar-h（页头/子标头吸附线）；
  // ② 运行时测量「滚动容器底 → 视口底」的剩余距离注入 --rtk-nav-extra，
  //    让底导航钉到真正的视口底（消除底栏下方残余间隙）。
  const barRef = useRef<HTMLDivElement | null>(null);
  const [barH, setBarH] = useState(0);
  const [navExtra, setNavExtra] = useState(0);
  const [effPadB, setEffPadB] = useState(0);
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const sync = () => {
      setBarH(el.offsetHeight);
      const scope = el.parentElement ? (el.parentElement.querySelector('.rtk-scope') as HTMLElement | null) : null;
      let e: HTMLElement | null = scope;
      let sc: HTMLElement | null = null;
      while (e) {
        const s = getComputedStyle(e);
        if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && e.scrollHeight > e.clientHeight + 10) { sc = e; break; }
        e = e.parentElement;
      }
      if (sc) {
        // 实测两项：滚动容器「底边 → 视口底」的剩余距离（含宿主底部 footer 等）
        // 与滚动容器真实的 padding-bottom（实测桌面 20 / 手机 12，≠ 顶部档位值）
        const extra = Math.max(0, Math.round(window.innerHeight - sc.getBoundingClientRect().bottom));
        setNavExtra(extra);
        setEffPadB(parseFloat(getComputedStyle(sc).paddingBottom) || 0);
      }
    };
    sync();
    // 健壮化（2026-10-15 桌面档 20px 残差终局破案）：
    // ① 宿主 main 出现「溢出」才满足滚动容器条件，而溢出发生在异步数据加载之后；
    // ② 更关键：桌面档默认视图里没有 .rtk-scope —— 中枢 scope 在「点击手机端 RTK」
    //    后才挂载。首测（含早期重试）全部撞上 scope=null → 实测项冻结为 0，且此后
    //    无任何事件再触发重测（RO 只挂了 toolbar 与当时不存在的 scope）。
    // 对策：① 定时重试覆盖数据加载窗口；② RO 增加 observation 锚点 el.parentElement
    //    （wrapper 全程稳定存在，却是 scope 的挂载点：scope 挂载 / 内容增长都会改变
    //    其高度 → 触发重测）；③ 保留窗口 resize。
    const timers: number[] = [];
    for (const ms of [250, 800, 2000, 4000]) timers.push(window.setTimeout(sync, ms));
    const wrapper = el.parentElement;
    let ro: ResizeObserver | null = null;
    let roWrap: ResizeObserver | null = null;
    let roScope: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(sync);
      ro.observe(el);
      if (wrapper) {
        roWrap = new ResizeObserver(sync);
        roWrap.observe(wrapper);
      }
      const scope = wrapper ? (wrapper.querySelector('.rtk-scope') as HTMLElement | null) : null;
      if (scope) {
        roScope = new ResizeObserver(sync);
        roScope.observe(scope);
      }
    }
    window.addEventListener('resize', sync);
    return () => { timers.forEach(clearTimeout); ro?.disconnect(); roWrap?.disconnect(); roScope?.disconnect(); window.removeEventListener('resize', sync); };
  }, []);

  const isRenderingMobile = forcedPort === 'mobile' || (forcedPort === 'auto' && isMobileViewport);

  return (
    <div
      className={`-m-2 sm:-m-4 lg:-m-5 font-sans select-none ${isRenderingMobile ? 'space-y-0' : 'space-y-2'}`}
      style={{
        '--rtk-bar-h': `${barH}px`,
        '--rtk-nav-extra': `${navExtra}px`,
        '--rtk-eff-pad-b': `${effPadB}px`,
        // 缺陷 J 配套（2026-10-15）：wrapper 的负底边距必须抵满「宿主真实 padB」——
        // 宿主 main 有 pb-3 md:pb-8 覆盖（实测 <640=12 / 640-767=16 / 768-1023=32 / ≥1024=20），
        // 而 Tailwind 档位 -m-2/-m-4/-m-5 只有 8/16/20 → 滚到最底部时会漏出
        // max(0, padB - |margin|) 的残差带（实测手机 4px / 中档 16px）。用实测值精确抵消。
        marginBottom: effPadB ? `${-effPadB}px` : undefined,
      } as React.CSSProperties}
    >
      {/* Top Device Port Isolation Switcher Bar */}
      {/* 视觉修复（2026-10-03，三轮迭代，根因在断点语义）：
          ① 标题原文无 whitespace-nowrap → 窄列里被逐字折行成竖排（实测 2 行 / 131px）。
          ② 补 nowrap 后左簇不可收缩，把右簇「电脑端/手机端 2.0」挤出重叠。
          ③ 关键根因：媒体查询断点按「视口宽」判定，而本栏真实约束是「容器宽」。
             宿主订单 tab 内容列常只有 400-600px，视口却是 1440 → max-[900px]:hidden
             永不触发，徽标(74px)+主题器(147px) 全量占位，把可压缩的标题挤到 0px
             （标题完全不可见）。故改用 CSS 容器查询 @container，让响应式跟随栏宽。
          策略：左簇 flex-1 min-w-0；标题 truncate 且保底 min-w 永不为 0；
          徽标 <520px 隐藏、主题器 <380px 隐藏；右簇 shrink-0 始终完整。 */}
      <div
        ref={barRef}
        className={`@container flex items-center justify-between gap-2 px-1 py-1 text-xs min-w-0 ${
          isRenderingMobile ? 'sticky -top-2 sm:-top-4 lg:-top-5 z-20 bg-[#f7f7f5]' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            className="flex-1 min-w-[3.5rem] font-bold text-sm text-deck-ink-1 tracking-tight whitespace-nowrap truncate"
            title="全渠道订单中心 (全新工业副本)"
          >
            全渠道订单中心 (全新工业副本)
          </span>
          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-[2px] bg-deck-brand/10 text-deck-brand border border-deck-brand/20 whitespace-nowrap shrink-0 @max-[460px]:hidden">
            REPLICA v2.0
          </span>
          <span className="shrink-0 @max-[300px]:hidden">
            <DeckThemeSwitcher />
          </span>
        </div>

        {/* Port Simulator Switcher */}
        <div className="flex items-center gap-1 bg-deck-surface-2 p-0.5 rounded-[3px] border border-deck-line-1 shrink-0">
          <button
            type="button"
            onClick={() => setForcedPort('desktop')}
            className={`deck-btn deck-btn-xs flex items-center transition cursor-pointer ${
 !isRenderingMobile
 ? 'bg-white text-deck-brand font-bold shadow-2xs'
 : 'text-deck-ink-2 hover:text-deck-ink-1'
 }`}
            title="强制激活电脑端 12 栅格 4 栏矩阵视口"
          >
            <Monitor className="w-3 h-3" />
            <span>电脑端</span>
          </button>

          <button
            type="button"
            onClick={() => setForcedPort('mobile')}
            className={`deck-btn deck-btn-xs flex items-center transition cursor-pointer ${
 isRenderingMobile
 ? 'bg-white text-deck-brand font-bold shadow-2xs'
 : 'text-deck-ink-2 hover:text-deck-ink-1'
 }`}
            title="强制激活手机端独立副本视口 (NODE-04·RTK)"
          >
            <Smartphone className="w-3 h-3" />
            <span>手机端 RTK</span>
          </button>

          {forcedPort !== 'auto' && (
            <button
              type="button"
              onClick={() => setForcedPort('auto')}
              className="deck-btn deck-btn-2xs text-deck-ink-3 hover:text-deck-ink-1 transition"
              title="恢复跟随视口自动探测"
            >
              [自动]
            </button>
          )}

          {/* 切回经典版（端口级导航，置于顶栏——不进手机壳，避免盖住中枢子标头） */}
          {onSwitchToClassic && (
            <button
              type="button"
              onClick={onSwitchToClassic}
              className="deck-btn deck-btn-xs flex items-center gap-1 text-deck-ink-2 hover:text-deck-danger transition cursor-pointer"
              title="切回经典版全渠道订单中心"
            >
              <History className="w-3 h-3" />
              <span>经典版</span>
            </button>
          )}
        </div>
      </div>

      {/* Conditional Port View (Strict Device Isolation) */}
      {isRenderingMobile ? (
        <MobileOperationsConsole
          orders={orders}
          tables={tables}
          showToast={showToast}
          onSwitchToClassic={onSwitchToClassic}
          hostBridge={hostBridge}
          hubDomains={hubDomains}
        />
      ) : (
        <DesktopOperationsConsole
          orders={orders}
          tables={tables}
          selectedTruckId={selectedTruckId}
          onSelectTruckId={onSelectTruckId}
          showToast={showToast}
          onSwitchToClassic={onSwitchToClassic}
        />
      )}
    </div>
  );
};
