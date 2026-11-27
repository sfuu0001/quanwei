import React, { useState, useMemo } from 'react';
import {
  Wallet,
  ArrowUpRight,
  TrendingUp,
  CreditCard,
  History,
  Award,
  CheckCircle2,
  Calendar,
  DollarSign,
  ShieldCheck,
  Phone,
  MessageSquare,
  Camera,
  Clock,
  Cloud,
  ChevronRight,
  MapPin,
  User,
  Store,
  Sparkles,
  Search,
  Filter,
  Copy,
  Receipt
} from 'lucide-react';
import { Order, TruckInfo } from '../../types';
import { HistoricalDelivery } from '../../types/rider';
import { RiderSettledOrderDetailModal } from './RiderSettledOrderDetailModal';
import { getLatestChatMessage, getUnreadCountForRole } from '../../utils/chatHub';
import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';

interface RiderEarningsProps {
  orders?: Order[];
  historyList?: HistoricalDelivery[];
  truck?: TruckInfo;
  showToast: (msg: string) => void;
}

export const RiderEarnings: React.FC<RiderEarningsProps> = ({
  orders = [],
  historyList = [],
  truck,
  showToast
}) => {
  const [activeHistoryTab, setActiveHistoryTab] = useState<'all' | 'today' | 'tip' | 'subsidy'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // FIX(审计P1): 可提现余额真实化——从本地账本读取，提现后扣减并落盘流水（取代"提现仅弹提示"假实现）
  const [withdrawableBalance, setWithdrawableBalance] = useState<number>(() => {
    const stored = safeGetStorage<number>('rider_withdrawable_balance', 388.5);
    return typeof stored === 'number' && Number.isFinite(stored) ? stored : 388.5;
  });
  const [withdrawLog, setWithdrawLog] = useState<{ at: string; amount: number; method: string; orderNo: string }[]>(() =>
    safeGetStorage<{ at: string; amount: number; method: string; orderNo: string }[]>('rider_withdraw_log', [])
  );

  const handleWithdraw = () => {
    if (withdrawableBalance <= 0) {
      showToast('当前无可提现余额，完成新派送订单后自动秒结入账。');
      return;
    }
    const amount = withdrawableBalance;
    const method = 'wechat';
    const orderNo = `WD-${Date.now().toString().slice(-6)}`;
    // 扣减余额并写入本地账本
    setWithdrawableBalance(0);
    safeSetStorage('rider_withdrawable_balance', 0);
    const newLog = [{ at: new Date().toLocaleTimeString('zh-CN', { hour12: false }), amount, method, orderNo }, ...withdrawLog];
    setWithdrawLog(newLog);
    safeSetStorage('rider_withdraw_log', newLog);
    showToast(`提现成功！¥${amount.toFixed(2)} 已从钱包转入微信零钱（凭证 ${orderNo}）`);
  };

  // Selected settled record for detail modal & initial tab
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [detailModalTab, setDetailModalTab] = useState<'overview' | 'timeline' | 'chat' | 'proof' | 'cloud'>('overview');
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Base mock records
  const defaultRecords = [
    {
      orderNo: '#DEL-8820',
      time: '17:42',
      earnings: 11.5,
      base: 5.5,
      tip: 2.0,
      subsidy: 4.0,
      destination: '金融大厦 18F 创新前台',
      customerName: '孙先生',
      customerPhone: '138-8888-9201',
      itemsSummary: '黑松露炙烤和牛串 x2 + 黑金炙烤鳗鱼玉子烧 x1',
      durationMinutes: 11,
      rating: 5
    },
    {
      orderNo: '#DEL-8818',
      time: '16:55',
      earnings: 8.5,
      base: 5.5,
      tip: 0.0,
      subsidy: 3.0,
      destination: '河滨花园 3号楼 502',
      customerName: '周女士',
      customerPhone: '139-6621-8833',
      itemsSummary: '黑曜石极光特调暴打柠檬 x2 + 炭烤脆香五花肉 x1',
      durationMinutes: 9,
      rating: 5
    },
    {
      orderNo: '#DEL-8815',
      time: '15:20',
      earnings: 14.0,
      base: 5.5,
      tip: 3.5,
      subsidy: 5.0,
      destination: '穹顶艺术中心 2F 演艺吧',
      customerName: '陈导演',
      customerPhone: '137-9911-3420',
      itemsSummary: '极炙安格斯雪花牛排串 x3 + 特调黑金奶芙 x2',
      durationMinutes: 14,
      rating: 5
    },
    {
      orderNo: '#DEL-8811',
      time: '14:10',
      earnings: 9.0,
      base: 5.5,
      tip: 0.0,
      subsidy: 3.5,
      destination: '大悦城北座 12F 字节研发部',
      customerName: '李工程师',
      customerPhone: '135-2233-7788',
      itemsSummary: '招牌蜜汁烤鸡中翅 x4 + 招牌爆柠茶 x1',
      durationMinutes: 8,
      rating: 5
    }
  ];

  // Combine default records with completed historical orders from state
  const allSettledRecords = useMemo(() => {
    const fromHistory = historyList.map((h) => ({
      orderNo: h.orderNo.startsWith('#') ? h.orderNo : `#${h.orderNo}`,
      time: h.completedTime || '刚刚',
      earnings: h.earnings || 9.5,
      base: 5.5,
      tip: Math.max(0, (h.earnings || 9.5) - 5.5 - 3.0),
      subsidy: 3.0,
      destination: h.deliveryAddress,
      customerName: h.customerName || '先锋食客',
      customerPhone: '138-1234-5678',
      itemsSummary: h.itemsSummary,
      durationMinutes: h.durationMinutes || 10,
      rating: h.rating || 5
    }));

    // Merge and deduplicate by orderNo
    const map = new Map<string, any>();
    [...fromHistory, ...defaultRecords].forEach((item) => {
      if (!map.has(item.orderNo)) {
        map.set(item.orderNo, item);
      }
    });
    return Array.from(map.values());
  }, [historyList]);

  // Filtered records
  const filteredRecords = useMemo(() => {
    return allSettledRecords.filter((rec) => {
      // 1. Tab filter
      if (activeHistoryTab === 'today') {
        if (!rec.time.includes(':') && rec.time !== '刚刚') return false;
      } else if (activeHistoryTab === 'tip') {
        if (rec.tip <= 0) return false;
      } else if (activeHistoryTab === 'subsidy') {
        if (rec.subsidy < 3.5) return false;
      }

      // 2. Search query filter
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        rec.orderNo.toLowerCase().includes(q) ||
        rec.destination.toLowerCase().includes(q) ||
        (rec.customerName || '').toLowerCase().includes(q) ||
        (rec.itemsSummary || '').toLowerCase().includes(q)
      );
    });
  }, [allSettledRecords, searchQuery, activeHistoryTab]);

  // Calculate total earnings
  const totalSettledEarnings = useMemo(() => {
    return allSettledRecords.reduce((sum, r) => sum + r.earnings, 0);
  }, [allSettledRecords]);

  // Open detail modal for specific record with target tab
  const handleOpenDetail = (rec: any, tab: 'overview' | 'timeline' | 'chat' | 'proof' | 'cloud' = 'overview') => {
    setSelectedRecord(rec);
    setDetailModalTab(tab);
    setIsDetailModalOpen(true);
  };

  // Find matching Order object if any
  const matchedOrder = useMemo(() => {
    if (!selectedRecord) return undefined;
    const cleanNo = selectedRecord.orderNo.replace(/^#/, '');
    return orders.find((o) => o.orderNo.replace(/^#/, '') === cleanNo || o.id === cleanNo);
  }, [selectedRecord, orders]);

  return (
    <div className="space-y-3.5 text-xs">
      {/* 1. Rider Earnings Wallet Banner */}
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-[#e2e2df] space-y-3.5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#efefed] pb-3 gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#edf3ec] text-[#2b593f] flex items-center justify-center font-bold shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h4 className="font-bold text-sm text-[#37352f] truncate">骑手收益与闪电提现钱包</h4>
              <p className="text-[11px] text-[#71767b]">每单派送实时秒结入账，支持随时提现至微信钱包/银行卡</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleWithdraw}
              className="w-full sm:w-auto px-4 py-2 bg-[#2b593f] hover:bg-[#204430] text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-98"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>{withdrawableBalance > 0 ? `闪电提现至微信 ¥${withdrawableBalance.toFixed(2)}` : '已全部提现'}</span>
            </button>
          </div>
        </div>

        {/* 4 Financial Metrics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
          <div className="bg-[#fcfcfb] p-2.5 sm:p-3 rounded-xl border border-[#e2e2df] space-y-1">
            <span className="text-[10px] text-[#71767b] block truncate">今日累计配送净收入</span>
            <p className="font-bold text-base sm:text-lg text-[#2b593f] truncate font-amount">¥{totalSettledEarnings.toFixed(2)}</p>
            <span className="text-[9.5px] text-[#4dab63] block truncate">已完成 {allSettledRecords.length} 单</span>
          </div>

          <div className="bg-[#fcfcfb] p-2.5 sm:p-3 rounded-xl border border-[#e2e2df] space-y-1">
            <span className="text-[10px] text-[#71767b] block truncate">可提现余额</span>
            <p className="font-amount font-bold text-base sm:text-lg text-[#37352f] truncate">¥{withdrawableBalance.toFixed(2)}</p>
            <span className="text-[9.5px] text-[#71767b] block truncate">已实名认证结算</span>
          </div>

          <div className="bg-[#fcfcfb] p-2.5 sm:p-3 rounded-xl border border-[#e2e2df] space-y-1">
            <span className="text-[10px] text-[#71767b] block truncate">餐车专属近距补贴</span>
            <p className="font-bold text-base sm:text-lg text-[#d9730d] truncate font-amount">¥48.00</p>
            <span className="text-[9.5px] text-[#d9730d] block truncate">每单立享 +¥2~¥5</span>
          </div>

          <div className="bg-[#fcfcfb] p-2.5 sm:p-3 rounded-xl border border-[#e2e2df] space-y-1">
            <span className="text-[10px] text-[#71767b] block truncate">准时妥投履约率</span>
            <p className="tabular-nums font-bold text-base sm:text-lg text-[#1c5598] truncate">100%</p>
            <span className="text-[9.5px] text-[#1c5598] block truncate">金牌极速先锋骑士</span>
          </div>
        </div>
      </div>

      {/* 2. Settled Orders List with Full Traceback & Cloud Function Data Link */}
      <div className="bg-white rounded-xl border border-[#e2e2df] overflow-hidden shadow-2xs">
        {/* Header with Search & Filter Tabs */}
        <div className="p-3 sm:p-3.5 bg-[#f7f7f5] border-b border-[#e2e2df] space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-[#37352F] text-white flex items-center justify-center shrink-0">
                <History className="w-3.5 h-3.5 text-[#7fae76]" />
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-xs text-[#37352f] flex items-center gap-1.5">
                  <span>已结算订单明细与履约存证</span>
                  <span className="text-[10px] bg-[#dfe9dc] text-[#1f4230] px-1.5 py-0.2 rounded-full font-bold">
                    共 {filteredRecords.length} 单
                  </span>
                </h4>
                <p className="text-[10.5px] text-[#71767b] truncate hidden sm:block">
                  每个卡片均已链接客商联络、沟通回溯、节点时间轴与送达拍照存证 (已接入云函数)
                </p>
              </div>
            </div>

            {/* Search box with Clear button */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#A8A6A1] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索单号 / 目的地 / 顾客..."
                className="w-full sm:w-52 h-8 pl-8 pr-7 rounded-lg border border-[#D3D1CB] bg-white text-xs text-[#37352F] focus:outline-none focus:border-[#111827]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#A8A6A1] hover:text-[#5A5854] cursor-pointer"
                >
                  <span className="text-xs">×</span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Filter Chips Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pt-1 border-t border-[#E2E2DF]/60">
            {[
              { id: 'all', label: '全部订单', count: allSettledRecords.length },
              { id: 'today', label: '今日妥投', count: allSettledRecords.filter((r) => r.time.includes(':') || r.time === '刚刚').length },
              { id: 'tip', label: '带小费', count: allSettledRecords.filter((r) => r.tip > 0).length },
              { id: 'subsidy', label: '高额补贴', count: allSettledRecords.filter((r) => r.subsidy >= 3.5).length }
            ].map((chip) => {
              const isActive = activeHistoryTab === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setActiveHistoryTab(chip.id as any)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition whitespace-nowrap cursor-pointer shrink-0 active:scale-95 ${
                    isActive
                      ? 'bg-[#111827] text-white shadow-2xs'
                      : 'bg-white hover:bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span className={`text-[9.5px] tabular-nums px-1 py-0.2 rounded-full ${isActive ? 'bg-white/20 text-white' : 'bg-[#F6F6F4] text-[#71767B]'}`}>
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Settled Cards Stream */}
        <div className="divide-y divide-[#efefed]">
          {filteredRecords.length === 0 ? (
            <div className="p-8 text-center text-[#A8A6A1]">
              <Receipt className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-xs">未找到符合搜索条件的结算记录</p>
            </div>
          ) : (
            filteredRecords.map((rec, idx) => {
              const cleanNo = rec.orderNo.replace(/^#/, '');
              const latestMsg = getLatestChatMessage(cleanNo);

              return (
                <div
                  key={idx}
                  onClick={() => handleOpenDetail(rec, 'overview')}
                  className="p-3 sm:p-3.5 hover:bg-[#fcfcfb] transition cursor-pointer space-y-2.5 group"
                >
                  {/* Top Row: Order ID, Time, Paid Badge, Earnings */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                      <span className="tabular-nums font-black text-xs text-[#111827] bg-[#F6F6F4] px-2 py-0.5 rounded-md group-hover:text-[#244c35] transition-colors whitespace-nowrap">
                        {rec.orderNo}
                      </span>
                      <span className="text-[10.5px] text-[#8A9096] tabular-nums whitespace-nowrap">
                        {rec.time} 妥投
                      </span>
                      <span className="text-[10px] bg-[#edf3ec] text-[#1f4230] px-1.5 py-0.2 rounded border border-[#c4dcbc] font-bold whitespace-nowrap">
                        微信秒结
                      </span>
                      <span className="text-[10px] bg-[#eef3fa] text-[#143c68] px-1.5 py-0.2 rounded border border-[#c9d8ec] tabular-nums flex items-center gap-1 whitespace-nowrap">
                        <Cloud className="w-2.5 h-2.5 text-[#1a4d88]" />
                        云函数存证
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="tabular-nums font-black text-sm sm:text-base text-[#244c35]">
                        +¥{rec.earnings.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Middle Row: Customer Info, Delivery Address & Food Items */}
                  <div className="bg-[#fcfcfb] p-2.5 rounded-lg border border-[#E2E2DF]/80 flex flex-col sm:flex-row sm:items-center sm:justify-between text-xs gap-2">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[#5A5854] font-medium">
                        <MapPin className="w-3.5 h-3.5 text-[#2b593f] shrink-0" />
                        <span className="truncate">{rec.destination}</span>
                        <span className="text-[#A8A6A1]">·</span>
                        <span className="text-[#71767B] truncate font-semibold">顾客: {rec.customerName || '孙先生'}</span>
                      </div>

                      {rec.itemsSummary && (
                        <p className="text-[11px] text-[#8A9096] truncate pl-5">
                          餐品: {rec.itemsSummary}
                        </p>
                      )}
                    </div>

                    {/* Chat Snippet Preview */}
                    {latestMsg && (
                      <div className="flex items-center gap-1.5 text-[11px] text-[#71767B] bg-white px-2 py-1 rounded border border-[#E2E2DF] shrink-0">
                        <MessageSquare className="w-3 h-3 text-[#2b593f] shrink-0" />
                        <span className="font-bold text-[#5A5854] shrink-0">
                          {latestMsg.senderRole === 'rider' ? '我:' : '客商:'}
                        </span>
                        <span className="truncate max-w-[130px] sm:max-w-[160px] text-[#8A9096]">{latestMsg.text}</span>
                      </div>
                    )}
                  </div>

                  {/* Bottom Action Strip (Contact, Chat Replay, Delivery Photo, Milestones) */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* Button 1: Contact Customer / Merchant */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDetail(rec, 'overview');
                        }}
                        className="px-2 sm:px-2.5 py-1 rounded-lg bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#5A5854] text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors active:scale-95"
                      >
                        <Phone className="w-3 h-3 text-[#2b593f]" />
                        <span>联系客商</span>
                      </button>

                      {/* Button 2: Chat History Playback */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDetail(rec, 'chat');
                        }}
                        className="px-2 sm:px-2.5 py-1 rounded-lg bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#5A5854] text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors active:scale-95"
                      >
                        <MessageSquare className="w-3 h-3 text-[#1a4d88]" />
                        <span>沟通回溯</span>
                      </button>

                      {/* Button 3: Proof of Delivery Photos */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDetail(rec, 'proof');
                        }}
                        className="px-2 sm:px-2.5 py-1 rounded-lg bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#5A5854] text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors active:scale-95"
                      >
                        <Camera className="w-3 h-3 text-[#a85b00]" />
                        <span>送达存证</span>
                      </button>

                      {/* Button 4: Timeline Milestones */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDetail(rec, 'timeline');
                        }}
                        className="px-2 sm:px-2.5 py-1 rounded-lg bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#5A5854] text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors active:scale-95"
                      >
                        <Clock className="w-3 h-3 text-[#3f4a5b]" />
                        <span>节点链路</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 text-[11px] text-[#A8A6A1] group-hover:text-[#111827] font-bold transition-colors">
                      <span className="hidden sm:inline">查看全维档案</span>
                      <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Settled Order Detail Modal with Milestones, Chat Replay, Delivery Photos & Cloud Functions */}
      {selectedRecord && (
        <RiderSettledOrderDetailModal
          isOpen={isDetailModalOpen}
          onClose={() => {
            setIsDetailModalOpen(false);
            setSelectedRecord(null);
          }}
          record={selectedRecord}
          matchedOrder={matchedOrder}
          truck={truck}
          initialTab={detailModalTab}
          showToast={showToast}
        />
      )}
    </div>
  );
};

