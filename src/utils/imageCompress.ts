/**
 * 菜品图片入库压缩（2026-11-20）
 * ----------------------------------------------------------------------------
 * 为什么需要它：菜品主图此前用 `FileReader.readAsDataURL` 原样转 base64 后
 * 直接存进 `obsidian_truck_dishes` / 上行 payload。一张手机原图 4MB →
 * base64 约 5.4MB，**单张就能顶满 localStorage 5MB 配额**，随后
 * `safeSetStorage('obsidian_truck_dishes', …)` 静默失败（返回 false），
 * 商家以为改好了，刷新后菜单回到旧值。云端 payload 也同样是整段 base64。
 *
 * 本模块把「长边缩放 + 质量自适应」做成一个纯函数：目标 ≤ `targetBytes`，
 * 失败时逐级降质、再逐级降尺寸，最后返回结果与实测体积，调用方据此提示。
 *
 * 不做的事：不改存储架构（不上传对象存储）。菜品图片在业务上本来就是
 * `/assets/*.webp` 相对路径（云端实测 22 道菜零内联图），本模块只保证
 * **本地新上传的图**不会再把配额打爆。
 */

export interface CompressImageOptions {
  /** 最长边像素上限，默认 1280（菜品卡最大显示约 640px @2x） */
  maxEdge?: number;
  /** 目标字节上限，默认 160KB */
  targetBytes?: number;
  /** 质量下探下限，默认 0.5 */
  minQuality?: number;
  /** 输出格式，默认 image/jpeg */
  mimeType?: 'image/jpeg' | 'image/webp';
}

export interface CompressImageResult {
  dataUrl: string;
  /** 编码后实际字节数（由 base64 长度反推） */
  bytes: number;
  width: number;
  height: number;
  originalBytes: number;
  /** 实际重编码轮次，便于排查「怎么压不下来」 */
  passes: number;
  /** true = 动图/SVG 等不可重编码，原样返回（体积未变） */
  skipped: boolean;
}

/** base64 data URL 的字节数（含头部开销的近似值，误差 < 1%） */
export function estimateDataUrlBytes(dataUrl: string): number {
  if (!dataUrl) return 0;
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return dataUrl.length;
  const b64 = dataUrl.length - comma - 1;
  return Math.round((b64 * 3) / 4);
}

export function isDataUrl(s: unknown): s is string {
  return typeof s === 'string' && s.startsWith('data:');
}

const DEFAULT_OPTIONS: Required<CompressImageOptions> = {
  maxEdge: 1280,
  targetBytes: 160 * 1024,
  minQuality: 0.5,
  mimeType: 'image/jpeg'
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error ?? new Error('READ_ERROR'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('IMAGE_DECODE_ERROR'));
    img.src = src;
  });
}

/**
 * 压缩一张本地图片为 data URL。
 *
 * - 动图（GIF）与矢量（SVG）不重编码：重编码会丢帧/丢解析度，直接原样返回并标 `skipped`。
 * - 透明 PNG 会被铺白底再转 JPEG（菜品卡在白色卡片上，视觉无损）。
 * - 任何一步失败都退回原始 data URL —— 压缩是优化，不该让上传失败。
 */
export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {}
): Promise<CompressImageResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const originalBytes = file.size;
  const originalDataUrl = await readFileAsDataUrl(file);

  const uncompressible = file.type === 'image/gif' || file.type === 'image/svg+xml';
  if (uncompressible || typeof document === 'undefined') {
    return {
      dataUrl: originalDataUrl,
      bytes: estimateDataUrlBytes(originalDataUrl),
      width: 0,
      height: 0,
      originalBytes,
      passes: 0,
      skipped: true
    };
  }

  try {
    const img = await loadImage(originalDataUrl);
    let edge = opts.maxEdge;
    let best: CompressImageResult | null = null;

    // 最多 3 轮降尺寸 × 每轮 5 档质量；正常图片第 1~2 次就达标
    for (let round = 0; round < 3; round++) {
      const scale = Math.min(1, edge / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
      // 白底：避免透明 PNG 转 JPEG 后变黑块
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      for (let q = 0.86; q >= opts.minQuality - 1e-6; q -= 0.08) {
        const dataUrl = canvas.toDataURL(opts.mimeType, Number(q.toFixed(2)));
        const bytes = estimateDataUrlBytes(dataUrl);
        const result: CompressImageResult = {
          dataUrl,
          bytes,
          width: w,
          height: h,
          originalBytes,
          passes: round * 5 + Math.round((0.86 - q) / 0.08) + 1,
          skipped: false
        };
        if (!best || bytes < best.bytes) best = result;
        if (bytes <= opts.targetBytes) return result;
      }

      // 这一轮最低质量仍超标 → 下一轮缩尺寸
      edge = Math.round(edge * 0.72);
      if (edge < 320) break;
    }

    return best ?? {
      dataUrl: originalDataUrl,
      bytes: estimateDataUrlBytes(originalDataUrl),
      width: img.width,
      height: img.height,
      originalBytes,
      passes: 0,
      skipped: false
    };
  } catch {
    // 解码失败（老浏览器 / 异常文件）：原样返回，让上层照旧保存
    return {
      dataUrl: originalDataUrl,
      bytes: estimateDataUrlBytes(originalDataUrl),
      width: 0,
      height: 0,
      originalBytes,
      passes: 0,
      skipped: true
    };
  }
}

/** 人类可读体积，用于 toast 文案 */
export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) return '0KB';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)}MB`;
}
