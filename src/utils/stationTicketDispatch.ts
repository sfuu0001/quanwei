/**
 * 档口出单下发器（自动派单与手动按钮的**共用信道层**）
 * 编号: PRD-PRT-2026-003 §三 3.2
 * ---------------------------------------------------------------------------
 * 为什么必须共用：
 *   `autoPrintDispatcherEngine` 的接管分支此前**手写**了 4 分支 `connectionType` if-else，
 *   于是漂移出两个真实缺陷：
 *     ① 它读的是**接口自身**的 connectionType，而总控卡显示的是**绑定设备**的协议；
 *     ② 它**不认识 `'bridge'`**（本机打印桥）→ 总控绑到本机桥后自动派单直接报
 *        「接管机的连接方式不支持直接下发」，而手动按钮反而能出纸（两套逻辑各说各话）。
 *
 * 本模块把「一张单子怎么送到某台档口」收敛为**一处实现**，信道判定复用
 * `printClusterCommands.resolveChannel`（唯一真源），因此手动与自动在结构上不可能再漂移。
 *
 * 诚实边界（延续方案 A，不降级模拟）：
 *   · GDI / 本机打印桥 —— 只能打**排版好的整张样张**，故走 layout 通道；
 *   · 网口 / WiFi —— 裸字节，经本机打印桥代连 TCP RAW；
 *   · 蓝牙 —— 需已持有 GATT 句柄（授权只在本页面会话有效）；
 *   · USB / 串口 —— **明确拒绝**并说明原因，绝不假报成功。
 */
import type { Order, PrinterStation, ReceiptTemplateConfig } from '../types';
import {
  buildOrderReceiptBytes,
  buildOrderReceiptLayoutLines,
  sendBytesToBluetoothCharacteristic,
  sendBytesToNetworkOrWifi,
} from './escpos';
import { printLayoutViaBridge, printTcpRawViaBridge } from './localPrintBridge';
import { printTicketAutoViaBridge } from './ticketPrintDispatcher';
import { resolveSchemePrinterName } from './printScheme';
import { resolveChannel, type ActionChannel } from './printClusterCommands';

export interface StationTicketResult {
  ok: boolean;
  channel: ActionChannel;
  /** 真实结论（成功/拒绝/失败三种都由它承载） */
  message: string;
  /** 补充：真实测量值或下一步可行路径 */
  detail?: string;
}

/** 拿到可写的蓝牙 GATT 特征（控制面约定：登录后写入全局句柄） */
function activeBtHandle(): unknown {
  return (window as unknown as { __obsidian_active_bt_gatt_char?: unknown })
    .__obsidian_active_bt_gatt_char;
}

/**
 * 把一张订单小票下发给指定档口接口。
 * @param station  目标虚拟接口（**接管模式下应传总控接口**，由调用方用统一解析器得出）
 * @param order    订单
 * @param template 小票模板
 * @param titleOverride 版面标题覆盖（用于区分「顾客联 / 档口接管联」）
 */
export async function dispatchOrderToStation(opts: {
  station: PrinterStation;
  order: Order;
  template: ReceiptTemplateConfig;
  titleOverride?: string;
}): Promise<StationTicketResult> {
  const { station, order, template, titleOverride } = opts;
  const ch = resolveChannel(station);
  const paperWidth = station.paperWidth || '80mm';
  const copies = Math.max(1, station.copies || 1);

  // ---- ① 本机打印桥（GDI）：只能整张排版，不能注入 ESC/POS 裸指令 ----
  if (ch === 'bridge') {
    const lines = buildOrderReceiptLayoutLines(order, template, paperWidth);
    const title = titleOverride || template.headerTitle;
    let lastMs: number | undefined;
    let lastChannel = '';
    for (let c = 0; c < copies; c++) {
      // 2026-10-01：智能分发 —— 优先 RAW 点阵直发，失败静默降级回文字排版通道
      const res = await printTicketAutoViaBridge(lines, {
        title,
        ticketType: 'customer',
        // 打印方式方案：档口绑定的队列优先；未指定时 system=系统默认 / custom=用户自定义队列
        printerName: resolveSchemePrinterName(station.windowsPrinterName || undefined),
        paperWidthMm: paperWidth === '58mm' ? 58 : 80,
      });
      if (!res.ok) {
        return {
          ok: false,
          channel: ch,
          message: `本机打印桥出纸失败：${res.error || '桥端未返回原因'}`,
          detail: `目标队列「${station.windowsPrinterName || '系统默认打印机'}」· 请确认桥在线且队列可用`,
        };
      }
      lastChannel = res.channel;
      if (typeof res.ms === 'number') lastMs = res.ms;
    }
    return {
      ok: true,
      channel: ch,
      message: `已通过本机打印桥出纸 ${copies} 联`,
      detail: `${lastChannel} · ${station.windowsPrinterName || '系统默认打印机'} · ${lines.length} 行排版${
        typeof lastMs === 'number' ? ` · 桥端 ${lastMs}ms` : ''
      }`,
    };
  }

  // ---- ② 网口 / WiFi：浏览器不能开 TCP，经打印桥代连裸字节（失败降级直连 HTTP RAW） ----
  if (ch === 'network' || ch === 'wifi') {
    if (!station.deviceIp) {
      return {
        ok: false,
        channel: ch,
        message: '该档口未配置 IP，无法下发',
        detail: '请在卡片上「绑定设备」或补全 IP 后重试',
      };
    }
    const port = station.port || 9100;
    let lastDetail = '';
    for (let c = 0; c < copies; c++) {
      const { bytes } = buildOrderReceiptBytes(order, template, paperWidth);
      // 首选：本机打印桥代连 TCP RAW（浏览器侧唯一可靠的裸字节通道）
      const viaBridge = await printTcpRawViaBridge(station.deviceIp, port, bytes);
      if (viaBridge.ok) continue;
      // 降级：桥不可用时退回既有直连 HTTP RAW 守护（零影响保留旧通道）
      const legacy = await sendBytesToNetworkOrWifi(station.deviceIp, port, bytes);
      if (legacy.success) {
        lastDetail = '经 HTTP RAW 直连送达（打印桥未接管本次下发）';
        continue;
      }
      return {
        ok: false,
        channel: ch,
        message: `裸字节下发失败：${viaBridge.error || legacy.message}`,
        detail: `目标 ${station.deviceIp}:${port} · 桥代连与 HTTP RAW 直连均已尝试`,
      };
    }
    return {
      ok: true,
      channel: ch,
      message: `已向 ${station.deviceIp}:${port} 下发 ${copies} 联`,
      ...(lastDetail ? { detail: lastDetail } : {}),
    };
  }

  // ---- ③ 蓝牙：需已持有 GATT 句柄 ----
  if (ch === 'bluetooth') {
    const gatt = activeBtHandle();
    if (!gatt) {
      return {
        ok: false,
        channel: ch,
        message: '蓝牙机未建立 GATT 连接',
        detail: '浏览器授权只在本页面会话有效；请在「配对新设备」中重新握手后再出单',
      };
    }
    for (let c = 0; c < copies; c++) {
      const { bytes } = buildOrderReceiptBytes(order, template, paperWidth);
      try {
        await sendBytesToBluetoothCharacteristic(gatt as never, bytes);
      } catch (e) {
        return {
          ok: false,
          channel: ch,
          message: `蓝牙下发失败：${(e as Error)?.message || '写入中断'}`,
        };
      }
    }
    return { ok: true, channel: ch, message: `已通过 GATT 下发 ${copies} 联` };
  }

  // ---- ④ USB / 串口：能力边界，明确拒绝 ----
  if (ch === 'usb') {
    return {
      ok: false,
      channel: ch,
      message: 'USB 档口暂不能直接下发',
      detail:
        '该端口已被 Windows 打印后台占用，网页端无法取得句柄。请把它装成 Windows 打印机后用「本机打印桥」通道出单。',
    };
  }

  return {
    ok: false,
    channel: ch,
    message: '该档口未配置可用信道',
    detail: '请在卡片上「绑定设备」指定真实打印机',
  };
}
