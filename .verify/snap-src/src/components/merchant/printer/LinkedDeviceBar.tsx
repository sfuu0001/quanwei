/**
 * 已链接设备常驻区
 * 编号: OPT-PRT-2026-002 · 批次六（可视化界面）· 设计 §6
 * ---------------------------------------------------------------------------
 * 打开任何扫描/握手界面时，顶部**恒显示**当前已链接的设备，用户不用先猜"我连过什么"。
 *
 * 复用既有的两层链接态（`linkedPrinterStore`）：
 *   · registered（持久）—— 只要在列表里就常驻，**绝不静默消失**
 *   · isSessionAvailable（内存会话）—— 蓝牙 / WebUSB / Web Serial 的授权刷新即失效
 *
 * 铁律：会话失效必须**显式标注**（「授权已失效，点击重新握手」），
 *       既不能静默消失，也不能显示成还在用。
 *
 * 视觉遵循 AGENTS §5：h-8、rounded-xl 容器、白底、三位一体同色 + ring-1.5，
 * 微标 `text-[11px] font-bold px-2 py-0.5 rounded-full leading-none`，无 font-mono。
 */
import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Printer, ShieldCheck, ShieldAlert, RefreshCw } from 'lucide-react';
import type { LinkedPrinterDevice } from '../../../types/linkedPrinter';
import { deviceLabel, requiresUserGrant } from '../../../types/linkedPrinter';
import {
  getLinkedPrinters,
  isSessionAvailable,
  stationsReferencingDevice,
} from '../../../utils/linkedPrinterStore';
import {
  PROTOCOL_GROUP_LABEL,
  groupDevicesByProtocol,
  type StationRef,
} from './interfaceMatrixShared';

export interface LinkedDeviceBarProps {
  /** 档口（虚拟接口）清单，用于「被 N 个虚拟接口引用」；不传则自动读本地真源 */
  stations?: StationRef[];
  /** 点击「重新握手」的回调（蓝牙 / USB / 串口需要用户手势，由上层接管绑定流程） */
  onRehandshake?: (device: LinkedPrinterDevice) => void;
  /** 手动刷新一次列表（默认读 localStorage 真源） */
  devices?: LinkedPrinterDevice[];
}

const COUNT_BADGE =
  'text-[11px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0 whitespace-nowrap';

export const LinkedDeviceBar: React.FC<LinkedDeviceBarProps> = ({
  stations,
  onRehandshake,
  devices,
}) => {
  const list = devices ?? getLinkedPrinters();
  const groups = groupDevicesByProtocol(list);

  /** 引用计数：与移除守卫 `stationsReferencingDevice` 共用一处实现，口径不会漂移 */
  const refCountOf = (id: string): number =>
    stations ? stationsReferencingDevice(id, list, stations).length : 0;

  const orphans = stations ? list.filter((d) => refCountOf(d.id) === 0) : [];
  const referenced = stations ? list.filter((d) => refCountOf(d.id) > 0) : list;

  return (
    <div className="rounded-xl bg-white border border-neutral-200/90 shadow-2xs px-3 py-2.5">
      {/* 单排：标题胶囊 + 分组计数（严格 flex-nowrap justify-between） */}
      <div className="flex flex-nowrap items-center justify-between gap-2 min-w-0">
        <div className="flex flex-nowrap items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-white border border-neutral-900 shrink-0">
            <Printer className="w-3.5 h-3.5 text-neutral-950 shrink-0" />
            <span className="text-xs font-bold tracking-tight text-neutral-950 whitespace-nowrap">
              已链接设备常驻区
            </span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
          </span>
          <span className="text-[11px] font-bold text-neutral-800 whitespace-nowrap shrink-0">
            已链接 {list.length} 台
          </span>
        </div>

        {groups.length > 0 ? (
          <div className="flex flex-wrap items-center justify-end gap-1 min-w-0">
            {groups.map((g) => (
              <span
                key={g.protocol}
                className={`${COUNT_BADGE} bg-neutral-900/[0.07] text-neutral-700 border border-neutral-200/80 tabular-nums`}
              >
                {PROTOCOL_GROUP_LABEL[g.protocol]} {g.count}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-[11px] text-neutral-400 whitespace-nowrap shrink-0">
            未获取到已链接设备
          </span>
        )}
      </div>

      {list.length === 0 ? (
        <p className="mt-2 text-[11px] leading-snug text-neutral-500">
          当前没有任何已链接设备。可先在下方发起扫描，或从「本机打印桥」页签登记一台 ——
          此处不会为了填充界面而显示任何演示设备。
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap items-stretch gap-1.5">
          <AnimatePresence initial={false}>
            {referenced.map((d) => (
              <DeviceChip
                key={d.id}
                device={d}
                refCount={refCountOf(d.id)}
                refKnown={!!stations}
                onRehandshake={onRehandshake}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* 孤儿设备：未绑定任何虚拟接口，单独归堆提示（设计 §6） */}
      {orphans.length > 0 && (
        <div className="mt-2 rounded-lg border border-dashed border-neutral-300 bg-neutral-50/60 px-2.5 py-2">
          <p className="text-[11px] font-bold text-neutral-700">
            以下 {orphans.length} 台设备尚未被任何档口使用
          </p>
          <div className="mt-1.5 flex flex-wrap items-stretch gap-1.5">
            {orphans.map((d) => (
              <DeviceChip
                key={d.id}
                device={d}
                refCount={0}
                refKnown
                onRehandshake={onRehandshake}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface DeviceChipProps {
  device: LinkedPrinterDevice;
  refCount: number;
  /** 上层是否提供了档口清单；未提供时不显示引用计数（显示「未获取」而不是编造 0） */
  refKnown: boolean;
  onRehandshake?: (device: LinkedPrinterDevice) => void;
}

const DeviceChip: React.FC<DeviceChipProps> = ({ device, refCount, refKnown, onRehandshake }) => {
  const sessionOk = isSessionAvailable(device.id);
  const needsGrant = requiresUserGrant(device.protocol);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.15 }}
      className="flex flex-nowrap items-center gap-1.5 h-8 px-2.5 rounded-lg border border-neutral-200/90 bg-white shadow-2xs min-w-0 max-w-full"
    >
      <Printer className="w-3.5 h-3.5 shrink-0 text-neutral-400" />
      <span className="text-[11px] font-bold text-neutral-900 truncate min-w-0">
        {deviceLabel(device)}
      </span>

      <span className={`${COUNT_BADGE} bg-neutral-900/[0.07] text-neutral-600`}>
        {PROTOCOL_GROUP_LABEL[device.protocol]}
      </span>

      {/* 会话态：授权失效必须显式、可点击重新握手，绝不静默消失也绝不假装还在用 */}
      {sessionOk ? (
        <span
          className={`${COUNT_BADGE} bg-emerald-50 text-emerald-700 border border-emerald-200/80`}
        >
          <ShieldCheck className="w-3 h-3 inline-block mr-0.5 align-[-1px]" />
          会话有效
        </span>
      ) : needsGrant ? (
        <button
          type="button"
          onClick={() => onRehandshake?.(device)}
          className={`${COUNT_BADGE} flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-300/80 ring-1.5 ring-amber-500/15 hover:bg-amber-100/70 touch-manipulation`}
        >
          <ShieldAlert className="w-3 h-3 shrink-0" />
          <span>授权已失效，点击重新握手</span>
        </button>
      ) : (
        <span className={`${COUNT_BADGE} bg-neutral-50 text-neutral-500 border border-neutral-200/80`}>
          <RefreshCw className="w-3 h-3 inline-block mr-0.5 align-[-1px]" />
          本会话未握手
        </span>
      )}

      {/* 引用计数：与移除守卫同源；拿不到档口清单时如实说「未获取」 */}
      <span
        className={`${COUNT_BADGE} ${
          refKnown && refCount === 0
            ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
            : 'bg-neutral-900/[0.07] text-neutral-600 border border-neutral-200/80'
        } tabular-nums`}
      >
        {refKnown ? `被 ${refCount} 个虚拟接口引用` : '引用数未获取'}
      </span>
    </motion.div>
  );
};

export default LinkedDeviceBar;
