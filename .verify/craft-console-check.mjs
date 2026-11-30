import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';
const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
await ctx.addInitScript(() => {
  localStorage.setItem('obsidian_merchant_auth', JSON.stringify({ isLoggedIn: true, phone: '13800000000', staffId: 's1', staffNo: 'M001', name: '审计', role: 'manager', roleTitle: '店长', permissions: [], loginAt: Date.now(), scope: 'all' }));
  localStorage.setItem('obsidian_user_role', 'merchant');
  localStorage.setItem('obsidian_merchant_selected_truck', '"truck-01"');
  localStorage.setItem('obsidian_truck_dishes', JSON.stringify([{
    id: 'd1', name: '招牌牛腩面', enName: 'Beef Noodle', description: '牛骨高汤慢炖',
    price: 28, category: 'noodles', available: true,
    flavorTags: ['果木熏香', '鲜嫩多汁'], craftStandardNote: '慢炖4小时', originSource: '内蒙', supplierName: 'XX供应链',
    remarkPresets: ['少放辣', '免葱花'],
    optionGroups: [{ id: 'og1', name: '辣度', required: true, options: [{ id: 'o1', name: '微辣', priceDelta: 0 }] }]
  }]));
});
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
await p.goto('http://127.0.0.1:4203/merchant', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForTimeout(5000);
// 进菜品沽清
try { await p.getByText('菜品沽清', { exact: true }).first().click({ timeout: 5000 }); } catch {}
await p.waitForTimeout(2000);
// 点编辑
try { await p.getByRole('button', { name: '编辑', exact: true }).first().click({ timeout: 5000 }); } catch {}
await p.waitForTimeout(2500);
const t0 = await p.evaluate(() => document.body.innerText);
console.log('参数弹窗打开:', t0.includes('提交发布') || t0.includes('保存并全网同步'));
// 开真实预览
try { await p.getByRole('button', { name: '真实预览', exact: true }).first().click({ timeout: 5000 }); } catch {}
await p.waitForTimeout(2500);
const t = await p.evaluate(() => document.body.innerText);
console.log('排版编辑器存在:', t.includes('规格页排版'));
console.log('区块列表(一栏/两栏/网格):', ['一栏','两栏','网格'].filter(x => t.includes(x)).length + '/3');
console.log('模板另存按钮:', t.includes('另存为模板'));
console.log('真实规格页渲染:', t.includes('招牌牛腩面') && t.includes('加入购物车'));
// 真实规格页区块标记
const secs = await p.evaluate(() => Array.from(document.querySelectorAll('[data-spec-section]')).map(e => e.getAttribute('data-spec-section')));
console.log('区块标记:', JSON.stringify(secs));
// 模板保存
await p.evaluate(() => { const inp = document.querySelector('input[placeholder="模板名称"]'); if (inp) { const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(inp, '测试模板A'); inp.dispatchEvent(new Event('input', { bubbles: true })); } });
await p.waitForTimeout(400);
try { await p.getByRole('button', { name: '另存为模板' }).first().click({ timeout: 5000 }); } catch {}
await p.waitForTimeout(1000);
const saved = await p.evaluate(() => Object.keys(localStorage).filter(k => k.includes('obsidian_craft_templates')));
console.log('模板已落盘:', JSON.stringify(saved));
const tpl = await p.evaluate(() => { const k = Object.keys(localStorage).find(k => k.includes('obsidian_craft_templates')); return k ? JSON.parse(localStorage.getItem(k))[0]?.name : null; });
console.log('模板名称:', tpl);
// 区块显隐切换
const before = await p.evaluate(() => document.querySelectorAll('[data-spec-section]').length);
try { await p.getByTitle('隐藏此区块').first().click({ timeout: 4000 }); } catch {}
await p.waitForTimeout(800);
const hidden = await p.evaluate(() => Array.from(document.querySelectorAll('[data-spec-section]')).some(e => getComputedStyle(e).display === 'none'));
console.log('区块显隐生效:', hidden, '(切换前', before, '个区块)');
// 保存菜品 → layout 随菜品落盘
try { await p.getByRole('button', { name: '提交发布', exact: true }).first().click({ timeout: 5000 }); } catch {}
await p.waitForTimeout(1500);
const persisted = await p.evaluate(() => {
  const list = JSON.parse(localStorage.getItem('obsidian_truck_dishes') || '[]');
  const d = list.find(x => x.id === 'd1');
  return { hasConfig: !!d?.craftConsoleConfig, mode: d?.craftConsoleConfig?.layout?.mode, sectionCount: d?.craftConsoleConfig?.layout?.sections?.length };
});
console.log('排版随菜品落盘:', JSON.stringify(persisted));
console.log('[ERR]', JSON.stringify(errs.filter((e) => !/CORS|WebSocket|Failed to load/.test(e))));
await b.close();
