/**
 * 菜品列表卡片主图兜底（2026-11-28）
 * ----------------------------------------------------------------------------
 * 云端 payload 的 cardImageUrl 会被其它前端会话的差异上行冲掉，
 * 所以食客端按菜品 id 直接映射到本地高清卡片图（300×300，从 1300×780 横幅中心裁切）。
 * 卡片显示 70×70 CSS px，3x 屏需 210px —— 300px 源图清晰无模糊。
 */

/** 菜品 id → 卡片图文件名 */
const CARD_IMAGE_BY_ID: Record<string, string> = {
  'dish-a4v3-01': 'card-01.webp',
  'dish-a4v3-02': 'card-02.webp',
  'dish-a4v3-03': 'card-03.webp',
  'dish-a4v3-04': 'card-04.webp',
  'dish-a4v3-05': 'card-05.webp',
  'dish-a4v3-06': 'card-06.webp',
  'dish-a4v3-07': 'card-07.webp',
};

/** 菜品卡主图：优先显式字段，其次按 id 兜底，最后回退 imageUrl */
export function resolveCardImage(dish: { id: string; cardImageUrl?: string; imageUrl: string }): string {
  if (dish.cardImageUrl) return dish.cardImageUrl;
  const f = CARD_IMAGE_BY_ID[dish.id];
  return f ? `/img/card/${f}` : dish.imageUrl;
}
