import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });

async function runCase(name, dish, shot) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.addInitScript((d) => {
    try { localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d])); } catch {}
  }, dish);
  await p.goto('http://127.0.0.1:4173/', { waitUntil: 'load', timeout: 90000 });
  await p.waitForTimeout(5200);
  const el = p.locator(`text=${dish.name}`).first();
  await el.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await p.mouse.click((await el.boundingBox()).x + 60, (await el.boundingBox()).y + 20);
  await p.waitForTimeout(1200);

  const probe = await p.evaluate(() => {
    const root = document.querySelector('.dish-spec-sheet-v2');
    if (!root) return 'NO-SHEET';
    const ingSection = root.querySelector('#portion-ingredients-section');
    const txt = root.innerText;
    const ingCards = root.querySelectorAll('.ing-card').length;
    const specCards = root.querySelectorAll('.obs-spec-card').length;
    const placeholders = [...root.querySelectorAll('div[role="img"]')].map((d) => ({
      label: d.getAttribute('aria-label'),
      visible: d.offsetWidth > 0 && d.offsetHeight > 0,
    }));
    return {
      ingSectionShown: !!ingSection && ingSection.offsetHeight > 0,
      ingTitleVisible: txt.includes('产品配料'),
      ingEmptyState: txt.includes('商家暂未上传配料清单'),
      ingBadgePending: txt.includes('待商家配置'),
      ingCards,
      specCards,
      specTitleVisible: txt.includes('佐料克重规格'),
      specEmptyState: txt.includes('商家暂未配置佐料克重'),
      placeholders: placeholders.slice(0, 6),
    };
  });
  console.log(`[${name}] ` + JSON.stringify(probe));
  await p.screenshot({ path: shot });
  await ctx.close();
}

// 场景 A：无配料、无佐料、份量走 optionGroups（线上真实形态）→ 区块常驻 + 空态占位
await runCase('A-空数据空态占位', {
  id: 'seed-a', name: '清汤小面', description: '清汤现煮。', price: 8, originalPrice: 8, prevPrice: 8,
  category: 'noodles', orderType: 'both', prepTime: '5m',
  imageUrl: '/img/dish-noodle-braised-beef.webp', available: true,
  optionGroups: [
    { name: '份量', required: true, choices: [{ label: '小份（约250g面）', extraPrice: 0 }, { label: '大份（约350g面）', extraPrice: 2 }] },
  ],
}, '.verify/v2-empty-sections.png');

// 场景 B：有配料/佐料/份量但全部无图 → 卡片渲染 + 空图片占位
await runCase('B-无图占位', {
  id: 'seed-b', name: '香辣烤串', description: '秘制腌料现烤。', price: 15, originalPrice: 18, prevPrice: 18,
  category: 'mains', orderType: 'both', prepTime: '10m', badgeText: '招牌',
  imageUrl: '/img/dish-noodle-braised-beef.webp', available: true,
  variants: [
    { id: 'v1', name: '小份', price: 15, isDefault: true },
    { id: 'v2', name: '大份', price: 18 },
  ],
  ingredients: [
    { id: 'i1', name: '羊肉串', dosageGrams: '5串', brand: '盒马生鲜' },
    { id: 'i2', name: '孜然粉', dosageGrams: '10g', brand: '盒马生鲜' },
  ],
  weightGroups: [
    { id: 'chili', name: '辣椒', min: 0, max: 30, step: 5, grams: 10, spiceMode: true },
    { id: 'scallion', name: '葱花', min: 0, max: 25, step: 5, grams: 10 },
  ],
}, '.verify/v2-placeholder.png');

await b.close();
