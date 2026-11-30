import { useDomainReload } from '../../utils/useDomainReload';
/* 【阶段 C3】权威视角聚合 */
import { useViewScope } from '../../contexts/ViewScopeContext';
import { publishDomainChange } from '../../utils/realtimeSync';
import React, { useState } from 'react';
import { 
  Users, 
  CreditCard, 
  Award, 
  Plus, 
  Search, 
  DollarSign, 
  Coins, 
  ArrowDownRight, 
  ArrowUpRight, 
  Download, 
  Gift, 
  Phone, 
  Calendar,
  Sparkles,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import { 
  MemberRecord, 
  MemberRechargeRecord, 
  MemberTier 
} from '../../types';
import { exportToCsv } from '../../utils/dataExportEngine';
import { playChimeSound } from '../../utils/voiceAlertEngine';
import { DateRangeFilter } from '../common/DateRangeFilter';
import { DateFilterState, resolveDateRange, isWithinRange } from '../../utils/dateFilter';
import { useMemo } from 'react';

interface MerchantMemberCRMProps {
  showToast: (msg: string) => void;
  /** 【2026-11-29 隔离修复】按餐车隔离会员档案与储值记录 */
  truckId?: string;
}

/* 【阶段 C3】权威视角聚合：读管辖全部车的分车键会员/储值 */
function readAuthorityMembers(truckIds: string[]): MemberRecord[] {
  return truckIds.flatMap((id) => {
    const raw = localStorage.getItem(`obsidian_members_crm::${id}`);
    try {
      const arr = raw ? (JSON.parse(raw) as MemberRecord[]) : [];
      return arr.map((m) => ({ ...m, _viewTruckId: id } as MemberRecord & { _viewTruckId: string }));
    } catch { return []; }
  });
}
function readAuthorityRecharges(truckIds: string[]): MemberRechargeRecord[] {
  return truckIds.flatMap((id) => {
    const raw = localStorage.getItem(`obsidian_member_recharges::${id}`);
    try { return raw ? (JSON.parse(raw) as MemberRechargeRecord[]) : []; } catch { return []; }
  });
}

export const MerchantMemberCRM: React.FC<MerchantMemberCRMProps> = ({ showToast, truckId }) => {
  /* 【阶段 B1】严格按车分键，不再回退全局键——回退会让未建分车数据的车
     读到别车/历史全量会员。旧全局数据由迁移脚本一次性归 truck-01。 */
  const memberKey = truckId ? `obsidian_members_crm::${truckId}` : 'obsidian_members_crm';
  const rechargeKey = truckId ? `obsidian_member_recharges::${truckId}` : 'obsidian_member_recharges';
  /* 【阶段 C3】权威视角：管辖全部车会员聚合（只读） */
  const { mode: authorityMode, scopeTruckIds } = useViewScope();
  const isAuthority = authorityMode === 'authority';

  /* 【P0 数据减假】无分车档案 = 空数组，不再回退 4 条 mock 会员/充值流水
     （原回退会被任意一次充值/新建整表写回，永久固化假数据） */
  const [members, setMembers] = useState<MemberRecord[]>(() => {
    if (isAuthority) return readAuthorityMembers(scopeTruckIds);
    const raw = localStorage.getItem(memberKey);
    return raw ? JSON.parse(raw) : [];
  });

  const [recharges, setRecharges] = useState<MemberRechargeRecord[]>(() => {
    if (isAuthority) return readAuthorityRecharges(scopeTruckIds);
    const raw = localStorage.getItem(rechargeKey);
    return raw ? JSON.parse(raw) : [];
  })
  // 【2026-11-09 实时同步】会员储值变更跨端热更新
  useDomainReload(['members'], () => {
    const rawM = localStorage.getItem(memberKey);
    const rawR = localStorage.getItem(rechargeKey);
    try { if (rawM) setMembers(JSON.parse(rawM)); } catch { /* ignore */ }
    try { if (rawR) setRecharges(JSON.parse(rawR)); } catch { /* ignore */ }
  });

  const [activeTab, setActiveTab] = useState<'members' | 'recharges' | 'rules'>('members');
  // 时间区间筛选（充值记录 timestamp）
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: 'all' });
  const dateRange = useMemo(() => resolveDateRange(dateFilter), [dateFilter]);
  const filteredRecharges = useMemo(
    () => recharges.filter((r) => isWithinRange(new Date(r.timestamp || '').getTime(), dateRange)),
    [recharges, dateRange]
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTier, setSelectedTier] = useState<string>('all');
  
  // Recharge Modal State
  const [isRechargeModalOpen, setIsRechargeModalOpen] = useState<boolean>(false);
  const [targetMember, setTargetMember] = useState<MemberRecord | null>(null);
  const [rechargeAmount, setRechargeAmount] = useState<number>(200);
  const [bonusAmount, setBonusAmount] = useState<number>(30);
  const [paymentMethod, setPaymentMethod] = useState<'wechat' | 'alipay' | 'cash' | 'pos'>('wechat');
  const [rechargeNote, setRechargeNote] = useState<string>('');

  // New Member Modal State
  const [isNewMemberModalOpen, setIsNewMemberModalOpen] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newPhone, setNewPhone] = useState<string>('');
  const [newTier, setNewTier] = useState<MemberTier>('regular');
  const [initialBalance, setInitialBalance] = useState<number>(0);

  const saveMembers = (updated: MemberRecord[]) => {
    /* 【阶段 C3】权威视角只读 */
    if (isAuthority) { showToast('权威视角为只读聚合，请切换到具体餐车'); return; }
    // 【2026-11-09 实时同步】会员数据变更跨端热更新【P1-c】payload 带 truckId 供分车落地
    try { publishDomainChange('members', { members: updated, truckId }); } catch {}
    setMembers(updated);
    localStorage.setItem(memberKey, JSON.stringify(updated));
  };

  const saveRecharges = (updated: MemberRechargeRecord[]) => {
    /* 【阶段 C3】权威视角只读 */
    if (isAuthority) { showToast('权威视角为只读聚合，请切换到具体餐车'); return; }
    // 【2026-11-09 实时同步】会员数据变更跨端热更新【P1-c】payload 带 truckId 供分车落地
    try { publishDomainChange('members', { recharges: updated, truckId }); } catch {}
    setRecharges(updated);
    localStorage.setItem(rechargeKey, JSON.stringify(updated));
  };

  const handleOpenRecharge = (member: MemberRecord) => {
    /* 【阶段 C3】权威视角只读 */
    if (isAuthority) { showToast('权威视角为只读聚合，请切换到具体餐车'); return; }
    setTargetMember(member);
    setRechargeAmount(200);
    setBonusAmount(30);
    setIsRechargeModalOpen(true);
  };

  const handleConfirmRecharge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetMember) return;

    const totalReceived = rechargeAmount + bonusAmount;
    const newRecord: MemberRechargeRecord = {
      id: `rcg-${Date.now()}`,
      recordNo: `RC${new Date().toISOString().slice(0, 10).replace(/-/g, '')}${Math.floor(Math.random() * 90 + 10)}`,
      memberId: targetMember.id,
      memberName: targetMember.name,
      phone: targetMember.phone,
      rechargeAmount,
      bonusAmount,
      totalReceived,
      paymentMethod,
      operator: '店长 (张伟)',
      timestamp: new Date().toLocaleString('zh-CN', { hour12: false }),
      note: rechargeNote || (bonusAmount > 0 ? `充值赠送 ¥${bonusAmount}` : '普通充值')
    };

    // Update member balance and points
    const earnedPoints = Math.floor(rechargeAmount);
    const updatedMembers = members.map(m => {
      if (m.id === targetMember.id) {
        const newBalance = m.balance + totalReceived;
        const newTotalSpent = m.totalSpent + rechargeAmount;
        // Auto tier upgrade check
        let upgradedTier: MemberTier = m.tier;
        let upgradedTierName = m.tierName;
        let upgradedDiscount = m.discountRate;

        if (newTotalSpent >= 3000) {
          upgradedTier = 'diamond';
          upgradedTierName = '黑钻会员';
          upgradedDiscount = 0.85;
        } else if (newTotalSpent >= 1500) {
          upgradedTier = 'gold';
          upgradedTierName = '黄金会员';
          upgradedDiscount = 0.90;
        } else if (newTotalSpent >= 500) {
          upgradedTier = 'silver';
          upgradedTierName = '白银会员';
          upgradedDiscount = 0.95;
        }

        return {
          ...m,
          balance: newBalance,
          points: m.points + earnedPoints,
          totalSpent: newTotalSpent,
          tier: upgradedTier,
          tierName: upgradedTierName,
          discountRate: upgradedDiscount
        };
      }
      return m;
    });

    saveMembers(updatedMembers);
    saveRecharges([newRecord, ...recharges]);
    setIsRechargeModalOpen(false);
    playChimeSound('success');
    showToast(`会员【${targetMember.name}】成功充值 ¥${rechargeAmount}（赠送 ¥${bonusAmount}），实际到账 ¥${totalReceived}！`);
  };

  const handleCreateMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newPhone) return;

    const discountRate = newTier === 'diamond' ? 0.85 : newTier === 'gold' ? 0.90 : newTier === 'silver' ? 0.95 : 1.0;
    const tierName = newTier === 'diamond' ? '黑钻会员' : newTier === 'gold' ? '黄金会员' : newTier === 'silver' ? '白银会员' : '大众会员';

    const newMember: MemberRecord = {
      id: `mem-${Date.now()}`,
      memberNo: `M${Math.floor(1000 + Math.random() * 9000)}`,
      name: newName,
      phone: newPhone,
      tier: newTier,
      tierName,
      discountRate,
      balance: initialBalance,
      points: 100, // 注册赠送 100 积分
      totalSpent: initialBalance,
      orderCount: initialBalance > 0 ? 1 : 0,
      lastVisit: '刚刚',
      registeredAt: new Date().toISOString().slice(0, 10),
      tags: ['新会员登记'],
      couponCount: 1
    };

    saveMembers([newMember, ...members]);
    setIsNewMemberModalOpen(false);
    setNewName('');
    setNewPhone('');
    setInitialBalance(0);
    playChimeSound('success');
    showToast(`新会员【${newName}】建档成功！已赠送 100 初始积分`);
  };

  const handleExportMembers = () => {
    exportToCsv(
      '黑石餐车_会员资产总表',
      [
        { label: '会员卡号', key: 'memberNo' },
        { label: '姓名', key: 'name' },
        { label: '手机号', key: 'phone' },
        { label: '会员等级', key: 'tierName' },
        { label: '专属折扣', key: 'discountRate' },
        { label: '储值余额(元)', key: 'balance' },
        { label: '当前积分', key: 'points' },
        { label: '累计消费(元)', key: 'totalSpent' },
        { label: '注册日期', key: 'registeredAt' }
      ],
      members
    );
    showToast('会员总表导出已开始下载！');
  };

  const filteredMembers = members.filter(m => {
    const matchQuery = m.name.includes(searchQuery) || m.phone.includes(searchQuery) || m.memberNo.includes(searchQuery);
    const matchTier = selectedTier === 'all' || m.tier === selectedTier;
    return matchQuery && matchTier;
  });

  const totalMemberBalance = members.reduce((sum, m) => sum + m.balance, 0);
  const totalRechargeCash = recharges.reduce((sum, r) => sum + r.rechargeAmount, 0);

  return (
    <div className="bg-page-bg rounded-console p-space-md space-y-space-md font-label-sm text-text-prominent">
      {/* 0. 统一页头甲板 —— ConsoleTopDeck 同构（编号 20 复用侧栏 tabIndexMap） */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-space-sm flex-wrap">
              <span className="font-label-micro font-bold tabular-nums px-1.5 py-1 rounded-console bg-dark-container text-white leading-none">20</span>
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">会员储值</h1>
              <div className="flex items-center gap-1.5 px-2 py-0.5 border rounded-console bg-signal-live-surface border-signal-live-border">
                <span className="w-2 h-2 rounded-full animate-pulse bg-signal-live" />
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-text">LIVE</span>
              </div>
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase">CRM-V2</span>
              <span className="font-label-micro text-text-muted uppercase hidden sm:inline">SYS_REF: MEMBER-VAULT-CORE</span>
            </div>
            <p className="font-label-sm text-text-body tracking-normal">
              支持会员等级分层（白银/黄金/黑钻专属折扣）、储值卡充赠流水、积分抵扣与营销资产管理。
            </p>
          </div>

          {/* 实时遥测胶囊组（只读派生自既有会员台账） */}
          <div className="flex items-center gap-space-sm flex-wrap">
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <Users className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">MEMBERS</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">{members.length}<small className="font-label-micro font-normal text-text-muted ml-1">人</small></span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-signal-live-surface border-signal-live-border-strong">
              <Users className="w-3.5 h-3.5 shrink-0 text-signal-live" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-strong">HIGH-TIER</span>
                <span className="font-label-md font-bold mt-0.5 text-signal-live-text">{members.filter(m => m.tier === 'diamond' || m.tier === 'gold').length}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">STORED BALANCE</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">¥{totalMemberBalance.toFixed(0)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 快速工具动作子横带（原 Header 按钮原样迁入，回调零改动） */}
        <div className="mt-space-md pt-space-sm flex flex-wrap items-center justify-between gap-space-sm bg-page-bg border border-border-main p-space-xs rounded-console">
          <div className="flex items-center gap-space-sm flex-wrap">
            <button
              type="button"
              onClick={handleExportMembers}
              className="h-8 px-space-md bg-card-bg hover:bg-page-bg text-text-secondary hover:text-text-prominent rounded-console border border-border-main text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>导出会员报表</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (isAuthority) { showToast('权威视角为只读聚合，请切换到具体餐车'); return; }
                setIsNewMemberModalOpen(true);
              }}
              className="h-8 px-space-md bg-dark-container hover:bg-dark-container-hover text-white rounded-console border border-transparent text-xs font-medium flex items-center gap-1.5 cursor-pointer shadow-console-1 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新增会员建档</span>
            </button>
          </div>
          <span className="font-label-micro text-text-muted uppercase hidden sm:inline">TIER RULES · STORED-VALUE LEDGER</span>
        </div>
      </section>

      {/* KPI 指标卡 —— 母版指标卡同构（与 15 营收分析完全平行） */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-space-md">
        <div className="bg-card-bg p-space-md border border-border-main rounded-console flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start justify-between gap-space-sm">
            <div className="flex flex-col min-w-0">
              <span className="font-label-micro uppercase tracking-wider font-bold text-signal-amber-strong">TOTAL STORED VALUE</span>
              <span className="font-headline-sm text-text-prominent font-bold mt-0.5">全店储值沉淀资金</span>
            </div>
            <span className="font-label-micro px-2 py-0.5 bg-page-bg border border-border-main text-text-secondary font-bold rounded-console shrink-0">存量口径</span>
          </div>
          <div className="my-space-md flex items-baseline gap-2">
            <span className="font-headline-lg leading-none font-bold text-text-prominent tabular-nums">¥{totalMemberBalance.toFixed(2)}</span>
            <span className="font-label-sm text-text-body">账内余额</span>
          </div>
          <div className="space-y-1 pt-space-xs">
            <div className="flex justify-between font-label-micro text-text-muted">
              <span>在册会员</span>
              <span className="font-bold text-text-prominent">{members.length} 人</span>
            </div>
            <div className="flex justify-between font-label-micro text-text-muted">
              <span>等级分层</span>
              <span className="font-bold text-text-prominent">白银 / 黄金 / 黑钻</span>
            </div>
          </div>
        </div>

        <div className="bg-card-bg p-space-md border border-border-main rounded-console flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start justify-between gap-space-sm">
            <div className="flex flex-col min-w-0">
              <span className="font-label-micro uppercase tracking-wider font-bold text-signal-live-text">MONTHLY RECHARGE</span>
              <span className="font-headline-sm text-text-prominent font-bold mt-0.5">本月累计充值实收</span>
            </div>
          </div>
          <div className="my-space-md flex items-baseline gap-2">
            <span className="font-headline-lg leading-none font-bold text-signal-live-text tabular-nums">¥{totalRechargeCash.toFixed(2)}</span>
            <span className="font-label-sm text-text-body">本月实收</span>
          </div>
          <div className="space-y-1 pt-space-xs">
            <div className="flex justify-between font-label-micro text-text-muted">
              <span>口径</span>
              <span className="font-bold text-text-prominent">充值流水实付金额合计</span>
            </div>
          </div>
        </div>

        <div className="bg-card-bg p-space-md border border-border-main rounded-console flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start justify-between gap-space-sm">
            <div className="flex flex-col min-w-0">
              <span className="font-label-micro uppercase tracking-wider font-bold text-text-muted">HIGH-TIER MEMBERS</span>
              <span className="font-headline-sm text-text-prominent font-bold mt-0.5">黑钻/黄金高净值会员</span>
            </div>
            <span className="font-label-micro px-2 py-0.5 bg-signal-live-surface border border-signal-live-border text-signal-live-text font-bold rounded-console shrink-0">HIGH VALUE</span>
          </div>
          <div className="my-space-md flex items-baseline gap-2">
            <span className="font-headline-lg leading-none font-bold text-text-prominent tabular-nums">
              {members.filter(m => m.tier === 'diamond' || m.tier === 'gold').length}
            </span>
            <span className="font-label-sm text-text-body">位</span>
            <span className="font-label-micro text-text-muted ml-auto">
              占比 {Math.round((members.filter(m => m.tier === 'diamond' || m.tier === 'gold').length / (members.length || 1)) * 100)}%
            </span>
          </div>
          <div className="space-y-1 pt-space-xs">
            <div className="flex justify-between font-label-micro text-text-muted">
              <span>专属折扣</span>
              <span className="font-bold text-text-prominent">黑钻 85 折 · 黄金 90 折</span>
            </div>
          </div>
        </div>

        <div className="bg-card-bg p-space-md border border-border-main rounded-console flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start justify-between gap-space-sm">
            <div className="flex flex-col min-w-0">
              <span className="font-label-micro uppercase tracking-wider font-bold text-signal-amber-strong">POINTS POOL</span>
              <span className="font-headline-sm text-text-prominent font-bold mt-0.5">会员积分总池</span>
            </div>
            <span className="font-label-micro px-2 py-0.5 bg-signal-amber-bg border border-signal-amber-border text-signal-amber-strong font-bold rounded-console shrink-0">可抵 ¥{(members.reduce((s, m) => s + m.points, 0) / 100).toFixed(0)}</span>
          </div>
          <div className="my-space-md flex items-baseline gap-2">
            <span className="font-headline-lg leading-none font-bold text-text-prominent tabular-nums">
              {members.reduce((s, m) => s + m.points, 0).toLocaleString()}
            </span>
            <span className="font-label-sm text-text-body">分</span>
          </div>
          <div className="space-y-1 pt-space-xs">
            <div className="flex justify-between font-label-micro text-text-muted">
              <span>抵扣比例</span>
              <span className="font-bold text-text-prominent">100 分 = ¥1</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="bg-card-bg rounded-console border border-border-main p-3.5 sm:p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-main">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap max-w-full">
            <button
              type="button"
              onClick={() => setActiveTab('members')}
              className={`px-3 py-1 text-xs font-medium rounded-console cursor-pointer whitespace-nowrap shrink-0 transition bg-card-bg border ${
                activeTab === 'members'
                  ? 'bg-dark-container text-white border-transparent font-semibold shadow-console-1'
                  : 'border-border-main text-text-body hover:text-text-prominent hover:border-border-main hover:bg-page-bg'
              }`}
            >
              会员档案名册 ({members.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('recharges')}
              className={`px-3 py-1 text-xs font-medium rounded-console cursor-pointer whitespace-nowrap shrink-0 transition bg-card-bg border ${
                activeTab === 'recharges'
                  ? 'bg-dark-container text-white border-transparent font-semibold shadow-console-1'
                  : 'border-border-main text-text-body hover:text-text-prominent hover:border-border-main hover:bg-page-bg'
              }`}
            >
              储值充赠明细流水 ({recharges.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rules')}
              className={`px-3 py-1 text-xs font-medium rounded-console cursor-pointer whitespace-nowrap shrink-0 transition bg-card-bg border ${
                activeTab === 'rules'
                  ? 'bg-dark-container text-white border-transparent font-semibold shadow-console-1'
                  : 'border-border-main text-text-body hover:text-text-prominent hover:border-border-main hover:bg-page-bg'
              }`}
            >
              等级折扣与充值规则配置
            </button>
          </div>

          {activeTab === 'members' && (
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
                <input
                  type="text"
                  placeholder="搜索卡号/手机号/姓名"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs border border-border-main bg-page-bg rounded-console focus:outline-none focus:border-text-prominent w-full sm:w-48 text-text-secondary"
                />
              </div>

              <select
                value={selectedTier}
                onChange={(e) => setSelectedTier(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-border-main rounded-console bg-card-bg text-text-secondary shrink-0 focus:outline-none focus:border-text-prominent"
              >
                <option value="all">全部等级</option>
                <option value="diamond">黑钻会员 (85折)</option>
                <option value="gold">黄金会员 (9折)</option>
                <option value="silver">白银会员 (95折)</option>
                <option value="regular">大众会员</option>
              </select>
            </div>
          )}
        </div>

        {/* 1. Member Roster Table & Responsive Cards */}
        {activeTab === 'members' && (
          <div>
            {/* Mobile / Tablet Cards (< md) */}
            <div className="md:hidden space-y-2.5">
              {filteredMembers.map(m => (
                <div
                  key={m.id}
                  className="p-3 bg-card-bg border border-border-main rounded-console space-y-2.5 hover:border-text-prominent transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-headline-sm text-text-secondary font-bold">{m.name}</span>
                        {isAuthority && (m as any)._viewTruckId && (
                          <span className="font-label-micro px-1 py-0.5 rounded-[2px] bg-[#f0ede6] text-[#5a5347]">{(m as any)._viewTruckId}</span>
                        )}
                        <span className={`px-1.5 py-0.2 rounded-console text-[10px] font-medium border inline-flex items-center gap-0.5 ${
                          m.tier === 'diamond'
                            ? 'bg-dark-container text-white border-dark-container-border'
                            : m.tier === 'gold'
                            ? 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber-border'
                            : m.tier === 'silver'
                            ? 'bg-page-bg text-text-secondary border-border-main'
                            : 'bg-page-bg text-text-muted border-border-main'
                        }`}>
                          {m.tier === 'diamond' && '💎 '}
                          {m.tier === 'gold' && '🥇 '}
                          {m.tier === 'silver' && '🥈 '}
                          {m.tierName} · {Math.round(m.discountRate * 100)}折
                        </span>
                      </div>
                      <div className="text-[11px] tabular-nums text-text-muted mt-0.5">
                        卡号: {m.memberNo} · 手机: {m.phone}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenRecharge(m)}
                      className="px-2.5 py-1 bg-page-bg hover:bg-page-bg text-text-secondary border border-border-main rounded-console text-xs font-medium cursor-pointer transition-colors shrink-0"
                    >
                      充值 💳
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 p-2 bg-page-bg rounded-console border border-[#efefed] text-center">
                    <div>
                      <div className="text-[10px] text-text-muted">储值余额</div>
                      <div className="font-semibold text-xs text-signal-live-text tabular-nums mt-0.5">
                        ¥{m.balance.toFixed(0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-text-muted">当前积分</div>
                      <div className="tabular-nums text-xs text-text-secondary font-medium mt-0.5">
                        {m.points}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-text-muted">累计消费</div>
                      <div className="tabular-nums text-xs text-text-muted mt-0.5">
                        ¥{m.totalSpent.toFixed(0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-text-muted">最近光顾</div>
                      <div className="text-[10px] text-text-muted truncate mt-0.5">
                        {m.lastVisit}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
              <table className="w-full text-xs text-left min-w-[620px]">
                <thead className="bg-page-bg text-text-muted font-medium border-y border-border-main">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">会员卡号 / 姓名</th>
                    <th className="py-2.5 px-3 font-semibold">手机号</th>
                    <th className="py-2.5 px-3 font-semibold">会员等级与折扣</th>
                    <th className="py-2.5 px-3 text-right font-semibold">储值余额</th>
                    <th className="py-2.5 px-3 text-right font-semibold">积分</th>
                    <th className="py-2.5 px-3 text-right font-semibold">累计消费</th>
                    <th className="py-2.5 px-3 font-semibold">最近光顾</th>
                    <th className="py-2.5 px-3 text-right font-semibold">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efefed]">
                  {filteredMembers.map(m => (
                    <tr key={m.id} className="hover:bg-page-bg transition-colors">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-text-secondary">{m.name}</div>
                        {isAuthority && (m as any)._viewTruckId && (
                          <div className="font-label-micro text-[#5a5347] mt-0.5">{(m as any)._viewTruckId}</div>
                        )}
                        <span className="text-[11px] tabular-nums text-text-muted">{m.memberNo}</span>
                      </td>
                      <td className="py-3 px-3 tabular-nums text-text-secondary">{m.phone}</td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-console text-[11px] font-medium border inline-flex items-center gap-1 ${
                          m.tier === 'diamond'
                            ? 'bg-dark-container text-white border-dark-container-border'
                            : m.tier === 'gold'
                            ? 'bg-signal-amber-bg text-signal-amber-strong border-signal-amber-border'
                            : m.tier === 'silver'
                            ? 'bg-page-bg text-text-secondary border-border-main'
                            : 'bg-page-bg text-text-muted border-border-main'
                        }`}>
                          {m.tier === 'diamond' && '💎 '}
                          {m.tier === 'gold' && '🥇 '}
                          {m.tier === 'silver' && '🥈 '}
                          {m.tierName} · {Math.round(m.discountRate * 100)}折
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-signal-live-text tabular-nums">
                        ¥{m.balance.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-text-secondary">
                        {m.points}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-text-muted">
                        ¥{m.totalSpent.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-text-muted">{m.lastVisit}</td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenRecharge(m)}
                          className="px-2.5 py-1 bg-page-bg hover:bg-page-bg text-text-secondary border border-border-main rounded-console text-xs font-medium cursor-pointer transition-colors"
                        >
                          充值赠送 💳
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 2. Recharge Records Table */}
        {activeTab === 'recharges' && (
          <>
            <div className="mb-2"><DateRangeFilter value={dateFilter} onChange={setDateFilter} compact /></div>
            <div>
              {/* Mobile / Tablet Cards (< md) */}
              <div className="md:hidden space-y-2.5">
                {filteredRecharges.map(r => (
                  <div
                    key={r.id}
                    className="p-3 bg-card-bg border border-border-main rounded-console space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-headline-sm text-text-secondary font-bold">{r.memberName}</div>
                        <div className="text-[11px] tabular-nums text-text-muted mt-0.5">
                          {r.phone} · <span className="text-text-muted">{r.recordNo}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-headline-sm text-text-secondary font-bold tabular-nums">
                          到账 ¥{r.totalReceived.toFixed(2)}
                        </div>
                        <div className="text-[10.5px] text-text-muted">
                          实付 ¥{r.rechargeAmount.toFixed(0)} + 赠 ¥{r.bonusAmount.toFixed(0)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-border-main text-[11px]">
                      <span className="px-2 py-0.5 bg-page-bg border border-border-main rounded-console text-[10.5px] font-medium text-text-secondary">
                        {r.paymentMethod === 'wechat' ? '微信支付' : r.paymentMethod === 'alipay' ? '支付宝' : '现金/POS'}
                      </span>
                      <span className="text-text-muted">经手: {r.operator}</span>
                      <span className="text-text-muted tabular-nums text-[10px]">{r.timestamp}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs text-left min-w-[640px]">
                  <thead className="bg-page-bg text-text-muted font-medium border-y border-border-main">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">流水号</th>
                      <th className="py-2.5 px-3 font-semibold">会员姓名 / 手机号</th>
                      <th className="py-2.5 px-3 text-right font-semibold">充值本金</th>
                      <th className="py-2.5 px-3 text-right font-semibold">赠送金额</th>
                      <th className="py-2.5 px-3 text-right font-semibold">实际到账</th>
                      <th className="py-2.5 px-3 font-semibold">支付渠道</th>
                      <th className="py-2.5 px-3 font-semibold">经手操作员</th>
                      <th className="py-2.5 px-3 font-semibold">充值时间</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efefed]">
                    {filteredRecharges.map(r => (
                      <tr key={r.id} className="hover:bg-page-bg transition-colors">
                        <td className="py-3 px-3 tabular-nums text-text-muted">{r.recordNo}</td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-text-secondary">{r.memberName}</div>
                          <span className="text-[11px] tabular-nums text-text-muted">{r.phone}</span>
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-signal-live-text tabular-nums">
                          ¥{r.rechargeAmount.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right text-signal-amber-strong font-medium tabular-nums">
                          +¥{r.bonusAmount.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-text-secondary tabular-nums">
                          ¥{r.totalReceived.toFixed(2)}
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 bg-page-bg border border-border-main rounded-console text-[11px] font-medium text-text-secondary">
                            {r.paymentMethod === 'wechat' ? '微信支付' : r.paymentMethod === 'alipay' ? '支付宝' : '现金/POS'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-text-muted">{r.operator}</td>
                        <td className="py-3 px-3 text-text-muted tabular-nums">{r.timestamp}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* 3. Tier Rules & Recharge Packages */}
        {activeTab === 'rules' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-1">
            {/* Tier Rules */}
            <div className="border border-border-main rounded-console p-4 bg-page-bg">
              <h4 className="font-headline-sm text-text-secondary font-bold mb-3 flex items-center gap-1.5">
                <Award className="w-4 h-4 text-signal-amber-strong" />
                <span>会员等级成长与专属权益矩阵</span>
              </h4>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 bg-card-bg rounded-console border border-border-main flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-text-secondary block">💎 黑钻会员 (Diamond)</span>
                    <span className="text-[11px] text-text-muted">门槛：累计消费满 ¥3,000</span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-semibold text-signal-amber-strong">全场 8.5 折</span>
                    <span className="text-[10px] text-text-muted block">消费双倍积分</span>
                  </div>
                </div>

                <div className="p-3 bg-card-bg rounded-console border border-border-main flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-text-secondary block">🥇 黄金会员 (Gold)</span>
                    <span className="text-[11px] text-text-muted">门槛：累计消费满 ¥1,500</span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-semibold text-signal-amber-strong">全场 9.0 折</span>
                    <span className="text-[10px] text-text-muted block">消费 1.5 倍积分</span>
                  </div>
                </div>

                <div className="p-3 bg-card-bg rounded-console border border-border-main flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-text-secondary block">🥈 白银会员 (Silver)</span>
                    <span className="text-[11px] text-text-muted">门槛：累计消费满 ¥500</span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-semibold text-text-secondary">全场 9.5 折</span>
                    <span className="text-[10px] text-text-muted block">每月赠 10 元代金券</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Popular Recharge Packages */}
            <div className="border border-border-main rounded-console p-4 bg-page-bg">
              <h4 className="font-headline-sm text-text-secondary font-bold mb-3 flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-signal-live-text" />
                <span>热门储值充赠活动配置</span>
              </h4>

              <div className="space-y-2 text-xs">
                {[
                  { pay: 200, gift: 30, tag: '尝鲜推荐' },
                  { pay: 500, gift: 100, tag: '最划算 / 畅销' },
                  { pay: 1000, gift: 250, tag: 'VIP 专属赠礼' }
                ].map((pkg, idx) => (
                  <div key={idx} className="p-3 bg-card-bg rounded-console border border-border-main flex items-center justify-between">
                    <div>
                      <div className="font-headline-sm text-text-secondary font-bold">
                        充值 ¥{pkg.pay} <span className="text-signal-amber-strong">赠送 ¥{pkg.gift}</span>
                      </div>
                      <span className="text-[11px] text-text-muted">实际到账 ¥{pkg.pay + pkg.gift}（综合折扣 8.7 折）</span>
                    </div>
                    <span className="px-2 py-0.5 bg-signal-live-surface text-signal-live-text border border-signal-live-border rounded-console text-[11px] font-medium">
                      {pkg.tag}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Recharge Modal */}
      {isRechargeModalOpen && targetMember && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-fast">
          <div className="bg-card-bg rounded-console border border-border-main w-full max-w-md p-4 sm:p-5 text-text-secondary max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border-main mb-4">
              <h3 className="font-semibold text-base text-text-secondary">会员储值卡充值</h3>
              <button
                type="button"
                onClick={() => setIsRechargeModalOpen(false)}
                className="text-text-muted hover:text-text-secondary p-1 cursor-pointer rounded-console"
              >
                ✕
              </button>
            </div>

            <div className="bg-page-bg p-3 rounded-console border border-border-main mb-4 text-xs">
              <div className="flex justify-between font-semibold text-sm mb-1">
                <span>{targetMember.name} ({targetMember.phone})</span>
                <span className="text-signal-live-text tabular-nums">余额 ¥{targetMember.balance.toFixed(2)}</span>
              </div>
              <span className="text-text-muted">等级：{targetMember.tierName}（享受 {Math.round(targetMember.discountRate * 100)} 折）</span>
            </div>

            <form onSubmit={handleConfirmRecharge} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-text-muted mb-1 font-medium">快速快捷充值方案</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { pay: 200, bonus: 30 },
                    { pay: 500, bonus: 100 },
                    { pay: 1000, bonus: 250 }
                  ].map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setRechargeAmount(p.pay);
                        setBonusAmount(p.bonus);
                      }}
                      className={`p-2 rounded-console border text-center cursor-pointer transition-colors ${
                        rechargeAmount === p.pay && bonusAmount === p.bonus
                          ? 'bg-dark-container text-white border-dark-container-border'
                          : 'bg-page-bg border-border-main hover:bg-page-bg text-text-secondary'
                      }`}
                    >
                      <div className="font-semibold text-sm tabular-nums">¥{p.pay}</div>
                      <div className="text-[10px]">赠 ¥{p.bonus}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted mb-1 font-medium">实收金额 (元)</label>
                  <input
                    type="number"
                    min="1"
                    value={rechargeAmount}
                    onChange={(e) => setRechargeAmount(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 border border-border-main bg-page-bg rounded-console focus:outline-none focus:border-text-prominent font-semibold text-text-secondary tabular-nums"
                    required
                  />
                </div>

                <div>
                  <label className="block text-text-muted mb-1 font-medium">赠送金额 (元)</label>
                  <input
                    type="number"
                    min="0"
                    value={bonusAmount}
                    onChange={(e) => setBonusAmount(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-1.5 border border-border-main bg-page-bg rounded-console focus:outline-none focus:border-text-prominent text-signal-amber-strong font-semibold tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-text-muted mb-1 font-medium">收款渠道</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'wechat', label: '微信支付' },
                    { id: 'alipay', label: '支付宝' },
                    { id: 'cash', label: '现金/刷卡' }
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id as any)}
                      className={`py-1.5 rounded-console border text-center cursor-pointer transition-colors text-xs ${
                        paymentMethod === m.id
                          ? 'bg-dark-container text-white border-dark-container-border font-medium'
                          : 'bg-page-bg border-border-main hover:bg-page-bg text-text-secondary'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 bg-signal-amber-bg/40 p-2.5 rounded-console border border-signal-amber-border text-text-secondary flex justify-between items-center font-medium">
                <span>实际到账总额：</span>
                <span className="text-base font-semibold tabular-nums text-signal-live-text">¥{(rechargeAmount + bonusAmount).toFixed(2)}</span>
              </div>

              <div className="pt-3 border-t border-border-main flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRechargeModalOpen(false)}
                  className="px-3 py-1.5 text-text-muted hover:text-text-secondary rounded-console cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-dark-container hover:bg-dark-container-hover text-white rounded-console font-medium cursor-pointer transition-colors"
                >
                  确认收款入账
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Member Registration Modal */}
      {isNewMemberModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-fast">
          <div className="bg-card-bg rounded-console border border-border-main w-full max-w-md p-4 sm:p-5 text-text-secondary max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border-main mb-4">
              <h3 className="font-semibold text-base text-text-secondary">新增会员登记</h3>
              <button
                type="button"
                onClick={() => setIsNewMemberModalOpen(false)}
                className="text-text-muted hover:text-text-secondary p-1 cursor-pointer rounded-console"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateMember} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-text-muted mb-1 font-medium">会员姓名</label>
                <input
                  type="text"
                  placeholder="如: 王建国"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-1.5 border border-border-main bg-page-bg rounded-console focus:outline-none focus:border-text-prominent text-text-secondary"
                  required
                />
              </div>

              <div>
                <label className="block text-text-muted mb-1 font-medium">手机号码</label>
                <input
                  type="tel"
                  placeholder="如: 13812345678"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full px-3 py-1.5 border border-border-main bg-page-bg rounded-console focus:outline-none focus:border-text-prominent tabular-nums text-text-secondary"
                  required
                />
              </div>

              <div>
                <label className="block text-text-muted mb-1 font-medium">初始会员等级</label>
                <select
                  value={newTier}
                  onChange={(e) => setNewTier(e.target.value as MemberTier)}
                  className="w-full px-3 py-1.5 border border-border-main rounded-console bg-card-bg text-text-secondary focus:outline-none focus:border-text-prominent"
                >
                  <option value="regular">大众会员 (无折扣)</option>
                  <option value="silver">白银会员 (9.5折)</option>
                  <option value="gold">黄金会员 (9.0折)</option>
                  <option value="diamond">黑钻会员 (8.5折)</option>
                </select>
              </div>

              <div className="pt-3 border-t border-border-main flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewMemberModalOpen(false)}
                  className="px-3 py-1.5 text-text-muted hover:text-text-secondary rounded-console cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-dark-container hover:bg-dark-container-hover text-white rounded-console font-medium cursor-pointer transition-colors"
                >
                  保存并开卡
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
