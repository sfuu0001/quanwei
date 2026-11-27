/**
 * 商家后台 · 员工与权限
 * ----------------------------------------------------------------------------
 * 以服务端 foodtruck.staff_members 为唯一权威：
 *   - 列表：只读接口 GET /api/sms/staff/list?kind=merchant
 *   - 写操作：直连 PostgREST（wbDb），按 phone 冲突键 upsert / update / delete
 * 风格对齐商家后台现有页面：白卡、细灰边、3px 圆角、12px 字号。
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pencil, Plus, RefreshCw, Search, ShieldCheck, Store, Trash2, Users, X } from 'lucide-react';
import {
  getAllTruckConfigs,
  TRUCK_LOCATION_EVENT,
  type TruckLocationConfig
} from '../../utils/truckLocationEngine';
import { hydrateTruckOverrides, renameTruck } from '../../utils/truckRegistry';
import { getMerchantSession } from '../../utils/staffAndRiderAuthEngine';
import { getAuthSettings, saveAuthSettings, guardedWrite, type AuthSettings } from '../../utils/smsService';
import { RolePermissionMatrix } from './RolePermissionMatrix';

interface Props {
  showToast?: (msg: string, detail?: string) => void;
}

/** 列表行：与只读接口返回结构对齐；is_active 兼容布尔 / 数字 / 字符串三种形态 */
interface StaffMember {
  phone: string;
  name: string;
  role: string;
  role_title: string;
  staff_no: string;
  truck_id?: string; // 所属门店 id；'*' 表示总部
  is_active: boolean | number | string;
}

/** 新增 / 编辑弹窗表单 */
interface StaffForm {
  phone: string;
  name: string;
  role: string;
  roleTitle: string;
  staffNo: string;
  truckId: string; // 所属门店 id；'*' 表示总部（可跨店）
  isActive: boolean;
}

/** 角色 → 中文岗位（写入 role_title 的默认中文名） */
const ROLE_LABEL: Record<string, string> = {
  manager: '店长',
  cashier: '收银',
  grill_chef: '烤师',
  rider: '骑手'
};

const ROLE_OPTIONS = [
  { value: 'manager', label: '店长' },
  { value: 'cashier', label: '收银' },
  { value: 'grill_chef', label: '烤师' },
  { value: 'rider', label: '骑手' }
];

const EMPTY_FORM: StaffForm = {
  phone: '',
  name: '',
  role: 'cashier',
  roleTitle: '收银',
  staffNo: '',
  truckId: 'truck-01',
  isActive: true
};

/** 手机号打码：13812348000 → 138****8000 */
function maskPhone(phone: string): string {
  return phone && phone.length === 11 ? `${phone.slice(0, 3)}****${phone.slice(7)}` : phone;
}

/** 统一判定是否在册 */
function isActiveMember(value: StaffMember['is_active']): boolean {
  return value === true || value === 1 || value === '1' || value === 'true';
}

/**
 * 受控写失败提示：优先透出服务端 message；
 * 对 NEED_HQ / CROSS_TRUCK 权限码补中文，确保用户能看出「无权修改其他门店」。
 */
function writeErrorMessage(res: { error?: string; message?: string }): string {
  const code = res.error || '';
  const msg = res.message || '';
  if (code === 'CROSS_TRUCK' || code === 'NEED_HQ') {
    const hint = code === 'CROSS_TRUCK' ? '无权修改其他门店' : '需要总部权限';
    return msg ? `${msg}（${hint}）` : hint;
  }
  return msg || code || '操作失败';
}

/** 「门店与名称」列表行：id / name / address */
interface StoreNameRow {
  id: string;
  name: string;
  address: string;
}

/**
 * 从定位引擎读取门店行（引擎已自动叠加云端 name/address 覆盖）。
 * 说明：云端 address 覆盖在运行时挂到配置对象上，但 TruckLocationConfig 类型未声明该字段，
 * 这里做一次显式兼容读取，缺省回退到 locationName。
 */
function readStoreNameRows(): StoreNameRow[] {
  return getAllTruckConfigs().map((t) => {
    const withAddress = t as TruckLocationConfig & { address?: string };
    return {
      id: t.id,
      name: t.name,
      // 地址允许为空：只有真正配置过才显示，否则留空走占位符
      address: withAddress.address ?? ''
    };
  });
}

export const MerchantStaffCenter: React.FC<Props> = ({ showToast }) => {
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');

  // 门店选项：来自车队配置，按业务约定取 01/02/03 号车
  const truckConfigs = useMemo(
    () => getAllTruckConfigs().filter((t) => ['truck-01', 'truck-02', 'truck-03'].includes(t.id)),
    []
  );
  // 本店账号默认锁定到所属门店，总部账号默认「全部」
  const [storeFilter, setStoreFilter] = useState<string>(() => {
    const s = getMerchantSession();
    return s?.scope === 'store' && s.truckId && s.truckId !== '*' ? s.truckId : 'all';
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [form, setForm] = useState<StaffForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // 登录安全策略（总部配置）：仅 scope=all 可编辑
  const [authSettings, setAuthSettings] = useState<AuthSettings | null>(null);
  const [phoneReverifyDays, setPhoneReverifyDays] = useState(30);
  const [savingAuth, setSavingAuth] = useState(false);
  const isHq = getMerchantSession()?.scope === 'all';

  // 门店与名称：数据来自定位引擎（已叠加云端覆盖），改名广播触发重读
  const [storeRows, setStoreRows] = useState<StoreNameRow[]>(() => readStoreNameRows());
  const [savingStoreId, setSavingStoreId] = useState<string | null>(null);

  // 挂载时拉一次云端覆盖（失败静默），并订阅改名广播重读门店列表
  useEffect(() => {
    const onTruckChanged = () => setStoreRows(readStoreNameRows());
    window.addEventListener(TRUCK_LOCATION_EVENT, onTruckChanged);
    void hydrateTruckOverrides().catch(() => {});
    return () => window.removeEventListener(TRUCK_LOCATION_EVENT, onTruckChanged);
  }, []);

  // 挂载时拉取一次总部验证策略
  useEffect(() => {
    void getAuthSettings().then((s) => {
      if (!s) return;
      setAuthSettings(s);
      setPhoneReverifyDays(s.phoneReverifyDays);
    });
  }, []);

  /** 删除二次确认：记录当前待确认的手机号，再次点击同一行才真正删除 */
  const [pendingDeletePhone, setPendingDeletePhone] = useState<string | null>(null);

  // 宿主 showToast 只取第一参，detail 为可选增强信息（与本项目其它 tab 组件一致）
  const notify = useCallback(
    (msg: string, detail?: string) => {
      showToast?.(msg, detail);
    },
    [showToast]
  );

  /** 拉取在册名单（唯一数据来源）：按门店过滤时接口同时返回该店 + 总部成员 */
  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const truckQuery = storeFilter === 'all' ? '' : `&truckId=${encodeURIComponent(storeFilter)}`;
      const res = await fetch(`/api/sms/staff/list?kind=merchant${truckQuery}`, { method: 'GET' });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || json?.message || `HTTP ${res.status}`);
      }
      setMembers(Array.isArray(json.members) ? (json.members as StaffMember[]) : []);
      setPendingDeletePhone(null);
    } catch (e) {
      notify('员工列表加载失败', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [notify, storeFilter]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  /** 顶部统计：全部由当前列表派生，杜绝硬编码 */
  const stats = useMemo(
    () => ({
      total: members.length,
      manager: members.filter((m) => m.role === 'manager').length,
      cashier: members.filter((m) => m.role === 'cashier').length,
      disabled: members.filter((m) => !isActiveMember(m.is_active)).length,
      store: members.filter((m) => m.truck_id && m.truck_id !== '*').length,
      hq: members.filter((m) => m.truck_id === '*').length
    }),
    [members]
  );

  /** 搜索：姓名 / 手机号（手机号用原值匹配，展示时才打码） */
  const visibleMembers = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) => (m.name || '').toLowerCase().includes(q) || (m.phone || '').includes(q)
    );
  }, [members, keyword]);

  const openAdd = () => {
    setIsEdit(false);
    setForm({ ...EMPTY_FORM, truckId: storeFilter === 'all' ? 'truck-01' : storeFilter });
    setModalOpen(true);
  };

  const openEdit = (m: StaffMember) => {
    setIsEdit(true);
    setForm({
      phone: m.phone || '',
      name: m.name || '',
      role: m.role || 'cashier',
      roleTitle: m.role_title || ROLE_LABEL[m.role] || '',
      staffNo: m.staff_no || '',
      truckId: m.truck_id || 'truck-01',
      isActive: isActiveMember(m.is_active)
    });
    setModalOpen(true);
  };

  const handleRoleChange = (role: string) => {
    setForm((prev) => ({
      ...prev,
      role,
      // 若岗位称谓还是旧角色的默认名（或为空），跟随角色更新；自定义称谓保留
      roleTitle:
        !prev.roleTitle || prev.roleTitle === ROLE_LABEL[prev.role]
          ? ROLE_LABEL[role] || role
          : prev.roleTitle
    }));
  };

  /** 保存：新增与编辑统一走 upsert（冲突键 phone） */
  const handleSave = async () => {
    const phone = form.phone.trim();
    if (!/^1\d{10}$/.test(phone)) {
      notify('手机号格式不正确', '请输入 11 位手机号');
      return;
    }
    if (!form.name.trim()) {
      notify('请填写员工姓名');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const row: Record<string, unknown> = {
        phone,
        kind: 'merchant',
        name: form.name.trim(),
        role: form.role,
        role_title: form.roleTitle || ROLE_LABEL[form.role] || form.role,
        staff_no: form.staffNo.trim(),
        truck_id: form.truckId,
        is_active: form.isActive,
        updated_at: now
      };
      // 新建才写 created_at；编辑保留服务端原值
      if (!isEdit) row.created_at = now;

      const res = await guardedWrite({ table: 'staff_members', op: 'upsert', data: row });
      if (!res.ok) throw new Error(writeErrorMessage(res));

      notify('已保存');
      setModalOpen(false);
      await loadList();
    } catch (e) {
      // 宿主 showToast 只显示第一参，把服务端 message 拼进去才能让用户看见
      notify(`保存失败：${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  /** 停用 / 启用：只改 is_active 与 updated_at */
  const handleToggleActive = async (m: StaffMember) => {
    const next = !isActiveMember(m.is_active);
    try {
      const res = await guardedWrite({
        table: 'staff_members',
        op: 'update',
        data: { is_active: next, updated_at: new Date().toISOString() },
        match: { phone: m.phone }
      });
      if (!res.ok) throw new Error(writeErrorMessage(res));
      notify(next ? '已启用' : '已停用');
      await loadList();
    } catch (e) {
      notify(`操作失败：${(e as Error).message}`);
    }
  };

  /** 删除：同一行第二次点击才执行 */
  const handleDelete = async (m: StaffMember) => {
    if (pendingDeletePhone !== m.phone) {
      setPendingDeletePhone(m.phone);
      return;
    }
    try {
      const res = await guardedWrite({ table: 'staff_members', op: 'delete', match: { phone: m.phone } });
      if (!res.ok) throw new Error(writeErrorMessage(res));
      notify('已删除');
      setPendingDeletePhone(null);
      await loadList();
    } catch (e) {
      notify(`删除失败：${(e as Error).message}`);
    }
  };

  /** 保存总部下发的二次验证有效期（服务端按总部账号二次校验权限） */
  const handleSaveAuthSettings = async () => {
    const days = Number(phoneReverifyDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      notify('有效期需为 1-365 的整数');
      return;
    }
    const operator = getMerchantSession()?.phone || '';
    setSavingAuth(true);
    try {
      const res = await saveAuthSettings({ phoneReverifyDays: days, updatedBy: operator });
      if (!res.ok) {
        notify('保存失败', res.message);
        return;
      }
      setAuthSettings(res.settings ?? authSettings);
      setPhoneReverifyDays(days);
      notify('已保存，全体用户下次校验时生效');
    } catch (e) {
      notify('保存失败', (e as Error).message);
    } finally {
      setSavingAuth(false);
    }
  };

  /** 保存单个门店的名称/地址：写云端（权威）→ 引擎立即生效并广播，全端同步 */
  const handleSaveStoreRow = async (row: StoreNameRow) => {
    if (!isHq) return;
    setSavingStoreId(row.id);
    try {
      const res = await renameTruck(
        row.id,
        { name: row.name, address: row.address },
        getMerchantSession()?.phone
      );
      if (!res.ok) {
        notify('保存失败', res.message);
        return;
      }
      notify('已更新门店名称');
      setStoreRows(readStoreNameRows());
    } catch (e) {
      notify('保存失败', (e as Error).message);
    } finally {
      setSavingStoreId(null);
    }
  };

  return (
    <div className="space-y-3 text-xs text-[#37352f]">
      {/* 顶部统计条 */}
      <div className="bg-white rounded-[3px] border border-[#e2e2df] px-3 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 shadow-2xs">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#71767b] shrink-0" />
          <span className="text-[#71767b]">在册员工</span>
          <span className="tabular-nums font-semibold">{stats.total}</span>
        </div>
        <span className="text-[#d9d9d6]">·</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[#71767b]">店长</span>
          <span className="tabular-nums font-semibold">{stats.manager}</span>
        </div>
        <span className="text-[#d9d9d6]">·</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[#71767b]">收银</span>
          <span className="tabular-nums font-semibold">{stats.cashier}</span>
        </div>
        <span className="text-[#d9d9d6]">·</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[#71767b]">停用</span>
          <span className="tabular-nums font-semibold text-[#8f4d00]">{stats.disabled}</span>
        </div>
        <span className="text-[#d9d9d6]">·</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[#71767b]">本店</span>
          <span className="tabular-nums font-semibold">{stats.store}</span>
        </div>
        <span className="text-[#d9d9d6]">·</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[#71767b]">总部</span>
          <span className="tabular-nums font-semibold">{stats.hq}</span>
        </div>
      </div>

      {/* 登录安全策略：总部统一配置手机号短信验证的有效期 */}
      <div className="bg-white rounded-[3px] border border-[#e2e2df] p-3 shadow-2xs">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#71767b] shrink-0" />
              <h3 className="font-semibold text-[#37352f]">登录安全策略</h3>
            </div>
            <p className="mt-0.5 text-[11px] text-[#71767b]">手机号短信验证的有效期，超过后设备快速登录需重新验证</p>
          </div>
          {!isHq && (
            <span className="shrink-0 text-[11px] text-[#8f4d00] bg-[#fdf6e3] border border-[#ecd9a8] rounded-[3px] px-1.5 py-0.5">
              仅总部账号可调整
            </span>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-[#71767b]">
            二次验证有效期（天）
            <input
              type="number"
              min={1}
              max={365}
              value={phoneReverifyDays}
              disabled={!isHq || savingAuth}
              onChange={(e) => setPhoneReverifyDays(Number(e.target.value))}
              className="w-20 px-2 py-1 border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#37352f] disabled:bg-[#f7f7f5] disabled:text-[#9b9a97] tabular-nums text-[#37352f]"
            />
          </label>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[#9b9a97]">常用快捷：</span>
            {[15, 30].map((d) => (
              <button
                key={d}
                type="button"
                disabled={!isHq || savingAuth}
                onClick={() => setPhoneReverifyDays(d)}
                className="px-2 py-1 border border-[#e2e2df] rounded-[3px] text-[#37352f] hover:bg-[#f7f7f5] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {d} 天
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!isHq || savingAuth}
            onClick={() => void handleSaveAuthSettings()}
            className="px-3 py-1 bg-[#37352f] hover:bg-black text-white rounded-[3px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {savingAuth ? '保存中…' : '保存'}
          </button>
        </div>

        {authSettings?.updatedAt && (
          <div className="mt-2 text-right text-[11px] text-[#9b9a97]">
            最近更新：{new Date(authSettings.updatedAt).toLocaleString('zh-CN')}（{authSettings.updatedBy || '-'}）
          </div>
        )}
      </div>

            {/* 权限矩阵：岗位授权基线 + 店长覆盖 + 变更留痕（2026-11-22 接入） */}
      <RolePermissionMatrix session={getMerchantSession()} showToast={showToast} />

{/* 门店与名称：总部统一维护门店显示名/地址，改名后顾客端与商家端全端生效 */}
      <div className="bg-white rounded-[3px] border border-[#e2e2df] p-3 shadow-2xs">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-[#71767b] shrink-0" />
              <h3 className="font-semibold text-[#37352f]">门店与名称</h3>
            </div>
            <p className="mt-0.5 text-[11px] text-[#71767b]">改名后顾客端与商家端全端生效（云端保存）</p>
          </div>
          {!isHq && (
            <span className="shrink-0 text-[11px] text-[#8f4d00] bg-[#fdf6e3] border border-[#ecd9a8] rounded-[3px] px-1.5 py-0.5">
              仅总部账号可修改
            </span>
          )}
        </div>

        <div className="mt-2.5 divide-y divide-[#f6f6f4]">
          {storeRows.map((row) => {
            const saving = savingStoreId === row.id;
            return (
              <div key={row.id} className="py-2 flex flex-wrap items-center gap-2 first:pt-0 last:pb-0">
                <span className="tabular-nums text-[11px] text-[#9b9a97] w-[68px] shrink-0">{row.id}</span>
                <input
                  value={row.name}
                  disabled={!isHq || saving}
                  onChange={(e) =>
                    setStoreRows((prev) =>
                      prev.map((r) => (r.id === row.id ? { ...r, name: e.target.value } : r))
                    )
                  }
                  placeholder="门店名称"
                  aria-label={`${row.id} 门店名称`}
                  className="flex-1 min-w-[140px] px-2 py-1 bg-white border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#37352f] disabled:bg-[#f7f7f5] disabled:text-[#9b9a97]"
                />
                <input
                  value={row.address}
                  disabled={!isHq || saving}
                  onChange={(e) =>
                    setStoreRows((prev) =>
                      prev.map((r) => (r.id === row.id ? { ...r, address: e.target.value } : r))
                    )
                  }
                  placeholder="门店地址（可留空）"
                  aria-label={`${row.id} 门店地址`}
                  className="flex-1 min-w-[160px] px-2 py-1 bg-white border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#37352f] disabled:bg-[#f7f7f5] disabled:text-[#9b9a97]"
                />
                <button
                  type="button"
                  disabled={!isHq || saving}
                  onClick={() => void handleSaveStoreRow(row)}
                  className="px-3 py-1 bg-[#37352f] hover:bg-black text-white rounded-[3px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {saving ? '保存中…' : '保存'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 工具条：搜索 + 新增 + 刷新 */}
      <div className="bg-white rounded-[3px] border border-[#e2e2df] p-2.5 flex flex-wrap items-center gap-2 shadow-2xs">
        <div className="relative flex-1 min-w-[180px] max-w-[320px]">
          <Search className="w-3.5 h-3.5 text-[#9b9a97] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索姓名 / 手机号"
            className="w-full pl-7 pr-2 py-1.5 text-xs bg-white border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#37352f] placeholder:text-[#9b9a97]"
          />
        </div>
        <select
          value={storeFilter}
          onChange={(e) => setStoreFilter(e.target.value)}
          title="按所属门店筛选员工"
          className="px-2 py-1.5 bg-white border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#37352f] text-[#37352f]"
        >
          <option value="all">全部门店</option>
          {truckConfigs.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={openAdd}
          className="px-3 py-1.5 bg-[#37352f] hover:bg-black text-white rounded-[3px] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          新增员工
        </button>
        <button
          type="button"
          onClick={() => void loadList()}
          disabled={loading}
          className="px-2.5 py-1.5 border border-[#e2e2df] rounded-[3px] text-[#71767b] hover:bg-[#f7f7f5] flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </button>
      </div>

      {/* 员工列表 */}
      <div className="bg-white rounded-[3px] border border-[#e2e2df] overflow-hidden shadow-2xs">
        {visibleMembers.length === 0 ? (
          <div className="py-14 flex flex-col items-center gap-2 text-[#9b9a97]">
            <Users className="w-7 h-7" />
            <p>{members.length === 0 ? '暂无在册员工，点右上角新增' : '未找到匹配的员工'}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#fafafa] text-[#71767b]">
                <tr>
                  <th className="text-left font-medium px-3 py-2 border-b border-[#e2e2df] whitespace-nowrap">姓名</th>
                  <th className="text-left font-medium px-3 py-2 border-b border-[#e2e2df] whitespace-nowrap">手机号</th>
                  <th className="text-left font-medium px-3 py-2 border-b border-[#e2e2df] whitespace-nowrap">角色</th>
                  <th className="text-left font-medium px-3 py-2 border-b border-[#e2e2df] whitespace-nowrap">工号</th>
                  <th className="text-left font-medium px-3 py-2 border-b border-[#e2e2df] whitespace-nowrap">门店</th>
                  <th className="text-left font-medium px-3 py-2 border-b border-[#e2e2df] whitespace-nowrap">状态</th>
                  <th className="text-right font-medium px-3 py-2 border-b border-[#e2e2df] whitespace-nowrap">操作</th>
                </tr>
              </thead>
              <tbody>
                {visibleMembers.map((m) => {
                  const active = isActiveMember(m.is_active);
                  const confirmDelete = pendingDeletePhone === m.phone;
                  return (
                    <tr key={m.phone} className="hover:bg-[#fafafa]">
                      <td className="px-3 py-2 border-b border-[#f6f6f4] font-medium whitespace-nowrap">{m.name || '-'}</td>
                      <td className="px-3 py-2 border-b border-[#f6f6f4] tabular-nums text-[#71767b] whitespace-nowrap">{maskPhone(m.phone)}</td>
                      <td className="px-3 py-2 border-b border-[#f6f6f4] whitespace-nowrap">{ROLE_LABEL[m.role] || m.role || '-'}</td>
                      <td className="px-3 py-2 border-b border-[#f6f6f4] tabular-nums whitespace-nowrap">{m.staff_no || '-'}</td>
                      <td className="px-3 py-2 border-b border-[#f6f6f4] whitespace-nowrap">
                        {m.truck_id === '*'
                          ? '总部'
                          : truckConfigs.find((t) => t.id === m.truck_id)?.name || m.truck_id || '-'}
                      </td>
                      <td className="px-3 py-2 border-b border-[#f6f6f4] whitespace-nowrap">
                        <span className={active ? 'text-[#244c35]' : 'text-[#9b9a97]'}>{active ? '在册' : '停用'}</span>
                      </td>
                      <td className="px-3 py-2 border-b border-[#f6f6f4]">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            className="px-2 py-1 rounded-[3px] border border-[#e2e2df] text-[#37352f] hover:bg-[#f7f7f5] flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Pencil className="w-3 h-3" />
                            编辑
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(m)}
                            className="px-2 py-1 rounded-[3px] border border-[#e2e2df] text-[#37352f] hover:bg-[#f7f7f5] cursor-pointer transition-colors"
                          >
                            {active ? '停用' : '启用'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(m)}
                            className={`px-2 py-1 rounded-[3px] border flex items-center gap-1 cursor-pointer transition-colors ${
                              confirmDelete
                                ? 'border-[#e5aba6] bg-[#fdf0ef] text-[#881313]'
                                : 'border-[#e2e2df] text-[#71767b] hover:bg-[#fdf0ef] hover:text-[#881313] hover:border-[#f0c9c6]'
                            }`}
                          >
                            <Trash2 className="w-3 h-3" />
                            {confirmDelete ? '确认删除' : '删除'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 新增 / 编辑弹窗：挂到 document.body，避开宿主 3D transform 层叠上下文 */}
      {modalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setModalOpen(false);
            }}
          >
            <div className="w-full max-w-md bg-white rounded-[3px] border border-[#e2e2df] shadow-xl text-xs text-[#37352f]">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#e2e2df]">
                <h3 className="text-sm font-semibold">{isEdit ? '编辑员工' : '新增员工'}</h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1 rounded-[3px] text-[#71767b] hover:bg-[#f7f7f5] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <label className="block">
                  <span className="block mb-1 text-[#71767b]">
                    手机号 <span className="text-[#a01616]">*</span>
                  </span>
                  <input
                    value={form.phone}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 11) }))
                    }
                    readOnly={isEdit}
                    placeholder="11 位手机号"
                    className={`w-full px-2.5 py-1.5 border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#37352f] ${
                      isEdit ? 'bg-[#f7f7f5] text-[#71767b]' : 'bg-white'
                    }`}
                  />
                  {isEdit && (
                    <span className="block mt-1 text-[11px] text-[#9b9a97]">手机号是唯一标识，编辑时不可修改</span>
                  )}
                </label>

                <label className="block">
                  <span className="block mb-1 text-[#71767b]">
                    姓名 <span className="text-[#a01616]">*</span>
                  </span>
                  <input
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="员工姓名"
                    className="w-full px-2.5 py-1.5 bg-white border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#37352f]"
                  />
                </label>

                <label className="block">
                  <span className="block mb-1 text-[#71767b]">角色</span>
                  <select
                    value={form.role}
                    onChange={(e) => handleRoleChange(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#37352f]"
                  >
                    {ROLE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block mb-1 text-[#71767b]">工号</span>
                  <input
                    value={form.staffNo}
                    onChange={(e) => setForm((f) => ({ ...f, staffNo: e.target.value }))}
                    placeholder="如 A001"
                    className="w-full px-2.5 py-1.5 bg-white border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#37352f]"
                  />
                </label>

                <label className="block">
                  <span className="block mb-1 text-[#71767b]">所属门店</span>
                  <select
                    value={form.truckId}
                    onChange={(e) => setForm((f) => ({ ...f, truckId: e.target.value }))}
                    className="w-full px-2.5 py-1.5 bg-white border border-[#e2e2df] rounded-[3px] outline-none focus:border-[#37352f]"
                  >
                    <option value="*">总部（可跨店）</option>
                    {truckConfigs.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                    className="w-3.5 h-3.5 accent-[#37352f]"
                  />
                  <span>启用（在册，可登录）</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[#e2e2df]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3 py-1.5 border border-[#e2e2df] rounded-[3px] text-[#71767b] hover:bg-[#f7f7f5] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving}
                  className="px-3 py-1.5 bg-[#37352f] hover:bg-black text-white rounded-[3px] font-medium cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {saving ? '保存中…' : '保存'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
