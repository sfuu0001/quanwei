/**
 * qrScannerEngine —— 摄像头真实二维码扫码引擎（A2 真扫码，2026-10-12）
 * ---------------------------------------------------------------------------
 * 背景：「扫码选座」页签原为纯模拟（假取景框 + 桌号按钮）。本引擎接入真实摄像头：
 *   1. 安全上下文门禁：window.isSecureContext 为 false（裸 IP HTTP 等）时直接不可用，
 *      由调用方降级到桌号按钮（浏览器策略，代码层无法绕过，勿重复尝试）。
 *   2. 解码双通道：优先原生 BarcodeDetector（Chromium/Android WebView，零字节），
 *      缺失时动态 import('jsqr')（iOS 微信/Safari 等环境的兜底，按需下载不占首屏）。
 *   3. 桌码 QR 内容解析：项目桌码立牌格式为 `{origin}/t/{桌号}?t={token}`
 *      （见 tableQrEngine.buildQrUrl），同时容忍裸路径与裸桌号两种退化形态。
 *   4. 生命周期：startQrCamera 返回 stop()，停止时必须调用以释放摄像头
 *      （浏览器地址栏的红点/录制指示器以 track.stop() 为准，组件卸载/切页签都要停）。
 */

export interface ParsedTableQr {
  /** 桌台编码（大写，如 A1 / Z9 / W01） */
  code: string;
  /** 桌码令牌（桌码立牌二维码携带，用于一致性校验；裸桌号形态无此字段） */
  token?: string;
}

export interface QrScanCallbacks {
  /** 解码成功并解析出桌码（已 stop 摄像头） */
  onDecoded: (parsed: ParsedTableQr) => void;
  /** 启动/运行期错误（权限拒绝、无设备、不安全上下文等） */
  onError: (message: string) => void;
}

/** 摄像头可用性：安全上下文 + mediaDevices 双条件 */
export function canUseCamera(): boolean {
  if (typeof window === 'undefined') return false;
  if (!window.isSecureContext) return false;
  return !!(
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === 'function'
  );
}

/**
 * 解析扫码得到的原始内容 → 桌码结构。
 * 支持三种形态：
 *   1. 完整 URL：`https://host/t/A1?t=abc123`
 *   2. 裸路径：`/t/A1?t=abc123`
 *   3. 裸桌号：`A1`（1-6 位字母数字，含等位号 W01 等前缀形态）
 * 无法解析返回 null（内容与本项目桌码无关，如普通网址/文本）。
 */
export function parseTableQrContent(raw: string): ParsedTableQr | null {
  if (!raw) return null;
  const text = String(raw).trim();
  if (!text) return null;

  // 形态 1/2：路径中含 /t/{CODE}
  const pathMatch = text.match(/\/t\/([A-Za-z0-9_-]+)(?:[?#].*)?$/);
  if (pathMatch) {
    const code = decodeURIComponent(pathMatch[1]).toUpperCase();
    if (!code) return null;
    let token: string | undefined;
    const tokenMatch = text.match(/[?&]t=([^&#]+)/);
    if (tokenMatch) {
      try {
        token = decodeURIComponent(tokenMatch[1]);
      } catch {
        token = tokenMatch[1];
      }
    }
    return { code, token };
  }

  // 形态 3：裸桌号（纯字母数字，长度 1-6；拒绝普通文本/长串）
  if (/^[A-Za-z0-9]{1,6}$/.test(text)) {
    return { code: text.toUpperCase() };
  }

  return null;
}

/**
 * 启动摄像头扫码。返回 stop() 用于释放（幂等；重复调用安全）。
 * 调用方负责在组件卸载/页签切走时调用 stop()。
 */
export async function startQrCamera(
  video: HTMLVideoElement,
  cb: QrScanCallbacks
): Promise<() => void> {
  if (!canUseCamera()) {
    cb.onError('当前环境不允许调用摄像头（需 HTTPS 或 localhost 访问）');
    return () => {};
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false
    });
  } catch (err) {
    const name = (err && (err as { name?: string }).name) || '';
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      cb.onError('摄像头权限被拒绝：请在浏览器地址栏/系统设置中允许摄像头后重试');
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      cb.onError('未检测到可用摄像头设备');
    } else if (name === 'NotReadableError') {
      cb.onError('摄像头被其他应用占用，请关闭后重试');
    } else {
      cb.onError('摄像头启动失败：' + (name || '未知错误'));
    }
    return () => {};
  }

  video.srcObject = stream;
  video.playsInline = true;
  video.muted = true;
  try {
    await video.play();
  } catch {
    /* 自动播放被拦截时画面静止；用户再次点击取景框即可恢复（UI 已提示） */
  }

  let stopped = false;

  // 原生 BarcodeDetector 快路径（存在即用，零字节）
  let nativeDetector: { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } | null = null;
  const NativeCtor = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (s: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
  if (typeof NativeCtor === 'function') {
    try {
      nativeDetector = new NativeCtor({ formats: ['qr_code'] });
    } catch {
      nativeDetector = null;
    }
  }

  // jsQR 兜底：动态 import（仅原生通道缺失时才下载）
  let jsqrFn: ((data: Uint8ClampedArray, width: number, height: number) => { data: string } | null) | null = null;
  let jsqrLoadFailed = false;
  const ensureJsqr = async () => {
    if (jsqrFn || jsqrLoadFailed) return;
    try {
      const mod = await import('jsqr');
      jsqrFn = (mod as unknown as { default?: typeof jsqrFn }).default || (mod as unknown as typeof jsqrFn);
    } catch {
      jsqrLoadFailed = true;
    }
  };

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      /* ignore */
    }
    try {
      video.srcObject = null;
    } catch {
      /* ignore */
    }
  };

  const tick = async () => {
    if (stopped) return;
    try {
      if (nativeDetector) {
        const codes = await nativeDetector.detect(video);
        if (codes && codes.length > 0) {
          const parsed = parseTableQrContent(codes[0].rawValue);
          if (parsed) {
            stop();
            cb.onDecoded(parsed);
            return;
          }
        }
      } else {
        await ensureJsqr();
        if (jsqrFn && ctx && video.videoWidth > 0 && video.videoHeight > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const result = jsqrFn(frame.data, frame.width, frame.height);
          if (result && result.data) {
            const parsed = parseTableQrContent(result.data);
            if (parsed) {
              stop();
              cb.onDecoded(parsed);
              return;
            }
          }
        }
      }
    } catch {
      /* 单帧解码失败不中断扫描循环 */
    }
    if (!stopped) {
      requestAnimationFrame(tick);
    }
  };

  requestAnimationFrame(tick);
  return stop;
}
