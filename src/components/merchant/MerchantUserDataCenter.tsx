import React, { useState, useMemo } from 'react';
import {
  Users,
  Search,
  Plus,
  Download,
  Trash2,
  X,
  CreditCard,
  Coins,
  Fingerprint,
  MapPin,
  Settings2,
  Check,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Smartphone,
  Crown,
  HardDrive,
  Cpu,
  Layers,
  Sparkles,
  RotateCcw,
  LayoutGrid,
  List,
  Eye,
  SlidersHorizontal,
  FileSpreadsheet,
  ArrowLeft,
  Save,
  CheckCircle2,
  ShieldAlert,
  ShieldBan,
  Calendar,
  Phone
} from 'lucide-react';
import { UserProfile } from '../../types/user';
import {
  getUserDataRecords,
  saveUserDataRecords,
  upsertUser,
  deleteUser,
  createBlankUserProfile,
  adjustUserBalance,
  usersToCsv
} from '../../utils/userDataRegistry';
import { UserDataHardwareMatrix } from './user-data/UserDataHardwareMatrix';
import { UserDataDiagnostics } from './user-data/UserDataDiagnostics';
import { UserDataMultiDevice } from './user-data/UserDataMultiDevice';
import { UserDataProfileForm } from './user-data/UserDataProfileForm';
import { UserDataViolationControl } from './user-data/UserDataViolationControl';

interface MerchantUserDataCenterProps {
  showToast: (msg: string) => void;
}

const TIER_LABEL: Record<UserProfile['membershipTier'], string> = {
  standard: '普通会员',
  vip_silver: '银卡 VIP',
  vip_black_elite: '黑金 VIP'
};

const TIER_BADGE: Record<UserProfile['membershipTier'], string> = {
  standard: 'bg-page-bg text-text-muted border-border-main',
  vip_silver: 'bg-[#F6F6F4] text-text-body border-border-main',
  vip_black_elite: 'bg-[#111827] text-[#dcbd7e] border-[#111827]'
};

function downloadCsv(filename: string, content: string): void {
  try {
    const blob = new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  } catch {
    /* ignore */
  }
}

export const MerchantUserDataCenter: React.FC<MerchantUserDataCenterProps> = ({ showToast }) => {
  const [users, setUsers] = useState<UserProfile[]>(() => getUserDataRecords());
  const [viewMode, setViewMode] = useState<'card' | 'form'>('card');
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | UserProfile['membershipTier']>('all');
  const [hwFilter, setHwFilter] = useState<'all' | 'bound' | 'unbound'>('all');

  // 当前选中查看/编辑的用户档案
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  // 详情抽屉当前激活的标签页
  const [detailTab, setDetailTab] = useState<
    'hardware' | 'diagnostics' | 'devices' | 'violation' | 'profile' | 'preferences' | 'wallet' | 'addresses'
  >('hardware');

  // 新建用户模态框状态
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newNickname, setNewNickname] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newTier, setNewTier] = useState<UserProfile['membershipTier']>('standard');
  const [newBalance, setNewBalance] = useState('100');

  // 资产调整模态框状态
  const [adjustTargetUser, setAdjustTargetUser] = useState<UserProfile | null>(null);
  const [adjustKind, setAdjustKind] = useState<'balance' | 'points'>('balance');
  const [adjustDelta, setAdjustDelta] = useState('50');
  const [adjustNote, setAdjustNote] = useState('商家后台调整补贴');

  // 实时找到选中的用户对象
  const activeUser = useMemo(() => {
    if (!selectedUid) return null;
    return users.find((u) => u.uid === selectedUid) || null;
  }, [users, selectedUid]);

  const persist = (next: UserProfile[]) => {
    setUsers(next);
    saveUserDataRecords(next);
  };

  const handleUpdateActiveUser = (updated: UserProfile) => {
    const next = upsertUser(updated);
    setUsers(next);
  };

  // ---------- 统计指标 ----------
  const stats = useMemo(() => {
    const total = users.length;
    const vip = users.filter((u) => u.isVIPActive).length;
    const totalPoints = users.reduce((s, u) => s + (u.points || 0), 0);
    const totalBalance = users.reduce((s, u) => s + (u.balance || 0), 0);
    const hwBound = users.filter((u) => !!u.hardwareHash).length;
    const multiDeviceCount = users.reduce((s, u) => s + (u.boundDevices?.length || 1), 0);
    const bannedCount = users.filter((u) => u.status === 'banned' || u.status === 'hardware_blacklisted').length;
    return { total, vip, totalPoints, totalBalance, hwBound, multiDeviceCount, bannedCount };
  }, [users]);

  // ---------- 过滤列表 ----------
  const filtered = useMemo(() => {
    return users.filter((u) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        u.nickname.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        (u.hardwareHash && u.hardwareHash.toLowerCase().includes(q));
      const matchTier = tierFilter === 'all' || u.membershipTier === tierFilter;
      const matchHw =
        hwFilter === 'all' ||
        (hwFilter === 'bound' ? !!u.hardwareHash : !u.hardwareHash);
      return matchSearch && matchTier && matchHw;
    });
  }, [users, search, tierFilter, hwFilter]);

  // ---------- 操作处理器 ----------
  const handleExportCsv = () => {
    const csv = usersToCsv(users);
    const filename = `urban_radar_users_${new Date().toISOString().slice(0, 10)}.csv`;
    downloadCsv(filename, csv);
    showToast(`已导出全量 ${users.length} 位注册食客档案 CSV`);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNickname.trim()) {
      showToast('请输入食客昵称');
      return;
    }
    const created = createBlankUserProfile({
      nickname: newNickname.trim(),
      phone: newPhone.trim() || '138-0000-0000',
      membershipTier: newTier,
      isVIPActive: newTier !== 'standard',
      balance: Math.max(0, Number(newBalance) || 0)
    });
    const next = [created, ...users];
    persist(next);
    setSelectedUid(created.uid);
    setIsCreateOpen(false);
    setNewNickname('');
    setNewPhone('');
    showToast(`已成功新建食客档案: ${created.nickname}`);
  };

  const handleDeleteUser = (uid: string, name: string) => {
    if (window.confirm(`确定要注销并删除食客 [${name}] 的档案吗？`)) {
      const next = deleteUser(uid);
      setUsers(next);
      if (selectedUid === uid) setSelectedUid(null);
      showToast(`已删除食客档案: ${name}`);
    }
  };

  const handleQuickAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTargetUser) return;
    const val = Number(adjustDelta);
    if (isNaN(val) || val === 0) {
      showToast('请输入有效变动数值');
      return;
    }
    const updated = adjustUserBalance(adjustTargetUser, adjustKind, val, adjustNote.trim());
    handleUpdateActiveUser(updated);
    setAdjustTargetUser(null);
    showToast(`已${val > 0 ? '调增' : '扣减'} ${adjustTargetUser.nickname} ${adjustKind === 'balance' ? '余额' : '积分'} ¥${Math.abs(val)}`);
  };

  // ---------- 渲染档案详情内嵌检查器 (用于手机端内嵌与桌面端侧栏) ----------
  const renderDetailInspector = (targetUser: UserProfile, isMobileInline: boolean) => {
    const isBanned = targetUser.status === 'banned';
    const isHwBlacklisted = targetUser.status === 'hardware_blacklisted';

    return (
      <div
        className={`bg-card-bg rounded-[2px] border border-border-main p-3 space-y-2.5 ${
          isMobileInline ? 'bg-page-bg border-border-main' : ''
        }`}
      >
        {/* 详情头部表单行 */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-main">
          <div className="flex items-center gap-2 min-w-0">
            <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
              src={targetUser.avatar}
              alt={targetUser.nickname}
              className="w-8 h-8 rounded-[2px] object-cover border border-border-main shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-medium text-xs text-text-prominent truncate whitespace-nowrap">
                  {targetUser.nickname}
                </span>

                {isHwBlacklisted && (
                  <span className="text-[9px] font-medium px-1.5 py-0.2 bg-signal-critical-surface text-signal-critical-strong border border-signal-critical-border-soft rounded-[2px] tabular-nums whitespace-nowrap shrink-0">
                    全指纹黑名单
                  </span>
                )}
                {isBanned && !isHwBlacklisted && (
                  <span className="text-[9px] font-medium px-1.5 py-0.2 bg-signal-critical-surface text-signal-critical-strong border border-signal-critical-border-soft rounded-[2px] tabular-nums whitespace-nowrap shrink-0">
                    已封禁
                  </span>
                )}

                <span
                  className={`text-[9px] font-medium px-1.5 py-0.2 rounded-[2px] border tabular-nums whitespace-nowrap shrink-0 ${
                    TIER_BADGE[targetUser.membershipTier]
                  }`}
                >
                  {TIER_LABEL[targetUser.membershipTier]}
                </span>
                {targetUser.isVIPActive && (
                  <span className="text-[9px] font-medium px-1.5 py-0.2 bg-signal-amber-bg text-signal-amber-strong border border-signal-amber-border rounded-[2px] whitespace-nowrap shrink-0">
                    VIP生效
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-text-muted tabular-nums truncate">
                <span className="truncate">UID: {targetUser.uid}</span>
                <span>·</span>
                <span className="truncate">{targetUser.phone || '未绑定手机'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDetailTab('violation');
              }}
              className="px-2 py-0.5 bg-signal-critical-surface hover:bg-signal-critical-surface/70 text-signal-critical-strong text-[10.5px] font-medium rounded-[2px] border border-signal-critical-border-soft flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="风控与违规处置"
            >
              <ShieldBan className="w-3 h-3 text-signal-critical-text" />
              <span>违规风控</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedUid(null)}
              className="p-1 text-text-muted hover:text-text-prominent rounded-[2px] hover:bg-page-bg cursor-pointer"
              title={isMobileInline ? '收起内嵌档案' : '关闭检视器'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 选项卡导航条 */}
        <div className="flex items-center gap-1 border-b border-border-main overflow-x-auto pb-1 scrollbar-none">
          {[
            { id: 'hardware', label: '硬件特征矩阵', icon: HardDrive, color: 'text-[#4d7a45]' },
            { id: 'diagnostics', label: '跨浏览器自愈测试', icon: ShieldAlert, color: 'text-[#1c5598]' },
            { id: 'devices', label: '多设备互联', icon: Smartphone, color: 'text-signal-amber-strong' },
            { id: 'violation', label: '违规与风控管控', icon: ShieldBan, color: 'text-[#ba1a1a]' },
            { id: 'profile', label: '会员资料', icon: Crown, color: 'text-text-muted' },
            { id: 'wallet', label: '资产流水', icon: CreditCard, color: 'text-text-muted' },
            { id: 'preferences', label: '参数设置', icon: Settings2, color: 'text-text-muted' },
            { id: 'addresses', label: '地址簿', icon: MapPin, color: 'text-text-muted' }
          ].map((tab) => {
            const IconC = tab.icon;
            const isActive = detailTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDetailTab(tab.id as any)}
                className={`px-2 py-1 text-xs font-medium rounded-[2px] flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-dark-container text-white'
                    : 'text-text-muted hover:text-text-prominent hover:bg-page-bg'
                }`}
              >
                <IconC className={`w-3 h-3 ${isActive ? 'text-white' : tab.color}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* 选项卡内容区域 */}
        <div className="pt-0.5">
          {detailTab === 'hardware' && (
            <UserDataHardwareMatrix user={targetUser} showToast={showToast} />
          )}

          {detailTab === 'diagnostics' && (
            <UserDataDiagnostics
              user={targetUser}
              onUpdateUser={handleUpdateActiveUser}
              showToast={showToast}
            />
          )}

          {detailTab === 'devices' && (
            <UserDataMultiDevice
              user={targetUser}
              onUpdateUser={handleUpdateActiveUser}
              showToast={showToast}
            />
          )}

          {detailTab === 'violation' && (
            <UserDataViolationControl
              user={targetUser}
              onUpdateUser={handleUpdateActiveUser}
              showToast={showToast}
            />
          )}

          {(detailTab === 'profile' ||
            detailTab === 'preferences' ||
            detailTab === 'wallet' ||
            detailTab === 'addresses') && (
            <UserDataProfileForm
              user={targetUser}
              subTab={detailTab}
              onUpdateUser={handleUpdateActiveUser}
              showToast={showToast}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="bg-page-bg rounded-console p-space-md space-y-space-md font-label-sm text-text-prominent">
      {/* 0. 统一页头甲板 —— ConsoleTopDeck 同构（编号 21 复用侧栏 tabIndexMap） */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-space-sm flex-wrap">
              <span className="font-label-micro font-bold tabular-nums px-1.5 py-1 rounded-console bg-dark-container text-white leading-none">21</span>
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">用户档案</h1>
              <div className="flex items-center gap-1.5 px-2 py-0.5 border rounded-console bg-signal-live-surface border-signal-live-border">
                <span className="w-2 h-2 rounded-full animate-pulse bg-signal-live" />
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-text">LIVE</span>
              </div>
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase">UDC-V2</span>
              <span className="font-label-micro text-text-muted uppercase hidden sm:inline">SYS_REF: USER-PROFILE-CENTER</span>
            </div>
            <p className="font-label-sm text-text-body tracking-normal">
              注册食客身份档案 · 免密硬件识别绑定 · 多设备互联终端 · 储值资金池与隐私合规治理。
            </p>
          </div>

          {/* 实时遥测胶囊组（只读派生自顶部统计） */}
          <div className="flex items-center gap-space-sm flex-wrap">
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <Users className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">TOTAL USERS</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">{stats.total}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <Crown className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">VIP ACTIVE</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">{stats.vip}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-signal-live-surface border-signal-live-border-strong">
              <Fingerprint className="w-3.5 h-3.5 shrink-0 text-signal-live" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-strong">HW-BOUND</span>
                <span className="font-label-md font-bold mt-0.5 text-signal-live-text">{stats.hwBound}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <Smartphone className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">DEVICES</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">{stats.multiDeviceCount}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 顶部指标统计栏 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-space-md">
        {[
          { en: 'REGISTERED DINERS', cn: '注册食客总数', v: String(stats.total), tone: 'text-text-prominent', icon: Users, chip: 'bg-page-bg border-border-main text-text-muted' },
          { en: 'VIP ACTIVE', cn: 'VIP 活跃会员', v: String(stats.vip), tone: 'text-signal-amber-strong', icon: Crown, chip: 'bg-signal-amber-bg border-signal-amber-border text-signal-amber-strong' },
          { en: 'HW-BOUND', cn: '免密硬件识别', v: `${stats.hwBound} / 100%`, tone: 'text-signal-live-strong', icon: Fingerprint, chip: 'bg-signal-live-surface border-signal-live-border text-signal-live-strong' },
          { en: 'LINKED DEVICES', cn: '多设备互联终端', v: String(stats.multiDeviceCount), tone: 'text-deck-info', icon: Smartphone, chip: 'bg-[#eef5fb] border-[#c9d8ec] text-deck-info' },
          { en: 'STORED BALANCE', cn: '储值资金池', v: `¥${stats.totalBalance.toFixed(1)}`, tone: 'text-text-prominent', icon: CreditCard, chip: 'bg-signal-live-surface border-signal-live-border text-signal-live-strong' },
          { en: 'RISK BANNED', cn: '违规/黑名单风控', v: `${stats.bannedCount} 例`, tone: 'text-signal-critical-strong', icon: ShieldBan, chip: 'bg-signal-critical-surface border-signal-critical-border-soft text-signal-critical-strong' }
        ].map((m) => (
          <div key={m.en} className="p-space-md bg-card-bg rounded-console border border-border-main flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="font-label-micro uppercase tracking-wider font-bold text-text-muted block truncate whitespace-nowrap">
                {m.en}
              </span>
              <span className="font-label-sm text-text-body block truncate whitespace-nowrap mt-0.5">
                {m.cn}
              </span>
              <span className={`font-headline-md font-bold tabular-nums ${m.tone} block truncate whitespace-nowrap mt-1`}>
                {m.v}
              </span>
            </div>
            <div className={`w-7 h-7 rounded-console border flex items-center justify-center shrink-0 ${m.chip}`}>
              <m.icon className="w-3.5 h-3.5" />
            </div>
          </div>
        ))}
      </div>

      {/* 控制台与过滤条 */}
      <div className="p-2 bg-card-bg rounded-[2px] border border-border-main flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
        {/* 搜索与过滤组 */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0 w-full sm:w-auto">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="按 UID / 昵称 / 手机号 / 硬件码检索..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-7.5 pl-8 pr-3 bg-page-bg rounded-[2px] border border-border-main text-xs text-text-prominent font-normal focus:outline-none focus:border-[#111827] whitespace-nowrap truncate"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as any)}
              className="h-7.5 px-2 flex-1 sm:flex-none bg-page-bg rounded-[2px] border border-border-main text-xs font-medium text-text-muted focus:outline-none shrink-0 whitespace-nowrap"
            >
              <option value="all">全等级档案</option>
              <option value="standard">普通食客</option>
              <option value="vip_silver">银卡 VIP</option>
              <option value="vip_black_elite">黑金 VIP</option>
            </select>

            <select
              value={hwFilter}
              onChange={(e) => setHwFilter(e.target.value as any)}
              className="h-7.5 px-2 flex-1 sm:flex-none bg-page-bg rounded-[2px] border border-border-main text-xs font-medium text-text-muted focus:outline-none shrink-0 whitespace-nowrap"
            >
              <option value="all">全部指纹</option>
              <option value="bound">已锚定硬件</option>
              <option value="unbound">未锚定指纹</option>
            </select>
          </div>
        </div>

        {/* 视图切换与功能按钮 */}
        <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-border-main">
          <div className="flex items-center bg-page-bg p-0.5 rounded-[2px] border border-border-main">
            <button
              type="button"
              onClick={() => setViewMode('card')}
              className={`px-2 py-1 rounded-[2px] text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                viewMode === 'card'
                  ? 'bg-card-bg text-text-prominent'
                  : 'text-text-muted hover:text-text-prominent'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>卡片</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('form')}
              className={`px-2 py-1 rounded-[2px] text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                viewMode === 'form'
                  ? 'bg-card-bg text-text-prominent'
                  : 'text-text-muted hover:text-text-prominent'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>清单</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-7.5 px-2.5 bg-page-bg hover:bg-page-bg text-text-muted border border-border-main rounded-[2px] text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="导出全量用户为 CSV 报表"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">导出 CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="h-7.5 px-3 bg-dark-container hover:bg-dark-container-hover text-white rounded-[2px] text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新建档案</span>
            </button>
          </div>
        </div>
      </div>

      {/* 主体工作区 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* 左侧列表区 */}
        <div
          className={`space-y-2 transition ${
            activeUser ? 'lg:col-span-6 xl:col-span-5' : 'lg:col-span-12'
          }`}
        >
          {filtered.length === 0 ? (
            <div className="py-12 text-center bg-card-bg rounded-[2px] border border-border-main">
              <Users className="w-8 h-8 text-text-muted mx-auto mb-2 opacity-50" />
              <div className="text-xs font-medium text-text-prominent whitespace-nowrap">
                未检索到匹配的食客档案
              </div>
              <div className="text-[11px] text-text-muted mt-0.5 whitespace-nowrap">
                请尝试更换搜索关键字或重置筛选
              </div>
            </div>
          ) : viewMode === 'card' ? (
            /* 卡片视图 */
            <div
              className={`grid grid-cols-1 ${
                activeUser
                  ? 'lg:grid-cols-1'
                  : 'sm:grid-cols-2 xl:grid-cols-3'
              } gap-2`}
            >
              {filtered.map((user) => {
                const isSelected = user.uid === selectedUid;
                const isBanned = user.status === 'banned';
                const isHwBlacklisted = user.status === 'hardware_blacklisted';

                return (
                  <div
                    key={user.uid}
                    className={`bg-card-bg rounded-[2px] border transition ${
                      isSelected
                        ? 'border-[#111827] ring-1 ring-[#111827] bg-page-bg'
                        : 'border-border-main hover:border-[#8A9096]'
                    }`}
                  >
                    <div
                      onClick={() => {
                        if (selectedUid === user.uid) {
                          setSelectedUid(null);
                        } else {
                          setSelectedUid(user.uid);
                        }
                      }}
                      className="p-3 cursor-pointer"
                    >
                      {/* 卡片头部 */}
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
                            src={user.avatar}
                            alt={user.nickname}
                            className="w-8 h-8 rounded-[2px] object-cover border border-border-main shrink-0"
                            referrerPolicy="no-referrer"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-medium text-xs text-text-prominent truncate whitespace-nowrap">
                                {user.nickname}
                              </span>

                              {isHwBlacklisted && (
                                <span className="text-[8px] font-medium px-1 py-0.2 bg-signal-critical-surface text-signal-critical-strong border border-signal-critical-border-soft rounded-[2px] tabular-nums whitespace-nowrap shrink-0">
                                  全指纹黑名单
                                </span>
                              )}
                              {isBanned && !isHwBlacklisted && (
                                <span className="text-[8px] font-medium px-1 py-0.2 bg-signal-critical-surface text-signal-critical-strong border border-signal-critical-border-soft rounded-[2px] tabular-nums whitespace-nowrap shrink-0">
                                  已封禁
                                </span>
                              )}

                              {user.isVIPActive && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#c26d00] shrink-0" />
                              )}
                            </div>
                            <span className="tabular-nums text-[10px] text-text-muted block truncate whitespace-nowrap">
                              {user.uid}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`text-[9px] font-medium px-1.5 py-0.5 rounded-[2px] border tabular-nums whitespace-nowrap shrink-0 ${
                            TIER_BADGE[user.membershipTier]
                          }`}
                        >
                          {TIER_LABEL[user.membershipTier]}
                        </span>
                      </div>

                      {/* 硬件特征 */}
                      <div className="bg-page-bg rounded-[2px] p-2 space-y-1 text-xs border border-border-main tabular-nums">
                        {/* 硬件特征码 */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-normal text-text-muted whitespace-nowrap shrink-0 flex items-center gap-1">
                            <Fingerprint className="w-3 h-3 text-signal-live-text" />
                            硬件特征码
                          </span>
                          <span className="text-xs font-medium text-signal-live-strong truncate text-right">
                            {user.hardwareHash || 'HW-CORE-DEFAULT'}
                          </span>
                        </div>

                        {/* CPU 架构与核心数 */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-normal text-text-muted whitespace-nowrap shrink-0 flex items-center gap-1">
                            <Cpu className="w-3 h-3 text-[#1a4d88]" />
                            运算架构
                          </span>
                          <span className="text-[11px] font-medium text-text-prominent truncate text-right">
                            {user.hardwareDetails?.platform || 'Darwin/macOS'} · {user.hardwareDetails?.cpuCores || 8}C
                          </span>
                        </div>

                        {/* GPU 渲染引擎 */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-normal text-text-muted whitespace-nowrap shrink-0 flex items-center gap-1">
                            <Layers className="w-3 h-3 text-[#3f4a5b]" />
                            GPU 管线
                          </span>
                          <span className="text-[10px] font-normal text-text-muted truncate text-right">
                            {user.hardwareDetails?.gpuRenderer || 'Apple M2 Pro (Metal)'}
                          </span>
                        </div>

                        {/* 屏幕物理分辨率 */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-normal text-text-muted whitespace-nowrap shrink-0 flex items-center gap-1">
                            <Smartphone className="w-3 h-3 text-signal-amber-strong" />
                            物理分辨率
                          </span>
                          <span className="text-[11px] font-normal text-text-prominent truncate text-right">
                            {user.hardwareDetails?.physicalResolution || '2560x1440 · 2x'}
                          </span>
                        </div>

                        {/* 音频特征指纹 */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-normal text-text-muted whitespace-nowrap shrink-0 flex items-center gap-1">
                            <HardDrive className="w-3 h-3 text-signal-live-text" />
                            声卡特征码
                          </span>
                          <span className="text-[10px] font-normal text-text-muted truncate text-right">
                            {user.hardwareDetails?.audioDspHash || 'AUD-9988-FLAC'}
                          </span>
                        </div>

                        {/* 免密硬件置信度 */}
                        <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-border-main">
                          <span className="text-[10px] font-normal text-text-muted whitespace-nowrap shrink-0 flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-signal-live-text" />
                            免密信任度（演示数据）
                          </span>
                          <span className="text-xs font-medium text-signal-live-strong truncate text-right flex items-center gap-1">
                            <span>{user.autoLoginScore ?? 99.8}%</span>
                            <span className="text-[9px] font-normal text-text-muted">
                              ({user.boundDevices?.length || 1}机互联)
                            </span>
                          </span>
                        </div>
                      </div>

                      {/* 卡片底部操作行 */}
                      <div className="mt-2 pt-2 border-t border-border-main flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-text-prominent hover:text-signal-live-strong flex items-center gap-0.5 whitespace-nowrap">
                          <span>{isSelected ? '收起档案详情' : '检视数据识别详情'}</span>
                          {isSelected ? (
                            <ChevronDown className="w-3 h-3" />
                          ) : (
                            <ChevronRight className="w-3 h-3" />
                          )}
                        </span>

                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUid(user.uid);
                              setDetailTab('violation');
                            }}
                            className="px-2 py-0.5 bg-signal-critical-surface hover:bg-signal-critical-surface/70 text-signal-critical-strong font-medium rounded-[2px] text-[10px] cursor-pointer whitespace-nowrap border border-signal-critical-border-soft"
                          >
                            风控/资产
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(user.uid, user.nickname)}
                            className="p-1 text-text-muted hover:text-signal-critical-text rounded-[2px] cursor-pointer"
                            title="删除档案"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 手机端内嵌展开 */}
                    {isSelected && (
                      <div className="lg:hidden px-2.5 pb-3 pt-0 border-t border-border-main">
                        {renderDetailInspector(user, true)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* 表单清单视图 */
            <div className="bg-card-bg rounded-[2px] border border-border-main overflow-x-auto">
              <table className="w-full text-left text-xs divide-y divide-[#f6f6f4]">
                <thead className="bg-page-bg text-[10px] text-text-muted font-medium uppercase tracking-wider">
                  <tr>
                    <th className="px-3 py-2 whitespace-nowrap">食客档案</th>
                    <th className="px-3 py-2 whitespace-nowrap">手机号</th>
                    <th className="px-3 py-2 whitespace-nowrap">状态/等级</th>
                    <th className="px-3 py-2 whitespace-nowrap">资产参数</th>
                    <th className="px-3 py-2 whitespace-nowrap">硬件特征码</th>
                    <th className="px-3 py-2 whitespace-nowrap">免密置信度</th>
                    <th className="px-3 py-2 whitespace-nowrap">互联</th>
                    <th className="px-3 py-2 text-right whitespace-nowrap">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f6f6f4]">
                  {filtered.map((user) => {
                    const isSelected = user.uid === selectedUid;
                    return (
                      <React.Fragment key={user.uid}>
                        <tr
                          onClick={() => setSelectedUid(isSelected ? null : user.uid)}
                          className={`hover:bg-page-bg transition-colors cursor-pointer ${
                            isSelected ? 'bg-page-bg/60' : ''
                          }`}
                        >
                          <td className="px-3 py-2 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
                                src={user.avatar}
                                alt={user.nickname}
                                className="w-6 h-6 rounded-[2px] object-cover border border-border-main shrink-0"
                                referrerPolicy="no-referrer"
                              />
                              <div className="min-w-0">
                                <span className="font-medium text-text-prominent block truncate whitespace-nowrap">
                                  {user.nickname}
                                </span>
                                <span className="tabular-nums text-[9px] text-text-muted block truncate whitespace-nowrap">
                                  {user.uid}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="px-3 py-2 tabular-nums text-text-prominent whitespace-nowrap">
                            {user.phone || '未绑定'}
                          </td>

                          <td className="px-3 py-2 whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              {user.status === 'hardware_blacklisted' && (
                                <span className="text-[8px] font-medium px-1 py-0.2 bg-signal-critical-surface text-signal-critical-strong border border-signal-critical-border-soft rounded-[2px] tabular-nums whitespace-nowrap">
                                  黑名单
                                </span>
                              )}
                              {user.status === 'banned' && (
                                <span className="text-[8px] font-medium px-1 py-0.2 bg-signal-critical-surface text-signal-critical-strong border border-signal-critical-border-soft rounded-[2px] tabular-nums whitespace-nowrap">
                                  封号
                                </span>
                              )}
                              <span
                                className={`text-[9px] font-medium px-1.5 py-0.5 rounded-[2px] border tabular-nums whitespace-nowrap ${
                                  TIER_BADGE[user.membershipTier]
                                }`}
                              >
                                {TIER_LABEL[user.membershipTier]}
                              </span>
                            </div>
                          </td>

                          <td className="px-3 py-2 tabular-nums text-text-prominent whitespace-nowrap">
                            ¥{user.balance.toFixed(2)} · {user.points}分
                          </td>

                          <td className="px-3 py-2 tabular-nums text-[11px] font-medium text-signal-live-strong whitespace-nowrap">
                            {user.hardwareHash || 'HW-CORE-DEFAULT'}
                          </td>

                          <td className="px-3 py-2 tabular-nums text-text-prominent whitespace-nowrap">
                            <span className="flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3 text-signal-live-text" />
                              {user.autoLoginScore ?? 99.8}%
                            </span>
                          </td>

                          <td className="px-3 py-2 tabular-nums text-text-muted whitespace-nowrap">
                            {user.boundDevices?.length || 1} 台
                          </td>

                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <div
                              className="flex items-center justify-end gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedUid(user.uid);
                                  setDetailTab('violation');
                                }}
                                className="px-1.5 py-0.5 bg-signal-critical-surface hover:bg-signal-critical-surface/70 text-signal-critical-strong rounded-[2px] text-[10px] font-medium cursor-pointer whitespace-nowrap border border-signal-critical-border-soft"
                              >
                                风控
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedUid(isSelected ? null : user.uid)}
                                className="text-xs font-medium text-text-prominent hover:text-signal-live-strong flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                              >
                                <span>{isSelected ? '收起' : '检视'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(user.uid, user.nickname)}
                                className="p-1 text-text-muted hover:text-signal-critical-text rounded-[2px] cursor-pointer"
                                title="删除"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* 手机端表格展开内嵌档案 */}
                        {isSelected && (
                          <tr className="lg:hidden bg-page-bg">
                            <td colSpan={8} className="p-2.5">
                              {renderDetailInspector(user, true)}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 桌面端右侧详情抽屉/检视器 */}
        {activeUser && (
          <div className="hidden lg:block lg:col-span-6 xl:col-span-7">
            {renderDetailInspector(activeUser, false)}
          </div>
        )}
      </div>

      {/* 新建食客档案模态框 */}
      {isCreateOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-card-bg rounded-console max-w-md w-full p-4 space-y-3 shadow-console-2 border border-border-main">
            <div className="flex items-center justify-between pb-2 border-b border-border-main">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-text-prominent" />
                <span className="font-medium text-xs text-text-prominent whitespace-nowrap">
                  新建食客会员档案
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1 text-text-muted hover:text-text-prominent cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-2.5 text-xs">
              <div>
                <label className="text-[10px] text-text-muted font-medium block mb-1 whitespace-nowrap">
                  食客昵称
                </label>
                <input
                  type="text"
                  placeholder="如: 王先生 (常客)"
                  value={newNickname}
                  onChange={(e) => setNewNickname(e.target.value)}
                  className="w-full h-7.5 px-2.5 bg-page-bg rounded-[2px] border border-border-main font-normal text-xs text-text-prominent focus:outline-none focus:border-[#111827] whitespace-nowrap"
                  required
                />
              </div>

              <div>
                <label className="text-[10px] text-text-muted font-medium block mb-1 whitespace-nowrap">
                  手机号码
                </label>
                <input
                  type="tel"
                  placeholder="138-xxxx-xxxx"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full h-7.5 px-2.5 bg-page-bg rounded-[2px] border border-border-main tabular-nums text-xs text-text-prominent focus:outline-none focus:border-[#111827] whitespace-nowrap"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-text-muted font-medium block mb-1 whitespace-nowrap">
                    初始会员等级
                  </label>
                  <select
                    value={newTier}
                    onChange={(e) => setNewTier(e.target.value as any)}
                    className="w-full h-7.5 px-2 bg-page-bg rounded-[2px] border border-border-main font-medium text-xs text-text-prominent focus:outline-none whitespace-nowrap"
                  >
                    <option value="standard">普通会员</option>
                    <option value="vip_silver">银卡 VIP</option>
                    <option value="vip_black_elite">黑金 VIP</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-text-muted font-medium block mb-1 whitespace-nowrap">
                    初始赠送体验余额 (¥)
                  </label>
                  <input
                    type="number"
                    value={newBalance}
                    onChange={(e) => setNewBalance(e.target.value)}
                    className="w-full h-7.5 px-2.5 bg-page-bg rounded-[2px] border border-border-main tabular-nums font-medium text-xs text-text-prominent focus:outline-none whitespace-nowrap"
                  />
                </div>
              </div>

              <div className="p-2 bg-page-bg text-text-muted border border-border-main rounded-[2px] text-[10px] leading-tight font-normal">
                系统将根据客户端无密码智能登录协议，自动为该食客生成高熵硬件矩阵、跨浏览器不变量与设备互联初始哈希。
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border-main">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-3 py-1.5 bg-card-bg border border-border-main hover:bg-page-bg rounded-[2px] text-xs font-medium text-text-muted cursor-pointer whitespace-nowrap"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-dark-container hover:bg-dark-container-hover text-white rounded-[2px] text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>立即保存档案</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 快捷资产调整模态框 */}
      {adjustTargetUser && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-card-bg rounded-console max-w-sm w-full p-4 space-y-3 shadow-console-2 border border-border-main">
            <div className="flex items-center justify-between pb-2 border-b border-border-main">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-text-prominent" />
                <span className="font-medium text-xs text-text-prominent whitespace-nowrap">
                  资产快捷调整 ({adjustTargetUser.nickname})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTargetUser(null)}
                className="p-1 text-text-muted hover:text-text-prominent cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickAdjustSubmit} className="space-y-2.5 text-xs">
              <div className="p-2 bg-page-bg rounded-[2px] border border-border-main flex items-center justify-between text-xs">
                <span className="text-text-muted font-normal whitespace-nowrap">当前账户结余:</span>
                <span className="tabular-nums font-medium text-text-prominent whitespace-nowrap">
                  余额 ¥{adjustTargetUser.balance.toFixed(2)} · 积分 {adjustTargetUser.points}
                </span>
              </div>

              <div>
                <label className="text-[10px] text-text-muted font-medium block mb-1 whitespace-nowrap">
                  科目
                </label>
                <select
                  value={adjustKind}
                  onChange={(e) => setAdjustKind(e.target.value as any)}
                  className="w-full h-7.5 px-2 bg-page-bg rounded-[2px] border border-border-main font-medium text-xs text-text-prominent focus:outline-none whitespace-nowrap"
                >
                  <option value="balance">储值余额 (¥)</option>
                  <option value="points">积分池 (Points)</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] text-text-muted font-medium block mb-1 whitespace-nowrap">
                  变动数值 (正数调增 / 负数扣减)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  className="w-full h-7.5 px-2.5 bg-page-bg rounded-[2px] border border-border-main tabular-nums font-medium text-xs text-text-prominent focus:outline-none whitespace-nowrap"
                  required
                />
              </div>

              <div>
                <label className="text-[10px] text-text-muted font-medium block mb-1 whitespace-nowrap">
                  业务说明
                </label>
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  className="w-full h-7.5 px-2.5 bg-page-bg rounded-[2px] border border-border-main text-text-prominent text-xs focus:outline-none whitespace-nowrap truncate"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border-main">
                <button
                  type="button"
                  onClick={() => setAdjustTargetUser(null)}
                  className="px-3 py-1.5 bg-card-bg border border-border-main hover:bg-page-bg rounded-[2px] text-xs font-medium text-text-muted cursor-pointer whitespace-nowrap"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-dark-container hover:bg-dark-container-hover text-white rounded-[2px] text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>确认调整并入账</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
