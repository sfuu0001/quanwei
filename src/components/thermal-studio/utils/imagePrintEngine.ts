/**
 * 转图片打印引擎 (Thermal Raster Image Print Engine) — 美化版引擎 · 图片通道
 * ---------------------------------------------------------------------------
 * 把编译器产出的 BridgeLayoutLine[] 点阵化为热敏机原生分辨率位图 PNG，
 * 交给打印桥 image 通道 1:1 直出（1 画布像素 = 1 打印头点 @203dpi）。
 *
 * 热敏点阵铁律（2026-09-30 转图片打印规范）：
 *   ① 画布宽度：80mm 机 → 576px（58mm 机 → 384px），即打印头物理点数；
 *   ② 文字：关闭抗锯齿（绘制后整帧二值化，无平滑灰阶）；字体恒粗体，
 *      黑体 SimHei → 思源黑体 Source Han Sans SC → Noto Sans SC 兜底链；
 *      字号下限 24px（203dpi 下 ≈ 3mm 字高，热敏纸清晰阈值）；
 *   ③ 颜色：只有纯黑 #000000 与纯白 #FFFFFF，二值化后零灰阶、零阴影；
 *   ④ 导出：PNG 无损（canvas.toDataURL('image/png')），绝不用 JPG。
 *
 * 设计原则（零影响）：本引擎是纯新增旁路，不触碰文字排版通道（layout）、
 * ESC/POS 通道与桥端任何既有逻辑；导出函数失败只抛给调用方展示。
 */
import type { BridgeLayoutLine } from '../../../utils/localPrintBridge';

/** 热敏点阵常量（203dpi：8 点/mm） */
export const RASTER_SPEC = {
  /** 80mm 机有效打印头点数 */
  WIDTH_80MM: 576,
  /** 58mm 机有效打印头点数 */
  WIDTH_58MM: 384,
  /** 正文字号下限 (px)：热敏纸可读阈值，规范要求 ≥24 */
  BASE_FONT_PX: 24,
  MIN_FONT_PX: 24,
  /** 行高倍率（相对字号） */
  LINE_FACTOR: 1.45,
  /** 二值化阈值：亮度 < 160 → 纯黑，否则纯白 */
  BINARIZE_THRESHOLD: 160,
  /** 内容左右留白 (px) */
  SIDE_PAD_PX: 8,
} as const;

export interface ImagePrintOptions {
  /** 纸宽：80 → 576px 画布；58 → 384px 画布 */
  paperWidthMm?: 58 | 80;
}

/** 字体链：恒粗体，黑体优先 → 思源黑体 → Noto Sans SC → 雅黑兜底 */
function fontPx(bold: boolean, scale: number): number {
  const px = Math.round(RASTER_SPEC.BASE_FONT_PX * Math.max(0.6, Math.min(4, scale)));
  return Math.max(RASTER_SPEC.MIN_FONT_PX, px);
}

function fontOf(_bold: boolean, scale: number): string {
  // 规范：字体选粗体（黑体、思源黑体粗体）—— 全部文字一律 bold，不区分常规字重
  return `bold ${fontPx(_bold, scale)}px "SimHei", "Source Han Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif`;
}

const BLACK = '#000000';
const WHITE = '#FFFFFF';

interface Token {
  text: string;
  isWord: boolean; // 西文整词不拆
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let buf = '';
  let bufWord = false;
  for (const ch of text) {
    const code = ch.codePointAt(0) || 0;
    const isCjk = code >= 0x2e80;
    if (ch === ' ') {
      if (buf) tokens.push({ text: buf, isWord: bufWord });
      tokens.push({ text: ' ', isWord: false });
      buf = '';
      bufWord = false;
      continue;
    }
    if (isCjk) {
      if (buf) tokens.push({ text: buf, isWord: bufWord });
      tokens.push({ text: ch, isWord: false });
      buf = '';
      bufWord = false;
    } else {
      if (buf && !bufWord) {
        tokens.push({ text: buf, isWord: bufWord });
        buf = '';
      }
      buf += ch;
      bufWord = true;
    }
  }
  if (buf) tokens.push({ text: buf, isWord: bufWord });
  return tokens;
}

/** 逐 token 贪心换行（西文整词、CJK 逐字，与桥端换行语义对齐） */
function wrapText(g: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  if (!text) {
    out.push('');
    return out;
  }
  for (const para of text.split('\n')) {
    if (!para) {
      out.push('');
      continue;
    }
    let line = '';
    for (const tk of tokenize(para)) {
      const probe = line + tk.text;
      if (line && g.measureText(probe).width > maxW) {
        out.push(line);
        line = tk.text === ' ' ? '' : tk.text;
      } else {
        line = probe;
      }
    }
    out.push(line);
  }
  return out;
}

function applyTransform(text: string): string {
  return text; // 编译器已在 compile 期完成 textTransform，此处原样输出
}

/**
 * 统一遍历绘制/量高（与桥端 print_raw.ps1 Invoke-DrawLayout 同构，双 pass 保证一致）
 * 返回内容总高 (px)。draw=true 时在 g 上以 y0 为顶点绘制。
 */
function traverse(
  g: CanvasRenderingContext2D,
  lines: BridgeLayoutLine[],
  wrapW: number,
  draw: boolean,
  y0: number
): number {
  let y = y0;
  const baseLineH = (scale: number) => fontPx(true, scale) * RASTER_SPEC.LINE_FACTOR;

  for (const ln of lines) {
    if (!ln) continue;
    const scale = typeof ln.size === 'number' && ln.size > 0 ? ln.size : 1;
    const lhMul = typeof ln.lh === 'number' && ln.lh > 0 ? ln.lh : 1;

    // ---- 纯留白 ----
    if (ln.gap != null && ln.t == null && ln.l == null && ln.rule == null && ln.qr == null) {
      y += baseLineH(1) * ln.gap;
      continue;
    }

    // ---- 分割线 ----
    if (ln.rule) {
      const h = baseLineH(1) * 0.75 * lhMul;
      if (draw) {
        g.strokeStyle = BLACK;
        g.lineWidth = Math.max(2, ln.w ?? 2);
        g.setLineDash(ln.rule === 'dashed' ? [8, 6] : []);
        const yMid = y + h * 0.5;
        g.beginPath();
        if (ln.rule === 'double') {
          g.moveTo(0, yMid - 4);
          g.lineTo(wrapW, yMid - 4);
          g.moveTo(0, yMid + 4);
          g.lineTo(wrapW, yMid + 4);
        } else {
          g.moveTo(0, yMid);
          g.lineTo(wrapW, yMid);
        }
        g.stroke();
        g.setLineDash([]);
      }
      y += h;
      continue;
    }

    // ---- 独立二维码 ----
    if (ln.qr && ln.l == null && ln.r == null) {
      const matrix = ln.qr;
      const n = matrix.length;
      if (n > 0) {
        const module = ln.qrScale && ln.qrScale > 0 ? ln.qrScale : 4;
        const quiet = 4 * module;
        const side = n * module;
        const total = side + quiet * 2;
        const qx = Math.max(0, (wrapW - total) / 2) + quiet;
        if (draw) {
          g.fillStyle = BLACK;
          for (let r = 0; r < n; r++) {
            const row = matrix[r] || [];
            for (let c = 0; c < row.length; c++) {
              if (row[c] !== 0) g.fillRect(qx + c * module, y + quiet + r * module, module, module);
            }
          }
        }
        y += total + 4;
      }
      continue;
    }

    const font = fontOf(true, scale);
    g.font = font;
    const lineH = baseLineH(scale) * lhMul;

    // ---- 反白强调块（黑底白字）----
    if (ln.invert) {
      const txt = applyTransform(ln.t || '');
      const padX = 10;
      const padY = 4;
      const vis = wrapText(g, txt, wrapW - padX * 2);
      let maxW = 0;
      for (const v of vis) maxW = Math.max(maxW, g.measureText(v).width);
      const boxW = Math.min(wrapW, maxW + padX * 2);
      const boxH = lineH * vis.length + padY * 2;
      const bx = (wrapW - boxW) / 2;
      if (draw) {
        g.fillStyle = BLACK;
        g.fillRect(bx, y, boxW, boxH);
        g.fillStyle = WHITE;
        g.textAlign = 'center';
        let ty = y + padY;
        for (const v of vis) {
          g.fillText(v, bx + boxW / 2, ty + fontPx(true, scale) * 0.82, boxW - padX * 2);
          ty += lineH;
        }
        g.textAlign = 'left';
      }
      y += boxH + 3;
      continue;
    }

    // ---- 描边区块（白底黑框黑字）----
    if (ln.box) {
      const txt = applyTransform(ln.t || '');
      const padX = ln.boxPadX ?? 8;
      const padY = ln.boxPadY ?? 5;
      const radius = ln.radius ?? 0;
      const vis = wrapText(g, txt, wrapW - padX * 2);
      let maxW = 0;
      for (const v of vis) maxW = Math.max(maxW, g.measureText(v).width);
      const smallLines: string[] = [];
      if (ln.boxTop) smallLines.push(...wrapText(g, ln.boxTop, wrapW - padX * 2));
      if (ln.boxBottom) smallLines.push(...wrapText(g, ln.boxBottom, wrapW - padX * 2));
      for (const v of smallLines) maxW = Math.max(maxW, g.measureText(v).width);
      const smallH = fontPx(true, 1) * RASTER_SPEC.LINE_FACTOR;
      const boxW = ln.boxFit ? Math.min(wrapW, maxW + padX * 2) : wrapW;
      const boxH = lineH * vis.length + padY * 2 + (ln.boxTop ? smallH * wrapText(g, ln.boxTop, wrapW - padX * 2).length + 2 : 0) + (ln.boxBottom ? smallH * wrapText(g, ln.boxBottom, wrapW - padX * 2).length + 2 : 0);
      const bx = (wrapW - boxW) / 2;
      if (draw) {
        g.strokeStyle = BLACK;
        g.fillStyle = BLACK;
        g.lineWidth = 2;
        if (ln.dash) g.setLineDash([7, 5]);
        if (radius > 0.5) {
          const r = Math.min(radius * 2, boxW / 2, boxH / 2);
          if (typeof g.roundRect === 'function') {
            g.beginPath();
            g.roundRect(bx + 1, y + 1, boxW - 2, boxH - 2, r);
            g.stroke();
          } else {
            g.strokeRect(bx + 1, y + 1, boxW - 2, boxH - 2);
          }
        } else {
          g.strokeRect(bx + 1, y + 1, boxW - 2, boxH - 2);
        }
        g.setLineDash([]);
        g.textAlign = 'center';
        let ty = y + padY;
        if (ln.boxTop) {
          for (const v of wrapText(g, ln.boxTop, wrapW - padX * 2)) {
            g.fillText(v, bx + boxW / 2, ty + fontPx(true, 1) * 0.82, boxW - padX * 2);
            ty += smallH;
          }
          ty += 2;
        }
        for (const v of vis) {
          g.fillText(v, bx + boxW / 2, ty + fontPx(true, scale) * 0.82, boxW - padX * 2);
          ty += lineH;
        }
        if (ln.boxBottom) {
          ty += 2;
          for (const v of wrapText(g, ln.boxBottom, wrapW - padX * 2)) {
            g.fillText(v, bx + boxW / 2, ty + fontPx(true, 1) * 0.82, boxW - padX * 2);
            ty += smallH;
          }
        }
        g.textAlign = 'left';
      }
      y += boxH + 4;
      continue;
    }

    const l = ln.l;
    const r = ln.r;
    const t = ln.t;

    if (l != null || r != null) {
      // ---- 左文右码组合行 ----
      if (ln.qr) {
        const matrix = ln.qr;
        const n = matrix.length;
        const module = ln.qrScale && ln.qrScale > 0 ? ln.qrScale : 4;
        const quiet = 4 * module;
        const qrSide = n * module + quiet * 2;
        const textW = Math.max(40, wrapW - qrSide - 6);
        const visQ = wrapText(g, l || '', textW);
        if (draw) {
          g.fillStyle = BLACK;
          let tyQ = y;
          for (const v of visQ) {
            g.fillText(v, 0, tyQ + fontPx(true, scale) * 0.82, textW);
            tyQ += lineH;
          }
          const qx = wrapW - qrSide;
          for (let ri = 0; ri < n; ri++) {
            const row = matrix[ri] || [];
            for (let ci = 0; ci < row.length; ci++) {
              if (row[ci] !== 0) g.fillRect(qx + quiet + ci * module, y + quiet + ri * module, module, module);
            }
          }
        }
        y += Math.max(lineH * visQ.length, qrSide) + 4;
        continue;
      }

      // ---- 两栏行：左标签 + 右值（精确右对齐，不放不下时微缩字号再堆叠）----
      const ls = l || '';
      const rs = r || '';
      let tryScale = scale;
      let rowFont = font;
      let wL = g.measureText(ls).width;
      let wR = g.measureText(rs).width;
      while (wL + wR + 6 > wrapW && tryScale > scale * 0.75) {
        tryScale -= 0.04;
        rowFont = fontOf(true, tryScale);
        g.font = rowFont;
        wL = g.measureText(ls).width;
        wR = g.measureText(rs).width;
      }
      const rowH = fontPx(true, tryScale) * RASTER_SPEC.LINE_FACTOR * lhMul;
      if (draw) {
        g.fillStyle = BLACK;
        g.font = rowFont;
        g.textAlign = 'left';
        g.fillText(ls, 0, y + fontPx(true, tryScale) * 0.82, wrapW);
        g.fillText(rs, wrapW - wR, y + fontPx(true, tryScale) * 0.82, wR + 4);
        if (ln.dots) {
          const dx1 = wL + 5;
          const dx2 = wrapW - wR - 5;
          if (dx2 > dx1 + 4) {
            g.strokeStyle = BLACK;
            g.lineWidth = 1.5;
            g.setLineDash([2, 5]);
            g.beginPath();
            g.moveTo(dx1, y + rowH * 0.62);
            g.lineTo(dx2, y + rowH * 0.62);
            g.stroke();
            g.setLineDash([]);
          }
        }
        g.font = font;
      }
      y += rowH;
      continue;
    }

    if (t != null && t.length > 0) {
      // ---- 单栏行：文本 + 对齐 ----
      const ts = applyTransform(t);
      const align = ln.a || 'left';
      const floor = scale * 0.62;
      let drawScale = scale;
      if (ln.fit) {
        let tryS = scale;
        while (tryS >= floor) {
          g.font = fontOf(true, tryS);
          if (g.measureText(ts).width <= wrapW || tryS - 0.02 < floor) {
            drawScale = tryS;
            break;
          }
          tryS -= 0.02;
        }
      }
      const drawFont = fontOf(true, drawScale);
      g.font = drawFont;
      const vis = wrapText(g, ts, wrapW);
      const dLineH = fontPx(true, drawScale) * RASTER_SPEC.LINE_FACTOR * lhMul;
      if (draw) {
        g.fillStyle = BLACK;
        g.textAlign = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';
        const tx = align === 'center' ? wrapW / 2 : align === 'right' ? wrapW : 0;
        let ty = y;
        for (const v of vis) {
          g.fillText(v, tx, ty + fontPx(true, drawScale) * 0.82, wrapW);
          ty += dLineH;
        }
        g.textAlign = 'left';
        g.font = font;
      }
      y += dLineH * vis.length;
    }
  }

  return y - y0;
}

/**
 * 整帧二值化：把抗锯齿/灰度边缘全部压成纯黑或纯白（关闭平滑的落地方案）
 */
function binarize(canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const img = g.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const th = RASTER_SPEC.BINARIZE_THRESHOLD;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (lum < th) {
      d[i] = 0;
      d[i + 1] = 0;
      d[i + 2] = 0;
    } else {
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
    }
    d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

export interface RasterRenderResult {
  canvas: HTMLCanvasElement;
  widthPx: number;
  heightPx: number;
}

/**
 * 点阵化主入口：BridgeLayoutLine[] → 576px 宽 (80mm) 纯黑白画布
 * 流程：measure pass 量高 → 建画布 → 白底 → draw pass → 整帧二值化（关闭平滑）
 */
export function renderReceiptToCanvas(lines: BridgeLayoutLine[], opts: ImagePrintOptions = {}): RasterRenderResult {
  const widthPx = opts.paperWidthMm === 58 ? RASTER_SPEC.WIDTH_58MM : RASTER_SPEC.WIDTH_80MM;
  const wrapW = widthPx - RASTER_SPEC.SIDE_PAD_PX * 2;

  // Pass 1：量高（离屏 1x1 探针，仅用于 measureText）
  const probe = document.createElement('canvas');
  probe.width = widthPx;
  probe.height = 16;
  const pg = probe.getContext('2d');
  if (!pg) throw new Error('Canvas 2D 上下文不可用，无法点阵化');
  pg.font = fontOf(true, 1);
  const contentH = Math.ceil(traverse(pg, lines, wrapW, false, 0));

  // Pass 2：真实绘制
  const heightPx = Math.max(widthPx / 4, contentH + RASTER_SPEC.SIDE_PAD_PX * 2);
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('Canvas 2D 上下文不可用，无法点阵化');
  g.imageSmoothingEnabled = false;
  // 纯白底（规范：背景纯白 #FFFFFF）
  g.fillStyle = WHITE;
  g.fillRect(0, 0, widthPx, heightPx);
  g.font = fontOf(true, 1);
  traverse(g, lines, wrapW, true, RASTER_SPEC.SIDE_PAD_PX);

  // 整帧二值化：消灭抗锯齿灰阶，只剩纯黑/纯白
  binarize(canvas);

  return { canvas, widthPx, heightPx };
}

/** 画布 → PNG 无损 base64（裸 base64，供打印桥 image 通道） */
export function canvasToPngBase64(canvas: HTMLCanvasElement): string {
  const dataUrl = canvas.toDataURL('image/png'); // PNG 无损，绝不用 JPG
  return dataUrl.replace(/^data:image\/png;base64,/, '');
}

/** 编译行 → PNG 无损 base64（一步到位） */
export function receiptLinesToPngBase64(lines: BridgeLayoutLine[], opts: ImagePrintOptions = {}): string {
  const { canvas } = renderReceiptToCanvas(lines, opts);
  return canvasToPngBase64(canvas);
}

/** 编译行 → 下载 PNG 文件（无损导出） */
export function downloadReceiptPng(lines: BridgeLayoutLine[], filename: string, opts: ImagePrintOptions = {}): void {
  const { canvas } = renderReceiptToCanvas(lines, opts);
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
