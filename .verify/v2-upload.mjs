// 商家端配料/佐料图片上传 → 落库 → 食客端渲染 端到端实测
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
import zlib from 'node:zlib';
import fs from 'node:fs';

// —— 纯色 PNG 生成（无依赖，zlib 手工构建） ——
const crcTable = (() => {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function makePng(r, g, b, size = 64) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8bit RGB
  const px = Buffer.from([r, g, b]);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3)]);
  for (let i = 0; i < size; i++) px.copy(row, 1 + i * 3);
  const idat = zlib.deflateSync(Buffer.concat(Array.from({ length: size }, () => row)));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)),
  ]);
}
const PNG_RED = '.verify/_up_red.png';
const PNG_GREEN = '.verify/_up_green.png';
fs.writeFileSync(PNG_RED, makePng(214, 69, 54));   // 红：配料碱水面
fs.writeFileSync(PNG_GREEN, makePng(76, 154, 92)); // 绿：佐料辣椒面

const C = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: C, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));

const DISH = '审计测试面';
const dish = {
  id: 'seed-audit-1',
  name: DISH,
  description: '商家端图片上传链路验证用菜品。',
  price: 10, originalPrice: 12.5, prevPrice: 12.5,
  category: 'noodles', orderType: 'both', prepTime: '8m',
  imageUrl: '/img/dish-noodle-braised-beef.webp',
  available: true,
  variants: [
    { id: 'v-small', name: '小份', price: 10, isDefault: true, specRatio: '250g' },
    { id: 'v-big', name: '大份', price: 13, specRatio: '350g' },
  ],
  ingredients: [
    { id: 'i-noodle', name: '碱水面', dosageGrams: '250g', brand: '盒马生鲜' },
    { id: 'i-beef', name: '炖牛腩', dosageGrams: '3块', brand: '盒马生鲜' },
  ],
};
const SESSION = {
  isLoggedIn: true, phone: '13800000000', staffId: 'staff-01', staffNo: 'M001',
  name: '本地演示店长', role: 'manager', roleTitle: '店长',
  permissions: ['menu:status_toggle', 'menu:price_edit', 'staff:manage_members'],
  hardwareHash: 'local-preview', deviceFingerprint: 'local-preview', loginAt: new Date().toISOString()
};

await p.addInitScript(({ d, s }) => {
  try {
    localStorage.setItem('obsidian_merchant_auth', JSON.stringify(s));
    localStorage.setItem('obsidian_truck_dishes', JSON.stringify([d]));
    localStorage.setItem('obsidian_merchant_active_tab', JSON.stringify('menu'));
  } catch {}
}, { d: dish, s: SESSION });

await p.goto('http://127.0.0.1:4173/merchant', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(5500);

// —— 打开菜品编辑弹窗 ——
await p.evaluate((name) => {
  const el = [...document.querySelectorAll('*')].find(
    (n) => n.childElementCount === 0 && (n.textContent || '').includes(name)
  );
  let card = el;
  for (let i = 0; i < 8 && card?.parentElement; i++) {
    card = card.parentElement;
    const btn = [...(card.querySelectorAll('button') || [])].find(
      (x) => (x.textContent || '').trim() === '编辑'
    );
    if (btn) { btn.click(); return; }
  }
}, DISH);
await p.waitForTimeout(1800);

// —— Tab: 食材溯源 SOP ——
const sopTab = p.locator('button', { hasText: '食材溯源 SOP' }).first();
if (await sopTab.count()) { await sopTab.click({ force: true }); await p.waitForTimeout(700); }

// —— ① 配料「碱水面」上传图片：相机拍照模态 → 相册文件 ——
const cameraBtn = p.locator('button', { hasText: '相机拍照' }).first();
await cameraBtn.evaluate((n) => n.scrollIntoView({ block: 'center' }));
await cameraBtn.click({ force: true });
await p.waitForTimeout(1200);
console.log('拍照模态出现 ' + ((await p.locator('text=食材包装相机拍照存根').count()) > 0 ? 'OK' : 'MISS'));

// 模态内 hidden file input 直接注入红图（模态根含 z-[70]）
const modalInput = p.locator('div[class*="z-[70]"] input[type="file"]').first();
await modalInput.setInputFiles(PNG_RED);
await p.waitForTimeout(1400); // 等预览渲染
await p.screenshot({ path: '.verify/m-up-modal-preview.png' });
await p.locator('button', { hasText: '确认存根并采用' }).first().click();
await p.waitForTimeout(900);

const ingThumb = await p.evaluate(() => {
  const img = [...document.querySelectorAll('img[alt="Packaging Stub"]')]
    .find((i) => (i.src || '').startsWith('data:image'));
  return img ? 'dataUrl(' + img.src.length + 'B)' : 'MISS';
});
console.log('配料存根缩略图 ' + ingThumb);
await p.screenshot({ path: '.verify/m-up-ing-filled.png' });

// —— ② 佐料「辣椒面」上传图片：WeightGroupEditor → filechooser ——
await p.locator('button', { hasText: '新增佐料' }).first().click();
await p.waitForTimeout(400);
await p.locator('input[placeholder*="佐料名称"]').first().fill('辣椒面');
await p.locator('input[title="最大克重"]').first().fill('30');
await p.waitForTimeout(300);

const pickBtn = p.locator('button[title="上传佐料实物图"]').first();
await pickBtn.evaluate((n) => n.scrollIntoView({ block: 'center' }));
const [chooser] = await Promise.all([p.waitForEvent('filechooser'), pickBtn.click()]);
await chooser.setFiles(PNG_GREEN);
await p.waitForTimeout(1500); // 等压缩落图

const wgThumb = await p.evaluate(() => {
  const btn = document.querySelector('button[title="上传佐料实物图"]');
  const img = btn?.querySelector('img');
  return img && (img.src || '').startsWith('data:image')
    ? 'dataUrl(' + img.src.length + 'B)' : 'MISS';
});
console.log('佐料缩略图 ' + wgThumb);
await p.screenshot({ path: '.verify/m-up-wg-filled.png' });

// —— 保存 → 断言落库 ——
await p.locator('button', { hasText: '保存并全网同步至餐车前台' }).first().click();
await p.waitForTimeout(1600);
const stored = await p.evaluate(() => {
  const dishes = JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]');
  const d = dishes.find((x) => x.id === 'seed-audit-1');
  return {
    ingImg: d?.ingredients?.[0]?.packagingPhotoUrl?.startsWith('data:image')
      ? 'OK(' + d.ingredients[0].packagingPhotoUrl.length + 'B)' : JSON.stringify(d?.ingredients?.[0]?.packagingPhotoUrl || null).slice(0, 30),
    wgImg: d?.weightGroups?.[0]?.imageUrl?.startsWith('data:image')
      ? 'OK(' + d.weightGroups[0].imageUrl.length + 'B)' : JSON.stringify(d?.weightGroups?.[0]?.imageUrl || null).slice(0, 30),
    wgName: d?.weightGroups?.[0]?.name || 'MISS',
  };
});
console.log('落库断言 ' + JSON.stringify(stored));

// —— 食客端：带图菜品打开 V2 详情，验证卡片真图渲染 ——
const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]'));
await p.setViewportSize({ width: 390, height: 844 });
await p.evaluate((ds) => {
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify(ds));
  localStorage.setItem('obsidian_merchant_auth', '');
}, saved);
await p.goto('http://127.0.0.1:4173/', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(5200);
const el = p.locator(`text=${DISH}`).first();
await el.evaluate((n) => n.scrollIntoView({ block: 'center' }));
await p.mouse.click((await el.boundingBox()).x + 60, (await el.boundingBox()).y + 20);
await p.waitForTimeout(1400);

const cust = await p.evaluate(() => {
  const root = document.querySelector('.dish-spec-sheet-v2');
  if (!root) return 'NO-SHEET';
  const ingImg = root.querySelector('.ing-card img');
  const specImg = root.querySelector('.obs-spec-card img');
  return {
    ingCardImg: ingImg && (ingImg.getAttribute('src') || '').startsWith('data:image')
      ? 'OK(' + ingImg.getAttribute('src').length + 'B)' : 'MISS',
    specCardImg: specImg && (specImg.getAttribute('src') || '').startsWith('data:image')
      ? 'OK(' + specImg.getAttribute('src').length + 'B)' : 'MISS',
    ingName: ingImg?.getAttribute('alt') || '?',
    specName: specImg?.getAttribute('alt') || '?',
    emptyIng: root.innerText.includes('商家暂未上传配料清单'),
    emptySpec: root.innerText.includes('商家暂未配置佐料克重'),
  };
});
console.log('食客端真图渲染 ' + JSON.stringify(cust));

// 滚到配料区截图
await p.evaluate(() => {
  const sec = document.getElementById('portion-ingredients-section');
  sec?.scrollIntoView({ block: 'start' });
});
await p.waitForTimeout(500);
await p.screenshot({ path: '.verify/cust-up-render.png' });

console.log('JS错误 ' + (errs.length ? JSON.stringify(errs.slice(0, 4)) : '无'));
await b.close();
