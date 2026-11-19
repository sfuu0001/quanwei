/**
 * 主厨通告历史栈（2026-11-11）
 * ----------------------------------------------------------------------------
 * 解决的问题：原来 `TruckConfig.chefAnnouncement` 是单值字符串，发布即覆盖、
 * 无任何历史与备份，误改/误删后不可恢复。
 *
 * 设计：
 *  1. 本地 localStorage（`obsidian_truck_announcements`）为权威：发布从「覆盖」变「追加」，
 *     每车保留最近 50 条，支持按时间倒序浏览、一键重新发布、删除。
 *  2. 云端镜像：尝试 upsert 到 PostgREST `truck_announcements` 表；表不存在或不可达时
 *     静默降级（不阻断本地发布流程，与项目「永不抛错」的云通道铁律一致）。
 *  3. 有效期：`expiresAt`（ISO）为空表示长期有效；过期条目仍在历史中保留，但不再作为
 *     「当前生效通告」展示。
 *  4. 本次不引入 publishAt（定时发布）——演示环境无定时器守护，避免假能力。
 */
import { safeGetStorage, safeSetStorage } from './safeStorage';
import { wbDb } from './wbCloud';

export const TRUCK_ANNOUNCEMENTS_KEY = 'obsidian_truck_announcements';
const MAX_PER_TRUCK = 50;

export interface AnnouncementRecord {
  id: string;
  truckId: string;
  content: string;
  /** ISO 时间串 */
  createdAt: string;
  createdBy?: string;
  /** 过期时间（ISO）；空 = 长期有效 */
  expiresAt?: string;
  source: 'manual' | 'template' | 'history';
}

function readAll(): AnnouncementRecord[] {
  const raw = safeGetStorage<AnnouncementRecord[]>(TRUCK_ANNOUNCEMENTS_KEY, []);
  return Array.isArray(raw) ? raw.filter((a) => a && typeof a.content === 'string') : [];
}

/** 按时间倒序读取通告（可按餐车过滤） */
export function getAnnouncements(truckId?: string): AnnouncementRecord[] {
  const list = truckId ? readAll().filter((a) => a.truckId === truckId) : readAll();
  return [...list].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
}

/** 是否仍在有效期内 */
export function isAnnouncementActive(rec: AnnouncementRecord, now: number = Date.now()): boolean {
  if (!rec.expiresAt) return true;
  const t = Date.parse(rec.expiresAt);
  return Number.isNaN(t) ? true : t > now;
}

/** 取该餐车「当前生效」的最新一条（无有效通告返回 null） */
export function getLatestActiveAnnouncement(truckId: string): AnnouncementRecord | null {
  return getAnnouncements(truckId).find((a) => isAnnouncementActive(a)) || null;
}

/** 发布通告：追加到历史栈（每车上限 50 条），并尝试云镜像 */
export function publishAnnouncement(
  truckId: string,
  content: string,
  opts: { createdBy?: string; expiresAt?: string; source?: AnnouncementRecord['source'] } = {}
): AnnouncementRecord | null {
  const text = content.trim();
  if (!text || !truckId) return null;

  const rec: AnnouncementRecord = {
    id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    truckId,
    content: text,
    createdAt: new Date().toISOString(),
    createdBy: opts.createdBy,
    expiresAt: opts.expiresAt || undefined,
    source: opts.source || 'manual'
  };

  const all = readAll();
  const sameTruck = [rec, ...all.filter((a) => a.truckId === truckId)].slice(0, MAX_PER_TRUCK);
  const others = all.filter((a) => a.truckId !== truckId);
  safeSetStorage(TRUCK_ANNOUNCEMENTS_KEY, [...sameTruck, ...others]);

  void syncAnnouncementToCloud(rec);
  return rec;
}

/** 删除一条历史通告（不影响 TruckConfig 当前通告字段） */
export function deleteAnnouncement(id: string): void {
  const next = readAll().filter((a) => a.id !== id);
  safeSetStorage(TRUCK_ANNOUNCEMENTS_KEY, next);
}

/**
 * 云端镜像（幂等 upsert）。
 * 表 `truck_announcements` 未创建 / 网络不可达时静默失败——本地历史始终可用。
 */
export async function syncAnnouncementToCloud(rec: AnnouncementRecord): Promise<boolean> {
  try {
    const { error } = await wbDb.from('truck_announcements').upsert(
      {
        id: rec.id,
        truck_id: rec.truckId,
        content: rec.content,
        created_at: rec.createdAt,
        created_by: rec.createdBy || '',
        expires_at: rec.expiresAt || null
      },
      { onConflict: 'id' }
    );
    if (error) throw error;
    return true;
  } catch {
    return false;
  }
}
