/**
 * 菜品列表卡片主图兜底（2026-11-28）
 * ----------------------------------------------------------------------------
 * 云端 payload 的 cardImageUrl 会被其它前端会话的差异上行冲掉，
 * 所以食客端按菜品 id 直接映射到本地 90° 俯视碗图（800×800，白底、完整圆碗口）。
 * 卡片显示 70×70 CSS px，3x 屏需 210px —— 800px 源图清晰无模糊。
 * 详情横幅仍用 imageUrl（1300×780 宽幅斜俯视构图），两者互不干扰。
 */

/** 菜品 id → 90° 俯视碗图（份量大份图，800×800） */
const CARD_IMAGE_BY_ID: Record<string, string> = {
  'dish-a4v3-01': '/img/portion/portion-01-large.webp?v=2', // 2026-11-29 与大排面图互换，加版本防CF缓存
  'dish-a4v3-02': '/img/portion/portion-02-large.webp',
  'dish-a4v3-03': '/img/portion/portion-03-large.webp',
  'dish-a4v3-04': '/img/portion/portion-04-large.webp',
  'dish-a4v3-05': '/img/portion/portion-05-large.webp?v=2', // 2026-11-29 与红烧牛肉面图互换
  'dish-a4v3-06': '/img/portion/portion-06-large.webp',
  'dish-a4v3-07': '/img/portion/portion-07-large.webp',
};

/** 菜品卡主图：按 id 钉死 90° 俯视图（不受云端字段波动影响），未命中才用显式字段/imageUrl */
export function resolveCardImage(dish: { id: string; cardImageUrl?: string; imageUrl: string }): string {
  const f = CARD_IMAGE_BY_ID[dish.id];
  if (f) return f;
  return dish.cardImageUrl || dish.imageUrl;
}
