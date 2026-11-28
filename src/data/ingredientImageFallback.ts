/**
 * 食材/佐料图兜底映射（2026-11-28）
 * ----------------------------------------------------------------------------
 * 用户提供的 34 张 800×800 WebP（public/img/ingredient/）。
 * 用途：云端 payload 的 packagingPhotoUrl/imageUrl 被其它会话回写冲掉时，
 * 食客端依然能按配料名补出专属图 —— 不依赖云端持久化的图字段。
 */

export const INGREDIENT_IMAGE_FALLBACK: Record<string, string> = {
  '碱水手擀面': 'noodle-alkaline', '手工碱水面': 'noodle-alkaline', '手工碱面': 'noodle-alkaline',
  '劲道手擀面': 'noodle-handrolled', '手工手擀面': 'noodle-handrolled',
  '手工细面': 'noodle-thin', '手工面皮': 'dumpling-wrapper',
  '上海青菜': 'bok-choy', '小葱香菜': 'scallion-cilantro', '鲜葱花': 'scallion-cilantro',
  '韭黄段': 'chives', '黄豆芽': 'bean-sprouts', '新鲜青蒜': 'garlic-leaves',
  '牛肋肉': 'braised-beef-shank', '小肠': 'pork-intestine', '大肠': 'pork-large-intestine',
  '牛碗口': 'beef-brisket', '牛散肚': 'beef-tripe', '卤大排': 'braised-pork-chop',
  '卤鸭腿': 'braised-duck-leg', '现炒肉丝': 'pork-shredded', '黑猪鲜肉': 'pork-shredded',
  '鲜虾': 'shrimp', '蛤蜊': 'clam', '小黄鱼': 'yellow-croaker',
  '牛骨汤': 'beef-bone-broth', '板椒卤汤': 'beef-bone-broth',
  '鲜咸海鲜清汤': 'seafood-broth', '酱香卤肉汤': 'braised-meat-broth',
  '香辣红油': 'chili-oil', '微辣红油': 'chili-oil', '香醋辣油': 'vinegar-chili-oil',
  '古法酱油': 'soy-sauce', '生抽老抽': 'soy-sauce',
  '秘制酱汁': 'secret-sauce', '特调蘸汁': 'secret-sauce', '现煎冰花': 'crispy-ice',
};

export const TOPPING_IMAGE_FALLBACK: Record<string, string> = {
  '葱花': 'topping-scallion',
  '香菜': 'topping-cilantro',
  '酱汁': 'topping-sauce',
  '蒜泥': 'topping-garlic',
  '辣椒': 'topping-chili',
  '花椒粉': 'topping-pepper',
};

/** 配料名 → 图 URL（优先专属字段，其次按名字兜底） */
export function resolveIngredientImage(name: string, direct?: string): string {
  if (direct) return direct;
  const f = INGREDIENT_IMAGE_FALLBACK[name];
  return f ? `/img/ingredient/${f}.webp` : '';
}

/** 佐料名 → 图 URL */
export function resolveToppingImage(name: string, direct?: string): string {
  if (direct) return direct;
  const f = TOPPING_IMAGE_FALLBACK[name];
  return f ? `/img/ingredient/${f}.webp` : '';
}
