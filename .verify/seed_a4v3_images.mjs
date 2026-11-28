// 给云端 7 道 A4 菜的 payload 写入配料图 + 佐料克重组（真实写线上库）
const KEY = 'wbpk_6dcf0ea44fcc5a8a406ad1bdead4234030f99a8f';
const BASE = 'http://8.218.78.55/.cloud/database/rest/dishes';
const H = { 'x-wb-webapp-access-key': KEY, 'Content-Type': 'application/json' };

const IMAGE_MAP = {
  '碱水手擀面':'noodle-alkaline','手工碱水面':'noodle-alkaline','手工碱面':'noodle-alkaline',
  '劲道手擀面':'noodle-handrolled','手工手擀面':'noodle-handrolled','手工细面':'noodle-thin','手工面皮':'dumpling-wrapper',
  '上海青菜':'bok-choy','小葱香菜':'scallion-cilantro','鲜葱花':'scallion-cilantro','韭黄段':'chives','黄豆芽':'bean-sprouts','新鲜青蒜':'garlic-leaves',
  '牛肋肉':'braised-beef-shank','小肠':'pork-intestine','大肠':'pork-large-intestine','牛碗口':'beef-brisket','牛散肚':'beef-tripe',
  '卤大排':'braised-pork-chop','卤鸭腿':'braised-duck-leg','现炒肉丝':'pork-shredded','黑猪鲜肉':'pork-shredded',
  '鲜虾':'shrimp','蛤蜊':'clam','小黄鱼':'yellow-croaker',
  '牛骨汤':'beef-bone-broth','板椒卤汤':'beef-bone-broth','鲜咸海鲜清汤':'seafood-broth','酱香卤肉汤':'braised-meat-broth',
  '香辣红油':'chili-oil','微辣红油':'chili-oil','香醋辣油':'vinegar-chili-oil','古法酱油':'soy-sauce','生抽老抽':'soy-sauce',
  '秘制酱汁':'secret-sauce','特调蘸汁':'secret-sauce','现煎冰花':'crispy-ice',
};
const wg = [
  { id:'wg-scallion', name:'葱花', min:0, max:25, step:5, grams:10, imageUrl:'/img/ingredient/topping-scallion.webp' },
  { id:'wg-cilantro', name:'香菜', min:0, max:25, step:5, grams:10, imageUrl:'/img/ingredient/topping-cilantro.webp' },
  { id:'wg-sauce', name:'酱汁', min:0, max:50, step:5, grams:25, imageUrl:'/img/ingredient/topping-sauce.webp' },
  { id:'wg-garlic', name:'蒜泥', min:0, max:20, step:5, grams:10, imageUrl:'/img/ingredient/topping-garlic.webp' },
  { id:'wg-chili', name:'辣椒', min:0, max:30, step:5, grams:10, spiceMode:true, imageUrl:'/img/ingredient/topping-chili.webp' },
];


// 从源码重建 7 道菜完整 payload（云端 payload 可能被测试覆盖）
import { readFileSync } from 'node:fs';
const src = readFileSync('src/data/a4v3NoodleDishes.ts', 'utf8');
const block = src.slice(src.indexOf('const seeds: A4DishSeed[] = ['), src.indexOf('export const A4V3_NOODLE_DISHES'));
const names = [...block.matchAll(/name: '([^']+)'/g)].map(m => m[1]);
const titles = [...block.matchAll(/titleLines: \['([^']+)', '([^']+)'\]/g)].map(m => [m[1], m[2]]);
const tops = [...block.matchAll(/top: '([^']+)'/g)].map(m => m[1]);
const prices = [...block.matchAll(/price: (\d+)/g)].map(m => Number(m[1]));
const subs = [...block.matchAll(/subtitle: '([^']+)'/g)].map(m => m[1]);
const ingLines = [...block.matchAll(/ingredientLine: '([^']+)'/g)].map(m => m[1]);

const DISH_COLUMNS = ['id','name','enName','category','subCategory','price','originalPrice','available','orderType','isPopular','isChefSpecial'];
const rows = names.map((name, i) => {
  const id = `dish-a4v3-${String(i+1).padStart(2,'0')}`;
  const ingredients = ingLines[i].split('·').map((raw, j) => {
    const n = raw.trim();
    return { id:`${id}-ing-${j+1}`, name:n, dosageGrams:'', brand:'', origin:'', productionDate:'', shelfLife:'', freezerLocation:'', barcode:'',
      packagingPhotoUrl: IMAGE_MAP[n] ? `/img/ingredient/${IMAGE_MAP[n]}.webp` : '' };
  });
  const dish = {
    id, name, enName: titles[i].join(' '), description: subs[i], price: prices[i],
    category: i===6?'snacks':'noodles', subCategory:'a4v3-signature', subCategoryName:'A4v3 招牌榜',
    truckIds:['truck-01'], pool:'store', ownerTruckId:'truck-01', isPopular:true,
    orderType:'both', badgeText:tops[i], typeTag:i===6?'堂食/外卖 · ¥1/个':'堂食/外卖',
    prepTime:'约8m', imageUrl:`/img/hero/dish-hero-${String(i+1).padStart(2,'0')}.webp`,
    cardImageUrl:`/img/portion/portion-${String(i+1).padStart(2,'0')}-large.webp`, available:true,
    customTags:[...titles[i], tops[i]], barcode:'', nutrition:{calories:'',protein:''}, originSource:'', chefNotes:'',
    ingredients, weightGroups: wg.map(g=>({...g})),
    variants: [
      { id:`${id}-v-small`, name:'小份', price:prices[i], isDefault:true, imageUrl:`/img/portion/portion-${String(i+1).padStart(2,'0')}-small.webp` },
      { id:`${id}-v-large`, name:'大份', price:Number((prices[i]*1.4).toFixed(2)), imageUrl:`/img/portion/portion-${String(i+1).padStart(2,'0')}-large.webp` },
    ],
  };
  const payload = {...dish};
  DISH_COLUMNS.forEach(k=>delete payload[k]);
  return { id, name, en_name:dish.enName, category:dish.category, sub_category:dish.subCategory,
    price:dish.price, original_price:null, order_type:dish.orderType, is_popular:true, is_chef_special:false, payload };
});

// 逐条 PATCH 整体替换 payload（upsert 的 jsonb 浅合并会让旧 ingredients 覆盖新图，必须用 PATCH）
for (const r of rows) {
  const res = await fetch(`${BASE}?id=eq.${r.id}`, {
    method:'PATCH', headers:{...H, 'Prefer':'return=minimal'},
    body: JSON.stringify({ payload: r.payload }),
  });
  console.log('PATCH', r.id, res.status);
  if (!res.ok) throw new Error(await res.text());
}

// 回读校验
const ids = rows.map(r=>r.id);
const check = await fetch(`${BASE}?select=id,payload&id=in.(${ids.join(',')})`, { headers:H });
const got = await check.json();
for (const r of got) {
  const p = (typeof r.payload === 'string') ? JSON.parse(r.payload) : (r.payload || {});
  console.log('回读', r.id, '配图', (p.ingredients||[]).filter(i=>i.packagingPhotoUrl).length, '佐料', (p.weightGroups||[]).length);
}
