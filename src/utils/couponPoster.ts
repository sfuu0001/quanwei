/**
 * 领券海报 PNG 绘制（2026-11-19）
 *
 * 不引第三方依赖：纯 Canvas 2D 手绘，二维码由已有 SVG 转成位图贴入。
 * 目的：商家能把海报直接发朋友圈/群，不用自己截图。
 */

export interface CouponPosterInput {
  title: string;
  faceText: string;
  faceLabel: string;
  code: string;
  qrSvg: string;
  subtitle?: string;
  scopeText?: string;
  expireText?: string;
  brand?: string;
}

const COLORS = {
  dark: '#111111',
  card: '#FFFFFF',
  page: '#f7f7f5',
  border: '#E5E5E5',
  text: '#000000',
  body: '#545454',
  muted: '#888888',
  amber: '#B45309',
  accent: '#c26d00'
};

/** SVG 字符串 → Image（data URL） */
function svgToImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    try {
      const img = new Image();
      const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
      img.src = url;
    } catch (e) {
      reject(e);
    }
  });
}

/** 按字符宽度粗略折行（中文按字、英文按词） */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let cur = '';
  const push = () => { if (cur) { lines.push(cur); cur = ''; } };
  for (const ch of Array.from(text)) {
    const test = cur + ch;
    if (ctx.measureText(test).width > maxWidth && cur) {
      push();
      if (lines.length >= maxLines) break;
    }
    cur = test;
  }
  push();
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].slice(0, -1) + '…';
    return kept;
  }
  return lines;
}

/**
 * 绘制领券海报并返回 PNG dataURL
 */
export async function renderCouponPoster(input: CouponPosterInput): Promise<string> {
  const W = 480;
  const H = 660;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 不可用');

  try { await (document as any).fonts?.ready; } catch { /* 忽略 */ }

  // 背景
  ctx.fillStyle = COLORS.page;
  ctx.fillRect(0, 0, W, H);

  // 卡片
  const cardX = 30;
  const cardY = 30;
  const cardW = W - 60;
  const cardH = H - 60;
  ctx.fillStyle = COLORS.card;
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 1;
  roundRect(ctx, cardX, cardY, cardW, cardH, 14);
  ctx.fill();
  ctx.stroke();

  // 深色头
  ctx.save();
  roundRect(ctx, cardX, cardY, cardW, 92, 14);
  ctx.clip();
  ctx.fillStyle = COLORS.dark;
  ctx.fillRect(cardX, cardY, cardW, 92);
  ctx.restore();

  // 品牌
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 15px system-ui, -apple-system, "PingFang SC", sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(input.brand || 'URBAN RADAR · 流动餐车', cardX + 24, cardY + 36);

  // 标题（白色，2 行内）
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 21px system-ui, -apple-system, "PingFang SC", sans-serif';
  const titleLines = wrapText(ctx, input.title, cardW - 48, 2);
  titleLines.forEach((l, i) => ctx.fillText(l, cardX + 24, cardY + 68 + i * 26));

  // 面额
  let y = cardY + 132;
  ctx.fillStyle = COLORS.muted;
  ctx.font = '500 12px system-ui, -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(input.faceLabel || '立减', cardX + 24, y);
  ctx.fillStyle = COLORS.accent;
  ctx.font = '700 44px system-ui, -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(input.faceText, cardX + 24, y + 46);

  // 副标题
  if (input.subtitle) {
    ctx.fillStyle = COLORS.body;
    ctx.font = '400 14px system-ui, -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(wrapText(ctx, input.subtitle, cardW - 48, 1)[0] || '', cardX + 24, y + 76);
  }

  // 分隔线
  y += 104;
  ctx.strokeStyle = COLORS.border;
  ctx.beginPath();
  ctx.setLineDash([4, 4]);
  ctx.moveTo(cardX + 24, y);
  ctx.lineTo(cardX + cardW - 24, y);
  ctx.stroke();
  ctx.setLineDash([]);

  // 二维码
  const qrSize = 220;
  const qrX = cardX + (cardW - qrSize) / 2;
  const qrY = y + 22;
  try {
    const img = await svgToImage(input.qrSvg);
    ctx.fillStyle = COLORS.card;
    ctx.fillRect(qrX - 8, qrY - 8, qrSize + 16, qrSize + 16);
    ctx.drawImage(img, qrX, qrY, qrSize, qrSize);
  } catch {
    ctx.strokeStyle = COLORS.border;
    ctx.strokeRect(qrX, qrY, qrSize, qrSize);
    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 13px system-ui, sans-serif';
    ctx.fillText('二维码渲染失败', qrX + 70, qrY + qrSize / 2);
  }

  y = qrY + qrSize + 34;

  // 兑换码
  ctx.fillStyle = COLORS.body;
  ctx.font = '400 13px system-ui, -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('兑换码', cardX + 24, y);
  ctx.fillStyle = COLORS.text;
  ctx.font = '700 18px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(input.code, cardX + 24 + 52, y);

  // 适用与有效期
  y += 26;
  ctx.font = '400 12.5px system-ui, -apple-system, "PingFang SC", sans-serif';
  if (input.scopeText) {
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(input.scopeText, cardX + 24, y);
    y += 20;
  }
  if (input.expireText) {
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(input.expireText, cardX + 24, y);
  }

  // 底部条
  ctx.fillStyle = COLORS.dark;
  roundRect(ctx, cardX, cardY + cardH - 44, cardW, 44, 14);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '500 12px system-ui, -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('扫码即可领取 · 门店核销', cardX + 24, cardY + cardH - 16);

  return canvas.toDataURL('image/png');
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 触发浏览器下载 */
export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
}
