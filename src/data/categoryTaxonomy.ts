import { getAllCategories } from './dishCategories';
import { CategoryType } from '../types';

export interface SubCategoryConfig {
  id: string;
  name: string;
  enName: string;
  icon: string;
  badge?: string;
  desc: string;
}

export interface PrimaryCategoryConfig {
  id: string;
  name: string;
  sidebarName?: string;
  enName: string;
  icon: string;
  badge?: string;
  bubblePill?: string; // 外卖风格黑底小气泡胶囊，如"品质保证"、"咔嚓脆"、"体验为先"
  subIcons?: string;   // 侧边栏微图标或装饰，如"💎💎💎"、"👑 店内热销"
  desc: string;
  tagline: string;
  themeColor: {
    bg: string;
    text: string;
    border: string;
    activeBg: string;
    pillActive: string;
    accent: string;
  };
  subCategories: SubCategoryConfig[];
}

export const CATEGORY_TAXONOMY: Record<string, PrimaryCategoryConfig> = {
  all: {
    id: 'all',
    name: '全部',
    sidebarName: '全部品类',
    enName: 'All Items',
    icon: '✨',
    desc: '全品类美食精选',
    tagline: '黑曜石餐车现制全品类料理 · 现烤现出',
    themeColor: {
      bg: 'bg-[#F6F6F4]',
      text: 'text-[#111827]',
      border: 'border-[#E2E2DF]',
      activeBg: 'bg-black text-white',
      pillActive: 'bg-black text-white border-black',
      accent: 'text-[#111827]'
    },
    subCategories: []
  },
  popular: {
    id: 'popular',
    name: '热销爆款',
    sidebarName: '店内热销',
    enName: 'Popular Hits',
    icon: '🔥',
    badge: 'HOT',
    bubblePill: '品质保证',
    subIcons: '👑👑👑',
    desc: '食客回购率最高口碑菜品',
    tagline: '神抢手 官方补贴一口价 · 好评破万爆款榜单 · 闭眼点不踩雷',
    themeColor: {
      bg: 'bg-[#fdf6e3]',
      text: 'text-[#6b3900]',
      border: 'border-[#ecd9a8]',
      activeBg: 'bg-[#c26d00] text-black',
      pillActive: 'bg-[#c26d00] text-black border-[#a85b00]',
      accent: 'text-[#a85b00]'
    },
    subCategories: []
  },
  skewers: {
    id: 'skewers',
    name: '炭烤串串',
    sidebarName: '炭烤串串',
    enName: 'Bichotan Charred Skewers',
    icon: '🍢',
    badge: '果木炭烤',
    bubblePill: '原木炭火',
    subIcons: '🔥 鲜烤锁汁',
    desc: '果木炭火现串现烤 · 独家秘制干碟',
    tagline: '果木菊花炭慢烤 · 现点现烤锁鲜 · 独家秘制干碟配料',
    themeColor: {
      bg: 'bg-[#fdf6e3]',
      text: 'text-[#5e3200]',
      border: 'border-[#dcbd7e]',
      activeBg: 'bg-gradient-to-r from-[#a85b00] to-[#a85b00] text-white',
      pillActive: 'bg-[#a85b00] text-white border-[#8f4d00] shadow-xs',
      accent: 'text-[#a85b00]'
    },
    subCategories: [
      { id: 'all', name: '全部串串', enName: 'All Skewers', icon: '🍢', desc: '全部炭火烤串' },
      { id: 'skewers-beef-creative', name: '网红牛肉串', enName: 'Creative Beef', icon: '🥩', badge: '引流爆款', desc: '香菜牛肉、泡椒牛肉、紫苏牛肉、凤梨牛肉与青提牛肉' },
      { id: 'skewers-meat', name: '经典牛羊', enName: 'Beef & Lamb', icon: '🍖', badge: '必点', desc: '经典新疆羊肉串、牛肋条、上脑牛肉、羊腰与板筋' },
      { id: 'skewers-pork-poultry', name: '鲜嫩猪禽', enName: 'Pork & Poultry', icon: '🍗', desc: '五花肉、掌中宝、脆骨、松板肉、鸡中翅与蒜香排骨' },
      { id: 'skewers-seafood', name: '海鲜河鲜', enName: 'Fresh Seafood', icon: '🦐', badge: '现烤', desc: '乳山生蚝、基围虾、鲜鱿鱼须、墨鱼仔、小黄鱼与鳗鱼' },
      { id: 'skewers-balls-tofu', name: '丸滑豆品', enName: 'Balls & Tofu', icon: '🧆', desc: '撒尿牛丸、鱼豆腐、豆泡虾滑、面筋虾滑与午餐肉' },
      { id: 'skewers-veggie', name: '素菜混搭', enName: 'Veggies & Mix', icon: '🥬', desc: '烤苕皮、贡菜、金针菇卷肉、双色彩椒与多汁香菇' },
      { id: 'skewers-special', name: '锡纸与主食', enName: 'Foil & Buns', icon: '🥘', desc: '锡纸蒜蓉金针菇、川香烤脑花、烤面筋与炼乳黄金小馒头' }
    ]
  },
  yakitori: {
    id: 'yakitori',
    name: '日式烧鸟',
    sidebarName: '日式烧鸟',
    enName: 'Yakitori Grill',
    icon: '🍢',
    badge: '炭火烧鸟',
    bubblePill: '备长炭烤',
    subIcons: '🏮 居酒屋',
    desc: '备长炭手作炙烤 · 秘制酱烤与经典盐烤',
    tagline: '炭火精细慢烤 · 严选冷鲜鸡肉与珍稀部位 · 日式居酒屋风味',
    themeColor: {
      bg: 'bg-[#111827]',
      text: 'text-[#f7e9c9]',
      border: 'border-[#5A5854]',
      activeBg: 'bg-[#111827] text-[#dcbd7e]',
      pillActive: 'bg-[#111827] text-[#dcbd7e] border-[#37352F] shadow-xs',
      accent: 'text-[#c99b3a]'
    },
    subCategories: [
      { id: 'all', name: '全部烧鸟', enName: 'All Yakitori', icon: '🍢', desc: '全部日式烧鸟烤串' },
      { id: 'yakitori-classic', name: '经典鸡肉串', enName: 'Classic Cuts', icon: '🍗', badge: '招牌', desc: '京葱鸡肉串、紫苏梅子鸡肉、手打鸡肉丸配无菌蛋' },
      { id: 'yakitori-special', name: '珍稀部位', enName: 'Rare Cuts', icon: '✨', badge: '居酒屋限定', desc: '爆汁提灯、七里香/鸡尾、鸡白肝、鸡生蚝肉' },
      { id: 'yakitori-giblets', name: '内脏与软骨', enName: 'Giblets & Cartilage', icon: '🔥', desc: '炭烤鸡心、香脆鸡胗、掌中宝软骨、焦香鸡皮、鸡脖肉' },
      { id: 'yakitori-wings-veggie', name: '鸡翅与蔬菜卷', enName: 'Wings & Skewers', icon: '🥬', desc: '一折二鸡中翅、明太子西葫芦、培根芦笋卷、酱烤香菇' }
    ]
  },
  baked: {
    id: 'baked',
    name: '芝士焗类',
    sidebarName: '芝士焗物',
    enName: 'Baked & Gratin',
    icon: '🧀',
    badge: '金黄拉丝',
    bubblePill: '浓郁拉丝',
    subIcons: '✨ 黄金焗烤',
    desc: '双层马苏里拉芝士 · 烤箱高温金黄焦化',
    tagline: '原切厚乳芝士 · 浓郁拉丝奶香 · 鲜甜海鲜与软糯焗物',
    themeColor: {
      bg: 'bg-[#fdf6e3]',
      text: 'text-[#5e3200]',
      border: 'border-[#dcbd7e]',
      activeBg: 'bg-[#a85b00] text-white',
      pillActive: 'bg-[#a85b00] text-white border-[#8f4d00] shadow-xs',
      accent: 'text-[#a85b00]'
    },
    subCategories: [
      { id: 'all', name: '全部焗类', enName: 'All Baked', icon: '🧀', desc: '全部芝士焗烤料理' },
      { id: 'baked-seafood', name: '焗烤海鲜', enName: 'Seafood Gratin', icon: '🦐', badge: '鲜美拉丝', desc: '芝士焗波士顿龙虾、黄金焗大红虾、法式焗蜗牛、奶油焗生蚝、焗青口贝' },
      { id: 'baked-staple', name: '焗饭与焗意面', enName: 'Baked Rice & Pasta', icon: '🍝', badge: '浓香主食', desc: '黑椒和牛芝士焗饭、意式经典肉酱千层焗面、海鲜奶油焗意面' },
      { id: 'baked-appetizer', name: '芝士小食与蔬果', enName: 'Appetizers & Veg', icon: '🍠', desc: '芝士焗香甜红薯泥、黑松露焗野菌皇、蒜香奶油焗西兰花、芝士焗南瓜' }
    ]
  },
  western: {
    id: 'western',
    name: '精致西餐',
    sidebarName: '精致西餐',
    enName: 'Western Bistro',
    icon: '🥩',
    badge: 'M5+和牛',
    bubblePill: '体验为先',
    subIcons: '💎💎💎',
    desc: '澳洲原切和牛牛排 · 手工汉堡意面',
    tagline: '澳洲谷饲M5+和牛 · 纯手打和牛汉堡 · 主厨特调法式风味',
    themeColor: {
      bg: 'bg-[#111827]',
      text: 'text-[#F6F6F4]',
      border: 'border-[#5A5854]',
      activeBg: 'bg-[#111827] text-[#dcbd7e]',
      pillActive: 'bg-black text-[#dcbd7e] border-black shadow-xs',
      accent: 'text-[#c99b3a]'
    },
    subCategories: [
      { id: 'all', name: '全部西餐', enName: 'All Western', icon: '🍽️', desc: '全部精致西式料理' },
      { id: 'western-steak', name: '原切牛排主菜', enName: 'Steak & Entrees', icon: '🥩', badge: 'M5+和牛', desc: '极炙炭烤和牛排300g、和牛双人豪华拼盘与烟熏黑豚' },
      { id: 'western-burger-pasta', name: '汉堡意面简餐', enName: 'Burgers & Pasta', icon: '🍔', desc: '黑松露炭烤和牛堡、墨汁玉棋与黑椒牛舌饭' },
      { id: 'western-starters', name: '开胃佐餐小食', enName: 'Starters & Sides', icon: '🍟', desc: '炭烤和牛小汉堡双重奏与黑松露金黄脆薯' },
      { id: 'western-dessert', name: '法式流心甜品', enName: 'Bistro Dessert', icon: '🍰', desc: '火山岩黑熔岩蛋糕与黑芝麻舒芙蕾' }
    ]
  },
  mains: {
    id: 'mains',
    name: '主食简餐',
    sidebarName: '单点主食',
    enName: 'Mains & Bowls',
    icon: '🍚',
    badge: '现炒现做',
    bubblePill: '管饱推荐',
    subIcons: '🍲 暖胃现炒',
    desc: '招牌和牛炒饭 · 墨汁意面简餐',
    tagline: '慢熬浓汁高汤 · 原粒越光大米 · 饱腹管饱招牌主食',
    themeColor: {
      bg: 'bg-[#F6F6F4]',
      text: 'text-[#111827]',
      border: 'border-[#D3D1CB]',
      activeBg: 'bg-black text-white',
      pillActive: 'bg-black text-white border-black',
      accent: 'text-[#37352F]'
    },
    subCategories: []
  },
  drinks: {
    id: 'drinks',
    name: '特调饮品',
    sidebarName: '特调饮品',
    enName: 'Artisan Drinks',
    icon: '🥤',
    badge: '冰爽解腻',
    bubblePill: '解腻清爽',
    subIcons: '🍹 24h冷萃',
    desc: '24h冷萃浓缩 · 精酿乌梅山楂汁',
    tagline: '精选埃塞俄比亚原豆 · 24h低温慢萃 · 烧烤解腻搭档',
    themeColor: {
      bg: 'bg-[#eef3fa]',
      text: 'text-[#0e2847]',
      border: 'border-[#adc4dd]',
      activeBg: 'bg-[#174578] text-white',
      pillActive: 'bg-[#174578] text-white border-[#143c68]',
      accent: 'text-[#1a4d88]'
    },
    subCategories: [
      { id: 'all', name: '全部饮品', enName: 'All Drinks', icon: '🥤', desc: '全系列特调' },
      { id: 'drinks-special', name: '冷萃与气泡', enName: 'Cold Brew & Soda', icon: '☕', desc: '暗夜冷萃咖啡与极夜西西里青柠' }
    ]
  },
  desserts: {
    id: 'desserts',
    name: '手作甜品',
    sidebarName: '法式甜品',
    enName: 'Handcrafted Sweets',
    icon: '🍰',
    badge: '现烤流心',
    bubblePill: '咔嚓脆',
    subIcons: '🍮 熔岩流心',
    desc: '法芙娜黑巧流心 · 芝麻舒芙蕾',
    tagline: '法芙娜70%黑巧现烤 · 纯手作浓郁流心',
    themeColor: {
      bg: 'bg-[#fdf0ef]',
      text: 'text-[#570c0a]',
      border: 'border-[#e5aba6]',
      activeBg: 'bg-[#a01616] text-white',
      pillActive: 'bg-[#a01616] text-white border-[#881313]',
      accent: 'text-[#a01616]'
    },
    subCategories: [
      { id: 'all', name: '全部甜品', enName: 'All Desserts', icon: '🍰', desc: '手作烘焙' },
      { id: 'desserts-sweet', name: '流心舒芙蕾', enName: 'Souffle & Lava', icon: '🍮', desc: '火山熔岩与黑芝麻舒芙蕾' }
    ]
  },
  // 【2026-11-09 新增】面食 / 蒸炖 / 焗煲 三个品类（商家端可在品类管理中继续自定义）
  noodles: {
    id: 'noodles',
    name: '面食工坊',
    sidebarName: '面食',
    enName: 'Noodles',
    icon: '🍜',
    badge: '现煮现拌',
    bubblePill: '一碗管饱',
    subIcons: '🍜——多',
    desc: '肉丝拌川 · 手工碱水面',
    tagline: '现煮碱水川面 · 拌开更入味',
    themeColor: {
      bg: 'bg-[#fdf6e3]',
      text: 'text-[#5e3200]',
      border: 'border-[#dcbd7e]',
      activeBg: 'bg-[#a85b00] text-white',
      pillActive: 'bg-[#a85b00] text-white border-[#8f4d00]',
      accent: 'text-[#a85b00]'
    },
    subCategories: [
      { id: 'all', name: '全部面食', enName: 'All Noodles', icon: '🍜', desc: '全系列面食' }
    ]
  },
  steamed: {
    id: 'steamed',
    name: '蒸炖煨汤',
    sidebarName: '蒸炖',
    enName: 'Steamed & Stewed',
    icon: '🍲',
    badge: '慢火细煨',
    bubblePill: '暖胃首选',
    subIcons: '🍲——多',
    desc: '红萝卜炖牛腩 · 排骨玉米',
    tagline: '小火慢炖九十分钟 · 汤浓肉酥',
    themeColor: {
      bg: 'bg-[#eef3fa]',
      text: 'text-[#0e2847]',
      border: 'border-[#adc4dd]',
      activeBg: 'bg-[#1a4d88] text-white',
      pillActive: 'bg-[#1a4d88] text-white border-[#174578]',
      accent: 'text-[#1a4d88]'
    },
    subCategories: [
      { id: 'all', name: '全部蒸炖', enName: 'All Stews', icon: '🍲', desc: '全系列蒸炖煨汤' }
    ]
  },
  claypot: {
    id: 'claypot',
    name: '砂锅焗煲',
    sidebarName: '焗煲',
    enName: 'Claypot',
    icon: '🥘',
    badge: '砂锅现焗',
    bubblePill: '滋滋作响',
    subIcons: '🥘——多',
    desc: '黑鸭煲 · 啫啫煲',
    tagline: '砂锅锁温现焗 · 上桌还冒泡',
    themeColor: {
      bg: 'bg-[#fdf6e3]',
      text: 'text-[#5e3200]',
      border: 'border-[#dcbd7e]',
      activeBg: 'bg-[#a85b00] text-white',
      pillActive: 'bg-[#a85b00] text-white border-[#8f4d00]',
      accent: 'text-[#a85b00]'
    },
    subCategories: [
      { id: 'all', name: '全部焗煲', enName: 'All Claypots', icon: '🥘', desc: '全系列砂锅焗煲' }
    ]
  },
  snacks: {
    id: 'snacks',
    name: '炸物小食',
    sidebarName: '酥脆小食',
    enName: 'Snacks & Sides',
    icon: '🍟',
    badge: '酥脆爽口',
    bubblePill: '宝子快看',
    subIcons: '👍——多',
    desc: '黑松露金黄脆薯 · 椒盐掌中宝',
    tagline: '现点现炸热气腾腾 · 佐餐必配酥脆小食',
    themeColor: {
      bg: 'bg-[#fdf6e3]',
      text: 'text-[#5e3200]',
      border: 'border-[#dcbd7e]',
      activeBg: 'bg-[#a85b00] text-white',
      pillActive: 'bg-[#a85b00] text-white border-[#8f4d00]',
      accent: 'text-[#a85b00]'
    },
    subCategories: [
      { id: 'all', name: '全部小食', enName: 'All Snacks', icon: '🍟', desc: '全系列炸物小食' }
    ]
  }
};

export const getCategoryDef = (category: CategoryType) => {
  return CATEGORY_TAXONOMY[category];
};

/** 自定义品类 → 一套可用的默认主题配置（商家无需设计即可上线） */
const TONE_THEME: Record<string, PrimaryCategoryConfig['themeColor']> = {
  navy: { bg: 'bg-[#eef3fa]', text: 'text-[#0e2847]', border: 'border-[#adc4dd]', activeBg: 'bg-[#1a4d88] text-white', pillActive: 'bg-[#1a4d88] text-white border-[#174578]', accent: 'text-[#1a4d88]' },
  terracotta: { bg: 'bg-[#fdf6e3]', text: 'text-[#5e3200]', border: 'border-[#dcbd7e]', activeBg: 'bg-[#a85b00] text-white', pillActive: 'bg-[#a85b00] text-white border-[#8f4d00]', accent: 'text-[#a85b00]' },
  orange: { bg: 'bg-[#fdf6e3]', text: 'text-[#5e3200]', border: 'border-[#dcbd7e]', activeBg: 'bg-[#a85b00] text-white', pillActive: 'bg-[#a85b00] text-white border-[#8f4d00]', accent: 'text-[#a85b00]' },
  olive: { bg: 'bg-[#edf3ec]', text: 'text-[#16301f]', border: 'border-[#a3c79a]', activeBg: 'bg-[#244c35] text-white', pillActive: 'bg-[#244c35] text-white border-[#1f4230]', accent: 'text-[#244c35]' },
  indigo: { bg: 'bg-[#eef3fa]', text: 'text-[#0e2847]', border: 'border-[#adc4dd]', activeBg: 'bg-[#1a4d88] text-white', pillActive: 'bg-[#1a4d88] text-white border-[#174578]', accent: 'text-[#1a4d88]' },
  amber: { bg: 'bg-[#fdf6e3]', text: 'text-[#5e3200]', border: 'border-[#dcbd7e]', activeBg: 'bg-[#a85b00] text-white', pillActive: 'bg-[#a85b00] text-white border-[#8f4d00]', accent: 'text-[#a85b00]' },
  rose: { bg: 'bg-[#fdf0ef]', text: 'text-[#570c0a]', border: 'border-[#e5aba6]', activeBg: 'bg-[#a01616] text-white', pillActive: 'bg-[#a01616] text-white border-[#881313]', accent: 'text-[#a01616]' },
  teal: { bg: 'bg-[#eef3fa]', text: 'text-[#0e2847]', border: 'border-[#adc4dd]', activeBg: 'bg-[#1a4d88] text-white', pillActive: 'bg-[#1a4d88] text-white border-[#174578]', accent: 'text-[#1a4d88]' },
  violet: { bg: 'bg-[#eef3fa]', text: 'text-[#1c232b]', border: 'border-[#adc4dd]', activeBg: 'bg-[#3f4a5b] text-white', pillActive: 'bg-[#3f4a5b] text-white border-[#35404e]', accent: 'text-[#3f4a5b]' },
  slate: { bg: 'bg-[#FCFCFB]', text: 'text-[#111827]', border: 'border-[#D3D1CB]', activeBg: 'bg-[#5A5854] text-white', pillActive: 'bg-[#5A5854] text-white border-[#37352F]', accent: 'text-[#5A5854]' },
};

/**
 * 合并「内置分类法 + 商家自定义品类」后的完整品类表。
 * 自定义品类自动获得默认主题、图标与「全部」子分类；内置品类的改名会覆盖显示名。
 */
export function getCategoryTaxonomy(): Record<string, PrimaryCategoryConfig> {
  const merged: Record<string, PrimaryCategoryConfig> = { ...CATEGORY_TAXONOMY };
  const defs = getAllCategories();
  for (const def of defs) {
    const base = merged[def.id];
    if (base) {
      // 内置品类：允许商家改名（id 不变）
      if (def.name && def.name !== base.name) {
        merged[def.id] = { ...base, name: def.name, sidebarName: def.sidebarName || def.name };
      }
      continue;
    }
    merged[def.id] = {
      id: def.id,
      name: def.name,
      sidebarName: def.sidebarName || def.name,
      enName: def.enName || 'More',
      icon: def.icon || '🏷️',
      badge: '新品上架',
      bubblePill: '来看新品',
      subIcons: '🏷️——多',
      desc: `${def.name}系列`,
      tagline: `${def.name} · 现点现做`,
      themeColor: TONE_THEME[def.tone || 'slate'] || TONE_THEME.slate,
      subCategories: [{ id: 'all', name: `全部${def.name}`, enName: `All ${def.enName || ''}`.trim(), icon: def.icon || '🏷️', desc: `${def.name}全系列` }],
    };
  }
  return merged;
}

export const getSubCategoryDef = (category: CategoryType, subCategory?: string) => {
  if (!subCategory) return undefined;
  return CATEGORY_TAXONOMY[category]?.subCategories?.find((s) => s.id === subCategory);
};
