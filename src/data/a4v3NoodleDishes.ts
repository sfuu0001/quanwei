import type { DishIngredientItem, DishItem, DishWeightGroup } from '../types';

/**
 * 01 号餐车 · A4v3 海报七道招牌面食（2026-11-28 录入）
 * ----------------------------------------------------------------------------
 * 数据源：A4v3_01~07 海报（2480×3508 / 300dpi）
 *   - 主标题两行 → customTags（海报大字，如「大块 / 红烧牛肉面」）
 *   - TOP 排名   → badgeText（食客端卡片角标）
 *   - 副标题     → description（菜名牌下方小字）
 *   - 配料行     → ingredients[]（逐项拆分为 DishIngredientItem）
 *   - 菜品主图   → /img/a4v3-dish-0N.webp（海报中部实拍区裁切，900×900）
 */

/**
 * 配料名 → 专属食材图（2026-11-28 用户提供的 34 张 800×800 WebP，public/img/ingredient/）
 * 一个图片可覆盖多个近义配料名；未命中 → 空串（食客端显示灰占位）
 */
const INGREDIENT_IMAGE_MAP: Record<string, string> = {
  // 面条
  '碱水手擀面': 'noodle-alkaline', '手工碱水面': 'noodle-alkaline', '手工碱面': 'noodle-alkaline',
  '劲道手擀面': 'noodle-handrolled', '手工手擀面': 'noodle-handrolled',
  '手工细面': 'noodle-thin', '手工面皮': 'dumpling-wrapper',
  // 蔬菜
  '上海青菜': 'bok-choy', '小葱香菜': 'scallion-cilantro', '鲜葱花': 'scallion-cilantro',
  '韭黄段': 'chives', '黄豆芽': 'bean-sprouts', '新鲜青蒜': 'garlic-leaves',
  // 肉 / 海鲜
  '牛肋肉': 'braised-beef-shank', '小肠': 'pork-intestine', '大肠': 'pork-large-intestine',
  '牛碗口': 'beef-brisket', '牛散肚': 'beef-tripe', '卤大排': 'braised-pork-chop',
  '卤鸭腿': 'braised-duck-leg', '现炒肉丝': 'pork-shredded', '黑猪鲜肉': 'pork-shredded',
  '鲜虾': 'shrimp', '蛤蜊': 'clam', '小黄鱼': 'yellow-croaker',
  // 汤底 / 酱汁
  '牛骨汤': 'beef-bone-broth', '板椒卤汤': 'beef-bone-broth',
  '鲜咸海鲜清汤': 'seafood-broth', '酱香卤肉汤': 'braised-meat-broth',
  '香辣红油': 'chili-oil', '微辣红油': 'chili-oil', '香醋辣油': 'vinegar-chili-oil',
  '古法酱油': 'soy-sauce', '生抽老抽': 'soy-sauce',
  '秘制酱汁': 'secret-sauce', '特调蘸汁': 'secret-sauce', '现煎冰花': 'crispy-ice',
};
const ingImg = (name: string) => {
  const f = INGREDIENT_IMAGE_MAP[name];
  return f ? `/img/ingredient/${f}.webp` : '';
};

/** 配料行字符串 → 食材溯源数组（配专属图；克重/品牌等留空待商家补录） */
function toIngredients(dishId: string, line: string): DishIngredientItem[] {
  return line.split('·').map((raw, i) => {
    const name = raw.trim();
    return {
      id: `${dishId}-ing-${i + 1}`,
      name,
      dosageGrams: '',
      brand: '',
      origin: '',
      productionDate: '',
      shelfLife: '',
      freezerLocation: '',
      barcode: '',
      packagingPhotoUrl: ingImg(name),
    };
  });
}

/**
 * 佐料克重规格（顾客端波形滑块）：七道菜通用的葱花/香菜/酱汁/蒜泥/辣椒
 * 图片取 topping-* 系列，辣度项由 spiceMode 托管
 */
const A4V3_WEIGHT_GROUPS: DishWeightGroup[] = [
  { id: 'wg-scallion', name: '葱花', min: 0, max: 25, step: 5, grams: 10, imageUrl: '/img/ingredient/topping-scallion.webp' },
  { id: 'wg-cilantro', name: '香菜', min: 0, max: 25, step: 5, grams: 10, imageUrl: '/img/ingredient/topping-cilantro.webp' },
  { id: 'wg-sauce', name: '酱汁', min: 0, max: 50, step: 5, grams: 25, imageUrl: '/img/ingredient/topping-sauce.webp' },
  { id: 'wg-garlic', name: '蒜泥', min: 0, max: 20, step: 5, grams: 10, imageUrl: '/img/ingredient/topping-garlic.webp' },
  { id: 'wg-chili', name: '辣椒', min: 0, max: 30, step: 5, grams: 10, spiceMode: true, imageUrl: '/img/ingredient/topping-chili.webp' },
];

interface A4DishSeed {
  no: number;
  name: string;
  titleLines: [string, string];
  top: string;
  price: number;
  subtitle: string;
  ingredientLine: string;
  category?: 'noodles' | 'snacks';
  typeTag?: string;
}

const seeds: A4DishSeed[] = [
  {
    no: 1,
    name: '红烧牛肉面',
    titleLines: ['大块', '红烧牛肉面'],
    top: 'TOP1',
    price: 18,
    subtitle: '大块牛腩，红烧浓汤',
    ingredientLine: '碱水手擀面 · 上海青菜 · 香辣红油 · 牛肋肉 · 古法酱油 · 板椒卤汤',
  },
  {
    no: 2,
    name: '海鲜面',
    titleLines: ['老火台州砂锅', '鲜咸香海鲜面'],
    top: 'TOP2',
    price: 16,
    subtitle: '鲜虾蛤蜊，海味清汤',
    ingredientLine: '手工碱水面 · 小葱香菜 · 微辣红油 · 鲜虾 · 蛤蜊 · 小黄鱼 · 古法酱油 · 鲜咸海鲜清汤',
  },
  {
    no: 3,
    name: '牛杂面',
    titleLines: ['原汤（清真）', '牛杂面'],
    top: 'TOP3',
    price: 15,
    subtitle: '牛杂浓汤，酱香入味',
    ingredientLine: '手工手擀面 · 上海青菜 · 香辣红油 · 小肠 · 大肠 · 牛碗口 · 牛散肚 · 古法酱油 · 酱香卤肉汤',
  },
  {
    no: 4,
    name: '肉丝拌川',
    titleLines: ['0科技猛火锅气', '肉丝拌川'],
    top: 'TOP4',
    price: 12,
    subtitle: '干拌，肉丝韭黄',
    ingredientLine: '手工碱面 · 韭黄段 · 黄豆芽 · 现炒肉丝 · 生抽老抽 · 秘制酱汁',
  },
  {
    no: 5,
    name: '大排面',
    titleLines: ['人气必吃', '大排面'],
    top: 'TOP5',
    price: 10,
    subtitle: '卤大排，浓酱香',
    ingredientLine: '劲道手擀面 · 新鲜青蒜 · 香辣红油 · 卤大排 · 古法酱油 · 酱香卤肉汤',
  },
  {
    no: 6,
    name: '鸭腿面',
    titleLines: ['整个腿', '老卤鸭腿面'],
    top: 'TOP6',
    price: 10,
    subtitle: '卤鸭腿，酱香骨汤',
    ingredientLine: '手工细面 · 上海青菜 · 香辣红油 · 卤鸭腿 · 古法酱油 · 酱香卤肉汤',
  },
  {
    no: 7,
    name: '雪花冰皮煎饺',
    titleLines: ['薄油不腻肉质不柴', '雪花冰皮煎饺'],
    top: 'TOP7',
    price: 1,
    subtitle: '冰花脆底，黑猪鲜肉',
    ingredientLine: '手工面皮 · 鲜葱花 · 香醋辣油 · 黑猪鲜肉 · 现煎冰花 · 特调蘸汁',
    category: 'snacks',
    typeTag: '堂食/外卖 · ¥1/个',
  },
];

export const A4V3_NOODLE_DISHES: DishItem[] = seeds.map((s) => {
  const id = `dish-a4v3-${String(s.no).padStart(2, '0')}`;
  return {
    id,
    name: s.name,
    enName: s.titleLines.join(' '),
    description: s.subtitle,
    price: s.price,
    category: s.category || 'noodles',
    subCategory: 'a4v3-signature',
    subCategoryName: 'A4v3 招牌榜',
    truckIds: ['truck-01'],
    pool: 'store',
    ownerTruckId: 'truck-01',
    isPopular: true,
    orderType: 'both',
    badgeText: s.top,
    typeTag: s.typeTag || '堂食/外卖',
    prepTime: '约8m',
    imageUrl: `/img/hero/dish-hero-${String(s.no).padStart(2, '0')}.webp`,
    // 列表卡片用 90° 俯视碗图（大份），详情横幅仍用宽幅 hero 图
    cardImageUrl: `/img/portion/portion-${String(s.no).padStart(2, '0')}-large.webp`,
    available: true,
    customTags: [...s.titleLines, s.top],
    barcode: '',
    nutrition: { calories: '', protein: '' },
    originSource: '',
    chefNotes: '',
    ingredients: toIngredients(id, s.ingredientLine),
    weightGroups: A4V3_WEIGHT_GROUPS.map((g) => ({ ...g })),
    variants: [
      {
        id: `${id}-v-small`,
        name: '小份',
        price: s.price,
        isDefault: true,
        imageUrl: `/img/portion/portion-${String(s.no).padStart(2, '0')}-small.webp`,
      },
      {
        id: `${id}-v-large`,
        name: '大份',
        price: Number((s.price * 1.4).toFixed(2)),
        imageUrl: `/img/portion/portion-${String(s.no).padStart(2, '0')}-large.webp`,
      },
    ],
  };
});
