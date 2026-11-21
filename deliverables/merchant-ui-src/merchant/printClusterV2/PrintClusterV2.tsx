import React, { useEffect, useState } from 'react';
import './tokens/printClusterV2.css';
// 0 遗漏部署：直接挂载源工程 App 本体（其组件 / 类型 / 音效全在 source/ 内自洽）
import SourcePrintClusterApp from './source/App';

/**
 * 档口小票拆单打印（新版副本）
 * ---------------------------------------------------------------------------
 * 与旧界面 `MerchantPrintingHub` 并列共存，作为独立菜单项进入，旧界面完全保留。
 *
 * （2026-10-12 更新：旧界面「小票打印」tab 已永久删除，本组件为打印链路唯一入口；
 *  自动出单引擎入口在根 App.tsx，与本 tab 是否激活无关。）
 *
 * 双端隔离契约（设计归档 DM-UR-2026-008）：
 *   md = 768px 硬性分水岭
 *     < 768px  → 极简安全占位（品牌 + 分辨率指引），不挂载任何硬件操作控件
 *     ≥ 768px  → 源工程完整工业桌面主控台（1:1 原样）
 *
 * 视觉令牌：`tokens/printClusterV2.css` 补齐源工程缺失的工业动效 ——
 *           共 **9 个 `.anim-*` 工具类，复用 8 组 `@keyframes`**（`radarPing` 被
 *           `.anim-radar-ping` 与 `.anim-radar-wave` 共用，属设计）；
 *           字体沿用主项目默认栈（不指定 font-family，遵守零等宽铁律）。
 */

const MD_BREAKPOINT = 768;

/** 视口隔离闸门：以 matchMedia 为准，避免仅靠 CSS 隐藏导致移动端仍挂载硬件控件 */
function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia(`(min-width: ${MD_BREAKPOINT}px)`).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(min-width: ${MD_BREAKPOINT}px)`);
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  return isDesktop;
}

/** 手机端：极简安全占位 —— 不渲染任何可触发硬件指令的控件 */
const MobilePlaceholder: React.FC = () => (
  <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 px-6 text-center select-none">
    <div className="w-12 h-12 rounded-xl border border-neutral-300 bg-white flex items-center justify-center">
      <span className="text-[13px] font-black tracking-tight text-neutral-900">UR</span>
    </div>
    <div className="space-y-1">
      <h2 className="text-sm font-bold text-neutral-900 tracking-tight">URBAN RADAR 档口打印集群</h2>
      <p className="text-[11px] text-neutral-500">工业硬件调度中枢 · 桌面端专用</p>
    </div>
    <div className="max-w-[300px] rounded-xl border border-neutral-200 bg-white px-4 py-3">
      <p className="text-[11px] leading-relaxed text-neutral-600">
        本模块含切刀复位、出纸测试、蓝牙解绑等
        <span className="font-bold text-neutral-900">破坏性硬件指令</span>
        ，为避免手持设备误触，请在
        <span className="font-bold text-neutral-900"> ≥ 768px </span>
        的工控宽屏终端上使用。
      </p>
    </div>
  </div>
);

export const PrintClusterV2: React.FC = () => {
  const isDesktop = useIsDesktop();
  if (!isDesktop) return <MobilePlaceholder />;
  return (
    <div className="pcv2-root">
      <SourcePrintClusterApp />
    </div>
  );
};

export default PrintClusterV2;