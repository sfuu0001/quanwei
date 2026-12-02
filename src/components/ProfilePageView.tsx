import React from 'react';
import type { UserProfile, Order } from '../types';
import { UnifiedPageHeader } from './ui/UnifiedPageHeader';
import { MemberCenterPage } from '../MemberCenterPage';

/**
 * ==============================================================================
 * ProfilePageView —— 「我的」界面（2026-12-02 解耦审计后清空为空白 · 换皮植入点）
 * ==============================================================================
 * 解耦审计结论（穷尽引用取证）：
 *   1. 原版 3064 行业务内容（用户卡/设备身份卡/地址簿/券入口/VIP/云同步/SMS 验证/
 *      安全与钱包设置/用户反馈等）已全部移除；
 *   2. Profile 专属子件 UserProfileEditView（components/user/）与 DeviceIdentityCard
 *      ——文件保留未渲染（换皮时可复用或另行处置）；
 *   3. 共用组件不随本次清空：
 *      · CouponsCenterView —— 仍由 App.tsx coupons tab 独立渲染；
 *      · CloudbaseStatusModal —— App/商家端（MerchantMenuChannel/MerchantSystemView）继续使用；
 *      · AddressSelectorModal —— Header/结算页继续使用；
 *      · UserCouponsPageView —— App 与 CouponWalletPanel 继续使用；
 *      · VIPPerkModal —— App 继续使用；
 *      · UnifiedPageHeader —— CouponsCenterView/本页壳共用；
 *   4. App.tsx 传参零改动（props 接口与原版逐字段一致）；
 *   5. simulationRegistry 的 filePath 字符串为档案性引用，无需处理。
 *
 * 换皮植入：在下方 data-testid="profile-skin-blank" 占位区实现全新设计；
 * 需要的数据通过既有 props 获取（userProfile/orders/onOrdersUpdated/各 onOpen* 回调）。
 * ==============================================================================
 */

export interface ProfilePageViewProps {
  onOpenRadar?: () => void;
  onOpenVIP?: () => void;
  onOpenAddress?: () => void;
  onOpenEditTab?: (tab: 'profile' | 'addresses' | 'preferences' | 'wallet' | 'security' | 'finance') => void;
  onGoToMenu?: () => void;
  onOpenCoupons?: () => void;
  onOpenCloudSync?: () => void;
  currentAddress?: string;
  isVIPActive?: boolean;
  userProfile?: UserProfile;
  onProfileUpdated?: (updated: UserProfile) => void;
  orders?: Order[];
  onOrdersUpdated?: (orders: Order[]) => void;
  headerStickyClass?: string;
}

export const ProfilePageView: React.FC<ProfilePageViewProps> = ({
  onGoToMenu,
  userProfile,
}) => {
  const isGuest = !userProfile?.nickname;
  return (
    <div className="w-full min-h-full flex-1 flex flex-col bg-[#F7F7F5]">
      <UnifiedPageHeader
        title="我的"
        onBack={onGoToMenu}
        backLabel="返回点餐"
        statusTone="offline"
        statusTitle="界面重构中 · 新版设计植入前"
      />
      {/* 换皮植入完成（2026-12-02）：新皮会员中心整段植入（通行卡/四模块卡/八子页/可视化编辑器） */}
      <div className="flex-1 min-h-0" data-testid="profile-skin-v2">
        <MemberCenterPage
          onBack={onGoToMenu}
          userProfile={{
            uid: userProfile?.uid,
            nickname: userProfile?.nickname,
            phone: userProfile?.phone,
            points: userProfile?.points,
            balance: userProfile?.balance,
            membershipTier: userProfile?.membershipTier,
            isVIPActive: userProfile?.isVIPActive,
            avatar: userProfile?.avatar,
          }}
        />
      </div>
    </div>
  );
};
