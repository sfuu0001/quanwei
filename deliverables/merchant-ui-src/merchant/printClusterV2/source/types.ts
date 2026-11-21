export type PrinterStatus =
  | 'PRINTING'
  | 'STANDBY'
  | 'LOW_PAPER'
  | 'GAP_LOCKED'
  | 'OFFLINE'
  /** 真正的空槽位（无任何分单规则）—— 矩阵渲染为「配对新打印机」占位卡 */
  | 'IDLE_SLOT'
  /**
   * 虚拟打印接口已定义分单规则、但尚未链接真实打印机。
   * 与 IDLE_SLOT 的区别：**它是一个有效的接口**（承接品类已配置），
   * 只是物理层还没接机器，派发给它的订单在该接口排队。
   * （2026-09-27 网络模型对齐后新增，PRD-PRT-2026-001）
   */
  | 'UNBOUND';

export interface PrinterNode {
  id: string; // e.g. "01#"
  name: string; // e.g. "01# 后厨炭烤主档"
  tag: string; // e.g. "POS-80 LAN"
  type: 'kitchen' | 'pos' | 'drink' | 'label' | 'portable' | 'slot';
  protocol: string; // e.g. "TCP-IP 9100", "BLE 5.2 DIRECT"
  address: string; // e.g. "192.168.1.105:9100" or "MAC DC:0D:30:8F:A2:11"
  status: PrinterStatus;
  statusLabel: string; // e.g. "工作中 · PRINTING"
  paperRemaining: number; // percentage 0-100
  paperRemainingText: string; // e.g. "78% 充足"
  paperSpec: string; // e.g. "80mm 全切带留底"
  tempOrDarkness: string; // e.g. "38.5 °C (防油烟加固)"
  strokeOrBattery: string; // e.g. "42,810 / 150万次"
  rollCountDesc: string; // e.g. "78% (健康)"
  speedOrRssi: string; // e.g. "当前出纸速度: 220mm/s · 切刀步进就绪"
  activeJob?: string; // e.g. "JOB #8841-A"
  isBuzzerActive?: boolean;
  isPairing?: boolean;
  baudRate?: string;
  cutterMode?: string;
  darknessIndex?: number;

  // ---- 以下为「接真实数据」新增字段（由 bridge/stationAdapter.ts 填充）----
  // 源工程字段一律保留，新增字段可选，缺省时界面按「未配置」渲染而非编造。
  /** 拆单语义：该档口负责的菜品品类中文标签，如「烧烤串类 · 西式简餐」 */
  categoriesLabel?: string;
  /** 是否来单自动出纸（真实策略字段） */
  autoPrintOnNewOrder?: boolean;
  /** 该节点是否由真实设备映射而来（false/undefined = 空闲槽位或无从属设备） */
  boundToRealDevice?: boolean;
}

export interface TelemetryLog {
  id: string;
  timestamp: string;
  tag: string;
  tagColor: string;
  message: string;
}

export interface ScannedDevice {
  id: string;
  name: string;
  description: string;
  mac: string;
  rssi: number;
  type: 'ble' | 'wifi' | 'serial';
}
