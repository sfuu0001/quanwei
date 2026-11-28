import type { DishIngredientItem, DishItem } from '../types';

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

/** 配料行字符串 → 食材溯源数组（用户只提供配料名，克重/品牌等留空待商家补录） */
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
    };
  });
}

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
    imageUrl: `/img/a4v3-dish-${String(s.no).padStart(2, '0')}.webp`,
    available: true,
    customTags: [...s.titleLines, s.top],
    barcode: '',
    nutrition: { calories: '', protein: '' },
    originSource: '',
    chefNotes: '',
    ingredients: toIngredients(id, s.ingredientLine),
  };
});
