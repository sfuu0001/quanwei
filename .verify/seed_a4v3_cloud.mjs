// 把 A4v3 七道菜 upsert 到线上 PostgREST dishes 表（真实后端写入）
import { readFileSync } from 'node:fs';

const KEY = 'wbpk_6dcf0ea44fcc5a8a406ad1bdead4234030f99a8f';
const BASE = 'http://8.218.78.55/.cloud/database/rest/dishes';
const H = { 'x-wb-webapp-access-key': KEY, 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=minimal' };

// 直接从源码数据文件读取 seeds（用正则解析，避免 TS 编译依赖）
const src = readFileSync('src/data/a4v3NoodleDishes.ts', 'utf8');
const block = src.slice(src.indexOf('const seeds: A4DishSeed[] = ['), src.indexOf('export const A4V3_NOODLE_DISHES'));

const names = [...block.matchAll(/name: '([^']+)'/g)].map(m => m[1]);
const titles = [...block.matchAll(/titleLines: \['([^']+)', '([^']+)'\]/g)].map(m => [m[1], m[2]]);
const tops = [...block.matchAll(/top: '([^']+)'/g)].map(m => m[1]);
const prices = [...block.matchAll(/price: (\d+)/g)].map(m => Number(m[1]));
const subs = [...block.matchAll(/subtitle: '([^']+)'/g)].map(m => m[1]);
const ingLines = [...block.matchAll(/ingredientLine: '([^']+)'/g)].map(m => m[1]);
console.log('解析数量', { names: names.length, titles: titles.length, tops: tops.length, prices: prices.length, subs: subs.length, ings: ingLines.length });
if (names.length !== 7) throw new Error('seeds 解析失败');

const DISH_COLUMNS = ['id','name','enName','category','subCategory','price','originalPrice','available','orderType','isPopular','isChefSpecial'];
const rows = names.map((name, i) => {
  const id = `dish-a4v3-${String(i+1).padStart(2,'0')}`;
  const dish = {
    id, name, enName: titles[i].join(' '), description: subs[i], price: prices[i],
    category: i === 6 ? 'snacks' : 'noodles', subCategory: 'a4v3-signature', subCategoryName: 'A4v3 招牌榜',
    truckIds: ['truck-01'], pool: 'store', ownerTruckId: 'truck-01', isPopular: true,
    orderType: 'both', badgeText: tops[i], typeTag: i===6 ? '堂食/外卖 · ¥1/个' : '堂食/外卖',
    prepTime: '约8m', imageUrl: `/img/a4v3-dish-${String(i+1).padStart(2,'0')}.webp`, available: true,
    customTags: [...titles[i], tops[i]], barcode: '', nutrition: { calories:'', protein:'' }, originSource:'', chefNotes:'',
    ingredients: ingLines[i].split('·').map((raw, j) => ({
      id: `${id}-ing-${j+1}`, name: raw.trim(), dosageGrams:'', brand:'', origin:'', productionDate:'', shelfLife:'', freezerLocation:'', barcode:''
    })),
  };
  const payload = { ...dish };
  DISH_COLUMNS.forEach(k => delete payload[k]);
  return { id, name, en_name: dish.enName, category: dish.category, sub_category: dish.subCategory,
    price: dish.price, original_price: null, order_type: dish.orderType, is_popular: true, is_chef_special: false, payload };
});

const res = await fetch(BASE, { method: 'POST', headers: H, body: JSON.stringify(rows) });
const txt = await res.text();
console.log('UPSERT 状态', res.status, txt.slice(0, 300));

// 回读校验
const verify = await fetch(`${BASE}?select=id,name,price&id=in.(${rows.map(r=>r.id).join(',')})`, { headers: H });
const got = await verify.json();
console.log('回读条数', Array.isArray(got) ? got.length : got);
console.log('回读明细', JSON.stringify(got));
