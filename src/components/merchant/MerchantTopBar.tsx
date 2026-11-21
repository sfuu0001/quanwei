import React, { useState, useEffect } from 'react';
import {
  Menu as MenuIcon,
  Smartphone,
  ChevronDown,
  ArrowRightLeft,
  LogOut,
  Megaphone,
  Crown,
  SlidersHorizontal,
  Bluetooth,
  Barcode,
  MessageSquareText,
  Cloud,
  Bike,
  Command,
  Trash2,
  Settings2,
  Maximize2,
  Minimize2,
  Power,
  LayoutGrid,
  Volume2
} from 'lucide-react';
import { TruckBusinessScopeDropdown, TruckScopeItem } from './TruckBusinessScopeDropdown';
import { MerchantVoiceControls } from './MerchantVoiceControls';
import { WorkspaceDisplaySettingsPanel } from './WorkspaceDisplaySettingsPanel';
import { maskPhoneNumber, MerchantSession } from '../../utils/staffAndRiderAuthEngine';
import { BusinessStatusConfig } from '../../utils/businessStatusEngine';
import { BluetoothSpeakerDevice } from '../../utils/bluetoothAudioEngine';
import { WorkspacePrefs } from '../../utils/workspacePreferences';
import type { MerchantTab } from './MerchantSystemView';
import { TabItemConfig } from './MerchantSidebar';
import { StaffAvatar } from './StaffAvatar';

export interface SentinelState {
  /** 与主工程 automatedSentinelEngine.SentinelThreatLevel 对齐（含 GUARDED/ELEVATED） */
  threatLevel: 'SECURE' | 'GUARDED' | 'ELEVATED' | 'WARN' | 'CRITICAL';
  overallHealthScore: number;
  /** 主工程 automatedSentinelEngine 传的是对象数组，本组件只展示不消费内容 */
  activeDecisions: Array<string | { title: string }>;
}

export interface MerchantTopBarProps {
  wsPrefs: WorkspacePrefs;
  updateWsPrefs: (patch: Partial<WorkspacePrefs>) => void;
  wsSyncState: 'idle' | 'saving' | 'synced' | 'local_only';
  wsPanelOpen: boolean;
  setWsPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toggleFullWidthWorkspace: () => void;
  setIsMobileSidebarOpen: (open: boolean) => void;
  allTabsConfig: TabItemConfig[];
  onSwitchRole: (role: 'customer' | 'rider' | 'merchant') => void;
  selectedTruckId: string;
  handleSelectTruck: (truckId: string) => void;
  merchantTruckConfigs: TruckScopeItem[];
  businessStatus: BusinessStatusConfig;
  setIsBusinessStatusModalOpen: (open: boolean) => void;
  showToast: (msg: string) => void;
  setIsFranchiseHQModalOpen: (open: boolean) => void;
  merchantAuthSession: boolean;
  isHqScoped: boolean;
  isStaffMenuOpen: boolean;
  setIsStaffMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  merchantSession: MerchantSession | null;
  setIsShiftHandoverOpen: (open: boolean) => void;
  onOpenPhoneAuth?: () => void;
  onLogoutMerchant?: () => void;
  setActiveTab: (tab: MerchantTab) => void;
  activeTab: MerchantTab;
  sentinelState: SentinelState;
  isMobileMoreMenuOpen: boolean;
  setIsMobileMoreMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsQuickCallModalOpen: (open: boolean) => void;
  setIsHardwareHubOpen: (open: boolean) => void;
  setIsBluetoothModalOpen: (open: boolean) => void;
  activeBtDevice: BluetoothSpeakerDevice | null;
  setIsMessageFormModalOpen: (open: boolean) => void;
  setIsCloudbaseModalOpen: (open: boolean) => void;
  setIsCommandPaletteOpen: (open: boolean) => void;
  setIsRecycleBinOpen: (open: boolean) => void;
  recycleBinCount: number;
}

export const MerchantTopBar: React.FC<MerchantTopBarProps> = ({
  wsPrefs,
  updateWsPrefs,
  wsSyncState,
  wsPanelOpen,
  setWsPanelOpen,
  toggleFullWidthWorkspace,
  setIsMobileSidebarOpen,
  allTabsConfig,
  onSwitchRole,
  selectedTruckId,
  handleSelectTruck,
  merchantTruckConfigs,
  businessStatus,
  setIsBusinessStatusModalOpen,
  showToast,
  setIsFranchiseHQModalOpen,
  isHqScoped,
  isStaffMenuOpen,
  setIsStaffMenuOpen,
  merchantSession,
  setIsShiftHandoverOpen,
  onOpenPhoneAuth,
  onLogoutMerchant,
  setActiveTab,
  activeTab,
  setIsQuickCallModalOpen,
  setIsHardwareHubOpen,
  setIsBluetoothModalOpen,
  activeBtDevice,
  setIsMessageFormModalOpen,
  setIsCloudbaseModalOpen,
  setIsCommandPaletteOpen,
  setIsRecycleBinOpen,
  recycleBinCount
}) => {
  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState(false);
  const isIconOnly = wsPrefs.buttonDisplayMode === 'icon_only';

  // Esc 关闭员工/工具菜单 & 语音弹窗互斥关闭
  useEffect(() => {
    if (!isStaffMenuOpen && !isToolsMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsStaffMenuOpen(false);
        setIsToolsMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isStaffMenuOpen, isToolsMenuOpen, setIsStaffMenuOpen]);

  useEffect(() => {
    const onVoiceOpened = () => {
      setIsStaffMenuOpen(false);
      setIsToolsMenuOpen(false);
      setWsPanelOpen(false);
    };
    window.addEventListener('voice-popover-opened', onVoiceOpened);
    return () => window.removeEventListener('voice-popover-opened', onVoiceOpened);
  }, [setIsStaffMenuOpen, setWsPanelOpen]);

  return (
    <header
      style={{
        paddingLeft:
          (wsPrefs.windowSafeMargin ?? 0) > 0 ? `${Math.max(8, wsPrefs.windowSafeMargin)}px` : undefined,
        paddingRight:
          (wsPrefs.windowSafeMargin ?? 0) > 0 ? `${Math.max(8, wsPrefs.windowSafeMargin)}px` : undefined
      }}
      className={`animate-sc-header h-13 shrink-0 bg-[var(--sc-surface-base)] border-b border-[var(--sc-line-soft)] flex items-center justify-between gap-2 z-30 transition duration-fast ${
        (wsPrefs.windowSafeMargin ?? 0) > 0 ? '' : 'px-2.5 sm:px-4'
      }`}
    >
      {/* Left Zone: Mobile Sidebar + Truck Scope + Duty Staff */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => setIsMobileSidebarOpen(true)}
          className="md:hidden h-8 w-8 bg-white hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] rounded-[var(--sc-radius-sm)] transition cursor-pointer border border-[var(--sc-line-soft)] hover:border-[var(--sc-line-strong)] flex items-center justify-center shrink-0"
          title={`展开${allTabsConfig.length}个功能模块侧边栏`}
          aria-label="展开功能模块侧边栏"
        >
          <MenuIcon className="w-4 h-4 text-[var(--sc-ink-strong)]" />
        </button>

        {/* Truck Scope & Business Switches Trigger */}
        <TruckBusinessScopeDropdown
          selectedTruckId={selectedTruckId}
          onSelectTruck={handleSelectTruck}
          merchantTruckConfigs={merchantTruckConfigs}
          businessStatus={businessStatus}
          onOpenDetailedModal={() => setIsBusinessStatusModalOpen(true)}
          showToast={showToast}
          onOpenHQModal={() => setIsFranchiseHQModalOpen(true)}
        />

        {/* Staff Account Trigger (Clean single-line lockup, details inside popover) */}
        <div className="relative hidden md:block shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = !isStaffMenuOpen;
              setIsStaffMenuOpen(next);
              if (next) {
                setIsToolsMenuOpen(false);
                setWsPanelOpen(false);
                window.dispatchEvent(new CustomEvent('close-voice-settings-panel'));
              }
            }}
            aria-expanded={isStaffMenuOpen}
            className={`group/staff h-8 pl-1.5 pr-2.5 rounded-[var(--sc-radius-sm)] border text-left flex items-center gap-1.5 transition cursor-pointer ${
              isStaffMenuOpen
                ? 'bg-[var(--sc-brand-primary-soft)] border-[var(--sc-brand-primary)]'
                : 'bg-white border-[var(--sc-line-soft)] hover:border-[var(--sc-brand-primary)] hover:bg-[var(--sc-surface-high)]'
            }`}
            title="员工账号与当班状态"
          >
            <StaffAvatar session={merchantSession} size="sm" />
            <span className="text-[12px] font-semibold text-[var(--sc-ink-strong)] truncate max-w-[96px] whitespace-nowrap">
              {merchantSession?.name || '张伟 (店长)'}
            </span>
            <span className="hidden xl:inline text-[var(--sc-line-strong)] text-[11px]" aria-hidden="true">
              ·
            </span>
            <span
              className={`hidden xl:inline text-[11px] font-medium whitespace-nowrap ${
                isHqScoped ? 'text-[var(--sc-state-warn)]' : 'text-[var(--sc-brand-primary)]'
              }`}
            >
              {isHqScoped ? '总部' : '本店'}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[var(--sc-ink-muted)] transition-transform duration-fast ${
                isStaffMenuOpen ? 'rotate-180 text-[var(--sc-brand-primary)]' : 'group-hover/staff:translate-y-px'
              }`}
            />
          </button>

          {isStaffMenuOpen && (
            <>
              <div className="animate-sc-backdrop fixed inset-0 z-40" onClick={() => setIsStaffMenuOpen(false)} />
              <div className="animate-sc-popover origin-top-left xl:origin-top-right absolute left-0 xl:right-0 xl:left-auto top-full mt-1.5 w-60 bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] shadow-xl p-2 z-50 text-[11px] space-y-1.5">
                <div className="px-2.5 py-2 bg-[var(--sc-surface-sunken)] rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-soft)] flex items-center gap-2.5 transition-colors duration-fast hover:border-[var(--sc-line-strong)]">
                  <StaffAvatar session={merchantSession} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[var(--sc-ink-strong)] text-[12px] flex items-center justify-between gap-1.5">
                      <span className="truncate">{merchantSession?.name || '张伟 (店长)'}</span>
                      <span className="text-[10px] px-1.5 py-0.5 bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)] rounded-[var(--sc-radius-xs)] font-semibold shrink-0">
                        在岗 · {isHqScoped ? '总部' : '本店'}
                      </span>
                    </div>
                    <div className="tabular-nums text-[var(--sc-ink-body)] text-[10.5px] mt-0.5 truncate">
                      绑定手机：{merchantSession?.phone ? maskPhoneNumber(merchantSession.phone) : '138****8000'}
                    </div>
                  </div>
                </div>

                <div className="pt-0.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsStaffMenuOpen(false);
                      setIsShiftHandoverOpen(true);
                    }}
                    className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <ArrowRightLeft className="w-3.5 h-3.5 text-[var(--sc-state-warn)] transition-transform duration-fast group-hover:scale-110" />
                      当班交接班结算
                    </span>
                    <span className="text-[10px] text-[var(--sc-ink-muted)]">对账</span>
                  </button>

                  {onOpenPhoneAuth && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsStaffMenuOpen(false);
                        onOpenPhoneAuth();
                      }}
                      className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        <Smartphone className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] transition-transform duration-fast group-hover:scale-110" />
                        切换员工账号
                      </span>
                      <span className="text-[10px] text-[var(--sc-ink-muted)]">换号</span>
                    </button>
                  )}

                  {onLogoutMerchant && (
                    <>
                      <div className="h-px bg-[var(--sc-line-soft)] my-1" />
                      <button
                        type="button"
                        onClick={() => {
                          setIsStaffMenuOpen(false);
                          onLogoutMerchant();
                        }}
                        className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[#FDECEC] text-[var(--sc-state-danger)] flex items-center justify-between cursor-pointer font-semibold"
                      >
                        <span className="flex items-center gap-2">
                          <LogOut className="w-3.5 h-3.5 transition-transform duration-fast group-hover:-translate-x-0.5" />
                          退出商家端
                        </span>
                        <span className="text-[10px] opacity-75">登出</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Right Zone: Unified Operations, Command, Consolidated Tools & Display Settings */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Group 1: High-Frequency Operations */}
        <button
          type="button"
          id="global-header-quick-call-btn"
          onClick={() => setIsQuickCallModalOpen(true)}
          className={`group/btn h-8 rounded-[var(--sc-radius-sm)] bg-[var(--sc-brand-primary-soft)] hover:bg-[#DCEDF8] text-[var(--sc-brand-primary)] border border-[var(--sc-brand-primary)]/35 text-[11px] font-bold transition cursor-pointer flex items-center shrink-0 whitespace-nowrap ${
            isIconOnly ? 'px-2' : 'px-2.5'
          }`}
          title="全域即时叫号广播小窗（快捷键: Alt+C）"
          aria-label="喊号广播"
        >
          <Megaphone className="w-3.5 h-3.5 shrink-0 transition-transform duration-fast group-hover/btn:-rotate-12 group-hover/btn:scale-110" />
          <span
            className={`overflow-hidden whitespace-nowrap transition duration-normal font-bold ${
              isIconOnly
                ? 'max-w-0 opacity-0 group-hover/btn:max-w-[72px] group-hover/btn:opacity-100 group-hover/btn:ml-1.5'
                : 'hidden sm:inline ml-1.5'
            }`}
          >
            喊号广播
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSwitchRole('rider')}
          className={`group/btn hidden sm:flex h-8 bg-white hover:bg-[var(--sc-surface-high)] text-[var(--sc-ink-strong)] rounded-[var(--sc-radius-sm)] border border-[var(--sc-line-soft)] hover:border-[var(--sc-brand-primary)] text-[11px] font-semibold transition cursor-pointer items-center shrink-0 whitespace-nowrap ${
            isIconOnly ? 'px-2' : 'px-2.5'
          }`}
          title="切换至骑手端配送界面"
          aria-label="骑手端"
        >
          <Bike className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] shrink-0 transition-transform duration-fast group-hover/btn:translate-x-0.5" />
          <span
            className={`overflow-hidden whitespace-nowrap transition duration-normal ${
              isIconOnly
                ? 'max-w-0 opacity-0 group-hover/btn:max-w-[56px] group-hover/btn:opacity-100 group-hover/btn:ml-1.5'
                : 'hidden lg:inline ml-1.5'
            }`}
          >
            骑手端
          </span>
        </button>

        <div className="hidden lg:block h-4 w-[1px] bg-[var(--sc-line-soft)] mx-0.5 shrink-0" />

        {/* Group 2: Voice & Command Palette */}
        <MerchantVoiceControls
          showToast={showToast}
          buttonDisplayMode={wsPrefs.buttonDisplayMode}
          compactHiddenBelowLg
        />

        <button
          type="button"
          onClick={() => setIsCommandPaletteOpen(true)}
          className={`group/btn h-8 flex items-center bg-[var(--sc-brand-deep)] hover:bg-[#001a33] text-white rounded-[var(--sc-radius-sm)] text-[11px] font-semibold transition cursor-pointer shrink-0 whitespace-nowrap ${
            isIconOnly ? 'px-2' : 'px-2.5 gap-1.5'
          }`}
          title="战术指令中枢 (快捷键 Cmd+K / Ctrl+K)"
          aria-label="指令台"
        >
          <Command className="w-3.5 h-3.5 text-[var(--sc-brand-accent)] shrink-0 transition-transform duration-fast group-hover/btn:scale-110 group-hover/btn:rotate-12" />
          <span
            className={`overflow-hidden whitespace-nowrap transition duration-normal ${
              isIconOnly
                ? 'max-w-0 opacity-0 group-hover/btn:max-w-[60px] group-hover/btn:opacity-100 group-hover/btn:ml-1'
                : 'hidden sm:inline'
            }`}
          >
            指令台
          </span>
          {!isIconOnly && (
            <span className="text-[10px] tabular-nums bg-white/15 px-1 py-0.2 rounded-[var(--sc-radius-xs)] hidden md:inline">
              ⌘K
            </span>
          )}
        </button>

        <div className="h-4 w-[1px] bg-[var(--sc-line-soft)] mx-0.5 shrink-0" />

        {/* Group 3: Consolidated Tools Hub + Workspace Display Settings */}
        <div className="relative shrink-0">
          <button
            type="button"
            id="merchant-unified-tools-trigger"
            onClick={() => {
              const next = !isToolsMenuOpen;
              setIsToolsMenuOpen(next);
              if (next) {
                setIsStaffMenuOpen(false);
                setWsPanelOpen(false);
                window.dispatchEvent(new CustomEvent('close-voice-settings-panel'));
              }
            }}
            className={`group/btn h-8 flex items-center border rounded-[var(--sc-radius-sm)] text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
              isIconOnly ? 'px-2' : 'px-2.5 gap-1.5'
            } ${
              isToolsMenuOpen
                ? 'bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)] border-[var(--sc-brand-primary)]'
                : 'bg-white hover:bg-[var(--sc-surface-high)] text-[var(--sc-ink-strong)] border-[var(--sc-line-soft)] hover:border-[var(--sc-brand-primary)]'
            }`}
            title="硬件设备、协同消息、总部爆品、回收站与视图工具"
            aria-expanded={isToolsMenuOpen}
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[var(--sc-ink-body)] shrink-0 transition-transform duration-normal group-hover/btn:rotate-90 group-hover/btn:text-[var(--sc-brand-primary)]" />
            <span
              className={`overflow-hidden whitespace-nowrap transition duration-normal ${
                isIconOnly
                  ? 'max-w-0 opacity-0 group-hover/btn:max-w-[72px] group-hover/btn:opacity-100 group-hover/btn:ml-1'
                  : 'hidden sm:inline'
              }`}
            >
              协同工具
            </span>
            {recycleBinCount > 0 && (
              <span className="text-[10px] tabular-nums font-bold px-1 rounded-[var(--sc-radius-xs)] bg-[var(--sc-surface-chip)] text-[var(--sc-ink-strong)]">
                {recycleBinCount}
              </span>
            )}
            <ChevronDown
              className={`w-3 h-3 text-[var(--sc-ink-muted)] transition-transform duration-fast ${
                isToolsMenuOpen ? 'rotate-180 text-[var(--sc-brand-primary)]' : ''
              }`}
            />
          </button>

          {isToolsMenuOpen && (
            <>
              <div className="animate-sc-backdrop fixed inset-0 z-40" onClick={() => setIsToolsMenuOpen(false)} />
              <div className="animate-sc-popover origin-top-right absolute right-0 top-full mt-1.5 w-64 max-h-[82vh] overflow-y-auto custom-scrollbar bg-[var(--sc-surface-base)] border border-[var(--sc-line-strong)] rounded-[var(--sc-radius-md)] shadow-xl p-1.5 z-50 text-[11px] space-y-0.5">
                {/* 窄屏兜底快捷项：确保手机与平板不丢失顶栏功能 */}
                <div className="lg:hidden space-y-0.5">
                  <div className="px-2 py-1 text-[10px] font-semibold text-[var(--sc-ink-muted)]">
                    语音与多端快捷
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsToolsMenuOpen(false);
                      window.dispatchEvent(new CustomEvent('open-voice-settings-panel'));
                    }}
                    className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <Volume2 className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] transition-transform duration-fast group-hover:scale-110" />
                      <span>真人语音播报中心</span>
                    </span>
                    <span className="text-[10px] text-[var(--sc-brand-primary)] font-medium">配置</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsToolsMenuOpen(false);
                      onSwitchRole('rider');
                    }}
                    className="sm:hidden group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <Bike className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] transition-transform duration-fast group-hover:scale-110" />
                      <span>切换至骑手端</span>
                    </span>
                    <span className="text-[10px] text-[var(--sc-ink-muted)]">配送</span>
                  </button>
                  {onOpenPhoneAuth && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsToolsMenuOpen(false);
                        onOpenPhoneAuth();
                      }}
                      className="md:hidden group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        <Smartphone className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] transition-transform duration-fast group-hover:scale-110" />
                        <span>切换员工账号 ({merchantSession?.name || '张伟'})</span>
                      </span>
                      <span className="text-[10px] text-[var(--sc-ink-muted)]">换号</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsToolsMenuOpen(false);
                      setIsShiftHandoverOpen(true);
                    }}
                    className="md:hidden group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <ArrowRightLeft className="w-3.5 h-3.5 text-[var(--sc-state-warn)] transition-transform duration-fast group-hover:scale-110" />
                      <span>当班交接班结算</span>
                    </span>
                    <span className="text-[10px] text-[var(--sc-ink-muted)]">对账</span>
                  </button>
                  <div className="h-px bg-[var(--sc-line-soft)] my-1" />
                </div>

                <div className="px-2 py-1 text-[10px] font-semibold text-[var(--sc-ink-muted)]">
                  硬件与多端协同
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsBluetoothModalOpen(true);
                  }}
                  className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <Bluetooth className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] transition-transform duration-fast group-hover:scale-110" />
                    <span>蓝牙广播音箱</span>
                  </span>
                  <span className="text-[10px] text-[var(--sc-ink-body)] truncate max-w-[72px]">
                    {activeBtDevice?.status === 'connected' ? activeBtDevice.name : '未连接'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setActiveTab('scanner');
                    showToast('已切换至扫码枪核销');
                  }}
                  className={`group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left flex items-center justify-between cursor-pointer ${
                    activeTab === 'scanner'
                      ? 'bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)] font-bold'
                      : 'hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] font-semibold'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Barcode className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] transition-transform duration-fast group-hover:scale-110" />
                    <span>扫码核销枪</span>
                  </span>
                  <span className="text-[10px] text-[var(--sc-ink-muted)]">
                    {activeTab === 'scanner' ? '当前' : '切换'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsHardwareHubOpen(true);
                  }}
                  className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--sc-ink-body)] transition-transform duration-fast group-hover:scale-110" />
                    <span>硬件设备状态</span>
                  </span>
                  <span className="text-[10px] text-[var(--sc-brand-primary)] font-medium">3台在线</span>
                </button>

                <div className="h-px bg-[var(--sc-line-soft)] my-1" />
                <div className="px-2 py-1 text-[10px] font-semibold text-[var(--sc-ink-muted)]">
                  经营管控与同步
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsBusinessStatusModalOpen(true);
                  }}
                  className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <Power
                      className={`w-3.5 h-3.5 transition-transform duration-fast group-hover:scale-110 ${
                        businessStatus.isOpen ? 'text-[var(--sc-brand-primary)]' : 'text-[var(--sc-state-danger)]'
                      }`}
                    />
                    <span>打烊原因与恢复设置</span>
                  </span>
                  <span
                    className={`text-[10px] font-semibold ${
                      businessStatus.isOpen ? 'text-[var(--sc-brand-primary)]' : 'text-[var(--sc-state-danger)]'
                    }`}
                  >
                    {businessStatus.isOpen ? '营业中' : '已打烊'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsFranchiseHQModalOpen(true);
                  }}
                  className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <Crown className="w-3.5 h-3.5 text-[var(--sc-state-warn)] transition-transform duration-fast group-hover:scale-110" />
                    <span>加盟 / HQ 爆品锁定</span>
                  </span>
                  <span className="text-[10px] text-[var(--sc-ink-muted)]">HQ</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsMessageFormModalOpen(true);
                  }}
                  className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <MessageSquareText className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] transition-transform duration-fast group-hover:scale-110" />
                    <span>订单协同消息</span>
                  </span>
                  <span className="text-[10px] text-[var(--sc-ink-muted)]">查看</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsCloudbaseModalOpen(true);
                  }}
                  className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <Cloud className="w-3.5 h-3.5 text-[var(--sc-brand-primary)] transition-transform duration-fast group-hover:scale-110" />
                    <span>腾讯云数据同步</span>
                  </span>
                  <span className="text-[10px] text-[var(--sc-brand-primary)] font-medium">实时</span>
                </button>

                <div className="h-px bg-[var(--sc-line-soft)] my-1" />

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsRecycleBinOpen(true);
                  }}
                  className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <Trash2 className="w-3.5 h-3.5 text-[var(--sc-ink-body)] transition-transform duration-fast group-hover:scale-110 group-hover:text-[var(--sc-state-danger)]" />
                    <span>统一回收站</span>
                  </span>
                  <span className="text-[10px] tabular-nums font-bold px-1.5 py-0.2 rounded-[var(--sc-radius-xs)] bg-[var(--sc-surface-chip)] text-[var(--sc-ink-strong)]">
                    {recycleBinCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    toggleFullWidthWorkspace();
                  }}
                  className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    {wsPrefs.contentWidth === 'wide' ? (
                      <Minimize2 className="w-3.5 h-3.5 text-[var(--sc-ink-body)] transition-transform duration-fast group-hover:scale-110" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5 text-[var(--sc-ink-body)] transition-transform duration-fast group-hover:scale-110" />
                    )}
                    <span>{wsPrefs.contentWidth === 'wide' ? '切换居中工作台' : '切换全宽铺满'}</span>
                  </span>
                  <span className="text-[10px] tabular-nums text-[var(--sc-ink-muted)]">
                    {wsPrefs.contentWidthPercent}%
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsMobileSidebarOpen(true);
                  }}
                  className="group sc-row-hover w-full px-2.5 py-1.5 rounded-[var(--sc-radius-sm)] text-left hover:bg-[var(--sc-surface-alt)] text-[var(--sc-ink-strong)] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <MenuIcon className="w-3.5 h-3.5 text-[var(--sc-ink-body)] transition-transform duration-fast group-hover:scale-110" />
                    <span>全部功能模块</span>
                  </span>
                  <span className="text-[10px] tabular-nums text-[var(--sc-ink-muted)]">
                    {allTabsConfig.length}项
                  </span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Workspace Display Settings Anchor */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = !wsPanelOpen;
              setWsPanelOpen(next);
              if (next) {
                setIsStaffMenuOpen(false);
                setIsToolsMenuOpen(false);
                window.dispatchEvent(new CustomEvent('close-voice-settings-panel'));
              }
            }}
            aria-expanded={wsPanelOpen}
            className={`group/btn h-8 flex items-center border rounded-[var(--sc-radius-sm)] text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
              isIconOnly ? 'px-2' : 'px-2.5 gap-1.5'
            } ${
              wsPanelOpen
                ? 'bg-[var(--sc-brand-primary)] text-white border-[var(--sc-brand-primary)]'
                : 'bg-white text-[var(--sc-ink-strong)] border-[var(--sc-line-soft)] hover:border-[var(--sc-brand-primary)] hover:bg-[var(--sc-surface-high)]'
            }`}
            title="工作台显示设置（常用标签 / 按钮模式 / 宽度 / 安全边距 / 订单列数 / 毛利红线）"
          >
            <Settings2
              className={`w-3.5 h-3.5 shrink-0 transition duration-slow ${
                wsPanelOpen
                  ? 'rotate-90 text-white'
                  : 'text-[var(--sc-ink-body)] group-hover/btn:rotate-90 group-hover/btn:text-[var(--sc-brand-primary)]'
              }`}
            />
            <span
              className={`overflow-hidden whitespace-nowrap transition duration-normal ${
                isIconOnly
                  ? 'max-w-0 opacity-0 group-hover/btn:max-w-[72px] group-hover/btn:opacity-100 group-hover/btn:ml-1'
                  : 'hidden sm:inline'
              }`}
            >
              显示设置
            </span>
          </button>
          <WorkspaceDisplaySettingsPanel
            open={wsPanelOpen}
            onClose={() => setWsPanelOpen(false)}
            prefs={wsPrefs}
            onChange={updateWsPrefs}
            syncState={wsSyncState}
            showToast={showToast}
            allTabs={allTabsConfig}
          />
        </div>
      </div>
    </header>
  );
};
