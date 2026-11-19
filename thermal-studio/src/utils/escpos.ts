import { ReceiptNode, MechanicalSettings } from '../types/receipt';

export interface EscPosCommandBlock {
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

export function downloadEscPosBinary(nodes: ReceiptNode[], settings: MechanicalSettings, filename: string = 'thermal_receipt.bin') {
  const blocks = generateEscPosHex(nodes, settings);
  const hexStrings = blocks.map(b => b.hex).join(' ');
  const hexTokens = hexStrings.split(/\s+/).filter(Boolean);
  const byteArray = new Uint8Array(hexTokens.map(h => parseInt(h, 16)));

  const blob = new Blob([byteArray], { type: 'application/octet-stream' });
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
