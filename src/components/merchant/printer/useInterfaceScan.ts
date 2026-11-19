/**
 * 接口适配矩阵 · 自动扫描状态机
 * 编号: OPT-PRT-2026-002 · 批次六（可视化界面）· 设计 §5 §9
 * ---------------------------------------------------------------------------
 * 打开即自动扫描，两阶段：
 *   ① 本地盘查  —— `getHostCapabilityReport()`（本机打印桥是否在线等宿主能力）
 *   ② 局域网候选 —— 对每个候选 IP 做 9100 握手（`probeSingleInterface('wan', …)`）
 *   ③ 设备建档  —— 对每台已链接设备 `buildInterfaceProfile(device)`
 *
 * 铁律（设计 §5 进度条规则）：
 *   · 显示 `已探测 X / 共 Y` 的**真实计数**，绝不动画假进度
 *   · 每格完成后才更新状态，不允许先乐观标绿再悄悄改判
 *   · 全部结束如实播报；一台没有就如实说一台没有
 *   · **必须可取消**
 *
 * 蓝牙 / USB / 串口的 `requestDevice()` / `requestPort()` 需要用户手势，
 * **不参与**本自动扫描，由界面单列为手动按钮（`GESTURE_KINDS`）。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  HostCapabilityReport,
  InterfaceKind,
  InterfaceSlot,
  InterfaceState,
  PrinterInterfaceProfile,
} from '../../../types/printerInterfaceProfile';
import { unknownSlot } from '../../../types/printerInterfaceProfile';
import {
  buildInterfaceProfile,
  getHostCapabilityReport,
  probeSingleInterface,
} from '../../../utils/printerInterfaceProfile';
import type { LinkedPrinterDevice } from '../../../types/linkedPrinter';

/** 单次探测的兜底超时：超时按「没探测出来」处理（unknown），绝不乐观标成功 */
export const PROBE_TIMEOUT_MS = 8_000;

/** 局域网探测的并发度（设计 §5：①② 全自动、可并行、可取消） */
const LAN_CONCURRENCY = 4;

export type ScanPhase =
  | 'idle'
  | 'host'
  | 'lan'
  | 'profile'
  | 'done'
  | 'cancelled'
  | 'error';

export const PHASE_LABEL: Record<ScanPhase, string> = {
  idle: '待命',
  host: '① 本地盘查',
  lan: '② 局域网候选握手',
  profile: '③ 设备建档',
  done: '已完成',
  cancelled: '已取消',
  error: '异常中断',
};

/** 一个局域网候选的真实探测结果 */
export interface LanFinding {
  ip: string;
  port: number;
  state: InterfaceState;
  probeMs?: number;
  reason?: string;
  at: number;
}

export interface ScanProgress {
  phase: ScanPhase;
  /** 已完成的探测任务数（真实计数） */
  done: number;
  /** 任务总数：1（宿主盘查）+ 候选数 + 设备数 */
  total: number;
}

export interface ScanSummary {
  /** 局域网里真实握手成功的候选台数 */
  candidateCount: number;
  /** 全部设备档案中当前处于 verified 的链路条数 */
  linkCount: number;
  /** 播报文案（如实，一台没有就说一台没有） */
  message: string;
}

export interface UseInterfaceScanOptions {
  devices: LinkedPrinterDevice[];
  /** 局域网候选 IP 列表（默认取工程既有清单 DEFAULT_LAN_PROBE_IPS） */
  lanCandidates: string[];
  /** 挂载即自动跑一轮（设计 §5 打开即自动扫描） */
  autoStart?: boolean;
  onToast?: (msg: string, type?: 'success' | 'warning' | 'error') => void;
}

export interface InterfaceScanApi {
  running: boolean;
  progress: ScanProgress;
  host: HostCapabilityReport | null;
  hostError: string | null;
  lanFindings: LanFinding[];
  profiles: Record<string, PrinterInterfaceProfile>;
  summary: ScanSummary | null;
  /** 正在探测的格子键 `deviceId:kind`，用于格子内旋转指示器 */
  busyKey: string | null;
  start: () => Promise<void>;
  cancel: () => void;
  /** 单格手动探测（用户手势亦可走这里） */
  probeCell: (
    device: LinkedPrinterDevice,
    kind: InterfaceKind,
    addr?: { ip?: string; port?: number }
  ) => Promise<InterfaceSlot | null>;
  setProfile: (deviceId: string, profile: PrinterInterfaceProfile) => void;
}

/** 超时竞速：返回 null 代表未在时限内拿到结论 */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    p,
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), ms);
    }),
  ]);
}

/** 把探测结果合并进档案；档案不存在时先建档再覆盖这一格 */
function mergeSlot(
  prev: Record<string, PrinterInterfaceProfile>,
  deviceId: string,
  kind: InterfaceKind,
  slot: InterfaceSlot
): Record<string, PrinterInterfaceProfile> {
  const base = prev[deviceId];
  if (!base) return prev;
  return {
    ...prev,
    [deviceId]: {
      ...base,
      interfaces: { ...base.interfaces, [kind]: slot },
    },
  };
}

/** 小并发池；每完成一个就 +1，取消后不再发起新任务 */
async function runPool<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
  cancelled: () => boolean
): Promise<void> {
  let cursor = 0;
  const lanes = Math.max(1, Math.min(limit, items.length || 1));
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      for (;;) {
        if (cancelled()) return;
        const i = cursor++;
        if (i >= items.length) return;
        await worker(items[i]);
      }
    })
  );
}

export function useInterfaceScan(options: UseInterfaceScanOptions): InterfaceScanApi {
  const { autoStart = true, onToast } = options;

  // 用 ref 持有最新入参，避免 start 因依赖变化而在挂载后自动重跑
  const devicesRef = useRef(options.devices);
  devicesRef.current = options.devices;
  const lanRef = useRef(options.lanCandidates);
  lanRef.current = options.lanCandidates;
  const toastRef = useRef(onToast);
  toastRef.current = onToast;

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ScanProgress>({ phase: 'idle', done: 0, total: 0 });
  const [host, setHost] = useState<HostCapabilityReport | null>(null);
  const [hostError, setHostError] = useState<string | null>(null);
  const [lanFindings, setLanFindings] = useState<LanFinding[]>([]);
  const [profiles, setProfiles] = useState<Record<string, PrinterInterfaceProfile>>({});
  const [summary, setSummary] = useState<ScanSummary | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // 档案镜像 ref：供 probeCell 读取最新档案，避免闭包过期
  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;

  // 取消机制：runId 代次 + 显式取消标记。
  // 在途请求无法真正 abort（契约未暴露 signal），但结果会因代次不符而被丢弃。
  const runIdRef = useRef(0);
  const cancelledRef = useRef(false);

  const cancel = useCallback(() => {
    if (!runIdRef.current) return;
    cancelledRef.current = true;
    runIdRef.current += 1; // 作废旧代次的全部在途结果
    setRunning(false);
    setProgress((p) => ({ ...p, phase: 'cancelled' }));
    toastRef.current?.('已取消本轮扫描，尚未发起的候选不再探测', 'warning');
  }, []);

  const start = useCallback(async () => {
    const runId = ++runIdRef.current;
    cancelledRef.current = false;

    const devices = devicesRef.current;
    const candidates = lanRef.current;
    const total = 1 + candidates.length + devices.length;
    let done = 0;

    const alive = () => runId === runIdRef.current && !cancelledRef.current;
    const tick = (phase: ScanPhase) => {
      if (!alive()) return;
      setProgress({ phase, done, total });
    };
    const bump = (phase: ScanPhase) => {
      done += 1;
      tick(phase);
    };

    setRunning(true);
    setSummary(null);
    setLanFindings([]);
    setProgress({ phase: 'host', done: 0, total });

    // ---------- ① 本地盘查：桥是否在线 / 宿主有哪些 Web API ----------
    try {
      const r = await withTimeout(getHostCapabilityReport(), PROBE_TIMEOUT_MS);
      if (alive()) {
        if (r) {
          setHost(r);
          setHostError(null);
        } else {
          // 超时不是成功，也不是失败 —— 如实记为「未获取」
          setHost(null);
          setHostError('宿主能力盘查超时，未获取到结果（未作任何推测）');
        }
      }
    } catch (e) {
      if (alive()) {
        setHost(null);
        setHostError(`宿主能力盘查失败：${(e as Error)?.message ?? '未知错误'}`);
      }
    }
    bump('host');

    // ---------- ② 局域网候选 9100 握手 ----------
    const findings: LanFinding[] = [];
    if (alive()) {
      setProgress((p) => ({ ...p, phase: 'lan' }));
      await runPool(
        candidates,
        LAN_CONCURRENCY,
        async (ip) => {
          const port = 9100;
          let slot: InterfaceSlot | null = null;
          try {
            slot = await withTimeout(probeSingleInterface('wan', { ip, port }), PROBE_TIMEOUT_MS);
          } catch (e) {
            slot = unknownSlot('probed', `探测异常：${(e as Error)?.message ?? '未知错误'}`);
          }
          if (!alive()) return;
          if (!slot) {
            slot = unknownSlot('probed', `探测超时（${PROBE_TIMEOUT_MS / 1000} 秒内无响应）`);
          }
          findings.push({
            ip,
            port,
            state: slot.state,
            probeMs: slot.evidence?.probeMs,
            reason: slot.evidence?.reason,
            at: slot.evidence?.at ?? Date.now(),
          });
          bump('lan');
        },
        () => !alive()
      );
    }
    if (alive()) setLanFindings([...findings]);

    // ---------- ③ 设备建档 ----------
    const next: Record<string, PrinterInterfaceProfile> = {};
    if (alive()) {
      setProgress((p) => ({ ...p, phase: 'profile' }));
      for (const d of devices) {
        if (!alive()) break;
        try {
          const profile = await withTimeout(buildInterfaceProfile(d), PROBE_TIMEOUT_MS);
          if (profile) next[d.id] = profile;
        } catch {
          /* 建档失败：该设备保持「未获取」，不伪造任何一格 */
        }
        bump('profile');
      }
    }
    if (alive()) {
      setProfiles((prev) => ({ ...prev, ...next }));

      const ok = findings.filter((f) => f.state === 'verified');
      const linkCount = Object.values(next).reduce(
        (n, p) =>
          n +
          Object.values(p.interfaces).filter((s) => s.state === 'verified').length,
        0
      );
      const msg =
        ok.length === 0 && linkCount === 0
          ? '本轮扫描结束：一台候选都没有发现，也没有任何可用链路 —— 这是真实结果，未作乐观假设'
          : `本轮扫描结束：已发现 ${ok.length} 台候选，${linkCount} 条链路可用`;
      setSummary({ candidateCount: ok.length, linkCount, message: msg });
      setProgress({ phase: 'done', done, total });
      setRunning(false);
      toastRef.current?.(msg, ok.length === 0 && linkCount === 0 ? 'warning' : 'success');
    }
    return;
  }, []);

  // ---------- 单格手动探测 ----------
  const probeCell = useCallback(
    async (
      device: LinkedPrinterDevice,
      kind: InterfaceKind,
      addr?: { ip?: string; port?: number }
    ): Promise<InterfaceSlot | null> => {
      const key = `${device.id}:${kind}`;
      setBusyKey(key);
      try {
        // 档案不存在时先建档，保证 modelKey / paperWidth 等契约字段齐全
        if (!profilesRef.current[device.id]) {
          try {
            const built = await withTimeout(buildInterfaceProfile(device), PROBE_TIMEOUT_MS);
            if (built) {
              setProfiles((prev) => (prev[device.id] ? prev : { ...prev, [device.id]: built }));
            }
          } catch {
            /* 建档失败：该格保持「未获取」，不伪造任何一格 */
          }
        }

        let slot: InterfaceSlot | null = null;
        try {
          slot = await withTimeout(probeSingleInterface(kind, addr ?? {}), PROBE_TIMEOUT_MS);
        } catch (e) {
          slot = unknownSlot('probed', `探测失败：${(e as Error)?.message ?? '未知错误'}`);
        }
        if (!slot) {
          slot = unknownSlot('probed', `探测超时（${PROBE_TIMEOUT_MS / 1000} 秒内无响应）`);
        }

        setProfiles((prev) => {
          const base = prev[device.id];
          if (base) return mergeSlot(prev, device.id, kind, slot!);
          return prev;
        });
        return slot;
      } finally {
        setBusyKey((k) => (k === key ? null : k));
      }
    },
    []
  );

  const setProfile = useCallback((deviceId: string, profile: PrinterInterfaceProfile) => {
    setProfiles((prev) => ({ ...prev, [deviceId]: profile }));
  }, []);

  // 挂载即自动扫描（设计 §5）；卸载时作废旧代次，避免在途结果写入已卸载组件
  useEffect(() => {
    if (autoStart) void start();
    return () => {
      cancelledRef.current = true;
      runIdRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    running,
    progress,
    host,
    hostError,
    lanFindings,
    profiles,
    summary,
    busyKey,
    start,
    cancel,
    probeCell,
    setProfile,
  };
}

export default useInterfaceScan;
