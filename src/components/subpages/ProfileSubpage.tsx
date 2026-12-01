import React, { useEffect, useRef, useState } from 'react';
import { useUiComponent } from '../../context/UiEditorContext';
import { AddressItem, MemberState, getActionDelayMs, waitDelay } from '../../types/member';
import { ConfirmDialog } from '../ConfirmDialog';
import { CollapsePanel, SpinnerIcon } from '../LoadingPrimitives';

interface ProfileSubpageProps {
  state: MemberState;
  onSaveBasicProfile: (payload: {
    nickname: string;
    phone: string;
    birthday: string;
    gender: string;
  }) => void;
  onSetDefaultAddress: (id: string) => void;
  onDeleteAddress: (id: string) => void;
  onAddAddress: (addr: Omit<AddressItem, 'id' | 'isDefault'>) => void;
  onToggleTastePref: (pref: string) => void;
  onShowToast: (msg: string, type?: 'ok' | 'err') => void;
}

const ALL_PREFS = ['少辣', '加麻加辣', '不吃香菜', '免葱蒜', '少油'];
const ADDR_TAGS = ['公司', '家', '学校'];
const PROFILE_TABS: Array<'basic' | 'addr' | 'pref'> = ['basic', 'addr', 'pref'];

export const ProfileSubpage: React.FC<ProfileSubpageProps> = ({
  state,
  onSaveBasicProfile,
  onSetDefaultAddress,
  onDeleteAddress,
  onAddAddress,
  onToggleTastePref,
  onShowToast,
}) => {
  const { getRootProps, getText } = useUiComponent('profileSubpage');
  const [pTab, setPTab] = useState<'basic' | 'addr' | 'pref'>('basic');
  const [nickname, setNickname] = useState(state.nickname);
  const [phone, setPhone] = useState(state.phone);
  const [birthday, setBirthday] = useState(state.birthday);
  const [gender, setGender] = useState(state.gender);

  const [showAddAddr, setShowAddAddr] = useState(false);
  const [addrTag, setAddrTag] = useState('公司');
  const [tagPopKey, setTagPopKey] = useState(0);
  const [prefPopKeys, setPrefPopKeys] = useState<Record<string, number>>({});
  const [addrContact, setAddrContact] = useState('');
  const [addrMobile, setAddrMobile] = useState('');
  const [addrStreet, setAddrStreet] = useState('');

  const [savingBasic, setSavingBasic] = useState(false);
  const [addingAddr, setAddingAddr] = useState(false);
  const [busyAddrId, setBusyAddrId] = useState<string | null>(null);
  const [exitingAddrId, setExitingAddrId] = useState<string | null>(null);
  const [pendingDeleteAddr, setPendingDeleteAddr] = useState<AddressItem | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const tabIndex = Math.max(0, PROFILE_TABS.indexOf(pTab));

  const handleSaveBasic = async () => {
    if (savingBasic) return;
    const nick = nickname.trim();
    const p = phone.trim();
    if (!nick) {
      onShowToast('昵称不能为空', 'err');
      return;
    }
    if (!/^\d{11}$/.test(p)) {
      onShowToast('请输入 11 位有效手机号', 'err');
      return;
    }
    setSavingBasic(true);
    await waitDelay(getActionDelayMs(state.devLatency, 320));
    if (!mountedRef.current) return;
    setSavingBasic(false);
    onSaveBasicProfile({ nickname: nick, phone: p, birthday, gender });
  };

  const handleAddAddr = async () => {
    if (addingAddr) return;
    const contact = addrContact.trim() || '食客';
    const mobile = addrMobile.trim() || state.phone;
    const text = addrStreet.trim();
    if (!/^\d{11}$/.test(mobile)) {
      onShowToast('请输入 11 位联系电话', 'err');
      return;
    }
    if (!text) {
      onShowToast('请输入详细地址', 'err');
      return;
    }
    setAddingAddr(true);
    await waitDelay(getActionDelayMs(state.devLatency, 320));
    if (!mountedRef.current) return;
    setAddingAddr(false);
    onAddAddress({ label: addrTag, contact, mobile, text });
    setShowAddAddr(false);
    setAddrContact('');
    setAddrMobile('');
    setAddrStreet('');
  };

  const handleSetDefaultAsync = async (id: string) => {
    if (busyAddrId || exitingAddrId) return;
    setBusyAddrId(id);
    await waitDelay(getActionDelayMs(state.devLatency, 240));
    if (!mountedRef.current) return;
    setBusyAddrId(null);
    onSetDefaultAddress(id);
  };

  const handleDeleteAsync = async (id: string) => {
    if (busyAddrId || exitingAddrId) return;
    setBusyAddrId(id);
    await waitDelay(getActionDelayMs(state.devLatency, 240));
    if (!mountedRef.current) return;
    setBusyAddrId(null);
    setExitingAddrId(id);
    await waitDelay(180);
    if (!mountedRef.current) return;
    setExitingAddrId(null);
    onDeleteAddress(id);
  };

  const tabClass = (tab: 'basic' | 'addr' | 'pref') =>
    tab === pTab
      ? 'trans-state py-sm px-xs text-label-lg text-ink font-semibold whitespace-nowrap cursor-pointer'
      : 'trans-state py-sm px-xs text-label-lg text-ink-secondary hover:text-ink whitespace-nowrap cursor-pointer';

  return (
    <div {...getRootProps()} className="flex flex-col gap-sm rounded-md">
      <div className="bg-card border-b border-line -mx-md -mt-md px-md">
        <div role="tablist" aria-label="资料分类" className="relative grid grid-cols-3">
          <button
            type="button"
            role="tab"
            aria-selected={pTab === 'basic'}
            onClick={() => setPTab('basic')}
            className={tabClass('basic')}
          >
            {getText('tabBasic', '基础资料')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={pTab === 'addr'}
            onClick={() => setPTab('addr')}
            className={tabClass('addr')}
          >
            常用地址 ({state.addresses.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={pTab === 'pref'}
            onClick={() => setPTab('pref')}
            className={tabClass('pref')}
          >
            口味偏好 ({state.tastePrefs.length})
          </button>
          <span
            aria-hidden="true"
            style={{ transform: `translateX(${tabIndex * 100}%)` }}
            className="pointer-events-none absolute bottom-0 left-0 w-1/3 h-0.5 bg-obsidian-dark transition-transform duration-200 ease-[var(--ease-spring)]"
          />
        </div>
      </div>

      {pTab === 'basic' && (
        <div key="basic" className="anim-panel-expand bg-card border border-line rounded-sm p-md flex flex-col gap-sm mt-xs">
          <div className="grid grid-cols-2 gap-sm">
            <div className="flex flex-col gap-xs">
              <label htmlFor="edit-nickname" className="text-label-sm text-ink-secondary">
                会员昵称
              </label>
              <input
                id="edit-nickname"
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="input-field w-full bg-surface-subtle border border-line rounded-xs px-sm py-xs text-body-sm text-ink"
              />
            </div>
            <div className="flex flex-col gap-xs">
              <label htmlFor="edit-phone" className="text-label-sm text-ink-secondary">
                绑定手机
              </label>
              <input
                id="edit-phone"
                type="tel"
                maxLength={11}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input-field w-full bg-surface-subtle border border-line rounded-xs px-sm py-xs text-body-sm text-ink tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-xs">
              <label htmlFor="edit-birthday" className="text-label-sm text-ink-secondary">
                会员生日（生日周双倍）
              </label>
              <input
                id="edit-birthday"
                type="date"
                value={birthday}
                onChange={(e) => setBirthday(e.target.value)}
                className="input-field w-full bg-surface-subtle border border-line rounded-xs px-sm py-xs text-body-sm text-ink"
              />
            </div>
            <div className="flex flex-col gap-xs">
              <label htmlFor="edit-gender" className="text-label-sm text-ink-secondary">
                性别
              </label>
              <select
                id="edit-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="input-field w-full bg-surface-subtle border border-line rounded-xs px-sm py-xs text-body-sm text-ink"
              >
                {['保密', '男', '女'].map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="button"
            disabled={savingBasic}
            onClick={handleSaveBasic}
            className={`pressable trans-state w-full bg-obsidian-dark hover:bg-obsidian-hover disabled:opacity-70 text-light-on-primary rounded-xs py-sm text-label-lg font-semibold mt-xs inline-flex items-center justify-center gap-xs cursor-pointer ${
              savingBasic ? 'anim-loading' : ''
            }`}
          >
            {savingBasic && <SpinnerIcon className="text-xs" />}
            <span>{savingBasic ? '正在保存资料...' : getText('saveBtn', '保存基础资料')}</span>
          </button>
        </div>
      )}

      {pTab === 'addr' && (
        <div key="addr" className="anim-panel-expand bg-card border border-line rounded-sm p-md flex flex-col gap-sm mt-xs">
          <div className="flex items-center justify-between">
            <span className="text-title-sm text-ink font-semibold">收货地址列表</span>
            <button
              type="button"
              aria-expanded={showAddAddr}
              onClick={() => setShowAddAddr((prev) => !prev)}
              className="pressable trans-state px-sm py-xs rounded-xs border border-line bg-surface-subtle hover:border-obsidian-dark text-label-sm text-ink font-medium whitespace-nowrap cursor-pointer"
            >
              {showAddAddr ? '收起表单' : '+ 新增地址'}
            </button>
          </div>

          <div className="flex flex-col gap-xs">
            {state.addresses.length > 0 ? (
              state.addresses.map((a, idx) => {
                const isExiting = exitingAddrId === a.id;
                return (
                  <div
                    key={a.id}
                    style={isExiting ? undefined : { animationDelay: `${Math.min(idx * 25, 120)}ms` }}
                    className={`${
                      isExiting ? 'anim-row-exit' : 'anim-row-in'
                    } trans-state border border-line hover:border-obsidian-dark/50 rounded-xs p-sm flex items-center justify-between gap-sm`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-xs">
                        <span className="text-label-md font-semibold text-ink">{a.label}</span>
                        <span className="text-label-sm text-ink-secondary tabular-nums">
                          {a.contact || '食客'} {a.mobile || ''}
                        </span>
                        {a.isDefault && (
                          <span className="trans-state font-body text-mono-xs px-xs rounded-xs bg-verified-green-bg text-verified-green border border-verified-green-line">
                            默认
                          </span>
                        )}
                      </div>
                      <div className="text-label-sm text-ink-secondary truncate mt-xs">{a.text}</div>
                    </div>
                    <div className="flex items-center gap-xs shrink-0">
                      {!a.isDefault && (
                        <button
                          type="button"
                          disabled={busyAddrId !== null || exitingAddrId !== null}
                          onClick={() => handleSetDefaultAsync(a.id)}
                          className="pressable trans-state min-h-[34px] px-xs rounded-xs text-label-sm text-ink-secondary hover:text-ink disabled:opacity-50 inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer"
                        >
                          {busyAddrId === a.id && <SpinnerIcon className="text-[11px]" />}
                          <span>设默认</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyAddrId !== null || exitingAddrId !== null}
                        onClick={() => setPendingDeleteAddr(a)}
                        className="pressable trans-state min-h-[34px] px-xs rounded-xs text-label-sm text-error-toast hover:bg-error-toast/5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        删除
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="anim-enter py-md text-center text-body-sm text-ink-secondary">
                暂无收货地址，点击右上角添加
              </div>
            )}
          </div>

          <CollapsePanel open={showAddAddr}>
            <div className="flex flex-col gap-xs pt-sm border-t border-line-subtle">
              <div className="flex items-center gap-xs">
                <span className="text-label-sm text-ink-secondary">标签：</span>
                {ADDR_TAGS.map((t) => {
                  const selected = addrTag === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setAddrTag(t);
                        setTagPopKey((k) => k + 1);
                      }}
                      className={`pressable trans-state px-sm py-xs rounded-xs text-label-sm border cursor-pointer ${
                        selected
                          ? 'bg-obsidian-dark text-light-on-primary border-obsidian-dark'
                          : 'bg-surface-subtle text-ink-secondary border-line hover:text-ink'
                      }`}
                    >
                      <span
                        key={selected ? `tag-${tagPopKey}` : t}
                        className={selected && tagPopKey > 0 ? 'anim-pop-feedback inline-block' : 'inline-block'}
                      >
                        {t}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-xs">
                <input
                  type="text"
                  value={addrContact}
                  onChange={(e) => setAddrContact(e.target.value)}
                  placeholder="收货人（如：林先生）"
                  className="input-field bg-surface-subtle border border-line rounded-xs px-sm py-xs text-body-sm text-ink"
                />
                <input
                  type="tel"
                  maxLength={11}
                  value={addrMobile}
                  onChange={(e) => setAddrMobile(e.target.value)}
                  placeholder="11 位联系电话"
                  className="input-field bg-surface-subtle border border-line rounded-xs px-sm py-xs text-body-sm text-ink tabular-nums"
                />
              </div>
              <div className="flex gap-xs">
                <input
                  type="text"
                  value={addrStreet}
                  onChange={(e) => setAddrStreet(e.target.value)}
                  placeholder="详细街道门牌号"
                  className="input-field flex-1 bg-surface-subtle border border-line rounded-xs px-sm py-xs text-body-sm text-ink"
                />
                <button
                  type="button"
                  disabled={addingAddr}
                  onClick={handleAddAddr}
                  className="pressable trans-state bg-obsidian-dark hover:bg-obsidian-hover disabled:opacity-65 text-light-on-primary rounded-xs px-md py-xs text-label-md font-semibold inline-flex items-center gap-xs whitespace-nowrap cursor-pointer"
                >
                  {addingAddr && <SpinnerIcon className="text-xs" />}
                  <span>{addingAddr ? '添加中' : '添加'}</span>
                </button>
              </div>
            </div>
          </CollapsePanel>
        </div>
      )}

      {pTab === 'pref' && (
        <div key="pref" className="anim-panel-expand bg-card border border-line rounded-sm p-md flex flex-col gap-sm mt-xs">
          <div className="flex items-center justify-between">
            <span className="text-title-sm text-ink font-semibold">
              {getText('prefTitle', '点餐默认口味偏好')}
            </span>
            <span className="text-label-sm text-ink-secondary">下单自动附带备注</span>
          </div>
          <div className="grid grid-cols-3 gap-xs">
            {ALL_PREFS.map((p) => {
              const on = state.tastePrefs.includes(p);
              const popCount = prefPopKeys[p] || 0;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setPrefPopKeys((prev) => ({ ...prev, [p]: (prev[p] || 0) + 1 }));
                    onToggleTastePref(p);
                  }}
                  className={`pressable trans-state px-sm py-sm rounded-xs text-label-md border text-center cursor-pointer ${
                    on
                      ? 'bg-obsidian-dark text-light-on-primary border-obsidian-dark font-semibold'
                      : 'bg-surface-subtle text-ink-secondary border-line hover:text-ink'
                  }`}
                >
                  <span
                    key={`${p}-${popCount}`}
                    className={popCount > 0 ? 'anim-pop-feedback inline-block' : 'inline-block'}
                  >
                    {p}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDeleteAddr !== null}
        title="删除常用地址"
        description={`确定删除「${pendingDeleteAddr?.label ?? ''} · ${pendingDeleteAddr?.text ?? ''}」吗？`}
        confirmLabel="确认删除"
        onCancel={() => setPendingDeleteAddr(null)}
        onConfirm={() => {
          const target = pendingDeleteAddr;
          setPendingDeleteAddr(null);
          if (target) void handleDeleteAsync(target.id);
        }}
      />
    </div>
  );
};
