/* =========================================================================
 * ⛔ 分辨率锁定 RESOLUTION LOCK —— 禁止修改 / DO NOT MODIFY ⛔
 * 本组件为「客食端（顾客点餐前台）」的桌面壳：
 *   - 独立访问（电脑端 ≥1024px）：以白底直角壳居中呈现，默认基准机型
 *     iPhone 15 Pro Max 430×932（逻辑 px）——尺寸来源
 *     src/constants/deviceViewport.ts，禁止改动默认基准档。
 *   - 移动端（<1024px）：全屏直铺（100dvh），不套壳。
 * 可通过 props 覆盖宽高（预览列的自定义机型场景），默认走基准档。
 * 任何 AI / 开发者修复其他问题时不得改动基准尺寸与 translateZ(0)
 * （后者是 fixed 弹层包含块的关键，删除会导致弹层铺满整屏）。
 * ========================================================================= */
import React, { useEffect, useState } from 'react';
import {
  PHONE_FRAME_MEDIA_QUERY,
  DEFAULT_DEVICE_ID,
  getDeviceById
} from '../../constants/deviceViewport';
import { CustomerRemoteAssistWrapper } from './CustomerRemoteAssistWrapper';

interface CustomerPhoneFrameProps {
  children: React.ReactNode;
  /** 覆盖宽度（逻辑 px）；不传 = 默认基准档 */
  width?: number;
  /** 覆盖高度（逻辑 px）；不传 = 默认基准档 */
  height?: number;
  /** 底部标注文字；不传 = 默认机型标注 */
  caption?: string;
  /** 嵌入模式（弹窗/监控视口内使用）：外层不做 100dvh 全屏居中，仅输出壳本体（尺寸/translateZ 锁定不变） */
  embedded?: boolean;
}

export const CustomerPhoneFrame: React.FC<CustomerPhoneFrameProps> = ({ children, width, height, caption, embedded }) => {
  /* ---------------------------------------------------------------------
   * 嵌入模式（embedded）**不再看视口宽度**，无条件出壳。
   *
   * 2026-10-04 P0 修复（会话-06 · BUG-A 配套）：
   *   原逻辑用 `matchMedia('(min-width:1024px)')` 判 isDesktop，
   *   而商家端 CCTV 手机舱所在视口在窄屏下 **< 1024px**（实测 900px 档），
   *   于是 embedded=true 也被判为移动端 → 走「全屏直铺」分支，
   *   **该分支没有任何宽度约束**（无壳、无 translateZ 包含块）：
   *     · iframe 被拉成容器全宽（实测 842px，远超基准档 430）
   *     · App 在 842px 下重排，与 430 基准的布局完全不同
   *     · fixed 弹层失去 translateZ(0) 包含块 → 铺满整个视口
   *   也就是说「同一个客食端 App」在 900px 窄屏下又变成第三套宽度。
   *
   *   修正：`embedded` 表达的是「调用方已明确要求出壳」（CCTV 手机舱自带壳容器），
   *   与宿主机视口宽度无关，因此 embedded 时直接强制 isDesktop=true。
   *   ⛔ 基准尺寸(430×932) 与 translateZ(0) 均未改动。
   * ------------------------------------------------------------------- */
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (embedded) return true;
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(PHONE_FRAME_MEDIA_QUERY).matches;
  });

  useEffect(() => {
    if (embedded) { setIsDesktop(true); return; }
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia(PHONE_FRAME_MEDIA_QUERY);
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [embedded]);

  /* 【2026-12-02 桌面全宽修复】≥1024 视口不再套手机壳：
     食客端自带完整 lg: 桌面样式（分类侧栏/双栏菜品流），壳把它锁死在 430px，
     导致桌面只能看手机样式，会员中心桌面双栏塞进 430 壳后文字挤压错位（用户报告「乱码」）。
     桌面直铺全宽，lg: 样式接管；embedded（CCTV 手机舱）仍强制出壳不受影响。 */
  if (!isDesktop || !embedded) {
    // 移动端 / 非嵌入桌面视口：原样全屏（100dvh），不套壳，接入远程协助包装器
    return (
      <div className="relative h-[100dvh] w-full overflow-hidden">
        <CustomerRemoteAssistWrapper>{children}</CustomerRemoteAssistWrapper>
      </div>
    );
  }

  const preset = getDeviceById(DEFAULT_DEVICE_ID)!;
  const w = width ?? preset.width;   // ⛔ 默认基准 430
  const h = height ?? preset.height; // ⛔ 默认基准 932
  const cap = caption ?? `${preset.label} · ${w}×${h} · 客食端标准视口`;

  return (
    <div className={embedded ? 'flex items-center justify-center select-none' : 'min-h-[100dvh] w-full flex items-center justify-center bg-[#ffffff] py-4 select-none'}>
      <div className="flex flex-col items-center gap-2">
        {/* 视口壳：白底 · 直角 · 1px hairline · 无阴影 —— ⛔ 尺寸锁定，勿改
            translateZ(0)：让壳成为 fixed 后代的包含块（弹层约束在壳内），必须保留 */}
        <div
          className="relative overflow-hidden bg-[#ffffff] border border-[#e2e2df]"
          style={{
            width: w,
            height: `min(${h}px, calc(100dvh - 56px))`,
            transform: 'translateZ(0)'
          }}
        >
          {/* 嵌入模式（CCTV 手机舱）：跳过客食端协助包装器。
            注意：这不是「授权弹窗缺失」的原因 —— 2026-10-04 实测定位到真正的
            断点是**跨域**（iframe origin=localhost 与宿主 127.0.0.1 不同源），
            导致 remoteAssistEngine 的 BroadcastChannel / localStorage 通道全部失效，
            镜像收不到商���端的 requesting 会话 → 必然 60s 超时。
            Wrapper 本身已用 `!IS_MIRROR_EMBED` 正确跳过了防误触层与光标
            （见CustomerRemoteAssistWrapper.tsx:155/164），镜像场景本就被完整支持；
            这里保持原样，交由 embedMode 的 postMessage 授权通道解决跨域问题。 */}
          {embedded ? children : <CustomerRemoteAssistWrapper>{children}</CustomerRemoteAssistWrapper>}
        </div>
        <div className="font-semibold text-[10px] text-[#9a9a96] tracking-wider">{cap}</div>
      </div>
    </div>
  );
};
