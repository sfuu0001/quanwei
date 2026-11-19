/**
 * 浏览器设备 API 可用性诊断
 * 编号: PRD-PRT-2026-002
 * ---------------------------------------------------------------------------
 * 为什么需要这个模块：WebUSB / Web Bluetooth / Web Serial 是**安全上下文
 * （secure context）专属 API**。当页面不是安全上下文时，浏览器会**直接移除**
 * 这几个对象（`navigator.usb === undefined`），而非在调用时抛错。
 *
 * 于是「局域网 IP + 明文 HTTP」这种最常见的店内访问方式（例如
 * `http://192.168.10.208:3210`）**必然**拿不到这三个 API——实测：
 *
 *   origin=http://192.168.10.208:3210  isSecureContext=false  usb/bluetooth/serial = undefined
 *   origin=http://127.0.0.1:3210       isSecureContext=true   usb/bluetooth/serial = object
 *
 * 若只笼统提示「浏览器不支持 WebUSB」，用户会去换浏览器而永远修不好。
 * 故此处把**真实原因**与**可行解法**一并给出。
 *
 * 注意：**网口 / WiFi 打印机不受影响** —— 它们经本机打印桥代连 TCP，
 * 与页面是否安全上下文无关。
 */

export interface DeviceApiSupport {
  /** 当前页面是否为安全上下文 */
  secureContext: boolean;
  usb: boolean;
  bluetooth: boolean;
  serial: boolean;
  /** 不可用时的真实原因（仅在确有障碍时给出） */
  reason?: string;
  /** 可执行的解决办法 */
  fix?: string;
}

type Nav = Navigator & {
  usb?: unknown;
  bluetooth?: unknown;
  serial?: unknown;
};

export function deviceApiSupport(): DeviceApiSupport {
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as Nav;
  const secureContext =
    typeof window !== 'undefined' && typeof window.isSecureContext === 'boolean'
      ? window.isSecureContext
      : false;

  const usb = typeof nav.usb === 'object' && nav.usb !== null;
  const bluetooth = typeof nav.bluetooth === 'object' && nav.bluetooth !== null;
  const serial = typeof nav.serial === 'object' && nav.serial !== null;

  const support: DeviceApiSupport = { secureContext, usb, bluetooth, serial };

  if (!secureContext) {
    support.reason =
      '当前页面不是「安全上下文」：浏览器在 http + 局域网 IP 下会直接移除 WebUSB / 蓝牙 / 串口三个接口（这不是浏览器型号问题）。';
    support.fix =
      '解决办法：① 在收银电脑本机改用 http://127.0.0.1:3210 或 http://localhost:3210 访问（回环地址视为安全上下文）；' +
      '② 或为站点配置 HTTPS；' +
      '③ 或用 Chrome 启动参数 --unsafely-treat-insecure-origin-as-secure=http://192.168.10.208:3210 将该源标记为安全。';
  } else if (!usb && !bluetooth && !serial) {
    support.reason = '当前浏览器未提供 WebUSB / 蓝牙 / 串口接口。';
    support.fix = '请改用桌面版 Chrome 或 Edge（最新版）。';
  }

  return support;
}

/** 该协议在当前页面环境下能否直接握手（网口 / WiFi 恒为 true，因为走打印桥） */
export function canHandshakeDirectly(
  protocol: 'bluetooth' | 'usb' | 'network' | 'wifi' | 'serial'
): boolean {
  const s = deviceApiSupport();
  if (protocol === 'network' || protocol === 'wifi') return true;
  if (protocol === 'usb') return s.usb;
  if (protocol === 'bluetooth') return s.bluetooth;
  if (protocol === 'serial') return s.serial;
  return false;
}

/** 该协议失败时的完整解释（原因 + 解法） */
export function explainUnavailable(
  protocol: 'bluetooth' | 'usb' | 'network' | 'wifi' | 'serial'
): string {
  const s = deviceApiSupport();
  const apiName =
    protocol === 'usb' ? 'WebUSB' : protocol === 'bluetooth' ? 'Web Bluetooth' : 'Web Serial';
  if (!s.secureContext) {
    return `${apiName} 不可用 —— ${s.reason}\n${s.fix}`;
  }
  return `${apiName} 不可用 —— ${s.reason || '浏览器未提供该接口'} ${s.fix || ''}`.trim();
}

/**
 * 判断异常是否只是「用户取消了设备选择」。
 *
 * 为什么需要它：`navigator.usb.requestDevice()` / `.bluetooth.requestDevice()` /
 * `.serial.requestPort()` 在用户点「取消」时**抛 NotFoundError**，而不是返回
 * undefined 或 null。若不做区分，用户主动取消会被渲染成红色「握手失败 / 执行异常」，
 * 看起来像功能坏了 —— 而实际上什么都没发生，也没有任何副作用。
 */
export function isUserCancellation(err: unknown): boolean {
  const e = err as { name?: string; message?: string } | undefined;
  const msg = String(e?.message || '');
  if (e?.name === 'NotFoundError') return true;
  return /no device selected|no port selected|user cancelled|cancelled by user|chooser|the user aborted/i.test(
    msg
  );
}
