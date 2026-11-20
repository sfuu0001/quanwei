/**
 * 回归验证：菜品图片上传压缩（2026-11-20）
 *
 * 背景：上传原图零压缩直存 base64，一张手机原图（≈4MB）编码后 ≈5.4MB，
 * 单张即可顶满 localStorage 5MB 配额 → 菜单落盘静默失败 → 刷新回退。
 *
 * 断言：
 *   ① 手机原图（3024×4032）压缩后 ≤ 160KB 且长边 ≤ 1280
 *   ② 极端噪声图（JPEG 最难压的内容）也能显著下降并落到可接受区间
 *   ③ GIF 等不可重编码格式原样返回（skipped，不丢帧）
 *   ④ 体积统计与内联图报告可用（配额排查工具）
 *
 * 用法：node scripts/verify-image-compress.mjs [baseUrl]
 */
import { chromium } from 'file:///C:/Users/sfuu0/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/sfuu0/AppData/Local/ms-playwright/chromium-1228/chrome-win64/chrome.exe';
const BASE = process.argv[2] || 'http://127.0.0.1:3000/';

const browser = await chromium.launch({ executablePath: EXE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 900, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(8000);

const r = await page.evaluate(async () => {
  const mod = await import('/src/utils/imageCompress.ts');

  /** 生成一张「照片感」的大图（渐变 + 圆形 + 轻噪声），模拟真实菜品照 */
  async function makePhotoFile(w, h, noisy = false) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#2b1a12');
    g.addColorStop(0.5, '#c9722f');
    g.addColorStop(1, '#1a1210');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, Math.random() * w * 0.12, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${180 + Math.random() * 60},${90 + Math.random() * 120},40,0.35)`;
      ctx.fill();
    }
    if (noisy) {
      const img = ctx.getImageData(0, 0, w, h);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (Math.random() - 0.5) * 120;
        img.data[i] += n;
        img.data[i + 1] += n;
        img.data[i + 2] += n;
      }
      ctx.putImageData(img, 0, 0);
    }
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.95));
    return new File([blob], noisy ? 'noise.jpg' : 'photo.jpg', { type: 'image/jpeg' });
  }

  const photo = await makePhotoFile(3024, 4032, false);
  const photoRes = await mod.compressImageFile(photo);

  const noise = await makePhotoFile(1400, 1400, true);
  const noiseRes = await mod.compressImageFile(noise);

  // 1×1 透明 GIF（不可重编码格式）
  const gifBytes = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), (c) => c.charCodeAt(0));
  const gif = new File([gifBytes], 'x.gif', { type: 'image/gif' });
  const gifRes = await mod.compressImageFile(gif);

  // 配额排查工具
  localStorage.setItem('__budget_probe__', 'x'.repeat(5000));
  const usage = mod.estimateDataUrlBytes(photoRes.dataUrl);
  const budgetMod = await import('/src/utils/storageBudget.ts');
  const ls = budgetMod.measureLocalStorage();
  const inline = budgetMod.reportInlineDishImages([
    { id: 'a', imageUrl: photoRes.dataUrl },
    { id: 'b', imageUrl: '/assets/x.webp' }
  ]);
  localStorage.removeItem('__budget_probe__');

  return {
    photo: {
      originalBytes: photoRes.originalBytes,
      bytes: photoRes.bytes,
      width: photoRes.width,
      height: photoRes.height,
      passes: photoRes.passes,
      skipped: photoRes.skipped,
      mime: photoRes.dataUrl.slice(0, 22)
    },
    noise: { originalBytes: noiseRes.originalBytes, bytes: noiseRes.bytes, width: noiseRes.width, height: noiseRes.height },
    gif: { skipped: gifRes.skipped, bytes: gifRes.bytes, originalBytes: gifRes.originalBytes },
    tools: { estimateMatches: usage === photoRes.bytes, topKey: ls.entries[0]?.key, inlineCount: inline.count }
  };
});

const TARGET = 160 * 1024;
const checks = [
  ['手机原图压缩后 ≤ 160KB', r.photo.bytes <= TARGET, `${(r.photo.bytes / 1024).toFixed(1)}KB`],
  ['长边缩到 ≤ 1280', Math.max(r.photo.width, r.photo.height) <= 1280, `${r.photo.width}×${r.photo.height}`],
  ['输出为 JPEG data URL', r.photo.mime.startsWith('data:image/jpeg'), r.photo.mime],
  ['压缩比 > 10 倍', r.photo.originalBytes / r.photo.bytes > 10, `${(r.photo.originalBytes / 1024).toFixed(0)}KB→${(r.photo.bytes / 1024).toFixed(1)}KB`],
  ['噪声图也显著下降（≤ 400KB）', r.noise.bytes <= 400 * 1024, `${(r.noise.bytes / 1024).toFixed(1)}KB`],
  ['GIF 不重编码（skipped）', r.gif.skipped === true, String(r.gif.skipped)],
  ['GIF 体积不变', r.gif.bytes === r.gif.originalBytes, `${r.gif.bytes}/${r.gif.originalBytes}`],
  ['体积估算与统计一致', r.tools.estimateMatches === true, ''],
  ['内联图报告只统计 base64', r.tools.inlineCount === 1, `count=${r.tools.inlineCount}`],
  ['无运行时报错', errors.length === 0, '']
];

let ok = true;
for (const [name, pass, extra] of checks) {
  console.log(`${pass ? '✓' : '✗'} ${name}${pass ? '' : `  ← ${extra}`}`);
  if (!pass) ok = false;
}
console.log('\n实测数据：', JSON.stringify(r, null, 0));
if (errors.length) console.log('运行时错误：', errors.slice(0, 3));

await browser.close();
process.exit(ok ? 0 : 1);
