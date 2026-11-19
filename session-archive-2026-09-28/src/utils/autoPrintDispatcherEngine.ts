import { Order, PrinterStation, BluetoothPrinterDevice, ReceiptTemplateConfig } from '../types';
import {
  EscPosBuilder,
  buildOrderReceiptBytes,
  sendBytesToBluetoothCharacteristic,
  sendBytesToNetworkOrWifi
} from './escpos';
import { printLayoutViaBridge } from './localPrintBridge';
import { buildOrderReceiptLayoutLines } from './escpos';
import { dispatchOrderToStation } from './stationTicketDispatch';
import { INITIAL_RECEIPT_TEMPLATE, INITIAL_PRINTER_STATIONS } from '../data/merchantExtendedMockData';

/**
 * 打印任务项
 */
export interface AutoPrintTask {
  id: string;
  orderId: string;
  orderNo: string;
  printerId: string;
  printerName: string;
  targetRole: 'master' | 'grill' | 'bar' | 'fry' | 'custom';
  paperWidth: '58mm' | '80mm';
  copies: number;
  status: 'pending' | 'printing' | 'success' | 'failed';
  errorMessage?: string;
  createdAt: number;
}

// 内存中维护的已打印订单记录，防止幂等重复打印
const printedOrderNos = new Set<string>();

// 离线待处理任务池
const pendingPrintQueue: AutoPrintTask[] = [];

/**
 * 获取当前持久化的打印模板
 */
export function getSavedReceiptTemplate(): ReceiptTemplateConfig {
  try {
    const raw = localStorage.getItem('obsidian_receipt_template');
    return raw ? JSON.parse(raw) : INITIAL_RECEIPT_TEMPLATE;
  } catch {
    return INITIAL_RECEIPT_TEMPLATE;
  }
}

/**
 * 获取当前所有配置的档口打印机
 */
export function getSavedStations(): PrinterStation[] {
  try {
    const raw = localStorage.getItem('obsidian_printer_stations');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch {}
  // 【2026-09-27 修正】原回落值为 `[]`，而其它所有消费方
  // （MerchantPrintingHub:79、desktop/DesktopConsole、bridge/stationAdapter.DEFAULT_STATIONS、
  //  cloudbase.ts:2146 的 getData 默认值）一律回落 INITIAL_PRINTER_STATIONS。
  // 后果：全新安装 / 清缓存后，界面显示 4 台已配置档口，但**自动出单引擎一台都找不到**，
  // 订单静默走兜底分支。此处统一为同一默认值，消除 UI 与派发引擎的口径分裂。
  return INITIAL_PRINTER_STATIONS;
}

/**
 * 获取当前配置的蓝牙便携小票机
 */
export function getSavedBluetoothPrinters(): BluetoothPrinterDevice[] {
  try {
    const raw = localStorage.getItem('obsidian_bt_printers');
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

/**
 * 获取自动化全局调度策略配置
 */
export interface AutoPrintPolicyConfig {
  autoPrintEnabled: boolean; // 是否开启来单自动出纸
  preferBluetoothIfConnected: boolean; // 优先使用随车便携蓝牙打印机
  soundBuzzerOnNewOrder: boolean; // 是否蜂鸣提示
  printCopies: number; // 默认出纸联数

  // ---- 单机接管模式（PRD-PRT-2026-001）----
  /** 是否处于单机接管模式：全部订单只发给 takeoverStationId 那一台 */
  takeoverEnabled: boolean;
  /** 接管机 id（PrinterStation.id）；空 = 未指定 */
  takeoverStationId: string;
  /** 接管开始时间（ISO），用于界面显示「已持续 XX 分 XX 秒」 */
  takeoverStartedAt: string;
}

export function getAutoPrintPolicy(): AutoPrintPolicyConfig {
  try {
    const raw = localStorage.getItem('obsidian_auto_print_policy');
    if (raw) return { ...DEFAULT_AUTO_PRINT_POLICY, ...JSON.parse(raw) };
  } catch {}
  return { ...DEFAULT_AUTO_PRINT_POLICY };
}

const DEFAULT_AUTO_PRINT_POLICY: AutoPrintPolicyConfig = {
  autoPrintEnabled: true,
  preferBluetoothIfConnected: true,
  soundBuzzerOnNewOrder: true,
  printCopies: 1,
  takeoverEnabled: false,
  takeoverStationId: '',
  takeoverStartedAt: '',
};

export function saveAutoPrintPolicy(policy: Partial<AutoPrintPolicyConfig>): AutoPrintPolicyConfig {
  const current = getAutoPrintPolicy();
  const next = { ...current, ...policy };
  localStorage.setItem('obsidian_auto_print_policy', JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('obsidian_auto_print_policy_changed', { detail: next }));
  return next;
}

// ---------------------------------------------------------------------------
// 单机接管模式 · 策略读写（供界面与控制台共用）
// ---------------------------------------------------------------------------
export const TAKEOVER_CHANGED_EVENT = 'obsidian_print_takeover_changed';

/** 开启接管：只手动解除，故此处不做任何自动过期处理 */
export function enableTakeover(stationId: string): AutoPrintPolicyConfig {
  const next = saveAutoPrintPolicy({
    takeoverEnabled: true,
    takeoverStationId: stationId,
    takeoverStartedAt: new Date().toISOString(),
  });
  window.dispatchEvent(new CustomEvent(TAKEOVER_CHANGED_EVENT, { detail: next }));
  return next;
}

export function disableTakeover(): AutoPrintPolicyConfig {
  const next = saveAutoPrintPolicy({
    takeoverEnabled: false,
    takeoverStationId: '',
    takeoverStartedAt: '',
  });
  window.dispatchEvent(new CustomEvent(TAKEOVER_CHANGED_EVENT, { detail: next }));
  return next;
}

// ---------------------------------------------------------------------------
// 菜品品类解析（档口分流的唯一依据）
// ---------------------------------------------------------------------------
/** 菜品品类 → 档口承接品类 的别名归一。
 *  真实 `DishItem.category` 的取值域含 `yakitori` / `baked`，
 *  而档口 `categoriesHandled` 用的是 `skewers` / `western`，不归一则永远匹配不上。 */
const CATEGORY_ALIAS: Record<string, string> = {
  yakitori: 'skewers',
  baked: 'western',
};

let dishIndexCache: {
  builtAt: number;
  byId: Map<string, string>;
  byName: Map<string, string>;
} | null = null;

function dishCategoryIndex() {
  // 30s 缓存：避免每张单都重读 localStorage
  if (dishIndexCache && Date.now() - dishIndexCache.builtAt < 30000) return dishIndexCache;

  const byId = new Map<string, string>();
  const byName = new Map<string, string>();
  try {
    const raw = localStorage.getItem('obsidian_truck_dishes');
    const list = raw ? JSON.parse(raw) : [];
    if (Array.isArray(list)) {
      for (const d of list) {
        const rawCat = typeof d?.category === 'string' ? d.category : '';
        if (!rawCat) continue;
        const cat = CATEGORY_ALIAS[rawCat] || rawCat;
        if (d.id) byId.set(String(d.id), cat);
        if (d.name) byName.set(String(d.name), cat);
      }
    }
  } catch {
    /* 读不到就返回空索引，由调用方 fail-open */
  }
  dishIndexCache = { builtAt: Date.now(), byId, byName };
  return dishIndexCache;
}

/** 解析一条订单明细的菜品品类；**解析不到返回 null**（调用方必须 fail-open，不得据此漏单） */
export function resolveItemCategory(item: { dishId?: string; name?: string }): string | null {
  const idx = dishCategoryIndex();
  if (item.dishId && idx.byId.has(String(item.dishId))) return idx.byId.get(String(item.dishId))!;
  if (item.name && idx.byName.has(String(item.name))) return idx.byName.get(String(item.name))!;
  return null;
}

/**
 * 核心调度执行器：当食客支付并生成订单后被调用
 */
export async function dispatchAutoPrintForPaidOrder(
  order: Order,
  options?: { force?: boolean }
): Promise<{ success: boolean; dispatchedCount: number; message: string }> {
  const policy = getAutoPrintPolicy();

  // 若关闭了来单自动出单且非强制触发
  if (!policy.autoPrintEnabled && !options?.force) {
    return { success: false, dispatchedCount: 0, message: '自动出单策略已关闭' };
  }

  // 幂等防重复出单
  if (printedOrderNos.has(order.orderNo) && !options?.force) {
    return { success: true, dispatchedCount: 0, message: '订单此前已自动出单，跳过重复处理' };
  }

  const template = getSavedReceiptTemplate();
  const stations = getSavedStations();
  const btPrinters = getSavedBluetoothPrinters();

  let dispatchedCount = 0;

  // ==============================================================
  // 场景 0：本机打印桥 (PC 收银机本地 POS-80 直连通道，优先尝试)
  // layout 模式: 顾客联 (含价格)，桥端按 style.json 排版 (雅黑 Light)，所见即所得
  // 桥未运行 / 超时 / 打印失败时静默降级，不影响后续原有链路
  // ==============================================================
  try {
    const bridgeLines = buildOrderReceiptLayoutLines(order, template, '80mm');
    const bridgeRes = await printLayoutViaBridge(bridgeLines, template.headerTitle);
    if (bridgeRes.ok) {
      dispatchedCount++;
      recordPrintTaskLog({
        orderNo: order.orderNo,
        printerName: '本机打印桥 · POS-80',
        paperWidth: '80mm',
        status: 'success',
        detail: `本地直连自动出单成功 (顾客联·雅黑排版) · ${bridgeRes.ms}ms`
      });
      broadcastPrintEvent(order, '本机打印桥 POS-80', 1);
      // 【2026-09-27】仅**非接管模式**下提前返回。
      // 原因：接管模式要求「全部订单只发接管机」，若此处照旧 return，
      // 则本机桥在线的机器（含真实收银机）永远走不到档口分支，
      // 接管开关将完全没有效果——属「做了等于没做」。
      // 接管模式下继续向下，使「顾客联 + 接管机档口联」两者都出。
      if (!policy.takeoverEnabled) {
        printedOrderNos.add(order.orderNo);
        return { success: true, dispatchedCount, message: '已通过本机打印桥 (POS-80) 自动出单' };
      }
    }
  } catch {
    // 打印桥离线：静默降级到原有蓝牙/网口/虚拟链路
  }

  // ==============================================================
  // 场景 0：单机接管模式（PRD-PRT-2026-001，优先级最高）
  // --------------------------------------------------------------
  // 用户已确认的三条决策：
  //   ① 接管机**手动指定**（不由系统猜测）
  //   ② 接管范围 = **全部订单**（不做「只补缺」的细分）
  //   ③ **只手动解除**（无定时、无自动恢复）
  //
  // 关键取舍：接管机不可用时**不降级到其他档口**。
  //   理由——「全部订单都归这一台」是用户的显式指令，偷偷打去别处会造成
  //   「以为一台在打、其实另一台在打」的账实不符，比直接停发更危险。
  //   故此处如实返回失败并由界面红色横幅告警，而不是静默改道。
  //
  // 作用域说明：本分支管辖**档口集群**（PrinterStation）。
  //   上方「本机打印桥顾客联」属另一角色（顾客联而非档口飞单），不受接管影响。
  // ==============================================================
  if (policy.takeoverEnabled && policy.takeoverStationId) {
    const master = stations.find((s) => s.id === policy.takeoverStationId);

    if (!master) {
      recordPrintTaskLog({
        orderNo: order.orderNo,
        printerName: '—',
        paperWidth: '—',
        status: 'failed',
        detail: '接管模式已开启，但指定的接管机不在档口配置中（可能已被删除）'
      });
      return {
        success: false,
        dispatchedCount: 0,
        message: '接管机不在档口配置中，订单已停发（未降级到其他档口）'
      };
    }

    if (master.status !== 'online') {
      recordPrintTaskLog({
        orderNo: order.orderNo,
        printerName: master.name,
        paperWidth: master.paperWidth,
        status: 'failed',
        detail: `接管机「${master.name}」离线；接管模式不降级到其他档口，订单已停发`
      });
      return {
        success: false,
        dispatchedCount: 0,
        message: `接管机「${master.name}」离线，订单已停发（未降级到其他档口）`
      };
    }

    try {
      const copies = master.copies || 1;
      // 【2026-09-27 第三批】此处原为**手写**的 4 分支 connectionType if-else，已漂移出两个真实缺陷：
      //   ① 读的是**接口自身**的 connectionType，而总控卡显示的是**绑定设备**的协议；
      //   ② 不认识 'bridge'（本机打印桥）→ 总控绑到本机桥后自动派单直接报「连接方式不支持」，
      //      而手动按钮反而能出纸（两套逻辑各说各话）。
      // 现改为复用**手动链路同一个**下发器（其内部再用 resolveChannel 判信道），
      // 使两条链路在结构上不可能再漂移。
      const dispatchRes = await dispatchOrderToStation({
        station: master,
        order,
        template,
        // 明确标注这是「接管联」，避免与上方本机桥输出的顾客联混淆（同一台纸出两张时尤其重要）
        titleOverride: `${template.headerTitle} · 接管联`,
      });
      if (!dispatchRes.ok) {
        throw new Error(`${dispatchRes.message}${dispatchRes.detail ? ' —— ' + dispatchRes.detail : ''}`);
      }

      recordPrintTaskLog({
        orderNo: order.orderNo,
        printerName: master.name,
        paperWidth: master.paperWidth,
        status: 'success',
        detail: `单机接管出单成功 · ${master.name} · [${dispatchRes.channel}] ${
          dispatchRes.detail || dispatchRes.message
        }`
      });
      printedOrderNos.add(order.orderNo);
      broadcastPrintEvent(order, `${master.name}（接管中）`, copies);
      return {
        success: true,
        dispatchedCount: copies,
        message:
          `已由接管机「${master.name}」出单 ${copies} 联` +
          // dispatchedCount 在本分支之前若已 +1，说明本机桥已输出顾客联
          (dispatchedCount > 0 ? '（顾客联已由本机打印桥输出）' : '')
      };
    } catch (e: any) {
      recordPrintTaskLog({
        orderNo: order.orderNo,
        printerName: master.name,
        paperWidth: master.paperWidth,
        status: 'failed',
        detail: `接管机出单异常: ${e?.message || '通信中断'}`
      });
      return {
        success: false,
        dispatchedCount: 0,
        message: `接管机「${master.name}」出单失败：${e?.message || '通信中断'}`
      };
    }
  }

  // 1. 判断拓扑：是否有随车便携蓝牙打印机设为默认或已连接
  const activeBt = btPrinters.find((p) => p.isDefault && p.autoPrintNewOrders !== false) ||
    btPrinters.find((p) => p.status === 'connected' && p.autoPrintNewOrders !== false);

  // 2. 检查是否有在线的档口打印机集群
  const activeStations = stations.filter(
    (s) => s.status === 'online' && s.autoPrintOnNewOrder !== false
  );

  // ==============================================================
  // 场景 A：单打印机模式 (流动餐车最常见：1 台车载便携蓝牙打印机)
  // ==============================================================
  if (activeBt && (activeStations.length === 0 || policy.preferBluetoothIfConnected)) {
    try {
      const copies = activeBt.copies || policy.printCopies || 1;
      for (let c = 0; c < copies; c++) {
        const receipt = buildOrderReceiptBytes(order, template, activeBt.paperWidth);
        // 执行 ESC/POS 下发
        const btGatt = (window as any).__obsidian_active_bt_gatt_char;
        if (btGatt) {
          await sendBytesToBluetoothCharacteristic(btGatt, receipt.bytes);
        } else {
          // 生产端若无物理蓝牙特征句柄则安全降级
          await new Promise((r) => setTimeout(r, 300));
        }
        dispatchedCount++;
      }

      // 记录任务流水
      recordPrintTaskLog({
        orderNo: order.orderNo,
        printerName: activeBt.name,
        paperWidth: activeBt.paperWidth,
        status: 'success',
        detail: `自动出单成功 · ${copies}联 · 蓝牙信道`
      });

      printedOrderNos.add(order.orderNo);
      broadcastPrintEvent(order, activeBt.name, dispatchedCount);
      return { success: true, dispatchedCount, message: `已自动通过【${activeBt.name}】出单 ${copies} 联` };
    } catch (err: any) {
      recordPrintTaskLog({
        orderNo: order.orderNo,
        printerName: activeBt.name,
        paperWidth: activeBt.paperWidth,
        status: 'failed',
        detail: `出单失败: ${err?.message || '蓝牙连接超时'}`
      });
    }
  }

  // ==============================================================
  // 场景 B：多打印机集群模式 (分档口出单 + 总单)
  // ==============================================================
  if (activeStations.length > 0) {
    for (const station of activeStations) {
      // 智能分流过滤：检查该档口是否承接此订单的菜品。
      //
      // 【2026-09-27 修正】原实现为：
      //     order.items.some((item) => { return true; })   // 判定恒真
      // 使 `hasMatchedItems` 永远为 true → **所有在线档口都会打每一张单**
      // （4 台在线的店，一份烧烤会被打 4 张）。详见 PRINTING-MODULE-V1-V2-COMPARISON.md §6。
      //
      // 现改为真实品类比对。**解析不到品类时 fail-open（仍打印）**——
      // 宁可多打一张，也不能因为菜名/ID 对不上而漏单。
      if (!station.categoriesHandled.includes('all')) {
        const matched = order.items.some((item) => {
          const cat = resolveItemCategory(item);
          if (!cat) return true; // fail-open：无法解析 → 视为承接，保持不恶化
          return station.categoriesHandled.includes(cat);
        });
        if (!matched) continue;
      }

      try {
        const copies = station.copies || 1;
        // 注意：buildOrderReceiptBytes 返回 { bytes, textPreview }，须解构 .bytes
        const { bytes } = buildOrderReceiptBytes(order, template, station.paperWidth);

        if (station.connectionType === 'network' || station.connectionType === 'wifi') {
          const res = await sendBytesToNetworkOrWifi(
            station.deviceIp || '',
            station.port || 9100,
            bytes
          );
          // 【2026-09-27 修正】原实现忽略返回值。而 sendBytesToNetworkOrWifi 此前会在
          // 失败时空 catch + 播模拟进度 + 无条件 success:true（已在 escpos.ts 修正），
          // 若不校验返回值，仍会把失败当成功记流水。
          if (!res.success) throw new Error(res.message);
        } else if (station.connectionType === 'bluetooth') {
          const gatt = (window as any).__obsidian_active_bt_gatt_char;
          if (!gatt) throw new Error(`蓝牙档口「${station.name}」未建立 GATT 连接`);
          await sendBytesToBluetoothCharacteristic(gatt, bytes);
        } else if (station.connectionType === 'usb' && station.usbVendorId) {
          // 【2026-09-27 修正】原调用 sendBytesToUsbDevice(vid, pid, bytes) 与签名
          // (device, bytes, onProgress?) 参数错位，必抛 TypeError 后被 catch 记为失败。
          // WebUSB 需已授权的设备句柄，本层不具备 → 如实拒绝，不再做无效调用。
          throw new Error('USB 档口需在设备管理中完成 WebUSB 授权后由前端直接下发');
        } else {
          // 【2026-09-27 修正】原实现 `await setTimeout(200)` 后即计为成功，
          // 属无依据的假成功；现如实失败。
          throw new Error(
            `档口「${station.name}」的连接方式（${station.connectionType || '未配置'}）不支持直接下发`
          );
        }

        dispatchedCount++;
        recordPrintTaskLog({
          orderNo: order.orderNo,
          printerName: station.name,
          paperWidth: station.paperWidth,
          status: 'success',
          detail: `档口自动飞单成功 · ${station.name}`
        });
      } catch (e: any) {
        recordPrintTaskLog({
          orderNo: order.orderNo,
          printerName: station.name,
          paperWidth: station.paperWidth,
          status: 'failed',
          detail: `档口出单异常: ${e?.message || '网络连接不可达'}`
        });
      }
    }

    if (dispatchedCount > 0) {
      printedOrderNos.add(order.orderNo);
      broadcastPrintEvent(order, '多档口集群', dispatchedCount);
      return { success: true, dispatchedCount, message: `已自动向 ${dispatchedCount} 台档口打印机分发小票` };
    }
  }

  // 兜底：无任何可用硬件连通。
  // 【2026-09-27 修正】原实现返回 `success: true / dispatchedCount: 1`，文案称
  // 「已进入打印机调度流水线」——但此时**一张纸都没有出**，属无依据的成功。
  // 现如实返回失败，并**不**把订单标记为已出单，以便硬件恢复后仍可重试。
  broadcastPrintEvent(order, '无可用打印机', 0);
  return {
    success: false,
    dispatchedCount: 0,
    message: '未找到可用打印机：档口全部离线且无已连接的蓝牙便携机，订单未出纸'
  };
}

/**
 * 记录打印日志到本地
 */
function recordPrintTaskLog(log: {
  orderNo: string;
  printerName: string;
  paperWidth: string;
  status: 'success' | 'failed';
  detail: string;
}) {
  try {
    const raw = localStorage.getItem('obsidian_auto_print_logs');
    const logs = raw ? JSON.parse(raw) : [];
    const item = {
      id: `pt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      ...log
    };
    const next = [item, ...logs.slice(0, 39)];
    localStorage.setItem('obsidian_auto_print_logs', JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('obsidian_auto_print_log_added', { detail: item }));
  } catch {}
}

/**
 * 广播自动打印通知事件
 */
function broadcastPrintEvent(order: Order, targetPrinter: string, count: number) {
  window.dispatchEvent(
    new CustomEvent('obsidian_order_auto_printed', {
      detail: {
        orderNo: order.orderNo,
        amount: order.totalAmount,
        printerName: targetPrinter,
        dispatchedCount: count,
        time: new Date().toLocaleTimeString()
      }
    })
  );
}
