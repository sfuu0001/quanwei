import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox'] });

const SEGS = [
  { id: 's1', type: 'text', text: '牛骨高汤小火慢炖 4 小时，' },
  { id: 's2', type: 'inlineTag', text: '牛腩软烂', color: '#c2410c' },
  { id: 's3', type: 'text', text: '，碱水面现点弹牙，' },
  { id: 's4', type: 'rectTag', text: '汤浓面香', color: '#E8C36A', bgColor: '#121212', borderColor: '#3a3226' }
];
const injectDish = (segments) => ({
  id: 'dish-rich-1', name: '招牌牛腩面', enName: 'Beef Noodle', description: segments ? segments.map(s => s.text).join('') : '牛骨高汤慢炖',
  descriptionSegments: segments, price: 28, category: 'noodles', available: true
});

// A) 食客端渲染：注入带 segments 的菜品，列表视图检查彩色节点
{
  const ctx = await b.newContext({ viewport: { width: 430, height: 900 } });
  await ctx.addInitScript((dish) => {
    localStorage.setItem('obsidian_user_role', 'customer');
    localStorage.setItem('obsidian_truck_dishes', JSON.stringify([dish]));
    localStorage.setItem('obsidian_merchant_dish_view_mode', '"list"');
  }, injectDish(SEGS));
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
  await p.goto('http://127.0.0.1:4200/?role=customer&tab=menu', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(5500);
  const r = await p.evaluate(() => {
    const txt = document.body.innerText;
    // 找带 inline style color 的 span（彩字/矩形标签渲染节点）
    const colored = Array.from(document.querySelectorAll('span[style*="color"]')).map((e) => ({ t: (e.textContent || '').trim(), c: e.getAttribute('style') }));
    return {
      hasText: txt.includes('牛骨高汤小火慢炖'),
      colored: colored.filter((x) => x.t.includes('牛腩软烂') || x.t.includes('汤浓面香')).slice(0, 4),
      noRawMarkup: !txt.includes('inlineTag') && !txt.includes('rectTag')
    };
  });
  console.log('食客端 简介文字渲染:', r.hasText);
  console.log('食客端 彩字/矩形标签节点:', JSON.stringify(r.colored));
  console.log('食客端 无原始标记泄漏:', r.noRawMarkup);
  console.log('[ERR-A]', JSON.stringify(errs.filter((e) => !/CORS|WebSocket|Failed to load/.test(e))));
  await ctx.close();
}
// A2) 纯文本回退：无 segments 时正常显示 description
{
  const ctx = await b.newContext({ viewport: { width: 430, height: 900 } });
  await ctx.addInitScript((dish) => {
    localStorage.setItem('obsidian_user_role', 'customer');
    localStorage.setItem('obsidian_truck_dishes', JSON.stringify([dish]));
  }, injectDish(null));
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
  await p.goto('http://127.0.0.1:4200/?role=customer&tab=menu', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(5000);
  const t = await p.evaluate(() => document.body.innerText);
  console.log('纯文本回退正常:', t.includes('牛骨高汤慢炖'), 'ERR:', JSON.stringify(errs.slice(0,1)));
  await ctx.close();
}

// B) 商家后台编辑器：打开菜品参数弹窗，确认编辑器存在且可添加标签
{
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
  await ctx.addInitScript((dish) => {
    localStorage.setItem('obsidian_merchant_auth', JSON.stringify({ isLoggedIn: true, phone: '13800000000', staffId: 's1', staffNo: 'M001', name: '审计', role: 'manager', roleTitle: '店长', permissions: [], loginAt: Date.now(), scope: 'all' }));
    localStorage.setItem('obsidian_user_role', 'merchant');
    localStorage.setItem('obsidian_truck_dishes', JSON.stringify([dish]));
  }, injectDish(SEGS));
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
  await p.goto('http://127.0.0.1:4200/merchant', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(5000);
  try { await p.getByText('菜品沽清', { exact: true }).first().click({ timeout: 5000 }); } catch (e) { console.log('点菜品沽清失败:', e.message.slice(0, 60)); }
  await p.waitForTimeout(2000);
  // 点「编辑」打开参数弹窗，再切到 SOP tab（简介编辑器在那里）
  try { await p.getByRole('button', { name: '编辑', exact: true }).first().click({ timeout: 5000 }); } catch (e) { console.log('点编辑失败:', e.message.slice(0,60)); }
  await p.waitForTimeout(2500);
  try { await p.getByText('烹饪 SOP', { exact: false }).first().click({ timeout: 4000 }); } catch {}
  await p.waitForTimeout(2000);
  const txt = await p.evaluate(() => document.body.innerText);
  console.log('后台 简介编辑器存在:', txt.includes('菜品简介 · 富文本标签') || txt.includes('简介片段'));
  console.log('后台 三类片段按钮:', ['添加文字','添加彩字标签','添加矩形标签'].filter(x => txt.includes(x)).length + '/3');
  console.log('后台 预设色板:', txt.includes('黑金') || txt.includes('炭红'));
console.log('后台 诊断 关键片段:', JSON.stringify(txt.slice(600, 1600)));
const btns = await p.evaluate(() => Array.from(document.querySelectorAll('button')).map((e) => (e.textContent || '').trim().slice(0, 30)).filter((t) => t.includes('牛腩') || t.includes('编辑') || t.includes('参数')).slice(0, 12));
console.log('后台 菜品相关按钮:', JSON.stringify(btns));
  console.log('[ERR-B]', JSON.stringify(errs.filter((e) => !/CORS|WebSocket|Failed to load/.test(e))));
  await ctx.close();
}
await b.close();
