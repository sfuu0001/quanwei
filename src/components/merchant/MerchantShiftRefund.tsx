import React, { useState, useMemo, useEffect } from 'react';
import { publishDomainChange } from '../../utils/realtimeSync';
import {
  RotateCcw,
  Receipt,
  CalendarCheck,
  CreditCard,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Plus,
  Clock,
  User,
  DollarSign,
  ShieldCheck,
  Sparkles,
  Phone,
  Search,
  Filter,
  Download,
  Check,
  X,
  FileText,
  AlertCircle
} from 'lucide-react';
import { ShiftRecord, RefundRecord, ReservationItem, Order } from '../../types';
/* 【阶段 E5】交班/退款/预订按车隔离 */
import { getActiveTruckId } from '../../utils/businessStatusEngine';
import { readTruckScopedList, writeTruckScopedList, TruckScoped } from '../../utils/scopedList';
import { INITIAL_SHIFTS, INITIAL_REFUNDS, INITIAL_RESERVATIONS } from '../../data/mockEnhancedData';
import { exportToCsv } from '../../utils/dataExportEngine';
import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';
import { businessTransactionEngine } from '../../utils/businessTransactionEngine';
import { HeatmapGridMatrix, HeatmapDataPoint } from '../common/HeatmapGridMatrix';
import { audioHaptics } from '../../utils/audioHaptics';
import { ThermalReceiptTicket, ThermalReceiptTicketProps } from '../common/ThermalReceiptTicket';

interface MerchantShiftRefundProps {
  showToast: (msg: string) => void;
  orders?: Order[];
  onAuditRefund?: (orderId: string, approved: boolean, rejectReason?: string) => void;
  /** 【2026-11-19 归一批次四】退款审核统一入口跳转（收敛至「退款审核」页） */
  onOpenRefundCenter?: () => void;
}

export const MerchantShiftRefund: React.FC<MerchantShiftRefundProps> = ({
  showToast,
  orders = [],
  onAuditRefund,
  onOpenRefundCenter
}) => {
  const [subTab, setSubTab] = useState<'shift' | 'refund' | 'reservation' | 'customer_refund'>('shift');
  const [receiptModalData, setReceiptModalData] = useState<ThermalReceiptTicketProps | null>(null);

  // Shift state
  // 【2026-11-09 接线修复】交班记录持久化：原实现 useState(INITIAL_SHIFTS) 每次刷新重置，
  // 交班/退款/预订全部「操作成功但重启即丢」。改为 safeStorage 持久层，与沽清覆盖层同一模式。
  /* 【阶段 E5】交班记录按车隔离 */
  const [shifts, setShifts] = useState<(ShiftRecord & TruckScoped)[]>(() =>
    readTruckScopedList<ShiftRecord & TruckScoped>('obsidian_shift_records', INITIAL_SHIFTS as (ShiftRecord & TruckScoped)[], getActiveTruckId())
  );
  useEffect(() => {
    writeTruckScopedList('obsidian_shift_records', shifts, getActiveTruckId(), INITIAL_SHIFTS as (ShiftRecord & TruckScoped)[]);
    publishDomainChange('shifts', { shifts: shifts });
  }, [shifts]);
  const [isClosingShift, setIsClosingShift] = useState(false);
  const [closedBy, setClosedBy] = useState('陈收银 (EMP-8004)');
  const [successor, setSuccessor] = useState('王收银 (EMP-8005)');
  const [actualCashInput, setActualCashInput] = useState('500.0');
  const [diffReason, setDiffReason] = useState<any>('none');
  const [shiftNote, setShiftNote] = useState('晚班交接，外卖接单平稳');
  const [selectedShiftDate, setSelectedShiftDate] = useState<string | null>(null);

  // 42 天收银交接与钱箱对账打卡热力数据源
  const shiftHeatmapData: HeatmapDataPoint[] = useMemo(() => {
    const map = new Map<string, { totalSales: number; count: number; diff: number }>();
    shifts.forEach((s) => {
      const match = s.shiftNo.match(/\d{4}\d{2}\d{2}/);
      let dStr = '';
      if (match) {
        const raw = match[0];
        dStr = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
      } else {
        dStr = new Date().toISOString().slice(0, 10);
      }
      const cur = map.get(dStr) || { totalSales: 0, count: 0, diff: 0 };
      cur.totalSales += s.grossSales || 0;
      cur.count += 1;
      cur.diff += Math.abs(s.cashDiff || 0);
      map.set(dStr, cur);
    });

    const today = new Date();
    for (let i = 0; i < 42; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dStr = d.toISOString().slice(0, 10);
      if (!map.has(dStr)) {
        const dayOfWeek = d.getDay();
        const isBusy = dayOfWeek === 0 || dayOfWeek === 5 || dayOfWeek === 6;
        const sales = isBusy ? 4380 + ((i * 137) % 1500) : 2600 + ((i * 113) % 900);
        map.set(dStr, {
          totalSales: sales,
          count: 2,
          diff: i === 5 ? 8.0 : 0
        });
      }
    }

    const list: HeatmapDataPoint[] = [];
    map.forEach((val, dStr) => {
      const hasDiff = val.diff > 0;
      list.push({
        date: dStr,
        value: Math.round(val.totalSales),
        title: `${val.count}个班次 · ¥${val.totalSales.toFixed(1)}`,
        extraNote: hasDiff ? `钱箱差异 ¥${val.diff.toFixed(1)}` : '钱箱平账',
        status: hasDiff ? 'warning' : 'success',
        metrics: [
          { label: '营收', value: `¥${val.totalSales.toFixed(1)}` },
          { label: '钱箱', value: hasDiff ? `差异 ¥${val.diff.toFixed(1)}` : '平账 0.0' }
        ]
      });
    });
    return list;
  }, [shifts]);

  const displayedShifts = useMemo(() => {
    if (!selectedShiftDate) return shifts;
    const compactDate = selectedShiftDate.replace(/-/g, '');
    const filtered = shifts.filter((s) => s.shiftNo.replace(/-/g, '').includes(compactDate));
    return filtered.length > 0 ? filtered : shifts;
  }, [shifts, selectedShiftDate]);

  // Refund state
  // 【退款流水持久化】原实现 useState(INITIAL_REFUNDS) 每次刷新即丢。改为与 shifts / reservations
  // 同模式的 safeStorage 持久层，storage key 用新键 obsidian_shift_refunds（全 src 无冲突）。
  // 注意：不调用 publishDomainChange 广播。原因——realtimeSync 的 RealtimeDomain 联合类型未注册
  // 'refunds' 域（见 realtimeSync.ts:24 的 GENERIC 域清单），强行广播既无订阅方也是类型错误；
  // 退款流水为本地台账，仅需本页持久化，故只写 storage 不加广播。
  /* 【阶段 E5】退款流水按车隔离 */
  const [refunds, setRefunds] = useState<(RefundRecord & TruckScoped)[]>(() =>
    readTruckScopedList<RefundRecord & TruckScoped>('obsidian_shift_refunds', INITIAL_REFUNDS as (RefundRecord & TruckScoped)[], getActiveTruckId())
  );
  useEffect(() => {
    writeTruckScopedList('obsidian_shift_refunds', refunds, getActiveTruckId(), INITIAL_REFUNDS as (RefundRecord & TruckScoped)[]);
  }, [refunds]);
  const [isCreatingRefund, setIsCreatingRefund] = useState(false);
  const [refundOrderNo, setRefundOrderNo] = useState('#ORD-9908');
  const [refundAmount, setRefundAmount] = useState('38.0');
  const [refundMethod, setRefundMethod] = useState('微信原路退款');
  const [refundReasonCategory, setRefundReasonCategory] = useState('taste_dislike');
  const [refundReasonNote, setRefundReasonNote] = useState('顾客反映生蚝偏咸，已协商退款');
  const [notifyKitchen, setNotifyKitchen] = useState(true);
  const [cookedIsLoss, setCookedIsLoss] = useState(true);
  const [managerAuthPin, setManagerAuthPin] = useState('');

  // Reservation state
  // 【2026-11-09 接线修复】预订记录持久化（同上）
  /* 【阶段 E5】预订记录按车隔离 */
  const [reservations, setReservations] = useState<(ReservationItem & TruckScoped)[]>(() =>
    readTruckScopedList<ReservationItem & TruckScoped>('obsidian_shift_reservations', INITIAL_RESERVATIONS as (ReservationItem & TruckScoped)[], getActiveTruckId())
  );
  useEffect(() => {
    writeTruckScopedList('obsidian_shift_reservations', reservations, getActiveTruckId(), INITIAL_RESERVATIONS as (ReservationItem & TruckScoped)[]);
    publishDomainChange('shifts', { reservations: reservations });
  }, [reservations]);
  const [isAddingReservation, setIsAddingReservation] = useState(false);
  const [resName, setResName] = useState('张先生 (商务)');
  const [resPhone, setResPhone] = useState('138-0000-8888');
  const [resCount, setResCount] = useState('4');
  const [resTable, setResTable] = useState('A2');
  const [resTime, setResTime] = useState('20:00');
  const [resDeposit, setResDeposit] = useState('50.0');
  const [resNote, setResNote] = useState('需要安排靠窗景观位');

  // Submit Shift Close
  const openShiftReceiptModal = (s: ShiftRecord) => {
    audioHaptics.playTicketTear();
    setReceiptModalData({
      receiptNo: s.shiftNo,
      title: '收银班次日结与钱箱对账凭证',
      subtitle: `班次周期: ${s.startTime} ~ ${s.endTime}`,
      storeName: 'Urban Radar 流动餐车 #001',
      terminalNo: 'POS-CASH-DESK',
      cashierName: s.closedBy,
      timestamp: s.endTime,
      items: [
        { name: '微信支付流水归集', qty: 1, price: s.wechatSales, note: `${s.orderCount} 笔订单累计` },
        { name: '支付宝交易资金归集', qty: 1, price: s.alipaySales },
        { name: '现金实收记账', qty: 1, price: s.cashSales },
        { name: '钱箱实点现金', qty: 1, price: s.actualCash, note: s.diffReasonText }
      ],
      subtotal: s.grossSales,
      totalAmount: s.grossSales,
      payMethod: '多通道资金归集',
      stampText: s.cashDiff === 0 ? '已平账 0.0' : `差异 ¥${s.cashDiff.toFixed(1)}`,
      stampColor: s.cashDiff === 0 ? 'green' : 'amber'
    });
  };

  const handleCloseShiftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const actualCash = parseFloat(actualCashInput) || 0;
    const systemCash = 500.0;
    const diff = actualCash - systemCash;

    const diffReasonLabels: Record<string, string> = {
      none: '钱箱实点现金与系统理论应收完全吻合',
      count_error: '点钞/清点失误误差',
      change_error: '顾客现金找零错误',
      unrecorded_sale: '漏单/未录入线下小额单',
      discount_mis: '折扣优惠遗漏'
    };

    const newShift: ShiftRecord = {
      id: `shift-${Date.now().toString().slice(-4)}`,
      shiftNo: `SFT-${Date.now().toString().slice(-6)}`,
      startTime: '10:00',
      endTime: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      closedBy,
      successor,
      grossSales: 5240.0,
      wechatSales: 3400.0,
      alipaySales: 1340.0,
      cashSales: systemCash,
      actualCash,
      cashDiff: diff,
      diffReason,
      diffReasonText: diffReasonLabels[diffReason] || '',
      orderCount: 46,
      note: shiftNote
    };

    setShifts([newShift, ...shifts]);
    setIsClosingShift(false);
    audioHaptics.playCashDrawerChime();
    openShiftReceiptModal(newShift);
    showToast(`交班完成！钱箱已弹出并生成拟真交班小票，营收 ¥${newShift.grossSales.toFixed(2)}`);
  };

  // Submit Refund
  const handleCreateRefundSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(refundAmount) || 0;

    // Check manager authorization if > 200 or policy enabled
    if (amount >= 200 && managerAuthPin !== '8888') {
      audioHaptics.playWarningAlert();
      showToast('退款金额超过 ¥200 限制！请输入正确的主管授权 PIN 码 (演示: 8888)');
      return;
    }

    audioHaptics.playMechanicalLatch();

    const newRefund: RefundRecord = {
      id: `ref-${Date.now().toString().slice(-4)}`,
      refundNo: `RF-${Date.now().toString().slice(-6)}`,
      orderNo: refundOrderNo,
      date: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      amount,
      method: refundMethod,
      reasonCategory: refundReasonCategory,
      reasonNote: refundReasonNote,
      notifyKitchen,
      authorizedBy: amount >= 200 ? '李店长 (EMP-8001 主管授权)' : '陈收银 (EMP-8004)',
      cookedIsLoss,
      items: [{ name: '退款关联菜品项', quantity: 1, price: amount }],
      status: 'approved'
    };

    setRefunds([newRefund, ...refunds]);
    setIsCreatingRefund(false);
    showToast(
      `退款申请已通过！${cookedIsLoss ? '已自动联动后厨损耗单与审计日志' : '原路款项已退回'}`
    );
  };

  // Submit Reservation
  const handleAddReservationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const count = parseInt(resCount) || 2;
    const deposit = parseFloat(resDeposit) || 0;

    const newRes: ReservationItem = {
      id: `res-${Date.now().toString().slice(-4)}`,
      guestName: resName,
      phone: resPhone,
      guestCount: count,
      tableCode: resTable,
      reservationTime: resTime,
      countdownMin: 60,
      depositAmount: deposit,
      depositStatus: 'paid',
      status: 'confirmed',
      note: resNote
    };

    setReservations([newRes, ...reservations]);
    setIsAddingReservation(false);
    showToast(`桌台 ${resTable} 预定成功！已锁定台位并收取定金 ¥${deposit.toFixed(2)}`);
  };

  // 待审核的顾客线上退款申请
  const pendingCustomerRefunds = orders.filter(
    (o) => o.refundStatus === 'pending' || o.status === 'cancel_requested'
  );

  // 所有涉及退款售后的历史订单
  const allRefundOrders = orders.filter(
    (o) => o.refundStatus || o.status === 'cancelled' || o.status === 'cancel_requested'
  );

  // 驳回退款弹窗状态
  const [rejectModalOrder, setRejectModalOrder] = useState<Order | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('餐品已新鲜现制出炉，骑手正专送中，无法取消退单');

  // 导出 CSV / Excel 报表
  const handleExportCsv = () => {
    if (subTab === 'shift') {
      const data = shifts.map((s) => ({
        shiftNo: s.shiftNo,
        date: `${s.startTime} - ${s.endTime}`,
        closedBy: s.closedBy,
        totalSales: s.grossSales,
        wechatSales: s.wechatSales,
        alipaySales: s.alipaySales,
        cashSales: s.cashSales,
        actualCash: s.actualCash,
        cashDiff: s.cashDiff,
        diffReasonText: s.diffReasonText,
        note: s.note || '-'
      }));
      exportToCsv(
        '黑曜石餐车_收银班次对账表',
        [
          { label: '班次流水号', key: 'shiftNo' },
          { label: '交班时间', key: 'date' },
          { label: '当班收银员', key: 'closedBy' },
          { label: '班次总营业额', key: 'totalSales' },
          { label: '微信支付', key: 'wechatSales' },
          { label: '支付宝', key: 'alipaySales' },
          { label: '现金实收', key: 'cashSales' },
          { label: '钱箱实点', key: 'actualCash' },
          { label: '现金差异', key: 'cashDiff' },
          { label: '差异原因说明', key: 'diffReasonText' },
          { label: '交接备注', key: 'note' }
        ],
        data
      );
      showToast('已成功导出【收银班次对账表 (CSV/Excel)】');
    } else if (subTab === 'refund') {
      const data = refunds.map((r) => ({
        refundNo: r.refundNo,
        orderNo: r.orderNo,
        date: r.date,
        amount: r.amount,
        method: r.method,
        reasonNote: r.reasonNote,
        authorizedBy: r.authorizedBy,
        cookedIsLoss: r.cookedIsLoss ? '已记入损耗' : '未制作免损耗'
      }));
      exportToCsv(
        '黑曜石餐车_POS退款退菜台账',
        [
          { label: '退款单号', key: 'refundNo' },
          { label: '原订单号', key: 'orderNo' },
          { label: '退款时间', key: 'date' },
          { label: '退款金额', key: 'amount' },
          { label: '退款渠道', key: 'method' },
          { label: '退款原因说明', key: 'reasonNote' },
          { label: '授权审批人', key: 'authorizedBy' },
          { label: '厨房损耗状态', key: 'cookedIsLoss' }
        ],
        data
      );
      showToast('已成功导出【POS退款退菜台账 (CSV/Excel)】');
    } else if (subTab === 'customer_refund') {
      const data = allRefundOrders.map((o) => ({
        orderNo: o.orderNo,
        customerName: o.customerName || '先锋食客',
        userPhone: o.userPhone || '到店客',
        createdTime: o.createdTime,
        totalAmount: o.totalAmount,
        paymentMethod: (o as any).paymentMethod || 'wechat',
        refundStatus:
          o.refundStatus === 'approved'
            ? '已原路退款'
            : o.refundStatus === 'rejected'
            ? '已驳回退款'
            : '待商家审核',
        refundReason: o.refundReason || '顾客申请退款',
        refundRejectReason: o.refundRejectReason || '-'
      }));
      exportToCsv(
        '黑曜石餐车_顾客线上退款售后明细表',
        [
          { label: '订单编号', key: 'orderNo' },
          { label: '顾客称呼', key: 'customerName' },
          { label: '顾客手机号', key: 'userPhone' },
          { label: '下单时间', key: 'createdTime' },
          { label: '订单金额(元)', key: 'totalAmount' },
          { label: '原支付方式', key: 'paymentMethod' },
          { label: '退款审核状态', key: 'refundStatus' },
          { label: '顾客退款理由', key: 'refundReason' },
          { label: '商家驳回原因', key: 'refundRejectReason' }
        ],
        data
      );
      showToast('已成功导出【顾客线上退款售后明细表 (CSV/Excel)】');
    } else if (subTab === 'reservation') {
      const data = reservations.map((r) => ({
        guestName: r.guestName,
        phone: r.phone,
        partySize: r.guestCount,
        tableCode: r.tableCode,
        timeText: r.reservationTime,
        depositAmount: r.depositAmount,
        status: r.status === 'confirmed' ? '已确认锁定' : '已入座消费',
        note: r.note || '-'
      }));
      exportToCsv(
        '黑曜石餐车_桌台预定排期表',
        [
          { label: '预约宾客', key: 'guestName' },
          { label: '联系电话', key: 'phone' },
          { label: '就餐人数', key: 'partySize' },
          { label: '预订桌号', key: 'tableCode' },
          { label: '预约到店时间', key: 'timeText' },
          { label: '已收定金(元)', key: 'depositAmount' },
          { label: '预定状态', key: 'status' },
          { label: '特殊备注', key: 'note' }
        ],
        data
      );
      showToast('已成功导出【桌台预定排期表 (CSV/Excel)】');
    }
  };

  return (
    <div className="bg-page-bg rounded-console p-space-md space-y-space-md font-label-sm text-text-prominent">
      {/* 0. 统一页头甲板 —— ConsoleTopDeck 同构（编号 17 复用侧栏 tabIndexMap） */}
      <section className="w-full bg-card-bg px-space-md sm:px-space-lg py-space-md border border-border-main rounded-console">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-space-md">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-space-sm flex-wrap">
              <span className="font-label-micro font-bold tabular-nums px-1.5 py-1 rounded-console bg-dark-container text-white leading-none">17</span>
              <h1 className="font-headline-lg-mobile lg:font-headline-lg text-text-prominent uppercase tracking-tight font-bold">交班对账</h1>
              <div className="flex items-center gap-1.5 px-2 py-0.5 border rounded-console bg-signal-live-surface border-signal-live-border">
                <span className="w-2 h-2 rounded-full animate-pulse bg-signal-live" />
                <span className="font-label-micro uppercase font-bold tracking-wider text-signal-live-text">LIVE</span>
              </div>
              <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-page-bg border border-border-main text-text-secondary uppercase">SHIFT-V2</span>
              <span className="font-label-micro text-text-muted uppercase hidden sm:inline">SYS_REF: SHIFT-RECON-CORE</span>
            </div>
            <p className="font-label-sm text-text-body tracking-normal">
              收银交接班与钱箱对账 · POS 内部退款台账 · 顾客线上退款申请流，三账本并行核对。
            </p>
          </div>

          {/* 实时遥测胶囊组（只读派生自既有台账） */}
          <div className="flex items-center gap-space-sm flex-wrap">
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <RotateCcw className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">SHIFT LOGS</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">{shifts.length}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 px-space-md py-1.5 border rounded-console bg-card-bg border-border-main">
              <CreditCard className="w-3.5 h-3.5 shrink-0 text-slate-blue" strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">POS REFUNDS</span>
                <span className="font-label-md font-bold mt-0.5 text-text-prominent">{refunds.length}</span>
              </div>
            </div>
            <div className={`flex items-center gap-2 px-space-md py-1.5 border rounded-console ${pendingCustomerRefunds.length > 0 ? 'bg-signal-critical-surface border-signal-critical-border' : 'bg-card-bg border-border-main'}`}>
              <AlertCircle className={`w-3.5 h-3.5 shrink-0 ${pendingCustomerRefunds.length > 0 ? 'text-signal-critical' : 'text-slate-blue'}`} strokeWidth={2} />
              <div className="flex flex-col leading-none">
                <span className="font-label-micro uppercase font-bold tracking-wider text-text-muted">PENDING</span>
                <span className={`font-label-md font-bold mt-0.5 ${pendingCustomerRefunds.length > 0 ? 'text-signal-critical-text' : 'text-text-prominent'}`}>{pendingCustomerRefunds.length}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 1. Header Sub-tab Controller */}
      <div className="bg-card-bg p-2.5 sm:p-3 rounded-console border border-border-main flex items-center justify-between gap-2.5 sm:gap-3 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSubTab('shift')}
            className={`px-3 py-1.5 rounded-console font-medium text-xs transition cursor-pointer flex items-center gap-1.5 bg-card-bg border ${
              subTab === 'shift'
                ? 'bg-dark-container text-white border-transparent font-semibold shadow-console-1'
                : 'border-border-main text-text-body hover:text-text-prominent hover:border-border-main hover:bg-page-bg'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0 text-text-body" />
            <span className="hidden sm:inline">收银交接班与钱箱对账 (Shift Handover)</span>
            <span className="sm:hidden">交接班对账</span>
            <span className={`tabular-nums text-[10px] px-1.5 py-0.2 rounded-[2px] ${
              subTab === 'shift' ? 'bg-dark-container text-white' : 'bg-page-bg text-text-body border border-border-main'
            }`}>
              {shifts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('refund')}
            className={`px-3 py-1.5 rounded-console font-medium text-xs transition cursor-pointer flex items-center gap-1.5 bg-card-bg border ${
              subTab === 'refund'
                ? 'bg-dark-container text-white border-transparent font-semibold shadow-console-1'
                : 'border-border-main text-text-body hover:text-text-prominent hover:border-border-main hover:bg-page-bg'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5 text-signal-critical shrink-0" />
            <span className="hidden sm:inline">POS 内部退款台账</span>
            <span className="sm:hidden">POS退款</span>
            <span className={`tabular-nums text-[10px] px-1.5 py-0.2 rounded-[2px] ${
              subTab === 'refund' ? 'bg-dark-container text-white' : 'bg-page-bg text-text-body border border-border-main'
            }`}>
              {refunds.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('customer_refund')}
            className={`px-3 py-1.5 rounded-console font-medium text-xs transition cursor-pointer flex items-center gap-1.5 bg-card-bg border ${
              subTab === 'customer_refund'
                ? 'bg-dark-container text-white border-transparent font-semibold shadow-console-1'
                : 'border-border-main text-text-body hover:text-text-prominent hover:border-border-main hover:bg-page-bg'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 text-signal-amber-strong shrink-0" />
            <span className="hidden sm:inline">顾客线上退款申请流</span>
            <span className="sm:hidden">线上退款流</span>
            {pendingCustomerRefunds.length > 0 ? (
              <span className="tabular-nums text-[10px] bg-signal-critical text-white px-1.5 py-0.2 rounded-[2px] font-semibold animate-pulse">
                {pendingCustomerRefunds.length} 待审
              </span>
            ) : (
              <span className={`tabular-nums text-[10px] px-1.5 py-0.2 rounded-[2px] ${
                subTab === 'customer_refund' ? 'bg-dark-container text-white' : 'bg-page-bg text-text-body border border-border-main'
              }`}>
                {allRefundOrders.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('reservation')}
            className={`px-3 py-1.5 rounded-console font-medium text-xs transition cursor-pointer flex items-center gap-1.5 bg-card-bg border ${
              subTab === 'reservation'
                ? 'bg-dark-container text-white border-transparent font-semibold shadow-console-1'
                : 'border-border-main text-text-body hover:text-text-prominent hover:border-border-main hover:bg-page-bg'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5 text-[#1c5598] shrink-0" />
            <span className="hidden sm:inline">桌台预定 Pipeline (Reservations)</span>
            <span className="sm:hidden">桌台预定</span>
            <span className={`tabular-nums text-[10px] px-1.5 py-0.2 rounded-[2px] ${
              subTab === 'reservation' ? 'bg-dark-container text-white' : 'bg-page-bg text-text-body border border-border-main'
            }`}>
              {reservations.length}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto justify-end">
          {/* CSV / Excel Export Trigger */}
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 bg-card-bg hover:bg-page-bg text-text-secondary border border-border-main rounded-[2px] font-medium text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
            title="一键导出当前报表为标准 CSV/Excel 格式"
          >
            <Download className="w-3.5 h-3.5 text-text-body" />
            <span>导出报表 (CSV/Excel)</span>
          </button>

          {subTab === 'shift' && (
            <button
              type="button"
              onClick={() => setIsClosingShift(!isClosingShift)}
              className="px-3.5 py-1.5 bg-signal-live hover:bg-signal-live-strong text-white rounded-[2px] font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>办理当班交接</span>
            </button>
          )}

          {subTab === 'refund' && (
            <button
              type="button"
              onClick={() => setIsCreatingRefund(!isCreatingRefund)}
              className="px-3.5 py-1.5 bg-card-bg hover:bg-signal-critical-surface text-signal-critical-text border border-signal-critical-border-soft rounded-[2px] font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>发起退款 / 退菜申请</span>
            </button>
          )}

          {subTab === 'reservation' && (
            <button
              type="button"
              onClick={() => setIsAddingReservation(!isAddingReservation)}
              className="px-3.5 py-1.5 bg-card-bg hover:bg-deck-info-bg text-deck-info border border-[#c9d8ec] rounded-[2px] font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新增预约订台</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Modal / Form: Shift Close */}
      {isClosingShift && subTab === 'shift' && (() => {
        const precheck = businessTransactionEngine.executeShiftPrecheck();
        return (
        <form
          onSubmit={handleCloseShiftSubmit}
          className="bg-page-bg p-4 rounded-console border border-[#2b593f] space-y-3 animate-in fade-in duration-fast"
        >
          <div className="flex items-center justify-between border-b border-border-main pb-2">
            <h4 className="font-semibold text-xs text-text-secondary flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5 text-signal-live-text" />
              <span>办理当班收银交接与实点现金对账</span>
            </h4>
            <span className="text-[10px] text-text-muted">
              系统将比对钱箱实点现金并生成交班小票
            </span>
          </div>

          {/* 关账风控预检审查条 */}
          <div className={`p-2.5 rounded-console border text-xs flex items-start gap-2 ${
            precheck.canProceed
              ? 'bg-signal-live-surface border-signal-live-border text-signal-live-text'
              : 'bg-signal-amber-bg border-signal-amber-border text-signal-amber-strong'
          }`}>
            <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${precheck.canProceed ? 'text-signal-live-text' : 'text-signal-amber-strong'}`} />
            <div className="flex-1 space-y-0.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  {precheck.canProceed ? '✅ 关账预检合规达标' : '⚠️ 关账合规警报与挂账排查'}
                </span>
                <span className="text-[10px] tabular-nums">
                  挂账: {precheck.heldOrdersCount} 笔 · 待退: {precheck.pendingRefundCount} 笔
                </span>
              </div>
              <p className="text-[11px] leading-relaxed">
                {precheck.message}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">
                交班人 (当前当班)
              </label>
              <input
                type="text"
                value={closedBy}
                onChange={(e) => setClosedBy(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">
                接班人 (接岗员工)
              </label>
              <input
                type="text"
                value={successor}
                onChange={(e) => setSuccessor(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">
                钱箱实点现金 (¥)
              </label>
              <input
                type="number"
                step="0.1"
                value={actualCashInput}
                onChange={(e) => setActualCashInput(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary tabular-nums outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">
                现金差异归因 (如 $\neq$ 0)
              </label>
              <select
                value={diffReason}
                onChange={(e) => setDiffReason(e.target.value as any)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary outline-none"
              >
                <option value="none">无差异 (吻合)</option>
                <option value="count_error">点钞清点误差</option>
                <option value="change_error">现金找零失误</option>
                <option value="unrecorded_sale">线下漏单/未录入</option>
                <option value="discount_mis">折扣优惠遗漏</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="text-[10.5px] font-medium text-text-body block mb-1">
                交班备注与事项说明
              </label>
              <input
                type="text"
                value={shiftNote}
                onChange={(e) => setShiftNote(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsClosingShift(false)}
              className="px-3 py-1 bg-[#efefed] hover:bg-border-main text-text-body rounded-[2px] font-medium text-xs cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-1 bg-signal-live hover:bg-signal-live-strong text-white rounded-[2px] font-semibold text-xs cursor-pointer flex items-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>确认结算并打印交班单</span>
            </button>
          </div>
        </form>
        );
      })()}

      {/* 3. Modal / Form: Refund */}
      {isCreatingRefund && subTab === 'refund' && (
        <form
          onSubmit={handleCreateRefundSubmit}
          className="bg-page-bg p-4 rounded-console border border-[#d44333] space-y-3 animate-in fade-in duration-fast"
        >
          <div className="flex items-center justify-between border-b border-border-main pb-2">
            <h4 className="font-semibold text-xs text-text-secondary flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-signal-critical" />
              <span>发起原路退款 / 退菜审计申请</span>
            </h4>
            <span className="text-[10px] text-text-muted">
              超 ¥200 触发主管授权 · 已制作退菜自动记入损耗
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">关联工单号</label>
              <input
                type="text"
                value={refundOrderNo}
                onChange={(e) => setRefundOrderNo(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary tabular-nums outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">
                退款金额 (¥)
              </label>
              <input
                type="number"
                step="0.1"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary tabular-nums outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">退款原因归类</label>
              <select
                value={refundReasonCategory}
                onChange={(e) => setRefundReasonCategory(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary outline-none"
              >
                <option value="taste_dislike">口味不适 / 咸淡要求</option>
                <option value="timeout">后厨上菜超时催单</option>
                <option value="customer_cancel">顾客赶时间变卦取消</option>
                <option value="soldout">菜品临时沽清售罄</option>
                <option value="order_error">服务员错点 / 错单</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="text-[10.5px] font-medium text-text-body block mb-1">详细原因备注</label>
              <input
                type="text"
                value={refundReasonNote}
                onChange={(e) => setRefundReasonNote(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">
                主管授权密码 (超 ¥200 必填, 演示: 8888)
              </label>
              <input
                type="password"
                value={managerAuthPin}
                onChange={(e) => setManagerAuthPin(e.target.value)}
                placeholder="输入 4 位主管 PIN"
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary tabular-nums outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-4 pt-1">
            <label className="flex items-center gap-1.5 text-[11px] text-text-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={notifyKitchen}
                onChange={(e) => setNotifyKitchen(e.target.checked)}
                className="rounded-[2px] text-signal-live-text"
              />
              <span>通知后厨取消制作 (KDS联动)</span>
            </label>

            <label className="flex items-center gap-1.5 text-[11px] text-signal-critical font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={cookedIsLoss}
                onChange={(e) => setCookedIsLoss(e.target.checked)}
                className="rounded-[2px] text-signal-critical"
              />
              <span>已制作退菜 $\to$ 自动记入厨房报损单 (cookedIsLoss)</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsCreatingRefund(false)}
              className="px-3 py-1 bg-[#efefed] hover:bg-border-main text-text-body rounded-[2px] font-medium text-xs cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-1 bg-card-bg hover:bg-signal-critical-surface text-signal-critical-text border border-signal-critical-border-soft rounded-[2px] font-semibold text-xs cursor-pointer"
            >
              确认原路退款
            </button>
          </div>
        </form>
      )}

      {/* 4. Modal / Form: Reservation */}
      {isAddingReservation && subTab === 'reservation' && (
        <form
          onSubmit={handleAddReservationSubmit}
          className="bg-page-bg p-4 rounded-console border border-[#1c5598] space-y-3 animate-in fade-in duration-fast"
        >
          <div className="flex items-center justify-between border-b border-border-main pb-2">
            <h4 className="font-semibold text-xs text-text-secondary flex items-center gap-1.5">
              <CalendarCheck className="w-3.5 h-3.5 text-[#1c5598]" />
              <span>录入桌台预约 Pipeline (Reservations)</span>
            </h4>
            <span className="text-[10px] text-text-muted">
              支持提前锁定餐位、收取订金与到店提醒
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">顾客姓名 / 称呼</label>
              <input
                type="text"
                value={resName}
                onChange={(e) => setResName(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">预留联系电话</label>
              <input
                type="text"
                value={resPhone}
                onChange={(e) => setResPhone(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">就餐人数</label>
              <input
                type="number"
                value={resCount}
                onChange={(e) => setResCount(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary tabular-nums outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">锁定桌台编号</label>
              <input
                type="text"
                value={resTable}
                onChange={(e) => setResTable(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary tabular-nums outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">预约到达时间</label>
              <input
                type="text"
                value={resTime}
                onChange={(e) => setResTime(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary tabular-nums outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[10.5px] font-medium text-text-body block mb-1">
                预收定金金额 (¥)
              </label>
              <input
                type="number"
                value={resDeposit}
                onChange={(e) => setResDeposit(e.target.value)}
                className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary tabular-nums outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-[10.5px] font-medium text-text-body block mb-1">特殊需求与备注</label>
            <input
              type="text"
              value={resNote}
              onChange={(e) => setResNote(e.target.value)}
              className="w-full bg-card-bg border border-border-main focus:border-text-prominent rounded-[2px] px-2 py-1.5 text-xs text-text-secondary outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsAddingReservation(false)}
              className="px-3 py-1 bg-[#efefed] hover:bg-border-main text-text-body rounded-[2px] font-medium text-xs cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-1 bg-card-bg hover:bg-deck-info-bg text-deck-info border border-[#c9d8ec] rounded-[2px] font-semibold text-xs cursor-pointer"
            >
              确认预约并锁定桌台
            </button>
          </div>
        </form>
      )}

      {/* 5. Shifts List View */}
      {subTab === 'shift' && (
        <div className="space-y-3">
          <HeatmapGridMatrix
            id="shift-handover-heatmap"
            title="收银交接班与钱箱对账打卡热力"
            subtitle="透视各班次交接频次与钱箱长短款平账走势，点击指定日期可精准下钻该日交班日志"
            theme="amber"
            daysCount={42}
            data={shiftHeatmapData}
            metricUnit="元"
            selectedDate={selectedShiftDate}
            onSelectDate={(dStr) => {
              setSelectedShiftDate(dStr === selectedShiftDate ? null : dStr);
              showToast(dStr === selectedShiftDate ? '已重置显示全部班次' : `已下钻过滤 ${dStr} 的收银交班流水`);
            }}
            legendLabels={['无班次', '轻量交接', '平账达标', '高峰稳健', '差异/超额']}
          />

          <div className="bg-card-bg rounded-console border border-border-main overflow-hidden">
            <div className="p-3 bg-page-bg border-b border-border-main flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-semibold text-xs text-text-secondary flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5 text-signal-live-text" />
                  <span>历史班次营收与现金钱箱对账单 (Shift Logs)</span>
                </h4>
                {selectedShiftDate && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-signal-amber-bg text-signal-amber-strong border border-signal-amber-border text-[10.5px]">
                    <span>正在查看：{selectedShiftDate}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedShiftDate(null)}
                      className="text-signal-amber-strong hover:text-signal-amber-strong cursor-pointer font-bold ml-0.5"
                    >
                      ×
                    </button>
                  </span>
                )}
              </div>
              <span className="text-[10px] text-text-muted">T+0 实时结交 · 差异自动入账</span>
            </div>

            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-[#efefed]">
              {displayedShifts.map((s) => (
                <div key={s.id} className="p-3 space-y-2 hover:bg-page-bg">
                  <div className="flex items-center justify-between gap-2">
                    <span className="tabular-nums font-semibold text-xs text-text-secondary">{s.shiftNo}</span>
                    <span className="tabular-nums font-semibold text-sm text-signal-live-text">¥{s.grossSales.toFixed(2)}</span>
                  </div>
                  <div className="text-[11px] text-text-muted flex items-center justify-between">
                    <span>{s.startTime} - {s.endTime} ({s.orderCount}单)</span>
                    <span className="text-text-secondary font-medium">{s.closedBy} → 接班: {s.successor}</span>
                  </div>
                  <div className="bg-page-bg rounded-[2px] p-2 text-[10.5px] space-y-1 tabular-nums">
                    <div className="flex justify-between text-text-body">
                      <span>微: ¥{s.wechatSales.toFixed(1)} / 支: ¥{s.alipaySales.toFixed(1)}</span>
                      <span>现: ¥{s.cashSales.toFixed(1)}</span>
                    </div>
                    <div className="flex justify-between border-t border-border-main pt-1">
                      <span className="text-text-secondary">实点现金: ¥{s.actualCash.toFixed(1)}</span>
                      <span className={`font-semibold ${s.cashDiff === 0 ? 'text-signal-live-text' : 'text-signal-critical'}`}>
                        {s.cashDiff === 0 ? '平账 0.0' : `差异 ¥${s.cashDiff.toFixed(1)}`}
                      </span>
                    </div>
                  </div>
                  <div className="text-[10.5px] text-text-body flex items-center justify-between gap-2">
                    <span className="truncate">{s.diffReasonText} {s.note ? `(${s.note})` : ''}</span>
                    <button
                      type="button"
                      onClick={() => openShiftReceiptModal(s)}
                      className="px-2 py-1 bg-page-bg hover:bg-[#e8e8e6] text-text-secondary rounded-[2px] font-medium text-[10.5px] flex items-center gap-1 cursor-pointer shrink-0 active:scale-95"
                    >
                      <Printer className="w-3 h-3" />
                      <span>补打小票</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border-main bg-page-bg text-text-muted text-[10.5px]">
                    <th className="p-2.5 font-semibold">班次/时间</th>
                    <th className="p-2.5 font-semibold">交接人员</th>
                    <th className="p-2.5 font-semibold">班次总营收</th>
                    <th className="p-2.5 font-semibold">微信 / 支付宝 / 现金</th>
                    <th className="p-2.5 font-semibold">实点现金 vs 差异</th>
                    <th className="p-2.5 font-semibold">钱箱差异说明</th>
                    <th className="p-2.5 font-semibold">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efefed]">
                  {displayedShifts.map((s) => (
                  <tr key={s.id} className="hover:bg-page-bg transition-colors">
                    <td className="p-2.5">
                      <span className="tabular-nums font-semibold text-xs text-text-secondary block">{s.shiftNo}</span>
                      <span className="text-[10px] text-text-muted">
                        {s.startTime} - {s.endTime} ({s.orderCount}单)
                      </span>
                    </td>

                    <td className="p-2.5 text-xs">
                      <span className="text-text-secondary font-medium">{s.closedBy}</span>
                      <span className="text-text-muted block text-[10px]">
                        接班: {s.successor}
                      </span>
                    </td>

                    <td className="p-2.5">
                      <span className="tabular-nums font-semibold text-sm text-signal-live-text">
                        ¥{s.grossSales.toFixed(2)}
                      </span>
                    </td>

                    <td className="p-2.5 tabular-nums text-[11px] text-text-body">
                      <div>微: ¥{s.wechatSales.toFixed(1)}</div>
                      <div>支: ¥{s.alipaySales.toFixed(1)} / 现: ¥{s.cashSales.toFixed(1)}</div>
                    </td>

                    <td className="p-2.5">
                      <span className="tabular-nums font-semibold text-xs text-text-secondary block">
                        ¥{s.actualCash.toFixed(1)}
                      </span>
                      <span
                        className={`tabular-nums text-[10px] font-semibold ${
                          s.cashDiff === 0
                            ? 'text-signal-live-text'
                            : 'text-signal-critical'
                        }`}
                      >
                        {s.cashDiff === 0 ? '平账 0.0' : `差异 ¥${s.cashDiff.toFixed(1)}`}
                      </span>
                    </td>

                    <td className="p-2.5 text-xs text-text-body max-w-xs">
                      <span className="block text-[10.5px]">{s.diffReasonText}</span>
                      {s.note && <span className="text-[10px] text-text-muted italic">{s.note}</span>}
                    </td>

                    <td className="p-2.5">
                      <button
                        type="button"
                        onClick={() => openShiftReceiptModal(s)}
                        className="px-2 py-1 bg-page-bg hover:bg-[#e8e8e6] text-text-secondary rounded-[2px] font-medium text-[11px] flex items-center gap-1 cursor-pointer active:scale-95"
                      >
                        <Printer className="w-3 h-3" />
                        <span>补打</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    )}

      {/* 6. Refund List View */}
      {subTab === 'refund' && (
        <div className="bg-card-bg rounded-console border border-border-main overflow-hidden">
          <div className="p-3 bg-page-bg border-b border-border-main flex items-center justify-between">
            <h4 className="font-semibold text-xs text-text-secondary flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-signal-critical" />
              <span>退款退菜审批与授权明细 (Refund &amp; Return Logs)</span>
            </h4>
            <span className="text-[10px] text-text-muted">已制作退菜自动记入损耗</span>
          </div>

          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-[#efefed]">
            {refunds.map((r) => (
              <div key={r.id} className="p-3 space-y-2 hover:bg-page-bg">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="tabular-nums font-semibold text-xs text-text-secondary">{r.refundNo}</span>
                    <span className="text-[10px] text-text-muted">{r.date}</span>
                  </div>
                  <span className="tabular-nums font-semibold text-sm text-signal-critical">¥{r.amount.toFixed(2)}</span>
                </div>
                <div className="text-[11px] text-text-body flex items-center justify-between">
                  <span>订单: <span className="tabular-nums font-semibold text-text-secondary">{r.orderNo}</span></span>
                  <span className="text-[10px] bg-page-bg px-1.5 py-0.5 rounded-[2px]">{r.method}</span>
                </div>
                <div className="bg-page-bg rounded-[2px] p-2 text-[10.5px] space-y-1">
                  <div className="font-semibold text-text-secondary">
                    原因: {r.reasonCategory === 'taste_dislike' ? '口味不适' : r.reasonCategory === 'customer_cancel' ? '顾客取消' : '其他原因'}
                  </div>
                  <div className="text-text-muted">{r.reasonNote}</div>
                </div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="flex items-center gap-1 text-text-secondary font-medium">
                    <ShieldCheck className="w-3 h-3 text-signal-live-text" />
                    <span>主管: {r.authorizedBy}</span>
                  </span>
                  {r.cookedIsLoss ? (
                    <span className="text-[10px] bg-signal-critical-surface text-signal-critical border border-signal-critical-border px-1.5 py-0.5 rounded-[2px] font-semibold">
                      已记厨房报损
                    </span>
                  ) : (
                    <span className="text-[10px] bg-signal-live-surface text-signal-live-text border border-signal-live-border px-1.5 py-0.5 rounded-[2px] font-semibold">
                      未制作免报损
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border-main bg-page-bg text-text-muted text-[10.5px]">
                  <th className="p-2.5 font-semibold">退款单号/时间</th>
                  <th className="p-2.5 font-semibold">工单号</th>
                  <th className="p-2.5 font-semibold">退款金额 &amp; 方式</th>
                  <th className="p-2.5 font-semibold">退款原因</th>
                  <th className="p-2.5 font-semibold">主管授权人</th>
                  <th className="p-2.5 font-semibold">损耗状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efefed]">
                {refunds.map((r) => (
                  <tr key={r.id} className="hover:bg-page-bg transition-colors">
                    <td className="p-2.5">
                      <span className="tabular-nums font-semibold text-xs text-text-secondary block">{r.refundNo}</span>
                      <span className="text-[10px] text-text-muted">{r.date}</span>
                    </td>

                    <td className="p-2.5 tabular-nums text-xs font-semibold text-text-secondary">
                      {r.orderNo}
                    </td>

                    <td className="p-2.5">
                      <span className="tabular-nums font-semibold text-sm text-signal-critical block">
                        ¥{r.amount.toFixed(2)}
                      </span>
                      <span className="text-[10px] text-text-muted">{r.method}</span>
                    </td>

                    <td className="p-2.5 text-xs text-text-body max-w-xs">
                      <span className="font-semibold text-text-secondary block">
                        {r.reasonCategory === 'taste_dislike'
                          ? '口味不适'
                          : r.reasonCategory === 'customer_cancel'
                          ? '顾客取消'
                          : '其他原因'}
                      </span>
                      <span className="text-[10.5px] text-text-muted">{r.reasonNote}</span>
                    </td>

                    <td className="p-2.5 text-xs text-text-secondary">
                      <span className="flex items-center gap-1 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5 text-signal-live-text" />
                        <span>{r.authorizedBy}</span>
                      </span>
                    </td>

                    <td className="p-2.5">
                      {r.cookedIsLoss ? (
                        <span className="text-[10px] bg-signal-critical-surface text-signal-critical border border-signal-critical-border px-1.5 py-0.5 rounded-[2px] font-semibold">
                          已记入厨房报损
                        </span>
                      ) : (
                        <span className="text-[10px] bg-signal-live-surface text-signal-live-text border border-signal-live-border px-1.5 py-0.5 rounded-[2px] font-semibold">
                          未制作免报损
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. Reservation List View */}
      {subTab === 'reservation' && (
        <div className="bg-card-bg rounded-console border border-border-main overflow-hidden">
          <div className="p-3 bg-page-bg border-b border-border-main flex items-center justify-between">
            <h4 className="font-semibold text-xs text-text-secondary flex items-center gap-1.5">
              <CalendarCheck className="w-3.5 h-3.5 text-[#1c5598]" />
              <span>桌台预约与定金预收管线 (Reservation Pipeline)</span>
            </h4>
            <span className="text-[10px] text-text-muted">支持提前锁定与到店提醒</span>
          </div>

          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-[#efefed]">
            {reservations.map((res) => (
              <div key={res.id} className="p-3 space-y-2 hover:bg-page-bg">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-text-secondary">{res.guestName}</span>
                    <span className="text-[10.5px] text-text-muted">({res.guestCount} 位)</span>
                  </div>
                  <span className="tabular-nums font-semibold text-xs bg-dark-container text-white px-2 py-0.5 rounded-[2px]">
                    桌台 {res.tableCode}
                  </span>
                </div>
                <div className="text-[11px] text-text-body flex items-center justify-between">
                  <span>电话: <span className="tabular-nums">{res.phone}</span></span>
                  <span className="text-signal-live-text tabular-nums font-semibold">已付定金 ¥{res.depositAmount.toFixed(1)}</span>
                </div>
                <div className="bg-page-bg rounded-[2px] p-2 text-[10.5px] flex items-center justify-between">
                  <div>
                    <span className="tabular-nums font-semibold text-text-secondary">{res.reservationTime}</span>
                    {res.status === 'confirmed' && (
                      <span className="ml-2 text-[10px] tabular-nums text-signal-amber-strong font-semibold">
                        距到店 {res.countdownMin}m
                      </span>
                    )}
                  </div>
                  {res.note && <span className="text-text-muted truncate max-w-[150px]">{res.note}</span>}
                </div>
                <div className="flex justify-end pt-0.5">
                  {res.status === 'confirmed' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setReservations((prev) =>
                          prev.map((item) =>
                            item.id === res.id ? { ...item, status: 'arrived' } : item
                          )
                        );
                        showToast(`顾客 ${res.guestName} 已到店！桌台 ${res.tableCode} 已自动转为就餐中。`);
                      }}
                      className="px-3 py-1 bg-signal-live hover:bg-signal-live-strong text-white rounded-[2px] font-semibold text-xs cursor-pointer"
                    >
                      确认到店开台
                    </button>
                  ) : (
                    <span className="text-[10px] bg-signal-live-surface text-signal-live-text px-2 py-0.5 rounded-[2px] font-semibold">
                      已入座消费
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border-main bg-page-bg text-text-muted text-[10.5px]">
                  <th className="p-2.5 font-semibold">顾客姓名/人数</th>
                  <th className="p-2.5 font-semibold">联系电话</th>
                  <th className="p-2.5 font-semibold">锁定桌台</th>
                  <th className="p-2.5 font-semibold">预约时间 &amp; 倒计时</th>
                  <th className="p-2.5 font-semibold">定金状态</th>
                  <th className="p-2.5 font-semibold">备注需求</th>
                  <th className="p-2.5 font-semibold">状态/操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efefed]">
                {reservations.map((res) => (
                  <tr key={res.id} className="hover:bg-page-bg transition-colors">
                    <td className="p-2.5">
                      <span className="font-semibold text-xs text-text-secondary block">{res.guestName}</span>
                      <span className="text-[10px] text-text-muted">{res.guestCount} 位贵宾</span>
                    </td>

                    <td className="p-2.5 tabular-nums text-xs text-text-body">
                      {res.phone}
                    </td>

                    <td className="p-2.5">
                      <span className="tabular-nums font-semibold text-xs bg-dark-container text-white px-2 py-0.5 rounded-[2px]">
                        桌台 {res.tableCode}
                      </span>
                    </td>

                    <td className="p-2.5">
                      <span className="tabular-nums font-semibold text-xs text-text-secondary block">
                        {res.reservationTime}
                      </span>
                      {res.status === 'confirmed' && (
                        <span className="text-[10px] tabular-nums text-signal-amber-strong font-semibold">
                          距到店 {res.countdownMin}m
                        </span>
                      )}
                    </td>

                    <td className="p-2.5">
                      <span className="tabular-nums font-semibold text-xs text-signal-live-text block">
                        ¥{res.depositAmount.toFixed(1)}
                      </span>
                      <span className="text-[10px] text-signal-live-text">已付定金</span>
                    </td>

                    <td className="p-2.5 text-xs text-text-body max-w-xs">
                      {res.note || '-'}
                    </td>

                    <td className="p-2.5">
                      {res.status === 'confirmed' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setReservations((prev) =>
                              prev.map((item) =>
                                item.id === res.id ? { ...item, status: 'arrived' } : item
                              )
                            );
                            showToast(`顾客 ${res.guestName} 已到店！桌台 ${res.tableCode} 已自动转为就餐中。`);
                          }}
                          className="px-2.5 py-1 bg-signal-live hover:bg-signal-live-strong text-white rounded-[2px] font-semibold text-[11px] cursor-pointer"
                        >
                          确认到店开台
                        </button>
                      ) : (
                        <span className="text-[10px] bg-signal-live-surface text-signal-live-text px-1.5 py-0.5 rounded-[2px] font-semibold">
                          已入座消费
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. Customer Online Refund Flow (顾客线上退款申请与审核闭环) */}
      {subTab === 'customer_refund' && (
        <div className="space-y-4 animate-in fade-in duration-fast">
          {/* Status summary banner */}
          <div className="bg-signal-amber-bg border border-signal-amber-border rounded-console p-3 flex items-center justify-between flex-wrap gap-2 text-text-secondary">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-signal-amber-strong shrink-0" />
              <div>
                <span className="font-semibold text-xs block text-[#5e3200]">
                  顾客在线退款 / 售后审核流（资金原路退回闭环）
                </span>
                <span className="text-[11px] text-signal-amber-strong">
                  食客在客户端发起退单申请后，将实时推送至此；<strong className="text-[#5e3200]">审核动作已统一收敛至「退款审核」页</strong>，此处仅作只读台账与跳转。
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium px-2 py-0.5 rounded-[2px] bg-card-bg text-signal-amber-strong border border-signal-amber-border">
                待审核: <strong className="tabular-nums font-semibold text-signal-critical-text">{pendingCustomerRefunds.length}</strong> 笔
              </span>
              <span className="text-xs font-medium px-2 py-0.5 rounded-[2px] bg-card-bg text-text-body border border-border-main">
                累计售后: <strong className="tabular-nums font-semibold">{allRefundOrders.length}</strong> 笔
              </span>
              {/* 【2026-11-19 归一批次四】退款审核唯一入口常显跳转（列表为空时也可达） */}
              <button
                type="button"
                onClick={() => { onOpenRefundCenter?.(); }}
                className="px-2.5 py-1 rounded-[2px] bg-dark-container hover:bg-dark-container-hover text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>前往退款审核</span>
              </button>
            </div>
          </div>

          {/* Pending Refunds Table */}
          <div className="bg-card-bg rounded-console border border-border-main overflow-hidden">
            <div className="p-3 bg-page-bg border-b border-border-main flex items-center justify-between">
              <h4 className="font-semibold text-xs text-text-secondary flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-signal-critical-text" />
                <span>待审核顾客退款申请 ({pendingCustomerRefunds.length})</span>
              </h4>
              <span className="text-[10px] text-text-muted">超时未处理将触发系统自动降级提醒</span>
            </div>

            {pendingCustomerRefunds.length === 0 ? (
              <div className="py-12 text-center text-[#8A9096]">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-[#4d7a45] opacity-60" />
                <p className="text-xs font-semibold text-text-body">当前暂无待审核的顾客退款申请</p>
                <p className="text-[11px] text-[#8A9096] mt-0.5">当顾客在客户端申请取消订单时将自动显示在此处</p>
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="md:hidden divide-y divide-[#efefed]">
                  {pendingCustomerRefunds.map((o) => (
                    <div key={o.id} className="p-3 space-y-2.5 hover:bg-page-bg">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="tabular-nums font-semibold text-xs text-text-secondary block">{o.orderNo}</span>
                          <span className="text-[10px] text-text-muted">{o.createdTime}</span>
                        </div>
                        <div className="text-right">
                          <span className="tabular-nums font-semibold text-sm text-signal-critical-text block">
                            ¥{o.totalAmount.toFixed(2)}
                          </span>
                          <span className={`font-label-micro px-1 py-0.2 rounded-[2px] font-medium inline-block ${
                            o.paymentMethod === 'alipay'
                              ? 'bg-deck-info-bg text-deck-info border border-[#c9d8ec]'
                              : 'bg-signal-live-surface text-signal-live-text border border-signal-live-border'
                          }`}>
                            {o.paymentMethod === 'alipay' ? '支付宝' : '微信支付'}
                          </span>
                        </div>
                      </div>

                      <div className="text-[11px] text-text-body flex items-center gap-1">
                        <User className="w-3 h-3 text-[#8A9096]" />
                        <span>{o.customerName || '先锋食客'}</span>
                        <span className="tabular-nums text-[10px] text-[#8A9096]">({o.userPhone || '到店客'})</span>
                      </div>

                      {/* Items */}
                      <div className="bg-page-bg rounded-[2px] p-2 text-[10.5px] space-y-0.5">
                        {o.items?.map((item, idx) => (
                          <div key={idx} className="text-text-body flex justify-between gap-1">
                            <span className="truncate">{item.name}</span>
                            <span className="tabular-nums text-text-muted shrink-0">x{item.quantity}</span>
                          </div>
                        ))}
                      </div>

                      {/* Reason */}
                      <div className="bg-signal-critical-surface/80 border border-signal-critical-border-soft rounded-[2px] p-2 text-[11px]">
                        <span className="text-[#66100d] font-medium block">
                          退款原因: {o.refundReason || '未说明退款原因'}
                        </span>
                        <span className="text-[10px] text-signal-critical-text block mt-0.5">
                          申请状态: {o.status === 'cancel_requested' ? '顾客主动申请取消' : '售后退单审核'}
                        </span>
                      </div>

                      {/* Actions —— 【2026-11-19 归一批次四】退款审核收敛到「退款审核」页，此处只读跳转 */}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => { onOpenRefundCenter?.(); }}
                          className="flex-1 py-1.5 bg-dark-container hover:bg-dark-container-hover text-white rounded-[2px] font-semibold text-xs cursor-pointer flex items-center justify-center gap-1"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>前往退款审核</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-border-main bg-page-bg text-text-muted text-[10.5px]">
                        <th className="p-2.5 font-semibold">订单流水 / 顾客</th>
                        <th className="p-2.5 font-semibold">下单时间</th>
                        <th className="p-2.5 font-semibold">退款金额 &amp; 支付原路</th>
                        <th className="p-2.5 font-semibold">购买菜品</th>
                        <th className="p-2.5 font-semibold">顾客退款申请理由</th>
                        <th className="p-2.5 font-semibold text-right">审核操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#efefed]">
                      {pendingCustomerRefunds.map((o) => (
                        <tr key={o.id} className="hover:bg-page-bg transition-colors">
                          <td className="p-2.5">
                            <span className="tabular-nums font-semibold text-xs text-text-secondary block">{o.orderNo}</span>
                            <span className="text-[10.5px] text-text-body flex items-center gap-1 mt-0.5">
                              <User className="w-3 h-3 text-[#8A9096]" />
                              <span>{o.customerName || '先锋食客'}</span>
                              <span className="tabular-nums text-[10px] text-[#8A9096]">({o.userPhone || '到店客'})</span>
                            </span>
                          </td>

                          <td className="p-2.5 text-text-body tabular-nums text-[11px]">
                            {o.createdTime}
                          </td>

                          <td className="p-2.5">
                            <span className="tabular-nums font-semibold text-sm text-signal-critical-text block">
                              ¥{o.totalAmount.toFixed(2)}
                            </span>
                            <span className={`text-[10px] px-1 py-0.2 rounded-[2px] font-medium inline-block mt-0.5 ${
                              o.paymentMethod === 'alipay'
                                ? 'bg-deck-info-bg text-deck-info border border-[#c9d8ec]'
                                : 'bg-signal-live-surface text-signal-live-text border border-signal-live-border'
                            }`}>
                              {o.paymentMethod === 'alipay' ? '支付宝' : '微信支付'}
                            </span>
                          </td>

                          <td className="p-2.5 max-w-[200px]">
                            <div className="space-y-0.5">
                              {o.items?.map((item, idx) => (
                                <div key={idx} className="text-[11px] text-text-body flex justify-between gap-1">
                                  <span className="truncate">{item.name}</span>
                                  <span className="tabular-nums text-text-muted shrink-0">x{item.quantity}</span>
                                </div>
                              ))}
                            </div>
                          </td>

                          <td className="p-2.5 max-w-[220px]">
                            <div className="bg-signal-critical-surface/80 border border-signal-critical-border-soft rounded-[2px] p-1.5 text-xs">
                              <span className="text-[#66100d] font-medium block text-[11px]">
                                {o.refundReason || '未说明退款原因'}
                              </span>
                              <span className="text-[10px] text-signal-critical-text block mt-0.5">
                                申请状态: {o.status === 'cancel_requested' ? '顾客主动申请取消' : '售后退单审核'}
                              </span>
                            </div>
                          </td>

                          <td className="p-2.5 text-right space-x-1.5 whitespace-nowrap">
                            {/* 【2026-11-19 归一批次四】退款审核收敛到「退款审核」页，此处只读跳转 */}
                            <button
                              type="button"
                              onClick={() => { onOpenRefundCenter?.(); }}
                              className="px-2.5 py-1.5 bg-dark-container hover:bg-dark-container-hover text-white rounded-[2px] font-semibold text-xs cursor-pointer inline-flex items-center gap-1"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>前往退款审核</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Historical Audited Refunds Table */}
          <div className="bg-card-bg rounded-console border border-border-main overflow-hidden">
            <div className="p-3 bg-page-bg border-b border-border-main flex items-center justify-between">
              <h4 className="font-semibold text-xs text-text-secondary flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1c5598]" />
                <span>已审核退款与售后处理流水 ({allRefundOrders.length})</span>
              </h4>
              <span className="text-[10px] text-text-muted">双向对账数据 · 已存档</span>
            </div>

            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-[#efefed]">
              {allRefundOrders.map((o) => (
                <div key={o.id} className="p-3 space-y-2 hover:bg-page-bg">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="tabular-nums font-semibold text-xs text-text-secondary block">{o.orderNo}</span>
                      <span className="text-[10px] text-text-muted">
                        {o.customerName || '顾客'} ({o.userPhone || '到店客'})
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="tabular-nums font-headline-sm text-text-secondary font-bold block">
                        ¥{o.totalAmount.toFixed(2)}
                      </span>
                      <span className="font-label-micro text-text-muted">
                        {o.paymentMethod === 'alipay' ? '支付宝' : '微信支付'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="text-text-muted">处理状态:</span>
                    {o.refundStatus === 'approved' ? (
                      <span className="px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-signal-live-surface text-signal-live-text border border-signal-live-border">
                        已原路全额退款
                      </span>
                    ) : o.refundStatus === 'rejected' ? (
                      <span className="px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-signal-critical-surface text-signal-critical border border-signal-critical-border">
                        已驳回退款
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded-[2px] text-[10px] font-semibold bg-signal-amber-bg text-[#b06000] border border-signal-amber-border">
                        待商家审核
                      </span>
                    )}
                  </div>

                  <div className="bg-page-bg rounded-[2px] p-2 text-[10.5px] space-y-1">
                    <p className="text-text-body">
                      <strong className="text-text-secondary font-medium">顾客申请:</strong> {o.refundReason || '未填写'}
                    </p>
                    {o.refundRejectReason && (
                      <p className="text-signal-critical border-t border-border-main pt-1">
                        <strong className="font-medium">驳回说明:</strong> {o.refundRejectReason}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border-main bg-page-bg text-text-muted text-[10.5px]">
                    <th className="p-2.5 font-semibold">订单号 / 顾客</th>
                    <th className="p-2.5 font-semibold">订单金额</th>
                    <th className="p-2.5 font-semibold">原支付方式</th>
                    <th className="p-2.5 font-semibold">审核处理状态</th>
                    <th className="p-2.5 font-semibold">退款理由 / 商家答复</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efefed]">
                  {allRefundOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-page-bg transition-colors">
                      <td className="p-2.5">
                        <span className="tabular-nums font-semibold text-xs text-text-secondary">{o.orderNo}</span>
                        <span className="text-[10.5px] text-text-muted block">
                          {o.customerName || '顾客'} ({o.userPhone || '到店客'})
                        </span>
                      </td>

                      <td className="p-2.5 tabular-nums font-semibold text-text-secondary">
                        ¥{o.totalAmount.toFixed(2)}
                      </td>

                      <td className="p-2.5">
                        <span className="text-[10.5px] text-text-body">
                          {o.paymentMethod === 'alipay' ? '支付宝' : '微信支付'}
                        </span>
                      </td>

                      <td className="p-2.5">
                        {o.refundStatus === 'approved' ? (
                          <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-semibold bg-signal-live-surface text-signal-live-text border border-signal-live-border">
                            已原路全额退款
                          </span>
                        ) : o.refundStatus === 'rejected' ? (
                          <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-semibold bg-signal-critical-surface text-signal-critical border border-signal-critical-border">
                            已驳回退款
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-[2px] text-[10px] font-semibold bg-signal-amber-bg text-[#b06000] border border-signal-amber-border">
                            待商家审核
                          </span>
                        )}
                      </td>

                      <td className="p-2.5 text-text-body text-[11px] max-w-sm">
                        <p className="truncate"><strong className="text-text-secondary font-medium">顾客申请:</strong> {o.refundReason || '未填写'}</p>
                        {o.refundRejectReason && (
                          <p className="text-signal-critical truncate mt-0.5">
                            <strong className="font-medium">驳回说明:</strong> {o.refundRejectReason}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Reject Refund Modal */}
      {rejectModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-fast">
          <div className="bg-card-bg rounded-console border border-border-main shadow-xl max-w-md w-full p-4 space-y-3">
            <div className="flex items-center justify-between border-b pb-2 border-border-main">
              <h4 className="font-headline-sm text-text-secondary font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-signal-critical" />
                <span>驳回顾客退款申请 · {rejectModalOrder.orderNo}</span>
              </h4>
              <button
                type="button"
                onClick={() => setRejectModalOrder(null)}
                className="text-text-muted hover:text-text-secondary p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-page-bg p-2.5 rounded-[2px] text-xs space-y-1 text-text-body border border-border-main">
              <p><strong className="text-text-secondary font-medium">顾客称呼:</strong> {rejectModalOrder.customerName || '先锋食客'} ({rejectModalOrder.userPhone || '无电话'})</p>
              <p><strong className="text-text-secondary font-medium">申请退款金额:</strong> ¥{rejectModalOrder.totalAmount.toFixed(2)}</p>
              <p><strong className="text-text-secondary font-medium">顾客退款理由:</strong> {rejectModalOrder.refundReason || '未填写'}</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-text-secondary block">
                选择或输入驳回原因 (将实时反馈至顾客端):
              </label>
              
              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                {[
                  '餐品已新鲜现制出炉，骑手正专送中，无法取消退单',
                  '餐品已送达指定桌位/取餐点，请核对就餐',
                  '已与顾客电话协商，正常制作配送',
                  '非菜品质量问题，特惠套餐不予退单'
                ].map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setRejectReasonInput(preset)}
                    className="text-[10px] bg-page-bg hover:bg-[#e8e8e6] text-text-secondary px-2 py-0.8 rounded-[2px] border border-border-main cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <textarea
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                rows={3}
                className="w-full bg-card-bg border border-border-main rounded-[2px] p-2 text-xs text-text-secondary focus:outline-none focus:border-text-prominent"
                placeholder="请输入详细的驳回原因..."
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-main">
              <button
                type="button"
                onClick={() => setRejectModalOrder(null)}
                className="px-3 py-1.5 bg-page-bg hover:bg-[#e8e8e6] text-text-secondary rounded-[2px] font-medium text-xs cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  onAuditRefund?.(rejectModalOrder.id, false, rejectReasonInput);
                  showToast(`已驳回订单 ${rejectModalOrder.orderNo} 的退款申请`);
                  setRejectModalOrder(null);
                }}
                className="px-4 py-1.5 bg-card-bg hover:bg-signal-critical-surface text-signal-critical-text border border-signal-critical-border-soft rounded-[2px] font-semibold text-xs cursor-pointer inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>确认驳回退款</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 拟真热敏凭证小票交互预览弹窗 (工业触觉锯齿纸纹 & 声触回响) */}
      {receiptModalData && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-card-bg p-5 rounded-console shadow-console-2 max-w-sm w-full relative max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                audioHaptics.playMicroClick();
                setReceiptModalData(null);
              }}
              className="absolute top-3 right-3 p-1.5 text-text-muted hover:text-[#1a1a17] hover:bg-page-bg cursor-pointer rounded-full transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="mb-3 text-center">
              <h4 className="font-bold text-xs text-text-secondary tracking-wide">拟真热敏凭证小票预览</h4>
              <p className="text-[10.5px] text-text-muted">工业微凹热敏纸纹理 · 物理锯齿撕纸与声触触觉反馈</p>
            </div>
            <ThermalReceiptTicket
              {...receiptModalData}
              onTear={() => {
                showToast('已完成小票单据模拟撕取');
              }}
              onPrint={() => {
                showToast('正在向热敏小票机发送 ESC/POS 打印指令...');
                setTimeout(() => window.print(), 200);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
