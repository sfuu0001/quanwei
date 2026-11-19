import { ReceiptNode, MechanicalSettings } from '../types/receipt';

export interface EscPosCommandBlock {
  nodeId?: string;
  title: string;
  hex: string;
  decoded: string;
}

export function generateEscPosHex(nodes: ReceiptNode[], settings: MechanicalSettings): EscPosCommandBlock[] {
  const blocks: EscPosCommandBlock[] = [];

  // Initialize printer
  blocks.push({
    title: 'Init Printer (ESC @)',
    hex: '1B 40',
    decoded: 'ESC @ (Reset printer hardware buffer)',
  });

  // Set line spacing based on settings
  const lineSpacingByte = Math.min(255, Math.max(16, 24 + settings.lineSpacingPx * 2)).toString(16).padStart(2, '0').toUpperCase();
  blocks.push({
    title: 'Line Spacing (ESC 3 n)',
    hex: `1B 33 ${lineSpacingByte}`,
    decoded: `ESC 3 ${lineSpacingByte} (Pitch: ${settings.lineSpacingPx}px offset)`,
  });

  // Paper width setup
  const widthDots = settings.rollWidth === '80' ? 576 : 384;
  blocks.push({
    title: 'Page Width Configuration',
    hex: settings.rollWidth === '80' ? '1D 57 40 02' : '1D 57 80 01',
    decoded: `GS W (Effective width: ${widthDots} dots, ${settings.rollWidth}mm paper roll)`,
  });

  // Render each node as ESC/POS commands
  nodes.forEach((node, idx) => {
    const commands: string[] = [];
    const dec: string[] = [];

    // Justification
    const alignCode = node.align === 'center' ? '01' : node.align === 'right' ? '02' : '00';
    commands.push(`1B 61 ${alignCode}`);
    dec.push(`ESC a ${alignCode} [Align: ${node.align}]`);

    // Invert Print GS B
    if (node.invertPrint || node.wrapStyle === 'black_invert_banner' || node.wrapStyle === 'vip_black_gold') {
      commands.push('1D 42 01');
      dec.push('GS B 01 [Invert ON]');
    } else {
      commands.push('1D 42 00');
      dec.push('GS B 00 [Invert OFF]');
    }

    // Double Strike ESC E
    if (node.doubleStrike) {
      commands.push('1B 45 01');
      dec.push('ESC E 01 [Double Strike ON]');
    } else {
      commands.push('1B 45 00');
      dec.push('ESC E 00 [Double Strike OFF]');
    }

    // Character Scale GS ! n
    const scaleByte = node.scale === '3x' ? '22' : node.scale === '2x' ? '11' : '00';
    commands.push(`1D 21 ${scaleByte}`);
    dec.push(`GS ! ${scaleByte} [Size: ${node.scale}]`);

    // Text content hex bytes (UTF-8 / GB18030 approximation)
    const textBytes = Array.from(new TextEncoder().encode(node.text))
      .map(b => b.toString(16).padStart(2, '0').toUpperCase())
      .join(' ');
    commands.push(textBytes);
    dec.push(`PRINT: "${node.text}"`);

    // Newline LF
    commands.push('0A');
    dec.push('LF (Line Feed)');

    blocks.push({
      nodeId: node.id,
      title: `Node #${100 + idx}: ${node.name}`,
      hex: commands.join(' '),
      decoded: dec.join(' | '),
    });
  });

  // Paper Feed & Partial Cut
  const cutFeed = settings.cutFeedRows.toString(16).padStart(2, '0').toUpperCase();
  blocks.push({
    title: 'Paper Feed & Partial Cut (GS V 66 n)',
    hex: `1D 56 42 ${cutFeed}`,
    decoded: `GS V B ${settings.cutFeedRows} (Feed ${settings.cutFeedRows} lines, then trigger partial cut blade)`,
  });

  return blocks;
}

export function generateEscPosUint8Array(nodes: ReceiptNode[], settings: MechanicalSettings): Uint8Array {
  const blocks = generateEscPosHex(nodes, settings);
  const hexStrings = blocks.map(b => b.hex).join(' ');
  const hexTokens = hexStrings.split(/\s+/).filter(Boolean);
  return new Uint8Array(hexTokens.map(h => parseInt(h, 16)));
}

export function downloadEscPosBinary(nodes: ReceiptNode[], settings: MechanicalSettings, filename: string = 'thermal_receipt.bin') {
  const byteArray = generateEscPosUint8Array(nodes, settings);
  const blob = new Blob([byteArray as unknown as BlobPart], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Calculate byte length of a string in GB18030 / UTF-8
export function getByteLength(str: string): number {
  return new TextEncoder().encode(str).length;
}

/**
 * 工业工程测算模型：计算当前小票的物理耗材长度 (mm)、出纸时间预估 (s) 与点阵墨量覆盖率 (%)
 */
export interface ReceiptMetrics {
  totalDotsHeight: number;
  lengthMm: number;
  printTimeSec: number;
  inkDutyCycle: number;
  lineCount: number;
  isDutyHigh: boolean;
}

export function calculateReceiptMetrics(nodes: ReceiptNode[], settings: MechanicalSettings): ReceiptMetrics {
  // 基础边距点数: 顶部留白 (mm * 8) + 底部切刀送纸行数 (cutFeedRows * lineSpacing)
  const topMarginDots = (settings.marginMm || 4) * 8;
  const lineSpacing = settings.lineSpacingPx || 4;
  const cutFeedDots = (settings.cutFeedRows || 4) * (24 + lineSpacing);

  let accumulatedDots = topMarginDots + cutFeedDots;
  let totalInkPoints = 0;
  let totalCanvasPoints = 0;

  const paperWidthDots = settings.rollWidth === '80' ? 576 : 384;

  nodes.forEach((node) => {
    const scaleFactor = node.scale === '3x' || node.scaleHeight === '3x' ? 3 : node.scale === '2x' || node.scaleHeight === '2x' ? 2 : 1;
    const fontPt = node.fontSizePt || settings.fontSizePt || 10;
    // 字符行高近似点数: fontPt * 1.333 * scaleFactor + padding
    const paddingVDots = ((node.paddingTopDots || 0) + (node.paddingBottomDots || 0)) * 2;
    const lineDots = Math.max(16, Math.round(fontPt * 1.333 * scaleFactor + lineSpacing + paddingVDots));
    accumulatedDots += lineDots;

    // 墨量覆盖率估算
    const rowPoints = paperWidthDots * lineDots;
    totalCanvasPoints += rowPoints;

    if (node.invertPrint || node.wrapStyle === 'black_invert_banner' || node.wrapStyle === 'vip_black_gold') {
      // 反白打印横幅：黑底白字，黑点覆盖率约 82%
      totalInkPoints += rowPoints * 0.82;
    } else if (node.type === 'QR2D' || node.type === 'BARCODE') {
      // 条码或二维码：约 45% 墨量
      totalInkPoints += rowPoints * 0.45;
    } else if (node.text && node.text.includes('---')) {
      // 虚线或实线分割：约 15% 墨量
      totalInkPoints += rowPoints * 0.15;
    } else {
      // 普通文本行：视字符长度与是否加粗而定
      const textLen = (node.text || '').length;
      const density = (node.doubleStrike ? 0.28 : 0.14) * Math.min(1, Math.max(0.2, textLen / 24));
      totalInkPoints += rowPoints * density;
    }
  });

  // 物理长度 (mm) = 积累点数 / 8 点每毫米 (203 DPI)
  const lengthMm = +(accumulatedDots / 8).toFixed(1);
  // 打印耗时 (秒) = 长度 / 工业机具标称出纸速度 (200 mm/s)
  const printTimeSec = +(lengthMm / 200).toFixed(2);
  // 墨量覆盖率 (%) = 黑点占总面积比
  const inkDutyCycle = +(totalCanvasPoints > 0 ? (totalInkPoints / totalCanvasPoints) * 100 : 12).toFixed(1);

  return {
    totalDotsHeight: accumulatedDots,
    lengthMm,
    printTimeSec,
    inkDutyCycle,
    lineCount: nodes.length,
    isDutyHigh: inkDutyCycle > 38,
  };
}

/**
 * 逆向反编译 ESC/POS 十六进制指令流并还原为小票节点树 (Reverse Decompiler)
 */
export function parseEscPosHexToNodes(hexInput: string): ReceiptNode[] {
  // 清洗输入，支持以空格、换行、\x、0x 分隔的十六进制字符
  const cleaned = hexInput
    .replace(/0x/gi, '')
    .replace(/\\x/gi, '')
    .replace(/[^0-9A-Fa-f]/g, ' ')
    .trim();

  if (!cleaned) return [];

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const bytes = tokens.map((t) => parseInt(t, 16));

  const reconstructedNodes: ReceiptNode[] = [];
  let currentAlign: 'left' | 'center' | 'right' = 'center';
  let currentInvert = false;
  let currentBold = false;
  let currentScale: '1x' | '2x' | '3x' = '1x';
  let textBuffer: number[] = [];

  const flushTextBuffer = () => {
    if (textBuffer.length === 0) return;
    try {
      const decodedText = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(textBuffer)).trim();
      if (decodedText) {
        reconstructedNodes.push({
          id: `node-imported-${reconstructedNodes.length + 1}-${Date.now().toString().slice(-4)}`,
          name: `导入图元: ${decodedText.slice(0, 12)}`,
          text: decodedText,
          type: currentInvert ? 'STAMP' : 'TXT',
          path: `c-body-1/node-imported-${reconstructedNodes.length + 1}`,
          align: currentAlign,
          scale: currentScale,
          scaleWidth: currentScale,
          scaleHeight: currentScale,
          invertPrint: currentInvert,
          doubleStrike: currentBold,
          wrapStyle: currentInvert ? 'black_invert_banner' : 'none',
          fontSizePt: currentScale === '3x' ? 14 : currentScale === '2x' ? 12 : 10,
        });
      }
    } catch {
      // fallback if decoding fails
    }
    textBuffer = [];
  };

  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i];

    // ESC @ (1B 40) - Reset
    if (b === 0x1B && bytes[i + 1] === 0x40) {
      flushTextBuffer();
      currentAlign = 'center';
      currentInvert = false;
      currentBold = false;
      currentScale = '1x';
      i += 2;
      continue;
    }

    // ESC a n (1B 61 n) - Align
    if (b === 0x1B && bytes[i + 1] === 0x61) {
      flushTextBuffer();
      const alignByte = bytes[i + 2];
      currentAlign = alignByte === 1 ? 'center' : alignByte === 2 ? 'right' : 'left';
      i += 3;
      continue;
    }

    // GS B n (1D 42 n) - Invert
    if (b === 0x1D && bytes[i + 1] === 0x42) {
      flushTextBuffer();
      currentInvert = bytes[i + 2] === 1;
      i += 3;
      continue;
    }

    // ESC E n (1B 45 n) - Bold
    if (b === 0x1B && bytes[i + 1] === 0x45) {
      flushTextBuffer();
      currentBold = bytes[i + 2] === 1;
      i += 3;
      continue;
    }

    // GS ! n (1D 21 n) - Scale
    if (b === 0x1D && bytes[i + 1] === 0x21) {
      flushTextBuffer();
      const scaleByte = bytes[i + 2];
      currentScale = scaleByte === 0x22 ? '3x' : scaleByte === 0x11 ? '2x' : '1x';
      i += 3;
      continue;
    }

    // LF (0A) - Line feed
    if (b === 0x0A) {
      flushTextBuffer();
      i++;
      continue;
    }

    // GS V (1D 56 ...) - Cut
    if (b === 0x1D && bytes[i + 1] === 0x56) {
      flushTextBuffer();
      i += 3;
      continue;
    }

    // Skip unhandled ESC / GS command prefixes
    if (b === 0x1B || b === 0x1D) {
      flushTextBuffer();
      i += 2;
      continue;
    }

    // Text content byte
    textBuffer.push(b);
    i++;
  }

  flushTextBuffer();
  return reconstructedNodes;
}
