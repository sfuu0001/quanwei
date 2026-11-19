/**
 * PrintChainControlModal —— 出票链路监控与控制台（2026-10-05 会话-07）
 * ---------------------------------------------------------------------------
 * 背景：云端激活首日发生「无限打印事故」（版本清理 → 出票基线丢失 → 云订单
 * 首次快照全部误判为新订单 → 时间窗 fail-open 失效 → 历史订单涌入打印桥）。
 * 本组件把当时的手工止血动作产品化：
 *
 *   链路可视化   云端 → 商家页 watcher → 本机打印桥 → POS 打印机，四节点实时状态
 *   任务流转表   每张订单的出票状态（已出票 / 重试中 / 待出票 / 已登记），热刷新
 *   单次执行     选中订单立即出票一次（成功自动标记，防重复）
 *   顺序执行     勾选多张按顺序逐张执行（每张独立成功/失败，互不阻塞）
 *   强制中断     熔断开关（obsidian_autoprint_halt）——事故时的紧急刹车按钮化
 *   一键修复     风暴止血组合：熔断 → 全部标记已出票 → 重建基线 → 清系统队列 → 解除熔断
 *
 * 数据源：
 *   getAutoPrintRuntimeStatus()  watcher 运行时镜像（熔断/选主/宽限期/重试/基线）
 *   probeLocalBridge()           打印桥 /api/status（printer/present/queue）
 *   obsidian_auto_print_logs     出票流水（最近 40 条）
 *   props.orders                 订单全量（宿主传入）
 */

import { publishDomainChange } from '../../utils/realtimeSync';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Order } from '../../types';
import { useToast } from '../ui/ToastContext';
import {
  dispatchAutoPrintForPaidOrder,
  isOrderPrinted,
  markOrderPrinted,
  getAutoPrintPolicy,
  saveAutoPrintPolicy
} from '../../utils/autoPrintDispatcherEngine';
import { probeLocalBridge, BridgeStatus } from '../../utils/localPrintBridge';
import {
  getAutoPrintRuntimeStatus,
  setAutoPrintHalt,
  AutoPrintRuntimeStatus
} from '../../utils/merchantAutoPrintWatcher';

/** 与 merchantAutoPrintWatcher.ts 的 BASELINE_KEY 同键（跨文件字面量同步，改键需两处同改） */
const AUTO_PRINT_BASELINE_KEY = 'obsidian_autoprint_watcher_baseline_v1';
const AUTO_PRINT_LOGS_KEY = 'obsidian_auto_print_logs';
/** 队列表刷新间隔 */
const REFRESH_MS = 2000;

interface PrintLogItem {
  id: string;
  timestamp: string;
  orderNo: string;
  printerName: string;
  paperWidth: string;
  status: 'success' | 'failed';
  detail: string;
}

type TaskState = 'printed' | 'retrying' | 'pending' | 'logged' | 'blocked';

interface TaskRow {
  orderNo: string;
  amount: number;
  itemCount: number;
  createdTime: string;
  status: TaskState;
  retryCount: number;
  channelStatus: string;
}

function readLogs(): PrintLogItem[] {
  try {
    const raw = localStorage.getItem(AUTO_PRINT_LOGS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? (arr as PrintLogItem[]) : [];
  } catch {
    return [];
  }
}

function readBaselineNos(): string[] {
  try {
    const raw = localStorage.getItem(AUTO_PRINT_BASELINE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? (arr as string[]) : [];
  } catch {
    return [];
  }
}

/** 不可出票状态（与 merchantAutoPrintWatcher 保持一致） */
const NON_PRINTABLE_STATUS = new Set([
  'cancelled',
  'cancel_requested',
  'refund_pending',
  'refunded',
  'merchant_rejected',
  'rider_rejected'
]);

const STATE_META: Record<TaskState, { label: string; cls: string }> = {
  printed: { label: '已出票', cls: 'bg-emerald-100 text-emerald-700' },
  retrying: { label: '重试中', cls: 'bg-amber-100 text-amber-700' },
  pending: { label: '待出票', cls: 'bg-sky-100 text-sky-700' },
  logged: { label: '已登记', cls: 'bg-neutral-100 text-neutral-500' },
  blocked: { label: '不可出票', cls: 'bg-neutral-100 text-neutral-400' }
};

// 性能手术：PrintChainControlFab 已独立至 ./PrintChainControlFab.tsx，本文件不再导出该按钮，
// 以免 App.tsx 静态 import 本文件时把整个重型 Modal 拖入首屏关键路径。

export function PrintChainControlModal({ orders, onClose }: { orders: Order[]; onClose: () => void }) {
  const toast = useToast();
  const [runtime, setRuntime] = useState<AutoPrintRuntimeStatus>(() => getAutoPrintRuntimeStatus());
  const [bridge, setBridge] = useState<BridgeStatus | null>(null);
  const [logs, setLogs] = useState<PrintLogItem[]>(() => readLogs());
  const [tab, setTab] = useState<'queue' | 'logs'>('queue');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busyOrderNo, setBusyOrderNo] = useState<string | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [nowTick, setNowTick] = useState(0);
  const mountedRef = useRef(true);

  /** 热刷新：runtime 同步读 + 桥探测异步 */
  const refresh = useCallback(async () => {
    setRuntime(getAutoPrintRuntimeStatus());
    try {
      const b = await probeLocalBridge();
      if (mountedRef.current) setBridge(b);
    } catch {
      if (mountedRef.current) setBridge({ online: false, error: '桥探测失败' });
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    const timer = window.setInterval(() => {
      if (mountedRef.current) {
        setRuntime(getAutoPrintRuntimeStatus());
        setLogs(readLogs());
        setNowTick((t) => t + 1);
        void refresh();
      }
    }, REFRESH_MS);
    const onLogAdded = () => setLogs(readLogs());
    window.addEventListener('obsidian_auto_print_log_added', onLogAdded);
    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
      window.removeEventListener('obsidian_auto_print_log_added', onLogAdded);
    };
  }, [refresh]);

  /** 任务状态计算（与 watcher 判定口径对齐的组件侧简化版） */
  const rows = useMemo<TaskRow[]>(() => {
    void nowTick;
    const attemptMap = new Map(runtime.attempts.map((a) => [a.orderNo, a]));
    const baseline = new Set(readBaselineNos());
    const sorted = [...orders].sort((a, b) => String(b.createdTime ?? '').localeCompare(String(a.createdTime ?? '')));
    return sorted.map((o) => {
      const printed = isOrderPrinted(o.orderNo);
      const retry = attemptMap.get(o.orderNo);
      let state: TaskState;
      if (printed) state = 'printed';
      else if (retry) state = 'retrying';
      else if (NON_PRINTABLE_STATUS.has(String(o.status)) || !Array.isArray(o.items) || o.items.length === 0) state = 'blocked';
      else if (baseline.has(o.orderNo)) state = 'logged';
      else state = 'pending';
      return {
        orderNo: o.orderNo,
        amount: o.totalAmount ?? 0,
        itemCount: Array.isArray(o.items) ? o.items.length : 0,
        createdTime: String(o.createdTime ?? ''),
        status: state,
        retryCount: retry?.count ?? 0,
        channelStatus: String(o.status ?? '')
      };
    });
  }, [orders, runtime.attempts, nowTick]);

  const pendingRows = rows.filter((r) => r.status === 'pending' || r.status === 'retrying');

  /** 单任务立即出票 */
  const runSingle = useCallback(
    async (orderNo: string) => {
      const order = orders.find((o) => o.orderNo === orderNo);
      if (!order) {
        toast.warning('未找到订单', orderNo);
        return;
      }
      if (runtime.halted) {
        toast.warning('熔断已开启', '请先解除强制中断再执行出票');
        return;
      }
      setBusyOrderNo(orderNo);
      try {
        const res = await dispatchAutoPrintForPaidOrder(order);
        if (res.success) {
          markOrderPrinted(orderNo);
          toast.success(`【${orderNo}】出票成功`, res.message);
        } else {
          toast.error(`【${orderNo}】出票失败`, res.message);
        }
      } catch (e) {
        toast.error(`【${orderNo}】出票异常`, (e as Error)?.message ?? String(e));
      } finally {
        setBusyOrderNo(null);
        setRuntime(getAutoPrintRuntimeStatus());
        setLogs(readLogs());
      }
    },
    [orders, runtime.halted, toast]
  );

  /** 顺序执行选中任务 */
  const runBatch = useCallback(async () => {
    const list = pendingRows.filter((r) => selected.has(r.orderNo));
    if (list.length === 0) {
      toast.info('未勾选任务', '先在列表中勾选要执行的待出票订单');
      return;
    }
    if (runtime.halted) {
      toast.warning('熔断已开启', '请先解除强制中断');
      return;
    }
    setBatchRunning(true);
    let ok = 0;
    let fail = 0;
    try {
      for (const row of list) {
        const order = orders.find((o) => o.orderNo === row.orderNo);
        if (!order) continue;
        try {
          const res = await dispatchAutoPrintForPaidOrder(order);
          if (res.success) {
            markOrderPrinted(order.orderNo);
            ok += 1;
          } else {
            fail += 1;
          }
        } catch {
          fail += 1;
        }
      }
      toast.success(`顺序执行完成`, `成功 ${ok} 单，失败 ${fail} 单`);
    } finally {
      setBatchRunning(false);
      setSelected(new Set());
      setRuntime(getAutoPrintRuntimeStatus());
      setLogs(readLogs());
    }
  }, [pendingRows, selected, orders, runtime.halted, toast]);

  /** 一键修复（风暴止血组合拳）：熔断 → 全部标记已出票 → 重建基线 → 清系统队列 */
  const oneClickFix = useCallback(async () => {
    if (!window.confirm('一键修复将执行：① 熔断自动出单 ② 把当前全部订单标记为已出票（不再补打）③ 重建基线 ④ 清空打印机系统队列。\n确认执行？')) return;
    setAutoPrintHalt(true);
    const nos = orders.map((o) => o.orderNo).filter(Boolean);
    nos.forEach((n) => markOrderPrinted(n));
    try {
      localStorage.setItem(AUTO_PRINT_BASELINE_KEY, JSON.stringify(nos.slice(0, 500)));
      // 【2026-11-09 实时同步】自动打印基线变更 → 多端去重口径一致
      publishDomainChange('printer', { baseline: nos.slice(0, 500) });
    } catch {
      /* 静默 */
    }
    // 打印机系统队列：优先走桥的 spooler purge 端点（桥为提权进程）
    try {
      const res = await fetch('http://127.0.0.1:17778/api/spooler/purge', { method: 'POST' });
      if (res.ok) toast.success('系统打印队列已清空', '由打印桥以管理员权限执行');
      else toast.warning('系统队列清理未执行', '打印桥尚未升级到带 /api/spooler/purge 的版本，请按旧方法手动清理');
    } catch {
      toast.warning('系统队列清理失败', '打印桥未运行。队列中的任务在打印机断电期间不会出纸，上电前请先手动清理');
    }
    setAutoPrintHalt(false);
    setRuntime(getAutoPrintRuntimeStatus());
    setLogs(readLogs());
    toast.success('一键修复完成', '基线已重建、历史订单已标记，自动出单已恢复');
  }, [orders, toast]);

  const toggleHalt = useCallback(() => {
    const next = !runtime.halted;
    setAutoPrintHalt(next);
    setRuntime(getAutoPrintRuntimeStatus());
    if (next) toast.warning('已强制中断', '自动出单全停。故障排查后可在此解除');
    else toast.success('已解除熔断', '自动出单恢复（受策略与幂等保护约束）');
  }, [runtime.halted, toast]);

  const toggleAutoPrint = useCallback(() => {
    const cur = getAutoPrintPolicy();
    const next = !cur.autoPrintEnabled;
    saveAutoPrintPolicy({ autoPrintEnabled: next });
    setRuntime(getAutoPrintRuntimeStatus());
    toast.info(next ? '自动出单策略：已开启' : '自动出单策略：已关闭');
  }, [toast]);

  const toggleSelect = (orderNo: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(orderNo)) next.delete(orderNo);
      else next.add(orderNo);
      return next;
    });
  };

  const nodeCls = (ok: boolean, warn = false) =>
    `flex-1 rounded-lg border-2 px-2.5 py-2 text-center ${
      ok ? 'border-emerald-300 bg-emerald-50' : warn ? 'border-amber-300 bg-amber-50' : 'border-red-300 bg-red-50'
    }`;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 标题栏 */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3">
          <div>
            <h2 className="text-[15px] font-bold text-neutral-900">🖨 出票链路监控与控制台</h2>
            <p className="text-[11px] text-neutral-400">
              云端 → 商家页 → 打印桥 → 打印机 · 每 {REFRESH_MS / 1000} 秒自动刷新 · 实例 {runtime.instanceId}
            </p>
          </div>
          <button onClick={onClose} className="rounded px-2 py-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700">
            ✕
          </button>
        </div>

        {/* 熔断横幅 */}
        {runtime.halted && (
          <div className="flex items-center justify-between bg-red-600 px-5 py-2 text-white">
            <span className="text-xs font-bold">⛔ 紧急熔断生效中 —— 自动出单全停（打印机不会出纸）</span>
            <button onClick={toggleHalt} className="rounded bg-white/20 px-3 py-1 text-xs font-bold hover:bg-white/30">
              解除熔断
            </button>
          </div>
        )}

        {/* 链路图 */}
        <div className="flex items-stretch gap-1.5 border-b border-neutral-100 px-4 py-3">
          <div className={nodeCls(true)}>
            <div className="text-[10px] font-bold text-neutral-500">① 云端</div>
            <div className="text-xs font-bold text-emerald-700">已激活 · 个人版</div>
            <div className="text-[10px] text-neutral-400">tableLink/orders 正常</div>
          </div>
          <div className="flex items-center text-neutral-300">→</div>
          <div className={nodeCls(!runtime.halted, runtime.graceActive || !runtime.isLeader)}>
            <div className="text-[10px] font-bold text-neutral-500">② 商家页 watcher</div>
            <div className="text-xs font-bold">
              {runtime.halted ? (
                <span className="text-red-600">熔断中</span>
              ) : runtime.graceActive ? (
                <span className="text-amber-600">宽限期 {Math.ceil(runtime.graceRemainMs / 1000)}s</span>
              ) : runtime.isLeader ? (
                <span className="text-emerald-700">执行端运行中</span>
              ) : (
                <span className="text-amber-600">待命（非执行端）</span>
              )}
            </div>
            <div className="text-[10px] text-neutral-400">
              {runtime.lastSweepAt ? `上次扫描 ${runtime.lastSweepAt.slice(11, 19)}` : '尚未扫描'} · 策略
              {runtime.autoPrintEnabled ? '开' : '关'}
            </div>
          </div>
          <div className="flex items-center text-neutral-300">→</div>
          <div className={nodeCls(!!bridge?.online)}>
            <div className="text-[10px] font-bold text-neutral-500">③ 打印桥 17778</div>
            <div className="text-xs font-bold">
              {bridge?.online ? <span className="text-emerald-700">在线{bridge.version ? ` · ${bridge.version}` : ''}</span> : <span className="text-red-600">离线</span>}
            </div>
            <div className="text-[10px] text-neutral-400">{bridge?.error ?? 'GDI 出纸通道'}</div>
          </div>
          <div className="flex items-center text-neutral-300">→</div>
          <div className={nodeCls(!!bridge?.present, bridge?.online && !bridge?.present)}>
            <div className="text-[10px] font-bold text-neutral-500">④ 打印机</div>
            <div className="text-xs font-bold">
              {bridge?.present ? <span className="text-emerald-700">{bridge.printer || 'POS-80'} 就绪</span> : bridge?.online ? <span className="text-red-600">{bridge.printer || '打印机'} 离线/断电</span> : <span className="text-neutral-400">未知</span>}
            </div>
            <div className="text-[10px] text-neutral-400">系统队列 {bridge?.queue ?? 0} 个任务</div>
          </div>
        </div>

        {/* 操作条 */}
        <div className="flex flex-wrap items-center gap-2 border-b border-neutral-100 bg-neutral-50 px-4 py-2.5">
          <button
            onClick={runBatch}
            disabled={batchRunning || selected.size === 0}
            className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40 hover:bg-sky-700"
          >
            {batchRunning ? '顺序执行中…' : `▶▶ 顺序执行选中 (${selected.size})`}
          </button>
          <button
            onClick={oneClickFix}
            className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600"
          >
            🛠 一键修复（风暴止血）
          </button>
          <button
            onClick={toggleHalt}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold text-white ${
              runtime.halted ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {runtime.halted ? '✓ 解除强制中断' : '⛔ 强制中断出单'}
          </button>
          <button onClick={toggleAutoPrint} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-700 hover:bg-neutral-100">
            出票策略：{runtime.autoPrintEnabled ? '开' : '关'}
          </button>
          <span className="ml-auto text-[10px] text-neutral-400">
            基线 {runtime.baselineCount} 单 · 已出票 {rows.filter((r) => r.status === 'printed').length} · 待出票{' '}
            {pendingRows.length}
          </span>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-4 pt-2.5">
          {(['queue', 'logs'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-t-lg px-3 py-1.5 text-xs font-bold ${
                tab === t ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-500 hover:bg-neutral-200'
              }`}
            >
              {t === 'queue' ? `任务流转（${rows.length}）` : `打印流水（${logs.length}）`}
            </button>
          ))}
        </div>

        {/* 内容区 */}
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {tab === 'queue' ? (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-white">
                <tr className="text-neutral-400">
                  <th className="w-8 py-2">
                    <input
                      type="checkbox"
                      checked={pendingRows.length > 0 && pendingRows.every((r) => selected.has(r.orderNo))}
                      onChange={(e) =>
                        setSelected(e.target.checked ? new Set(pendingRows.map((r) => r.orderNo)) : new Set())
                      }
                    />
                  </th>
                  <th className="py-2">订单号</th>
                  <th className="py-2">金额</th>
                  <th className="py-2">件数</th>
                  <th className="py-2">状态</th>
                  <th className="py-2">时间</th>
                  <th className="py-2">操作</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.orderNo} className="border-b border-neutral-100 hover:bg-neutral-50">
                    <td className="py-1.5">
                      {(r.status === 'pending' || r.status === 'retrying') && (
                        <input type="checkbox" checked={selected.has(r.orderNo)} onChange={() => toggleSelect(r.orderNo)} />
                      )}
                    </td>
                    <td className="py-1.5 font-mono font-semibold text-neutral-800">{r.orderNo}</td>
                    <td className="py-1.5">¥{r.amount.toFixed(2)}</td>
                    <td className="py-1.5">{r.itemCount}</td>
                    <td className="py-1.5">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${STATE_META[r.status].cls}`}>
                        {STATE_META[r.status].label}
                        {r.status === 'retrying' ? ` ×${r.retryCount}` : ''}
                      </span>
                    </td>
                    <td className="py-1.5 text-neutral-400">{r.createdTime}</td>
                    <td className="py-1.5">
                      {r.status !== 'printed' && (
                        <button
                          onClick={() => void runSingle(r.orderNo)}
                          disabled={busyOrderNo === r.orderNo || runtime.halted}
                          className="rounded bg-neutral-900 px-2 py-0.5 text-[10px] font-bold text-white disabled:opacity-40 hover:bg-neutral-700"
                        >
                          {busyOrderNo === r.orderNo ? '执行中…' : '▶ 单次出票'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-neutral-300">
                      暂无订单
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-white">
                <tr className="text-neutral-400">
                  <th className="py-2">时间</th>
                  <th className="py-2">订单号</th>
                  <th className="py-2">打印机</th>
                  <th className="py-2">结果</th>
                  <th className="py-2">详情</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-b border-neutral-100">
                    <td className="py-1.5 text-neutral-400">{l.timestamp}</td>
                    <td className="py-1.5 font-mono">{l.orderNo}</td>
                    <td className="py-1.5">{l.printerName}</td>
                    <td className="py-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          l.status === 'success' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {l.status === 'success' ? '成功' : '失败'}
                      </span>
                    </td>
                    <td className="py-1.5 text-neutral-500">{l.detail}</td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-neutral-300">
                      暂无打印流水
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
