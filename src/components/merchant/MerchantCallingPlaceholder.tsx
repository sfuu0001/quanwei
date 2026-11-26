import React from 'react';
import { Megaphone, PackageOpen } from 'lucide-react';

/**
 * MerchantCallingPlaceholder —— 「前台叫号取餐与等位排队中枢」占位页（2026-10-14）
 *
 * 背景：原叫号取餐界面（MerchantCallingHub + calling-hub/* 共 7 个文件）已整界面删除并完成解耦。
 * 本组件在原位置（tab `calling`）承接占位职责：
 *   1) 说明该界面已移除、不再与商家系统保持同步；
 *   2) 说明后续用途（供新版叫号 / 取餐中枢接入，规划中）；
 *   3) 保证导航与深链（?role=merchant&merchantTab=calling）不因界面缺失而报错。
 *
 * 约束：纯静态展示，零 props、零副作用、零存储/事件依赖。
 */
export const MerchantCallingPlaceholder: React.FC = () => {
  return (
    <div className="space-y-3">
      {/* 页首横幅：沿用原界面视觉锚点 + 显式「已移除」标记 */}
      <div className="flex items-center gap-2.5 rounded-console bg-dark-container px-3.5 py-2.5 text-white">
        <Megaphone className="w-4 h-4 text-accent-orange shrink-0" />
        <span className="font-bold text-xs tracking-wide whitespace-nowrap">
          URBAN RADAR // 前台叫号取餐与等位排队中枢
        </span>
        <span className="ml-auto shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-[3px] bg-white/10 border border-white/20 text-[#E2E2DF]">
          已移除
        </span>
      </div>

      {/* 占位说明卡 */}
      <div className="bg-white border border-[#E2E2DF] rounded-lg shadow-2xs px-5 py-6">
        <div className="flex items-start gap-3 max-w-2xl">
          <div className="w-9 h-9 rounded-console bg-[#F6F6F4] border border-[#E2E2DF] flex items-center justify-center shrink-0">
            <PackageOpen className="w-4 h-4 text-[#71767B]" />
          </div>
          <div className="min-w-0 space-y-2">
            <h2 className="text-sm font-bold text-[#111827]">该界面已移除</h2>
            <p className="text-xs text-[#5A5854] leading-relaxed">
              原「前台叫号取餐与等位排队中枢」界面已于 2026-10-14 移除，不再与商家系统保持同步。
              此位置保留为占位入口，导航与深链（?merchantTab=calling）可正常访问，不会因界面缺失而报错。
            </p>
            <div className="space-y-1 pt-1">
              <p className="text-[11px] text-[#71767B] leading-relaxed">
                <span className="font-semibold text-[#5A5854]">原功能范围：</span>
                现场取号与排队票据、语音广播与音色路由、取餐码核对、双屏大屏镜像、等位时长策略。
              </p>
              <p className="text-[11px] text-[#71767B] leading-relaxed">
                <span className="font-semibold text-[#5A5854]">后续用途：</span>
                供后续新版叫号 / 取餐中枢接入（规划中）；在此之前，本入口不提供任何叫号取餐操作。
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
