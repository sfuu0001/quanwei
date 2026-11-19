/**
 * 菜品媒体（图片 / GIF / 视频）归一化工具 —— 2026-11-20 多媒体轮播
 *
 * 设计原则：
 * - mediaList 为权威源；为空时回落 imageUrl + galleryImages（老菜品零迁移）
 * - GIF 归入 image（<img> 原生播放）；视频用 <video>
 * - 商家端上传走 cloudFileStorage.uploadUserFileToCloud 直传腾讯云存储桶
 */
import type { DishItem, DishMediaItem } from '../types';

/** 视频单文件上限（CloudBase 单文件直传限制内取保守值） */
export const MAX_VIDEO_MB = 50;
/** 图片单文件上限 */
export const MAX_IMAGE_MB = 10;

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v)$/i;
const VIDEO_MIME_PREFIX = 'data:video/';
const VIDEO_PATH_HINT = '/video/upload/'; // CloudBase/TCB 视频路径特征

export function isVideoUrl(url: string): boolean {
  if (!url) return false;
  const u = url.split('?')[0];
  return VIDEO_EXT_RE.test(u) || url.startsWith(VIDEO_MIME_PREFIX) || u.includes(VIDEO_PATH_HINT);
}

export function isGifUrl(url: string): boolean {
  if (!url) return false;
  return /\.gif$/i.test(url.split('?')[0]);
}

export function fileKindOf(file: File): 'video' | 'image' | null {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('image/')) return 'image';
  const ext = (file.name || '').split('.').pop()?.toLowerCase() || '';
  if (['mp4', 'webm', 'mov', 'm4v'].includes(ext)) return 'video';
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'].includes(ext)) return 'image';
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)}KB`;
  return `${bytes}B`;
}

/**
 * 归一化菜品媒体列表：
 * 1) mediaList 非空 → 原样返回（过滤空项）
 * 2) 否则 imageUrl 打头 + galleryImages 依次补位（label 缺省为「图 N」）
 * 3) 类型按 URL 后缀自动识别（老主图万一被换成视频链接也能播）
 */
export function resolveDishMedia(
  dish: Pick<DishItem, 'mediaList' | 'imageUrl' | 'galleryImages'>
): DishMediaItem[] {
  const own = (dish.mediaList || []).filter((m) => m && m.url);
  if (own.length > 0) return own;

  const out: DishMediaItem[] = [];
  if (dish.imageUrl) {
    out.push({
      id: 'main-image',
      type: isVideoUrl(dish.imageUrl) ? 'video' : 'image',
      url: dish.imageUrl,
      label: '主图'
    });
  }
  (dish.galleryImages || []).forEach((g, i) => {
    if (!g?.url) return;
    out.push({
      id: g.url,
      type: isVideoUrl(g.url) ? 'video' : 'image',
      url: g.url,
      label: g.label || `图 ${i + 2}`
    });
  });
  return out;
}

export function newMediaId(): string {
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
