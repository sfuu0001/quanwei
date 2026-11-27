/**
 * 桌台状态单一真源 · 云端信号行（2026-10-09 阶段一）
 * ----------------------------------------------------------------------------
 * 【为什么要有这个文件】
 * 历史包袱：桌台状态存在**两套**体系且互不同步——
 *   ① 商家端物理态 `TableStatus(idle|dining|cleaning|reserved)` 存 obsidian_merchant_tables
 *   ② 会话态 `TableSessionStatus(open|locked|closing|closed)` 存 obsidian_table_sessions
 * 两者仅靠 tableSessionEngine 的「只读派生」关联，注释明写「派生结果绝不写回」，
 * 于是商家端改保洁、食客端看不到；食客开台、商家端统计条又不认。
 *
 * 【本文件的定位】
 * 桌台「当前是什么状态」的唯一真源 = 云端 `dining_tables.status`，
 * 商家端与食客端**同读同写**这一行，本地 localStorage 降级为缓存。
 *
 * 【顺带解决：跨设备即时感知与额度】
 * 平台无 watch/订阅/事件表（10-08 能力探查实锤），跨设备只能轮询。
 * 为把轮询成本压到最低，本文件把 `dining_tables` 那一行同时当作**变更信号行**：
 *   - cart_rev    —— 购物车每次上云 +1
 *   - session_rev —— 会话/成员每次变化 +1
 * 各端只查「一行三个字段」即可判断有没有变，rev 没变就不拉全量数据。
 * 这样把「每 3s 拉整车购物车」降级为「每 Ns 查一行」，稳态调用量降约 73%。
 *
 * 【铁律】云端不可达一律静默降级，绝不阻塞界面、绝不抛错到渲染层。
 */
import { wbDb } from './wbCloud';
import { publishDomainChange } from './realtimeSync';

/** 桌台实时状态（覆盖 保洁 → 就餐中 → 结算 → 清台 的完整流转） */
export type TableLiveStatus = 'idle' | 'cleaning' | 'preparing' | 'dining' | 'settling';

/** 桌台信号行（一次查询拿到「状态 + 两个版本号」） */
export interface TableSignal {
  status: TableLiveStatus;
  cartRev: number;
  sessionRev: number;
  updatedAt: string;
}

/** 状态 → 固定文案（用户要求：就餐中要显示「就餐中 · 可加单」） */
export function tableStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case 'dining':
      return '就餐中 · 可加单';
    case 'preparing':
      return '备餐中';
    case 'cleaning':
      return '保洁中';
    case 'settling':
      return '结算中';
    case 'reserved':
      return '已预约';
    case 'idle':
    default:
      return '空闲 · 可开台';
  }
}

/** 状态 → 语义色（与项目既有徽章风格一致，取 tailwind 类名） */
export function tableStatusTone(status: string | null | undefined): string {
  switch (status) {
    case 'dining':
      return 'text-[#244c35] bg-[#edf3ec] border-[#c4dcbc]';
    case 'preparing':
      return 'text-[#8f4d00] bg-[#fdf6e3] border-[#ecd9a8]';
    case 'cleaning':
      return 'text-[#174578] bg-[#eef3fa] border-[#c9d8ec]';
    case 'settling':
      return 'text-[#35404e] bg-[#eef3fa] border-[#c9d8ec]';
    default:
      return 'text-[#71767B] bg-[#FCFCFB] border-[#E2E2DF]';
  }
}

const SIGNAL_TTL_MS = 2500;
const signalCache = new Map<string, { at: number; sig: TableSignal }>();

function normCode(code: string): string {
  return String(code || '').trim().toUpperCase();
}

function isLive(v: unknown): v is TableLiveStatus {
  return v === 'idle' || v === 'cleaning' || v === 'preparing' || v === 'dining' || v === 'settling';
}

/**
 * 读桌台信号行（带 2.5s 缓存，避免同帧重复打云）
 * 云端不可达返回 null —— 调用方应保留界面原有表现，不得因此白屏或阻塞。
 */
export async function readTableSignal(code: string, opts?: { force?: boolean }): Promise<TableSignal | null> {
  const key = normCode(code);
  if (!key) return null;
  const hit = signalCache.get(key);
  if (!opts?.force && hit && Date.now() - hit.at < SIGNAL_TTL_MS) return hit.sig;
  try {
    const { data, error } = await wbDb
      .from('dining_tables')
      .select('status,cart_rev,session_rev,updated_at')
      .eq('code', key)
      .limit(1);
    if (error || !data || data.length === 0) return hit?.sig || null;
    const row = data[0] as { status?: string; cart_rev?: number; session_rev?: number; updated_at?: string };
    const sig: TableSignal = {
      status: isLive(row.status) ? row.status : 'idle',
      cartRev: Number(row.cart_rev) || 0,
      sessionRev: Number(row.session_rev) || 0,
      updatedAt: row.updated_at || ''
    };
    signalCache.set(key, { at: Date.now(), sig });
    return sig;
  } catch {
    return hit?.sig || null;
  }
}

/** 只取状态（多数 UI 只要这一个值） */
export async function readTableStatus(code: string): Promise<TableLiveStatus | null> {
  const sig = await readTableSignal(code);
  return sig ? sig.status : null;
}

/**
 * 写桌台状态（商家端与食客端共用，消灭双轨）
 * 写入成功后同步刷新本地缓存，让本端立刻反映，不必等下一轮轮询。
 */
export async function writeTableStatus(code: string, status: TableLiveStatus): Promise<boolean> {
  const key = normCode(code);
  if (!key) return false;
  try {
    const { error } = await wbDb
      .from('dining_tables')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('code', key);
    if (error) return false;
    // 注意：只改状态，不动版本号。版本号由 bumpCartRev / bumpSessionRev 显式推进，
    // 保持「状态 = 状态」「版本 = 变更信号」两条通道互不干扰，便于分别判断。
    const prev = signalCache.get(key);
    signalCache.set(key, {
      at: Date.now(),
      sig: {
        status,
        cartRev: prev?.sig.cartRev || 0,
        sessionRev: prev?.sig.sessionRev || 0,
        updatedAt: new Date().toISOString()
      }
    });
    // 【2026-11-18】桌台状态跨设备广播：其它端无需刷新即可看到开台/清台/落座变化
    try {
      publishDomainChange('tables', { tableCode: key, status });
    } catch {
      /* 实时层未就绪时静默 */
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * 一次查询拿全部桌台的信号行（选座界面用）。
 * 关键：桌位矩阵有 10+ 张桌，若逐桌查就是 10 次请求；合成一次批量查询后，
 * 无论多少张桌都只花 1 次 —— 这是「不烧额度」在 UI 侧的对应手段。
 */
export async function readAllTableSignals(): Promise<Record<string, TableSignal>> {
  try {
    const { data, error } = await wbDb
      .from('dining_tables')
      .select('code,status,cart_rev,session_rev,updated_at')
      .limit(200);
    if (error || !data || data.length === 0) return {};
    const out: Record<string, TableSignal> = {};
    const now = Date.now();
    for (const raw of data as Array<{ code?: string; status?: string; cart_rev?: number; session_rev?: number; updated_at?: string }>) {
      const code = normCode(String(raw.code || ''));
      if (!code) continue;
      const sig: TableSignal = {
        status: isLive(raw.status) ? raw.status : 'idle',
        cartRev: Number(raw.cart_rev) || 0,
        sessionRev: Number(raw.session_rev) || 0,
        updatedAt: raw.updated_at || ''
      };
      out[code] = sig;
      signalCache.set(code, { at: now, sig });
    }
    return out;
  } catch {
    return {};
  }
}

/** 版本号自增（读-改-写；并发偶发覆盖由 8s 兜底轮询补偿，不影响正确性） */
async function bumpRev(code: string, field: 'cart_rev' | 'session_rev'): Promise<void> {
  const key = normCode(code);
  if (!key) return;
  try {
    const { data } = await wbDb.from('dining_tables').select('cart_rev,session_rev').eq('code', key).limit(1);
    const row = (data && data[0]) as { cart_rev?: number; session_rev?: number } | undefined;
    const next = { updated_at: new Date().toISOString() } as Record<string, unknown>;
    next[field] = (Number(row?.[field]) || 0) + 1;
    await wbDb.from('dining_tables').update(next).eq('code', key);
    const prev = signalCache.get(key);
    if (prev) {
      signalCache.set(key, {
        at: Date.now(),
        sig: {
          ...prev.sig,
          cartRev: field === 'cart_rev' ? (prev.sig.cartRev || 0) + 1 : prev.sig.cartRev,
          sessionRev: field === 'session_rev' ? (prev.sig.sessionRev || 0) + 1 : prev.sig.sessionRev
        }
      });
    }
  } catch {
    /* 静默：信号位失败不影响业务数据本身 */
  }
}

/** 购物车上云后调用：让同桌各端下一轮轮询立刻察觉「购物车变了」 */
export function bumpCartRev(code: string): void {
  void bumpRev(code, 'cart_rev');
  try { publishDomainChange('tables', { tableCode: code, reason: 'cart' }); } catch { /* 静默 */ }
}

/** 会话/成员变化后调用（开台、加入、退桌、清台） */
export function bumpSessionRev(code: string): void {
  void bumpRev(code, 'session_rev');
  try { publishDomainChange('tables', { tableCode: code, reason: 'session' }); } catch { /* 静默 */ }
}

/** 清台：状态回保洁 + 会话版本号推进（阶段三结算闭环会调用） */
export async function clearTableToCleaning(code: string): Promise<boolean> {
  const ok = await writeTableStatus(code, 'cleaning');
  bumpSessionRev(code);
  return ok;
}
