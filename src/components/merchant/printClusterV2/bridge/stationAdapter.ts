/**
 * 档口打印集群 · 真实数据适配层（共享）
 * ---------------------------------------------------------------------------
 * 来源：从 `desktop/DesktopConsole.tsx:30-121` 抽出，供真实外壳与新版界面共用，
 *       避免两份适配逻辑各自漂移。
 *
 * 铁律（继承自 desktop/ 的原始设计）：
 *   两侧字段几乎不重叠，所有缺失字段一律「**明确降级**」而不是编造数值。
 *   —— 真实设备没有「纸量百分比」，就用 0/100 表达二态并写明文案，不伪造 78%。
 */
import type { PrinterStation } from '../../../../types';
import { INITIAL_PRINTER_STATIONS } from '../../../../data/merchantExtendedMockData';
import type { PrinterNode, PrinterStatus } from '../source/types';

/** 真实工程默认站点（无配置时的回落，非伪造） */
export const DEFAULT_STATIONS: PrinterStation[] = INITIAL_PRINTER_STATIONS;

// ---------------------------------------------------------------------------
// ① 档口类型映射
// ---------------------------------------------------------------------------
const STATION_TYPE_MAP: Record<string, PrinterNode['type']> = {
  grill: 'kitchen',
  kitchen: 'kitchen',
  fry: 'kitchen', // 真实工程存在 'fry'，原 desktop 适配器漏配会静默降级为 pos
  bar: 'drink',
  drink: 'drink',
  pos: 'pos',
  cashier: 'pos',
  label: 'label',
  rider: 'portable',
  portable: 'portable',
};

// ---------------------------------------------------------------------------
// ② 拆单语义：菜品品类 → 中文标签（新版界面「拆单打印」的核心业务字段）
// ---------------------------------------------------------------------------
export const CATEGORY_LABELS: Record<string, string> = {
  all: '全部品类',
  skewers: '烧烤串类',
  western: '西式简餐',
  drinks: '冷饮特调',
  desserts: '甜品',
  snacks: '小吃炸物',
  mains: '主食',
  // 【2026-11-09】新增品类
  noodles: '面食',
  steamed: '蒸炖',
  claypot: '焗煲',
  yakitori: '日式烧鸟',
  baked: '芝士焗物',
};

/** 该档口负责的品类（拆单依据）。`['all']` 表示接全部单 */
export function categoriesLabel(s: PrinterStation): string {
  const list = Array.isArray(s.categoriesHandled) ? s.categoriesHandled : [];
  if (list.length === 0) return '未配置品类';
  if (list.includes('all')) return '全部品类';
  return list.map((c) => CATEGORY_LABELS[c] || c).join(' · ');
}

/** 是否承接指定菜品品类（与 autoPrintDispatcherEngine.ts:208 同源判定） */
export function handlesCategory(s: PrinterStation, category: string): boolean {
  const list = Array.isArray(s.categoriesHandled) ? s.categoriesHandled : [];
  return list.includes('all') || list.includes(category);
}

// ---------------------------------------------------------------------------
// ③ 信道与地址
// ---------------------------------------------------------------------------
export function protocolOf(s: PrinterStation): string {
  const port = s.port ?? 9100;
  switch (s.connectionType) {
    case 'network':
      return `TCP-IP ${port}`;
    case 'wifi':
      return 'WiFi 2.4G/5G';
    case 'bluetooth':
      return 'BLE 5.2 DIRECT';
    case 'usb':
      return 'USB 虚拟串口';
    case 'bridge':
      return '本机打印桥 GDI';
    default:
      return '未配置信道';
  }
}

export function addressOf(s: PrinterStation): string {
  if (s.connectionType === 'bluetooth' && s.macAddress) return s.macAddress;
  // 本机打印桥：真实寻址目标是 Windows 打印队列名，必须排在 deviceIp 之前，
  // 否则接口上残留的历史 IP 会把地址栏显示成网口地址（本次断言实测踩到）。
  if (s.connectionType === 'bridge') {
    return s.windowsPrinterName ? `Windows 队列 · ${s.windowsPrinterName}` : '系统默认打印机';
  }
  if (s.deviceIp) return `${s.deviceIp}:${s.port ?? 9100}`;
  if (s.macAddress) return s.macAddress;
  return '—';
}

export function statusOf(s: PrinterStation): { status: PrinterStatus; label: string } {
  if (s.status === 'offline') return { status: 'OFFLINE', label: '离线 · OFFLINE' };
  if (s.sensorStatus?.overheated) return { status: 'GAP_LOCKED', label: '过热保护 · OVERHEAT' };
  if (s.sensorStatus?.paperOut) return { status: 'LOW_PAPER', label: '缺纸待换 · LOW PAPER' };
  if (s.status === 'warning') return { status: 'LOW_PAPER', label: '工况告警 · WARNING' };
  if (s.sensorStatus?.coverOpen) return { status: 'GAP_LOCKED', label: '上盖未合 · COVER OPEN' };
  return { status: 'STANDBY', label: '待命中 · STANDBY READY' };
}

/** 空槽：用于补足画廊最少可见卡数，**绝不伪造真实设备** */
export function idleSlot(index: number): PrinterNode {
  return {
    id: `slot-${index}`,
    name: `${String(index).padStart(2, '0')}# 空闲槽位`,
    tag: 'IDLE SLOT',
    type: 'slot',
    protocol: '—',
    address: '—',
    status: 'IDLE_SLOT',
    statusLabel: '未接入设备 · IDLE',
    paperRemaining: 0,
    paperRemainingText: '—',
    paperSpec: '—',
    tempOrDarkness: '—',
    strokeOrBattery: '—',
    rollCountDesc: '—',
    speedOrRssi: '尚未绑定硬件',
  };
}

// ---------------------------------------------------------------------------
// ④ 主适配器
// ---------------------------------------------------------------------------
/** 该虚拟接口是否已绑定真实打印机（无信道、无 IP、无 MAC = 未绑定，仍是合法的分单规则） */
export function isBoundToRealDevice(s: PrinterStation): boolean {
  return !!(s.connectionType || s.deviceIp || s.macAddress);
}

export function stationToPrinterNode(s: PrinterStation, index: number): PrinterNode {
  const st = statusOf(s);
  const paperOk = !s.sensorStatus?.paperOut;
  const bound = isBoundToRealDevice(s);
  return {
    id: s.id || `prt-${index}`,
    name: s.name || `${String(index + 1).padStart(2, '0')}# 未命名接口`,
    tag: `${s.modelBrand ? s.modelBrand.split(' ')[0] : 'POS'} ${s.paperWidth}`,
    type: STATION_TYPE_MAP[String(s.stationType)] ?? 'pos',
    protocol: bound ? protocolOf(s) : '未绑定真实机',
    address: bound ? addressOf(s) : '—',
    // 未绑定时为 UNBOUND（有效的虚拟接口，只是物理层未接机）；
    // **不可用 IDLE_SLOT**——那会让矩阵把它渲染成「配对新打印机」空槽，抹掉它的分单规则。
    status: bound ? st.status : 'UNBOUND',
    statusLabel: bound ? st.label : '未绑定真实机 · 订单在本接口排队',
    // 真实设备无「纸量百分比」字段 → 0/100 二态 + 明确文案，不编造 78%
    paperRemaining: bound && paperOk ? 100 : 0,
    paperRemainingText: !bound ? '未绑定' : paperOk ? '纸路正常' : '缺纸',
    paperSpec: `${s.paperWidth} · ${s.copies} 联`,
    tempOrDarkness: !bound ? '—' : s.sensorStatus?.overheated ? '过热保护中' : '工况正常',
    strokeOrBattery: !bound
      ? '—'
      : typeof s.batteryLevel === 'number'
        ? `电量 ${s.batteryLevel}%`
        : '市电供电',
    rollCountDesc: !bound ? '—' : paperOk ? '可用' : '需更换',
    speedOrRssi: !bound
      ? '尚未链接真实打印机'
      : typeof s.pingLatencyMs === 'number'
        ? `链路延迟 ${s.pingLatencyMs}ms`
        : '延迟未采样',
    activeJob: s.lastPrintedAt ? `最近出纸 ${s.lastPrintedAt}` : undefined,
    baudRate: '115200',
    cutterMode: s.autoPrintOnNewOrder ? '自动出单' : '手动出单',
    // 拆单语义：该虚拟接口承接的品类 = 它在分单规则里的身份
    categoriesLabel: categoriesLabel(s),
    autoPrintOnNewOrder: !!s.autoPrintOnNewOrder,
    boundToRealDevice: bound,
  };
}
