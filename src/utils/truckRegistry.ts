/**
 * truckRegistry.ts —— 云端门店（餐车）注册表：名称/地址的权威来源
 * ----------------------------------------------------------------------------
 * 数据流：
 *   云端 `trucks` 表（权威） → hydrateTruckOverrides() 写入 localStorage 覆盖层
 *   → truckLocationEngine.getAllTruckConfigs() 读取覆盖层 → 全端显示一致
 *
 * 为什么单独建文件：避免 truckLocationEngine ↔ wbCloud 的循环依赖。
 */

import { wbDb } from './wbCloud';
import { guardedWrite } from './smsService';
import {
  getTruckOverrides,
  setTruckOverrides,
  getAllTruckConfigs,
  saveAllTruckConfigs,
  type TruckOverride
} from './truckLocationEngine';

export interface CloudTruck {
  truck_id: string;
  name: string;
  address: string | null;
  location_name: string | null;
  is_active: boolean;
  sort_index: number;
}

/** 拉取云端门店列表（失败返回空数组，不抛） */
export async function fetchCloudTrucks(): Promise<CloudTruck[]> {
  try {
    const { data, error } = await wbDb
      .from('trucks')
      .select('truck_id,name,address,location_name,is_active,sort_index')
      .order('sort_index', { ascending: true });
    if (error) throw error;
    return (Array.isArray(data) ? data : []) as CloudTruck[];
  } catch (e) {
    console.warn('[trucks] 拉取云端门店失败，沿用本地配置', String(e).slice(0, 120));
    return [];
  }
}

/**
 * 云端 → 本地覆盖层：应用启动调用一次即可。
 * 云端有记录就整体覆盖（云端是权威），没有记录则保留本地现状。
 */
export async function hydrateTruckOverrides(): Promise<void> {
  const rows = await fetchCloudTrucks();
  if (rows.length === 0) return;
  const next: Record<string, TruckOverride> = { ...getTruckOverrides() };
  rows.forEach((r) => {
    next[r.truck_id] = {
      ...(r.name ? { name: r.name } : {}),
      // 地址允许为空：null/'' 都转成显式空串，避免被本地默认地址顶回来
      address: r.address ?? '',
      ...(r.location_name ? { locationName: r.location_name } : {})
    };
  });
  setTruckOverrides(next);
}

/**
 * 改名/改地址：写云端（权威）→ 立即写本地覆盖层 → 广播刷新。
 * 只有总部账号（scope='all'）应调用，权限由调用方保证。
 */
export async function renameTruck(
  truckId: string,
  patch: { name?: string; address?: string; locationName?: string },
  updatedBy?: string
): Promise<{ ok: boolean; message?: string }> {
  const cleanName = patch.name?.trim();
  if (patch.name !== undefined && (!cleanName || cleanName.length > 30)) {
    return { ok: false, message: '名称需为 1–30 个字符' };
  }
  if (patch.address !== undefined && patch.address.trim().length > 60) {
    return { ok: false, message: '地址最多 60 个字符' };
  }

  const row: Record<string, unknown> = {
    truck_id: truckId,
    updated_at: new Date().toISOString(),
    updated_by: updatedBy || null
  };
  if (cleanName) row.name = cleanName;
  // 地址留空 = 清空（写 null，读取时回落成空串 + 占位符）
  if (patch.address !== undefined) row.address = patch.address.trim() || null;
  if (patch.locationName !== undefined) row.location_name = patch.locationName.trim();

  // 云端 upsert：trucks.name 是 NOT NULL，改名场景一定有；只改地址时补一个兜底名
  if (!row.name) {
    const current = getAllTruckConfigs().find((t) => t.id === truckId);
    row.name = current?.name || truckId;
  }

  try {
    const res = await guardedWrite({ table: 'trucks', op: 'upsert', data: row });
    if (!res.ok) return { ok: false, message: res.message || '保存失败' };
  } catch (e) {
    console.error('[trucks] 云端写入失败', String(e).slice(0, 200));
    return { ok: false, message: '云端保存失败，请检查网络后重试' };
  }

  // 本地覆盖层（立即生效，无需刷新）
  const next: Record<string, TruckOverride> = { ...getTruckOverrides() };
  next[truckId] = {
    ...(next[truckId] || {}),
    ...(cleanName ? { name: cleanName } : {}),
    ...(patch.address !== undefined ? { address: patch.address.trim() } : {}),
    ...(patch.locationName !== undefined ? { locationName: patch.locationName.trim() } : {})
  };
  setTruckOverrides(next);

  console.log(`[trucks] renamed ${truckId} → ${cleanName || '(仅地址)'} by ${updatedBy || '-'}`);
  return { ok: true };
}

/**
 * 新建门店（餐车）：
 *   1) 云端 trucks 插入新行（truck_id 自动续号）
 *   2) 本地配置数组追加一份（以现有门店为模板，避免缺字段）
 *   3) 写入覆盖层并广播，全端立刻出现
 */
export async function createTruck(
  input: { name: string; address?: string; locationName?: string },
  createdBy?: string
): Promise<{ ok: boolean; truckId?: string; message?: string }> {
  const name = (input.name || '').trim();
  if (!name) return { ok: false, message: '请填写门店名称' };
  if (name.length > 30) return { ok: false, message: '名称最多 30 个字符' };
  const address = (input.address || '').trim();
  if (address.length > 60) return { ok: false, message: '地址最多 60 个字符' };

  const localConfigs = getAllTruckConfigs();
  const cloud = await fetchCloudTrucks();

  // 续号：取云端与本地里最大的数字后缀 +1
  const nums: number[] = [];
  [...cloud.map((c) => c.truck_id), ...localConfigs.map((t) => t.id)].forEach((id) => {
    const m = String(id || '').match(/(\d+)/);
    if (m) nums.push(Number(m[1]));
  });
  const nextNum = (nums.length ? Math.max(...nums) : 0) + 1;
  const truckId = `truck-${String(nextNum).padStart(2, '0')}`;
  if (localConfigs.some((t) => t.id === truckId) || cloud.some((c) => c.truck_id === truckId)) {
    return { ok: false, message: '门店编号冲突，请刷新后重试' };
  }

  try {
    const res = await guardedWrite({
      table: 'trucks',
      op: 'insert',
      data: {
        truck_id: truckId,
        name,
        address: address || null,
        location_name: (input.locationName || '').trim() || null,
        is_active: true,
        sort_index: nextNum,
        updated_by: createdBy || null
      }
    });
    if (!res.ok) return { ok: false, message: res.message || '保存失败' };
  } catch (e) {
    console.error('[trucks] 新建失败', String(e).slice(0, 200));
    return { ok: false, message: '云端新建失败，请检查网络后重试' };
  }

  // 本地追加（克隆模板保证字段齐全）
  const template = localConfigs[0];
  if (template) {
    const cloned = {
      ...template,
      id: truckId,
      name,
      address,
      locationName: (input.locationName || '').trim()
    } as typeof template;
    saveAllTruckConfigs([...localConfigs, cloned]);
  }

  const next = { ...getTruckOverrides() };
  next[truckId] = {
    name,
    address,
    ...(input.locationName ? { locationName: input.locationName.trim() } : {})
  };
  setTruckOverrides(next);

  console.log(`[trucks] created ${truckId} ${name} by ${createdBy || '-'}`);
  return { ok: true, truckId };
}
