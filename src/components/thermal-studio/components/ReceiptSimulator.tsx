import React from 'react';
import type { BridgeLayoutLine } from '../../../utils/localPrintBridge';
import type { MechanicalSettings } from '../types/receipt';
import { getPrinterGeometry } from '../../../utils/localPrintBridge';

/**
 * ReceiptSimulator · 行指令 Canvas 模拟渲染器 v3（路线二：单一事实源）
 * ---------------------------------------------------------------------------
 * 预览 = 纸面行指令的逐像素模拟镜像。与 print_raw.ps1 消费同一份
 * BridgeLayoutLine[]，并按 ps1 同一套画图规则：
 *   contentW = printableWmm(实测/兜底71.95) − marginL − marginR − SAFETY(0.4)
 *   行高 = fontSizePx × 1.2 × 0.75 × factor(1.25/1.4/1.6)
 *   断行 = CJK 逐字符 / 西文按词（模拟 GDI Split-TextLines）
 *   反白 = 内容自适应宽黑块 + padX(10px@203dpi) + 居中
 *   rule = 线宽 w px、double 双线 (0.30/0.62 行高处)
 *   box  = min(W, maxW + padX*2) 描边（dash 虚线美学）+ radius
 *   qr   = 矩阵网格 cell = qrScale × 0.125mm
 * 纸长（先探属性再算纸长）：measure pass 累加内容高度 → 画布高度 =
 *   内容高 + 底部走纸(cutFeedRows+cutOffset) → onPaperLengthMm 回调真实纸长。
 * v3 修复：
 *   A（P0）每行按 size/bold 设置 ctx.font —— 此前只在 pass 开头设 basePx 常规体，
 *      size 倍率（大字标题）与 bold 全部失效、反白块内下方留白（黑带）；
 *   B（P0）wrapWords CJK 逐字符断行 —— 此前中文长行整段不折行（预览溢出、
 *      纸面折行不一致）；
 *   剩余差异仅字体光栅化亚像素（浏览器 vs GDI），排版 100% 一致。
 */

export interface ReceiptSimulatorProps {
  lines: BridgeLayoutLine[];
  settings: MechanicalSettings;
  paperWidthPx: number;
  printableWmm: number;
  onSelectNode?: (nodeId: string) => void;
  selectedNodeId?: string;
  zoom: number;
  /** 纸长实测回调（mm）——measure pass 按绘制内容高度实时计算 */
  onPaperLengthMm?: (mm: number) => void;
}

const SAFETY_MM = 0.4;
const PX_PER_PT = 1.3333;

export const ReceiptSimulator: React.FC<ReceiptSimulatorProps> = ({
  lines,
  settings,
  paperWidthPx,
  printableWmm,
  onSelectNode,
  selectedNodeId,
  zoom,
  onPaperLengthMm,
}) => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const hitMapRef = React.useRef<{ top: number; bottom: number; nodeId: string }[]>([]);

  const is80mm = settings.rollWidth === '80';
  const rollMm = is80mm ? 80 : 58;
  const pxPerMm = paperWidthPx / rollMm;

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const marginPx = settings.marginMm * pxPerMm;
    const startX = marginPx;
    const fontFamily =
      settings.fontType === 'serif'
        ? "'SimSun','NSimSun',serif"
        : settings.fontType === 'mono'
        ? "'Microsoft YaHei Light','Microsoft YaHei',sans-serif"
        : "'Microsoft YaHei','Microsoft YaHei UI','SimHei',sans-serif";
    const basePx = settings.fontSizePt * PX_PER_PT;
    const factor = settings.lineSpacingPx <= 3 ? 1.25 : settings.lineSpacingPx <= 5 ? 1.4 : 1.6;
    const bottomFeedPx = Math.max(4, (settings.cutFeedRows ?? 4) * 8 + (settings.cutOffsetDots ?? 0) * 0.5);

    const fontOf = (px: number, bold: boolean) => `${bold ? 'bold ' : ''}${px.toFixed(1)}px ${fontFamily}`;

    const isCJK = (ch: string) => {
      const code = ch.codePointAt(0) || 0;
      return code > 0x2e7f || (code >= 0x3000 && code <= 0x303f) || (code >= 0xff00 && code <= 0xffef);
    };

    /**
     * 断行（修复 B）：CJK 逐字符、西文按词 —— 模拟 GDI Split-TextLines。
     * 返回断行后的可视行数组（过滤空行）。
     */
    const wrapWords = (c: CanvasRenderingContext2D, text: string, maxW: number): string[] => {
      const out: string[] = [];
      const paras = text.split('\n');
      paras.forEach((para) => {
        let cur = '';
        const tokens = para.split(' ');
        tokens.forEach((word, wi) => {
          let rest = word;
          const joiner = cur ? ' ' : '';
          if (c.measureText(cur + joiner + rest).width <= maxW) {
            cur = cur + joiner + rest;
            return;
          }
          // 超宽：CJK 逐字符切、西文整词下移
          if (isCJK(rest[0]) || isCJK(word[0])) {
            while (rest.length) {
              let acc = cur;
              let cut = 0;
              for (const ch of rest) {
                if (c.measureText(acc + ch).width > maxW && acc !== cur) break;
                acc += ch;
                cut++;
                if (c.measureText(acc).width > maxW) break;
              }
              if (cut === 0) cut = 1;
              out.push(acc);
              cur = '';
              rest = rest.slice(cut);
              if (c.measureText(rest).width <= maxW) break;
            }
            if (rest) cur = rest;
          } else {
            if (cur) out.push(cur);
            cur = rest;
          }
          void wi;
        });
        if (cur) out.push(cur);
      });
      return out.filter((v) => v.trim().length > 0);
    };

    /**
     * 单遍渲染：measureOnly=true 时不落笔只累加高度（模拟 ps1 MeasureOnly）。
     * 返回内容终 y（px）。
     */
    const renderPass = (c: CanvasRenderingContext2D, contentW: number, measureOnly: boolean): number => {
      let y = Math.max(8, settings.marginMm * pxPerMm * 0.6);
      const hit: { top: number; bottom: number; nodeId: string }[] = [];

      lines.forEach((ln) => {
        const size = (ln.size ?? 1) * basePx;
        const lineH = size * 1.2 * 0.75 * factor;
        const bold = !!ln.b;
        // 修复 A（P0）：每行按 size/bold 设置字体——大字标题与加粗恢复生效
        c.font = fontOf(size, bold);

        if (ln.rule) {
          const w = ln.w ?? 1.2;
          const h = size * 1.2 * 0.75;
          if (!measureOnly) {
            c.strokeStyle = '#111111';
            c.lineWidth = w;
            c.beginPath();
            if (ln.rule === 'double') {
              c.moveTo(startX, y + h * 0.30); c.lineTo(startX + contentW, y + h * 0.30);
              c.moveTo(startX, y + h * 0.62); c.lineTo(startX + contentW, y + h * 0.62);
            } else {
              c.moveTo(startX, y + h * 0.45); c.lineTo(startX + contentW, y + h * 0.45);
            }
            c.stroke();
          }
          y += h * factor;
          return;
        }

        if (ln.qr) {
          const m = ln.qr.length;
          const scale = (ln as { qrScale?: number }).qrScale ?? 4;
          const cell = scale * 0.125 * pxPerMm;
          const qrW = m * cell;
          if (!measureOnly) {
            const qx = startX + (contentW - qrW) / 2;
            ln.qr.forEach((row, ry) =>
              row.forEach((dot, rx) => {
                if (dot) {
                  c.fillStyle = '#111111';
                  c.fillRect(qx + rx * cell, y + ry * cell, cell, cell);
                }
              })
            );
          }
          y += qrW + lineH * 0.3;
          return;
        }

        if (ln.invert && ln.t) {
          const vis = wrapWords(c, ln.t, contentW - 20);
          let maxW = 0;
          vis.forEach((v) => { maxW = Math.max(maxW, c.measureText(v).width); });
          const boxW = Math.min(contentW, maxW + 20);
          const boxH = lineH * vis.length + 8;
          if (!measureOnly) {
            const bx = startX + (contentW - boxW) / 2;
            c.fillStyle = '#111111';
            c.fillRect(bx, y, boxW, boxH);
            c.fillStyle = '#ffffff';
            vis.forEach((v, i) => c.fillText(v, bx + 10, y + 4 + i * lineH));
            if (ln.nodeId) hit.push({ top: y, bottom: y + boxH, nodeId: ln.nodeId });
          }
          y += boxH + 2;
          return;
        }

        if (ln.box && ln.t) {
          const padX = ln.boxPadX ?? 4;
          const padY = ln.boxPadY ?? 2;
          const vis = wrapWords(c, ln.t, contentW - padX * 2);
          let maxW = 0;
          vis.forEach((v) => { maxW = Math.max(maxW, c.measureText(v).width); });
          const boxW = ln.boxFit ? Math.min(contentW, maxW + padX * 2) : contentW;
          const boxH = lineH * vis.length + padY * 2;
          if (!measureOnly) {
            const bx = startX + (contentW - boxW) / 2;
            c.strokeStyle = '#111111';
            c.lineWidth = 1.5;
            if (ln.dash) c.setLineDash([4, 3]);
            c.beginPath();
            c.roundRect(bx, y, boxW, boxH, ln.radius ?? 0);
            c.stroke();
            c.setLineDash([]);
            c.fillStyle = '#111111';
            vis.forEach((v, i) => c.fillText(v, bx + padX, y + padY + i * lineH));
            if (ln.nodeId) hit.push({ top: y, bottom: y + boxH, nodeId: ln.nodeId });
          }
          y += boxH + 2;
          return;
        }

        if (ln.l !== undefined && ln.r !== undefined) {
          if (!measureOnly) {
            const rW = c.measureText(ln.r).width;
            c.fillStyle = '#2b2b33';
            c.fillText(ln.l, startX, y);
            c.fillText(ln.r, startX + contentW - rW, y);
            if (ln.nodeId) hit.push({ top: y, bottom: y + lineH, nodeId: ln.nodeId });
          }
          y += lineH;
          return;
        }

        const text = ln.t ?? '';
        if (!text) { y += lineH * 0.5; return; }
        const align = ln.a || 'left';
        const vis = wrapWords(c, text, contentW);
        vis.forEach((v) => {
          const vw = c.measureText(v).width;
          if (!measureOnly) {
            if (ln.invert) {
              const bx = startX + (contentW - vw - 16) / 2;
              c.fillStyle = '#111111';
              c.fillRect(bx, y - 2, vw + 16, lineH + 4);
              c.fillStyle = '#ffffff';
              c.fillText(v, bx + 8, y);
            } else {
              c.fillStyle = '#2b2b33';
              const tx = align === 'center' ? startX + (contentW - vw) / 2 : align === 'right' ? startX + contentW - vw : startX;
              c.fillText(v, tx, y);
            }
          }
          y += lineH;
        });
        if (ln.nodeId) hit.push({ top: y - lineH * vis.length, bottom: y, nodeId: ln.nodeId });
      });

      hitMapRef.current = measureOnly ? hitMapRef.current : hit;
      return y;
    };

    const run = () => {
      const contentW = Math.max(20, printableWmm - settings.marginMm * 2 - SAFETY_MM) * pxPerMm;

      // Pass 1 · 测量（不落笔）：算内容总高 → 纸长 mm（先探属性再算纸长）
      ctx.font = fontOf(basePx, false);
      const contentYPx = renderPass(ctx, contentW, true);
      const totalPx = contentYPx + bottomFeedPx;
      const trimH = Math.ceil(totalPx + 12);

      // 画布按纸长定尺寸
      canvas.width = paperWidthPx * dpr;
      canvas.height = trimH * dpr;
      canvas.style.width = `${paperWidthPx}px`;
      canvas.style.height = `${trimH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Pass 2 · 正式绘制
      ctx.fillStyle = '#FFFDF9';
      ctx.fillRect(0, 0, paperWidthPx, trimH);
      // 修复 C（P0）：textBaseline='top' —— v3 重写时丢失。Canvas 默认 alphabetic 基线
      // 会让所有 fillText 相对 y 上浮约 0.75×字高：反白块白字上缘出块（白字上白底不可见
      // →「文字上半被裁」）、黑块盖住上一行文字、胶囊内文字与框错位——全部同根因
      ctx.textBaseline = 'top';
      renderPass(ctx, contentW, false);

      onPaperLengthMm?.(Math.round(totalPx / pxPerMm));
    };

    run();
    hitMapRef.current = [];
  }, [lines, settings, paperWidthPx, printableWmm, selectedNodeId, zoom, pxPerMm, is80mm]);

  return (
    <canvas
      ref={canvasRef}
      className="block cursor-pointer"
      style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
      onClick={(e) => {
        if (!onSelectNode) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const clickY = (e.clientY - rect.top) / (zoom / 100);
        const hit = hitMapRef.current.find((h) => clickY >= h.top && clickY <= h.bottom);
        if (hit) onSelectNode(hit.nodeId);
      }}
    />
  );
};
