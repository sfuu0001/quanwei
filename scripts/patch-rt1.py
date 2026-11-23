# -*- coding: utf-8 -*-
import io

# ================= 1) realtimeSync.ts：回执自证 + rev 持久化 =================
p1 = 'src/utils/realtimeSync.ts'
s = io.open(p1, encoding='utf-8', newline='').read()

def rep(old, new, where=p1, txt=None):
    global s
    for v in ('\r\n', '\n'):
        o = old.replace('\n', v)
        n = new.replace('\n', v)
        if o in s:
            s = s.replace(o, n, 1)
            return True
    return False

# 1a. 发布回执自证：publish 后 2.5s 内若没收到 WS 回显（网关会回发给自己），
#     判定「这次广播没出本机」→ 诊断计数，供对账与 UI 徽标使用
ok1 = rep("""const lastSignedAt = new Map<RealtimeDomain, string>();""",
"""const lastSignedAt = new Map<RealtimeDomain, string>();

/** 回执自证（2026-11-23）：publish → 期待网关回发同 rev；超时未回 = 广播未出本机 */
const RT_REV_KEY = 'obsidian_rt_rev_v1';
const pendingEcho: Map<number, { domain: RealtimeDomain; at: number }> = new Map();
const diag = {
  wsReadyAt: 0,
  lastPublishAt: 0,
  lastPublishDomain: '' as RealtimeDomain | '',
  lastEchoAt: 0,
  missedEchoCount: 0,
  remoteDispatchCount: 0
};

export function getRealtimeDiag(): {
  wsReady: boolean;
  lastPublishAt: number;
  lastPublishDomain: string;
  lastEchoAt: number;
  missedEchoCount: number;
  remoteDispatchCount: number;
} {
  return { wsReady, lastPublishAt: diag.lastPublishAt, lastPublishDomain: diag.lastPublishDomain, lastEchoAt: diag.lastEchoAt, missedEchoCount: diag.missedEchoCount, remoteDispatchCount: diag.remoteDispatchCount };
}

/** 各域最近一次收到的远端 rev（持久化）：重连/回页时比对，落后即触发云端对账 */
export function getLastRev(domain: RealtimeDomain): number {
  try {
    const m = JSON.parse(localStorage.getItem(RT_REV_KEY) || '{}');
    return Number(m[domain]) || 0;
  } catch { return 0; }
}

export function setLastRev(domain: RealtimeDomain, rev: number): void {
  try {
    const m = JSON.parse(localStorage.getItem(RT_REV_KEY) || '{}');
    if ((Number(m[domain]) || 0) < rev) {
      m[domain] = rev;
      localStorage.setItem(RT_REV_KEY, JSON.stringify(m));
    }
  } catch { /* ignore */ }
}""")

# 1b. onmessage：记录回显 + rev 持久化
ok2 = rep("""      scheduleDispatch({ domain, rev: Number(m.rev) || 0, at: Number(m.at) || Date.now(), source: 'remote', payload: m.payload });""",
"""      const rrev = Number(m.rev) || 0;
      if (pendingEcho.has(rrev)) pendingEcho.delete(rrev);
      if (rrev > 0) setLastRev(domain, rrev);
      diag.lastEchoAt = Date.now();
      diag.remoteDispatchCount += 1;
      scheduleDispatch({ domain, rev: rrev, at: Number(m.at) || Date.now(), source: 'remote', payload: m.payload });""")

# 1c. publish：登记 pendingEcho + diag；超时检测
ok3 = rep("""  const e: RealtimeEvent = { domain, rev: ++rev, at: Date.now(), source: 'local', payload };
  // ① 同页派发（16ms 合并窗口：一次批量写只重算一次，仍在单帧内）
  scheduleDispatch(e);""",
"""  const e: RealtimeEvent = { domain, rev: ++rev, at: Date.now(), source: 'local', payload };
  // 回执自证登记：2.5s 内没收到网关回发同 rev 视为「未出本机」（WS 断/网关丢包）
  pendingEcho.set(e.rev, { domain, at: e.at });
  diag.lastPublishAt = e.at;
  diag.lastPublishDomain = domain;
  setTimeout(() => {
    if (pendingEcho.has(e.rev)) {
      pendingEcho.delete(e.rev);
      diag.missedEchoCount += 1;
      try { console.warn(`[realtime] 广播未出本机(${domain} rev=${e.rev})，将触发云端对账`); } catch { /* ignore */ }
    }
  }, 2500);
  // ① 同页派发（16ms 合并窗口：一次批量写只重算一次，仍在单帧内）
  scheduleDispatch(e);""")

# 1d. ws.onopen 记时间
ok4 = rep("""  ws.onopen = () => {
    wsReady = true;""",
"""  ws.onopen = () => {
    wsReady = true;
    diag.wsReadyAt = Date.now();""")

print('realtimeSync:', ok1, ok2, ok3, ok4)
io.open(p1, 'w', encoding='utf-8', newline='').write(s)

# ================= 2) realtimeMerge.ts：GENERIC_RULES 补 dishes 域 =================
p2 = 'src/utils/realtimeMerge.ts'
m = io.open(p2, encoding='utf-8', newline='').read()

ok5 = rep("""const GENERIC_RULES: Record<string, Array<{ payload: string; storage: string }>> = {""",
"""const GENERIC_RULES: Record<string, Array<{ payload: string; storage: string }>> = {
  // 2026-11-23 补 dishes 域：第三方 useDomainReload(['dishes']) 依赖此规则落地，
  // 此前缺失导致「订阅 dishes 的组件收到广播后 storage 未写、reload 读到旧值」
  dishes: [
    { payload: 'dishes', storage: 'obsidian_truck_dishes' },
    { payload: 'availability', storage: 'obsidian_dish_availability_overrides' },
    { payload: 'channel', storage: 'obsidian_dish_channel_overrides' },
  ],""", where=p2)

print('realtimeMerge dishes 域:', ok5)
io.open(p2, 'w', encoding='utf-8', newline='').write(m)
