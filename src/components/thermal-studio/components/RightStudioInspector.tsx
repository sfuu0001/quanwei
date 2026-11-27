import React, { useState } from 'react';
import {
  ReceiptNode,
  ReceiptContainer,
  MechanicalSettings,
  AestheticPreset,
  NodeAlign,
  NodeScale,
  NodeWrapStyle,
  UnderlineStyle,
  HardwareFont,
  FontWeight,
  ContainerLayoutDirection,
  ContainerJustify,
  ContainerColumnLayout,
  ContainerDivider,
} from '../types/receipt';
import { printerAudio } from '../utils/audio';

interface RightStudioInspectorProps {
  node?: ReceiptNode;
  onUpdateNode: (updated: Partial<ReceiptNode>) => void;
  container?: ReceiptContainer;
  onUpdateContainer?: (updated: Partial<ReceiptContainer>) => void;
  onDeleteNode?: (nodeId: string) => void;
  onMoveNode?: (nodeId: string, direction: 'up' | 'down') => void;
  onDuplicateNode?: (nodeId: string) => void;
  settings: MechanicalSettings;
  setSettings: React.Dispatch<React.SetStateAction<MechanicalSettings>>;
  presets?: AestheticPreset[];
  onSelectPreset?: (presetId: string) => void;
  onResetDefaults?: () => void;
  onShowToast?: (msg: string) => void;
  onClose?: () => void;
}

export const RightStudioInspector: React.FC<RightStudioInspectorProps> = ({
  node,
  onUpdateNode,
  container,
  onUpdateContainer,
  onDeleteNode,
  onMoveNode,
  onDuplicateNode,
  settings,
  setSettings,
  presets,
  onSelectPreset,
  onResetDefaults,
  onShowToast,
  onClose,
}) => {
  // 4 大健全专业检视分区：版式与字符、容器与布局、条码与图元、硬件与指令
  const [activeTabSection, setActiveTabSection] = useState<'typography' | 'layout' | 'barcode' | 'hardware'>('typography');

  if (!node) {
    return (
      <aside className="w-[320px] bg-white border-l border-[#E5E2D9] flex flex-col items-center justify-center p-6 text-center select-none h-full">
        <span className="material-symbols-outlined text-[36px] text-[#A9A496] mb-2">touch_app</span>
        <div className="font-semibold text-[#18181B] text-xs">未选择构件</div>
        <div className="text-[10px] text-[#7B776C] mt-1 leading-relaxed">
          在画布小票或左侧树状结构中点击任意图元以调校版式属性、字号大小、粗细、容器布局与底层硬件指令
        </div>
      </aside>
    );
  }

  // --- Active Node Variables ---
  const currentAlign: NodeAlign = node.align || 'center';
  const widthScale: NodeScale = node.scaleWidth || node.scale || '1x';
  const heightScale: NodeScale = node.scaleHeight || node.scale || '1x';
  const isInverted = node.invertPrint ?? false;
  const isBold = node.doubleStrike ?? false;
  const underline: UnderlineStyle = node.underline || 'none';
  const strikethrough = node.strikethrough ?? false;
  const rotate90 = node.rotate90 ?? false;
  const upsideDown = node.upsideDown ?? false;
  const hardwareFont: HardwareFont = node.hardwareFont || 'fontA';
  const wrapStyle: NodeWrapStyle = node.wrapStyle || 'none';

  // 1. 字符边距与缩进
  const paddingTop = node.paddingTopDots ?? 0;
  const paddingBottom = node.paddingBottomDots ?? 0;
  const paddingX = node.paddingXDots ?? 0;
  const indentDots = node.indentDots ?? 0;

  // 2. 行高与文本变换
  const lineHeight = node.lineHeight ?? 1.2;
  const textTransform = node.textTransform || 'none';
  const prefixText = node.prefixText || '';
  const suffixText = node.suffixText || '';

  // 3. 大小与字号
  const fontSizePt = node.fontSizePt ?? settings.fontSizePt ?? 10;
  const isAspectRatioLocked = node.aspectRatioLocked ?? false;

  // 4. 粗细与着墨
  const currentWeight: FontWeight = node.fontWeight || (isBold ? 'bold' : 'normal');
  const doubleStrikeG = node.doubleStrikeG ?? false;
  const inkingDensity = node.inkingDensity ?? 100;

  // 5. 容器与网格布局
  const currentDirection: ContainerLayoutDirection = container?.layoutDirection || node.layoutDirection || 'column';
  const currentJustify: ContainerJustify = container?.layoutJustify || node.layoutJustify || 'between';
  const currentColumns: ContainerColumnLayout = container?.columnLayout || node.columnLayout || '1-col';
  const leaderDots = node.leaderDots ?? false;
  const containerPaddingY = container?.paddingYDots ?? 4;
  const containerGap = container?.gapDots ?? 4;
  const containerDivider: ContainerDivider = container?.dividerStyle || 'none';

  // 6. 条码与图元
  const barcodeFormat = node.barcodeFormat || 'CODE128';
  const barcodeHeight = node.barcodeHeight ?? 72;
  const barcodeWidth = node.barcodeWidth ?? 2;
  const barcodeHri = node.barcodeHri || 'below';
  const barcodeHriFont = node.barcodeHriFont || 'fontA';
  const qrEcc = node.qrEcc || 'M';
  const qrSize = node.qrSize ?? 4;
  const ditherMode = node.ditherMode || 'floyd_steinberg';

  // 7. 硬件外设与指令
  const charSpacing = node.charSpacingDots ?? 0;
  const printDensity = settings.printDensity ?? 100;
  const cutOffset = settings.cutOffsetDots ?? 0;
  const codePage = settings.codePage || 'GB18030';
  const cashDrawerKick = node.cashDrawerKick ?? settings.cashDrawerKick ?? false;
  const buzzerBeepCount = node.buzzerBeepCount ?? settings.buzzerBeepCount ?? 0;
  const cutMode = settings.cutMode || 'feed_and_cut';

  // 条码/二维码判断
  const isBarcodeOrQr =
    node.type === 'QR2D' ||
    node.type === 'BARCODE' ||
    node.name.toLowerCase().includes('qr') ||
    node.name.toLowerCase().includes('barcode') ||
    node.name.toLowerCase().includes('code128') ||
    node.name.includes('条码') ||
    node.name.includes('二维码');

  // --- Handlers: 对齐与排版 ---
  const handleSetAlign = (align: NodeAlign) => {
    printerAudio.playBeep();
    onUpdateNode({ align });
    if (onShowToast) onShowToast(`对齐: ${align === 'left' ? '居左 (ESC a 0)' : align === 'center' ? '居中 (ESC a 1)' : '居右 (ESC a 2)'}`);
  };

  // --- Handlers: 大小与宽高倍率 ---
  const handleSetWidthScale = (w: NodeScale) => {
    printerAudio.playBeep();
    if (isAspectRatioLocked) {
      onUpdateNode({ scaleWidth: w, scaleHeight: w, scale: w });
      if (onShowToast) onShowToast(`宽高锁定缩放: ${w} × ${w}`);
    } else {
      onUpdateNode({ scaleWidth: w, scale: w });
      if (onShowToast) onShowToast(`字符宽度倍率: ${w}`);
    }
  };

  const handleSetHeightScale = (h: NodeScale) => {
    printerAudio.playBeep();
    if (isAspectRatioLocked) {
      onUpdateNode({ scaleWidth: h, scaleHeight: h, scale: h });
      if (onShowToast) onShowToast(`宽高锁定缩放: ${h} × ${h}`);
    } else {
      onUpdateNode({ scaleHeight: h });
      if (onShowToast) onShowToast(`字符高度倍率: ${h}`);
    }
  };

  const handleSetScaleCombo = (w: NodeScale, h: NodeScale) => {
    printerAudio.playBeep();
    onUpdateNode({ scaleWidth: w, scaleHeight: h, scale: w });
    if (onShowToast) onShowToast(`硬件字形比例: ${w} 宽 × ${h} 高`);
  };

  const handleFontSizePtChange = (pt: number) => {
    const clamped = Math.max(8, Math.min(28, pt));
    onUpdateNode({ fontSizePt: clamped });
  };

  // --- Handlers: 字符边距与缩进 ---
  const handlePaddingTopChange = (val: number) => {
    const clamped = Math.max(0, Math.min(32, val));
    onUpdateNode({ paddingTopDots: clamped });
  };

  const handlePaddingBottomChange = (val: number) => {
    const clamped = Math.max(0, Math.min(32, val));
    onUpdateNode({ paddingBottomDots: clamped });
  };

  const handlePaddingXChange = (val: number) => {
    const clamped = Math.max(0, Math.min(32, val));
    onUpdateNode({ paddingXDots: clamped });
  };

  const handleIndentChange = (val: number) => {
    const clamped = Math.max(0, Math.min(48, val));
    onUpdateNode({ indentDots: clamped });
  };

  // --- Handlers: 粗细与字重 ---
  const handleSetFontWeight = (w: FontWeight) => {
    printerAudio.playBeep();
    const isBoldVal = w === 'bold' || w === 'black';
    onUpdateNode({ fontWeight: w, doubleStrike: isBoldVal });
    if (onShowToast) onShowToast(`字重设定: ${w.toUpperCase()} ${isBoldVal ? '(ESC E 加粗)' : ''}`);
  };

  const handleToggleDoubleStrikeG = () => {
    printerAudio.playBeep();
    const nextVal = !doubleStrikeG;
    onUpdateNode({ doubleStrikeG: nextVal });
    if (onShowToast) onShowToast(`双重撞击 (ESC G): ${nextVal ? '开启加黑' : '关闭'}`);
  };

  const handleInkingDensityChange = (val: number) => {
    const clamped = Math.max(80, Math.min(150, val));
    onUpdateNode({ inkingDensity: clamped });
  };

  // --- Handlers: 容器与网格布局 ---
  const handleSetContainerDirection = (dir: ContainerLayoutDirection) => {
    printerAudio.playBeep();
    if (onUpdateContainer && container) {
      onUpdateContainer({ layoutDirection: dir });
    }
    onUpdateNode({ layoutDirection: dir });
    if (onShowToast) onShowToast(`布局流向: ${dir === 'row' ? '水平并排 (Row)' : '垂直堆叠 (Column)'}`);
  };

  const handleSetContainerJustify = (just: ContainerJustify) => {
    printerAudio.playBeep();
    if (onUpdateContainer && container) {
      onUpdateContainer({ layoutJustify: just });
    }
    onUpdateNode({ layoutJustify: just });
    const labelMap: Record<ContainerJustify, string> = {
      between: '两端对齐 (Space-Between)',
      around: '分散均匀 (Space-Around)',
      start: '靠左居首 (Start)',
      center: '居中对齐 (Center)',
      end: '靠右居尾 (End)',
    };
    if (onShowToast) onShowToast(`空间分布: ${labelMap[just]}`);
  };

  const handleSetColumnLayout = (cols: ContainerColumnLayout) => {
    printerAudio.playBeep();
    if (onUpdateContainer && container) {
      onUpdateContainer({ columnLayout: cols });
    }
    onUpdateNode({ columnLayout: cols });
    const labelMap: Record<ContainerColumnLayout, string> = {
      '1-col': '单列通栏',
      '2-col-kv': '双列键值对 (Key : Value)',
      '3-col-table': '三列流水账 (品名 / 数量 / 金额)',
      '4-col-dense': '四列密集表 (序号 / 品名 / 单价 / 总计)',
    };
    if (onShowToast) onShowToast(`网格栏目: ${labelMap[cols]}`);
  };

  const handleContainerPaddingYChange = (val: number) => {
    const clamped = Math.max(0, Math.min(24, val));
    if (onUpdateContainer && container) {
      onUpdateContainer({ paddingYDots: clamped });
    }
  };

  const handleContainerGapChange = (val: number) => {
    const clamped = Math.max(0, Math.min(16, val));
    if (onUpdateContainer && container) {
      onUpdateContainer({ gapDots: clamped });
    }
  };

  const handleSetContainerDivider = (div: ContainerDivider) => {
    printerAudio.playBeep();
    if (onUpdateContainer && container) {
      onUpdateContainer({ dividerStyle: div });
    }
    if (onShowToast) onShowToast(`容器分割线: ${div}`);
  };

  // --- Handlers: 硬件高级 ---
  const handleCharSpacingChange = (val: number) => {
    const clamped = Math.max(-2, Math.min(8, val));
    onUpdateNode({ charSpacingDots: clamped });
  };

  const handleDensityChange = (val: number) => {
    const clamped = Math.max(70, Math.min(130, val));
    setSettings((prev) => ({ ...prev, printDensity: clamped }));
  };

  const handleCutOffsetChange = (val: number) => {
    const clamped = Math.max(-16, Math.min(32, val));
    setSettings((prev) => ({ ...prev, cutOffsetDots: clamped }));
  };

  const handleLinePitchChange = (newVal: number) => {
    const clamped = Math.max(0, Math.min(24, newVal));
    setSettings((prev) => ({ ...prev, lineSpacingPx: clamped }));
  };

  const handleToggleInvert = () => {
    printerAudio.playBeep();
    const nextVal = !isInverted;
    onUpdateNode({
      invertPrint: nextVal,
      wrapStyle: nextVal ? 'black_invert_banner' : wrapStyle === 'black_invert_banner' ? 'none' : wrapStyle,
    });
    if (onShowToast) onShowToast(`反白 (GS B): ${nextVal ? '开启' : '关闭'}`);
  };

  const handleToggleBold = () => {
    printerAudio.playBeep();
    const nextVal = !isBold;
    onUpdateNode({ doubleStrike: nextVal, fontWeight: nextVal ? 'bold' : 'normal' });
    if (onShowToast) onShowToast(`加粗 (ESC E): ${nextVal ? '开启' : '关闭'}`);
  };

  const handleSetUnderline = (u: UnderlineStyle) => {
    printerAudio.playBeep();
    onUpdateNode({ underline: u });
    if (onShowToast) onShowToast(`下划线: ${u === 'none' ? '无' : u === 'single' ? '单点细线 (ESC - 1)' : '双点粗线 (ESC - 2)'}`);
  };

  // --- ESC/POS Opcode Generator ---
  const getEscStream = () => {
    const codes: string[] = ['1B 40']; // ESC @ (Reset)
    if (codePage === 'GB18030') codes.push('1C 26'); // FS & (Select Chinese)
    else if (codePage === 'PC437') codes.push('1B 74 00'); // ESC t 0
    else if (codePage === 'CP850') codes.push('1B 74 02'); // ESC t 2

    if (isInverted) codes.push('1D 42 01'); // GS B 1
    if (currentAlign === 'center') codes.push('1B 61 01'); // ESC a 1
    else if (currentAlign === 'right') codes.push('1B 61 02'); // ESC a 2
    else codes.push('1B 61 00'); // ESC a 0

    // GS ! n (Width & Height)
    const scaleMap: Record<NodeScale, number> = {
      '1x': 0,
      '2x': 1,
      '3x': 2,
      '4x': 3,
      '6x': 5,
      '8x': 7,
    };
    const wVal = scaleMap[widthScale] || 0;
    const hVal = scaleMap[heightScale] || 0;
    const gsVal = (wVal << 4) | hVal;
    if (gsVal > 0) {
      codes.push(`1D 21 ${gsVal.toString(16).padStart(2, '0').toUpperCase()}`);
    }

    // Letter spacing ESC SP n
    if (charSpacing !== 0) {
      const spHex = (charSpacing < 0 ? 0 : charSpacing).toString(16).padStart(2, '0').toUpperCase();
      codes.push(`1B 20 ${spHex}`);
    }

    // Indent ESC $ nL nH
    if (indentDots > 0) {
      const nL = (indentDots & 0xff).toString(16).padStart(2, '0').toUpperCase();
      const nH = ((indentDots >> 8) & 0xff).toString(16).padStart(2, '0').toUpperCase();
      codes.push(`1B 24 ${nL} ${nH}`);
    }

    if (isBold) codes.push('1B 45 01'); // ESC E 1
    if (doubleStrikeG) codes.push('1B 47 01'); // ESC G 1 (Double strike)
    if (underline === 'single') codes.push('1B 2D 01'); // ESC - 1
    else if (underline === 'double') codes.push('1B 2D 02'); // ESC - 2

    // Density ESC 7
    if (printDensity !== 100) {
      codes.push(`1B 37 ${Math.round((printDensity / 100) * 8).toString(16).padStart(2, '0').toUpperCase()}`);
    }

    // Cut offset GS V
    if (cutOffset !== 0) {
      codes.push(`1D 56 42 ${Math.abs(cutOffset).toString(16).padStart(2, '0').toUpperCase()}`);
    }

    if (rotate90) codes.push('1B 56 01'); // ESC V 1
    if (upsideDown) codes.push('1B 7B 01'); // ESC { 1

    if (node.type === 'QR2D') {
      const eccHex = qrEcc === 'L' ? '30' : qrEcc === 'Q' ? '32' : qrEcc === 'H' ? '33' : '31';
      codes.push(`1D 28 6B 03 00 31 43 0${qrSize}`); // Module size
      codes.push(`1D 28 6B 03 00 31 45 ${eccHex}`); // ECC
      codes.push('1D 28 6B 03 00 31 51 30'); // Print QR
    }
    if (node.type === 'BARCODE') {
      codes.push(`1D 68 ${barcodeHeight.toString(16).padStart(2, '0').toUpperCase()}`); // GS h
      codes.push(`1D 77 0${barcodeWidth}`); // GS w
      const hriVal = barcodeHri === 'none' ? '00' : barcodeHri === 'above' ? '01' : barcodeHri === 'both' ? '03' : '02';
      codes.push(`1D 48 ${hriVal}`); // GS H
      codes.push('1D 6B 49 08'); // GS k CODE128
    }

    if (cashDrawerKick) {
      codes.push('1B 70 00 19 FA'); // ESC p 0 25 250 (Kick pin 2)
    }
    if (buzzerBeepCount > 0) {
      codes.push(`1B 42 0${buzzerBeepCount} 02`); // ESC B n t
    }

    return codes.slice(0, 8).join(' · ');
  };

  const byteCount = Math.max(32, (node.text?.length || 10) * 2 + 24);

  // --- Copy Drivers Export ---
  const handleCopyCode = (format: 'c' | 'python' | 'kotlin' | 'hex') => {
    printerAudio.playBeep();
    const rawCodes = getEscStream().split(' · ');
    let codeSnippet = '';
    if (format === 'c') {
      codeSnippet = `// ESC/POS Thermal Driver Buffer\nconst uint8_t esc_cmd[] = { ${rawCodes.map((c) => `0x${c}`).join(', ')} };`;
    } else if (format === 'python') {
      codeSnippet = `# ESC/POS Python Serial/Network Driver\nesc_payload = bytes([${rawCodes.map((c) => `0x${c}`).join(', ')}])`;
    } else if (format === 'kotlin') {
      codeSnippet = `// Android USB/Bluetooth POS Driver\nval escBytes = byteArrayOf(${rawCodes.map((c) => `0x${c}.toByte()`).join(', ')})`;
    } else {
      codeSnippet = rawCodes.join(' ');
    }
    navigator.clipboard.writeText(codeSnippet);
    if (onShowToast) onShowToast(`已复制 ${format.toUpperCase()} 驱动代码至剪贴板`);
  };

  return (
    <aside
      className="w-[320px] bg-white border-l border-[#E5E2D9] flex flex-col justify-between flex-shrink-0 select-none h-full overflow-hidden text-[11px]"
      data-purpose="typographic-inspector"
    >
      {/* Header of Inspector */}
      <div className="p-3 border-b border-[#E5E2D9] bg-[#FAF9F6] shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-1.5">
            <svg className="w-4 h-4 text-[#34322C]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
            </svg>
            <span className="font-bold text-[#18181B] text-[11px] tracking-tight">热敏版式属性监视器</span>
          </div>
          <div className="flex items-center space-x-1.5 tabular-nums text-[9px]">
            <span className="bg-[#EFECE3] px-1.5 py-0.5 rounded text-[#524F47] font-semibold">
              {node.type || 'TXT'}
            </span>
            <span className="text-[#A9A496]">· {byteCount}B</span>
            {onClose && (
              <button
                type="button"
                onClick={() => {
                  printerAudio.playBeep();
                  onClose();
                }}
                title="关闭检视器"
                className="w-5 h-5 rounded border border-[#E5E2D9] bg-white hover:bg-[#F4F2EC] text-[#7B776C] hover:text-[#18181B] flex items-center justify-center transition cursor-pointer text-[10px] font-bold ml-1"
              >
                ✕
              </button>
            )}
          </div>
        </div>
        <div className="text-[10px] text-[#7B776C] mt-1 tabular-nums truncate">
          构件: <span className="text-[#18181B] font-semibold">{node.name}</span>{' '}
          <span className="text-[#A9A496]">({isInverted ? '反白通栏' : wrapStyle !== 'none' ? wrapStyle : '标准'})</span>
        </div>

        {/* Quick Lifecycle Action Bar */}
        <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-[#E5E2D9]/70 text-[10px]">
          <div className="flex items-center space-x-1">
            {onMoveNode && (
              <>
                <button
                  type="button"
                  onClick={() => onMoveNode(node.id, 'up')}
                  title="在小票中上移一层 (Alt+↑)"
                  className="px-1.5 py-0.5 rounded bg-white border border-[#E5E2D9] hover:bg-[#F4F2EC] text-[#524F47] transition flex items-center gap-0.5 cursor-pointer shadow-2xs"
                >
                  <span>↑</span>
                  <span>上移</span>
                </button>
                <button
                  type="button"
                  onClick={() => onMoveNode(node.id, 'down')}
                  title="在小票中下移一层 (Alt+↓)"
                  className="px-1.5 py-0.5 rounded bg-white border border-[#E5E2D9] hover:bg-[#F4F2EC] text-[#524F47] transition flex items-center gap-0.5 cursor-pointer shadow-2xs"
                >
                  <span>↓</span>
                  <span>下移</span>
                </button>
              </>
            )}
            {onDuplicateNode && (
              <button
                type="button"
                onClick={() => onDuplicateNode(node.id)}
                title="一键克隆当前构件 (Ctrl+D)"
                className="px-1.5 py-0.5 rounded bg-white border border-[#E5E2D9] hover:bg-[#F4F2EC] text-[#174578] transition flex items-center gap-0.5 cursor-pointer shadow-2xs"
              >
                <span>⧉</span>
                <span>克隆副本</span>
              </button>
            )}
          </div>
          {onDeleteNode && (
            <button
              type="button"
              onClick={() => onDeleteNode(node.id)}
              title="移出当前构件 (Delete)"
              className="px-1.5 py-0.5 rounded text-[#a01616] hover:bg-[#fdf0ef] transition cursor-pointer"
            >
              移出构件
            </button>
          )}
        </div>

        {/* 4-Tab Navigation Segment Switcher */}
        <div className="grid grid-cols-4 p-0.5 bg-[#EFECE3] rounded-md text-[9.5px] font-medium mt-2">
          {[
            { key: 'typography', label: '版式字符' },
            { key: 'layout', label: '容器布局' },
            { key: 'barcode', label: '条码图元' },
            { key: 'hardware', label: '硬件指令' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTabSection(tab.key as any)}
              className={`py-1 text-center rounded transition cursor-pointer ${
                activeTabSection === tab.key
                  ? 'bg-white text-[#18181B] font-bold shadow-2xs'
                  : 'text-[#7B776C] hover:text-[#201F1C]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Inspector Body */}
      <div className="p-3 space-y-3.5 flex-1 overflow-y-auto">
        {/* ========================================================
            TAB 1: 版式与字符 (文案、边距、字号大小、粗细字重)
           ======================================================== */}
        {activeTabSection === 'typography' && (
          <>
            {/* 1.1 内容文案与前后缀修饰 */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#34322C]">
                <span>内容文案 (Content Engine)</span>
                <span className="text-[9px] tabular-nums text-[#A9A496]">UTF-8 / GB18030</span>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] text-[#7B776C] block">主标题 / 主品名</label>
                <input
                  type="text"
                  value={node.text || ''}
                  onChange={(e) => onUpdateNode({ text: e.target.value })}
                  className="w-full bg-[#FAF9F6] border border-[#E5E2D9] focus:bg-white focus:border-[#18181B] rounded px-2 py-1 text-[11px] text-[#18181B] font-medium focus:outline-none"
                  placeholder="输入主标题内容..."
                />
              </div>

              {/* 前缀 & 后缀修饰 */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[9.5px] text-[#7B776C] block">前置修饰符 (Prefix)</label>
                  <input
                    type="text"
                    value={prefixText}
                    onChange={(e) => onUpdateNode({ prefixText: e.target.value })}
                    className="w-full bg-[#FAF9F6] border border-[#E5E2D9] rounded px-1.5 py-0.5 text-[10px] tabular-nums text-[#18181B]"
                    placeholder="如 ✦ 或 ¥"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9.5px] text-[#7B776C] block">后置修饰符 (Suffix)</label>
                  <input
                    type="text"
                    value={suffixText}
                    onChange={(e) => onUpdateNode({ suffixText: e.target.value })}
                    className="w-full bg-[#FAF9F6] border border-[#E5E2D9] rounded px-1.5 py-0.5 text-[10px] tabular-nums text-[#18181B]"
                    placeholder="如 元 或 (含税)"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-[#7B776C] block">副说明 / 英文次标</label>
                <input
                  type="text"
                  value={node.meta?.subtext || ''}
                  onChange={(e) =>
                    onUpdateNode({
                      meta: { ...node.meta, subtext: e.target.value },
                    })
                  }
                  className="w-full bg-[#FAF9F6] border border-[#E5E2D9] focus:bg-white focus:border-[#18181B] rounded px-2 py-1 text-[10px] text-[#524F47] focus:outline-none"
                  placeholder="输入规格说明或英文副标..."
                />
              </div>

              {(node.meta?.price !== undefined || node.meta?.quantity !== undefined) && (
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#7B776C] block">单价 (¥)</label>
                    <input
                      type="text"
                      value={node.meta?.price || ''}
                      onChange={(e) =>
                        onUpdateNode({
                          meta: { ...node.meta, price: e.target.value },
                        })
                      }
                      className="w-full bg-[#FAF9F6] border border-[#E5E2D9] rounded px-2 py-1 text-[11px] tabular-nums text-[#18181B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#7B776C] block">数量 (Qty)</label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={node.meta?.quantity ?? 1}
                      onChange={(e) =>
                        onUpdateNode({
                          meta: { ...node.meta, quantity: Number(e.target.value) },
                        })
                      }
                      className="w-full bg-[#FAF9F6] border border-[#E5E2D9] rounded px-2 py-1 text-[11px] tabular-nums text-[#18181B]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 1.2 字符边距与首行缩进 (Padding & Margins & Indents) */}
            <div className="space-y-2.5 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-baseline text-[11px]">
                <span className="font-semibold text-[#18181B]">字符边距与缩进 (Spacing & Margins)</span>
                <span className="text-[9px] tabular-nums text-[#A9A496]">0 ~ 32 dots</span>
              </div>

              {/* 垂直内边距 (Padding Y) */}
              <div className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-[#524F47]">垂直留白内距 (Padding Y)</span>
                  <span className="tabular-nums text-[#18181B] font-bold">{paddingTop}d / {(paddingTop * 0.125).toFixed(1)}mm</span>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      handlePaddingTopChange(paddingTop - 2);
                      handlePaddingBottomChange(paddingBottom - 2);
                    }}
                    className="w-5 h-5 rounded border border-[#E5E2D9] bg-white hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-xs"
                  >
                    -
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={2}
                    value={paddingTop}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      handlePaddingTopChange(v);
                      handlePaddingBottomChange(v);
                    }}
                    className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      handlePaddingTopChange(paddingTop + 2);
                      handlePaddingBottomChange(paddingBottom + 2);
                    }}
                    className="w-5 h-5 rounded border border-[#E5E2D9] bg-white hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-xs"
                  >
                    +
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1 tabular-nums text-[9px] pt-0.5">
                  {[0, 4, 8, 16].map((p) => (
                    <button
                      key={`py-${p}`}
                      type="button"
                      onClick={() => {
                        printerAudio.playBeep();
                        handlePaddingTopChange(p);
                        handlePaddingBottomChange(p);
                        if (onShowToast) onShowToast(`垂直内距: ${p} 点阵`);
                      }}
                      className={`py-0.5 rounded border text-center transition ${
                        paddingTop === p ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                      }`}
                    >
                      {p === 0 ? '紧凑 0d' : `${p}d`}
                    </button>
                  ))}
                </div>
              </div>

              {/* 水平内边距 (Padding X) */}
              <div className="space-y-1 pt-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-[#524F47]">水平内边距 (Padding X)</span>
                  <span className="tabular-nums text-[#18181B] font-bold">{paddingX}d / {(paddingX * 0.125).toFixed(1)}mm</span>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => handlePaddingXChange(paddingX - 2)}
                    className="w-5 h-5 rounded border border-[#E5E2D9] bg-white hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-xs"
                  >
                    -
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={2}
                    value={paddingX}
                    onChange={(e) => handlePaddingXChange(Number(e.target.value))}
                    className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                  />
                  <button
                    type="button"
                    onClick={() => handlePaddingXChange(paddingX + 2)}
                    className="w-5 h-5 rounded border border-[#E5E2D9] bg-white hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-xs"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* 首行 / 水平绝对缩进 (ESC $ nL nH) */}
              <div className="space-y-1 pt-1">
                <div className="flex justify-between text-[10px]">
                  <div className="flex items-center space-x-1">
                    <span className="text-[#524F47]">首行缩进 (Left Indent)</span>
                    <span className="tabular-nums text-[8px] bg-[#FAF9F6] text-[#7B776C] px-1 rounded border border-[#E5E2D9]">
                      ESC $
                    </span>
                  </div>
                  <span className="tabular-nums text-[#18181B] font-bold">{indentDots}d / {(indentDots * 0.125).toFixed(1)}mm</span>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => handleIndentChange(indentDots - 4)}
                    className="w-5 h-5 rounded border border-[#E5E2D9] bg-white hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-xs"
                  >
                    -
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={48}
                    step={4}
                    value={indentDots}
                    onChange={(e) => handleIndentChange(Number(e.target.value))}
                    className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                  />
                  <button
                    type="button"
                    onClick={() => handleIndentChange(indentDots + 4)}
                    className="w-5 h-5 rounded border border-[#E5E2D9] bg-white hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-xs"
                  >
                    +
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1 tabular-nums text-[9px] pt-0.5">
                  {[
                    { val: 0, label: '顶格 0d' },
                    { val: 8, label: '浅 1mm' },
                    { val: 16, label: '中 2mm' },
                    { val: 32, label: '深 4mm' },
                  ].map((ind) => (
                    <button
                      key={`ind-${ind.val}`}
                      type="button"
                      onClick={() => {
                        printerAudio.playBeep();
                        handleIndentChange(ind.val);
                        if (onShowToast) onShowToast(`水平缩进: ${ind.label}`);
                      }}
                      className={`py-0.5 rounded border text-center transition ${
                        indentDots === ind.val ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                      }`}
                    >
                      {ind.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 1.3 行高与文本变换修饰 (Line Height & Transforms) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <span className="font-semibold text-[#18181B] text-[11px] block">行高与修饰 (Typography Spacing & Style)</span>
              
              {/* 行高微调 (ESC 3 n) */}
              <div className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-[#524F47]">相对行高 (Line Height)</span>
                  <span className="tabular-nums text-[#18181B] font-bold">{lineHeight}×</span>
                </div>
                <div className="grid grid-cols-5 gap-1 tabular-nums text-[9px]">
                  {[1.0, 1.2, 1.4, 1.6, 2.0].map((lh) => (
                    <button
                      key={`lh-${lh}`}
                      type="button"
                      onClick={() => {
                        printerAudio.playBeep();
                        onUpdateNode({ lineHeight: lh });
                        if (onShowToast) onShowToast(`行高: ${lh} 倍`);
                      }}
                      className={`py-0.5 rounded border text-center transition ${
                        lineHeight === lh ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                      }`}
                    >
                      {lh}×
                    </button>
                  ))}
                </div>
              </div>

              {/* 字母大小写变换 */}
              <div className="space-y-1 pt-1">
                <span className="text-[10px] text-[#524F47] block">大小写变换 (Text Transform)</span>
                <div className="grid grid-cols-4 gap-1 text-[9px] tabular-nums">
                  {[
                    { key: 'none', label: '默认' },
                    { key: 'uppercase', label: '全大写' },
                    { key: 'lowercase', label: '全小写' },
                    { key: 'capitalize', label: '首大写' },
                  ].map((tt) => (
                    <button
                      key={tt.key}
                      type="button"
                      onClick={() => {
                        printerAudio.playBeep();
                        onUpdateNode({ textTransform: tt.key as any });
                      }}
                      className={`py-0.5 rounded border text-center transition ${
                        textTransform === tt.key ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                      }`}
                    >
                      {tt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 划线与几何变换 */}
              <div className="grid grid-cols-3 gap-1 pt-1 text-[9px] tabular-nums">
                <button
                  type="button"
                  onClick={() => handleSetUnderline(underline === 'none' ? 'single' : underline === 'single' ? 'double' : 'none')}
                  className={`py-1 rounded border text-center transition ${
                    underline !== 'none' ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                  }`}
                >
                  {underline === 'none' ? '下划线: 无' : underline === 'single' ? '下划线: 单点' : '下划线: 双点'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    printerAudio.playBeep();
                    onUpdateNode({ strikethrough: !strikethrough });
                  }}
                  className={`py-1 rounded border text-center transition ${
                    strikethrough ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                  }`}
                >
                  删除线
                </button>
                <button
                  type="button"
                  onClick={() => {
                    printerAudio.playBeep();
                    onUpdateNode({ rotate90: !rotate90 });
                  }}
                  className={`py-1 rounded border text-center transition ${
                    rotate90 ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                  }`}
                >
                  90° 旋转
                </button>
              </div>
            </div>

            {/* 1.4 大小与宽高倍率 (Size Pt, Aspect Ratio & Scales) */}
            <div className="space-y-2.5 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-baseline text-[11px]">
                <div className="flex items-center space-x-1.5">
                  <span className="font-semibold text-[#18181B]">字号大小与倍率 (Scale & Size)</span>
                  <span className="tabular-nums text-[8.5px] bg-[#FAF9F6] text-[#7B776C] px-1 rounded border border-[#E5E2D9]">
                    GS !
                  </span>
                </div>
                <span className="tabular-nums text-[#18181B] font-bold text-xs">{fontSizePt} pt</span>
              </div>

              {/* 磅值微调 */}
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      handleFontSizePtChange(fontSizePt - 1);
                    }}
                    className="w-5 h-5 rounded border border-[#E5E2D9] bg-white hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-xs"
                  >
                    -
                  </button>
                  <input
                    type="range"
                    min={8}
                    max={28}
                    step={1}
                    value={fontSizePt}
                    onChange={(e) => handleFontSizePtChange(Number(e.target.value))}
                    className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      handleFontSizePtChange(fontSizePt + 1);
                    }}
                    className="w-5 h-5 rounded border border-[#E5E2D9] bg-white hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-xs"
                  >
                    +
                  </button>
                </div>
                <div className="grid grid-cols-6 gap-1 tabular-nums text-[9px] pt-0.5">
                  {[8, 10, 12, 16, 22, 28].map((pt) => (
                    <button
                      key={`pt-${pt}`}
                      type="button"
                      onClick={() => {
                        printerAudio.playBeep();
                        handleFontSizePtChange(pt);
                        if (onShowToast) onShowToast(`字号设定: ${pt}pt`);
                      }}
                      className={`py-0.5 rounded border text-center transition ${
                        fontSizePt === pt ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                      }`}
                    >
                      {pt}pt
                    </button>
                  ))}
                </div>
              </div>

              {/* 宽高比例联动锁定 */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] text-[#524F47]">硬件宽高比例锁定</span>
                <button
                  type="button"
                  onClick={() => {
                    printerAudio.playBeep();
                    const nVal = !isAspectRatioLocked;
                    onUpdateNode({ aspectRatioLocked: nVal });
                    if (onShowToast) onShowToast(nVal ? '已开启宽高比例联动' : '已解耦宽高独立调节');
                  }}
                  className={`px-2 py-0.5 rounded text-[9px] tabular-nums border transition ${
                    isAspectRatioLocked ? 'bg-[#18181B] text-white font-semibold' : 'bg-[#FAF9F6] text-[#7B776C] border-[#E5E2D9]'
                  }`}
                >
                  {isAspectRatioLocked ? '🔗 宽高联动锁定' : '🔓 宽高独立解耦'}
                </button>
              </div>

              {/* Width Scale */}
              <div className="space-y-1">
                <div className="flex justify-between items-baseline text-[10px]">
                  <span className="text-[#524F47]">宽度倍率 (Width)</span>
                  <span className="tabular-nums text-[#A9A496]">GS ! 0x{widthScale === '1x' ? '0' : widthScale === '2x' ? '1' : widthScale === '3x' ? '2' : widthScale === '4x' ? '3' : widthScale === '6x' ? '5' : '7'}0</span>
                </div>
                <div className="grid grid-cols-6 gap-1 tabular-nums text-[9px]">
                  {(['1x', '2x', '3x', '4x', '6x', '8x'] as const).map((sc) => (
                    <button
                      key={`w-${sc}`}
                      type="button"
                      onClick={() => handleSetWidthScale(sc)}
                      className={`py-0.5 rounded border text-center transition ${
                        widthScale === sc ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#524F47]'
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
              </div>

              {/* Height Scale */}
              <div className="space-y-1">
                <div className="flex justify-between items-baseline text-[10px]">
                  <span className="text-[#524F47]">高度倍率 (Height)</span>
                  <span className="tabular-nums text-[#A9A496]">GS ! 0x0{heightScale === '1x' ? '0' : heightScale === '2x' ? '1' : heightScale === '3x' ? '2' : heightScale === '4x' ? '3' : heightScale === '6x' ? '5' : '7'}</span>
                </div>
                <div className="grid grid-cols-6 gap-1 tabular-nums text-[9px]">
                  {(['1x', '2x', '3x', '4x', '6x', '8x'] as const).map((sc) => (
                    <button
                      key={`h-${sc}`}
                      type="button"
                      onClick={() => handleSetHeightScale(sc)}
                      className={`py-0.5 rounded border text-center transition ${
                        heightScale === sc ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#524F47]'
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
              </div>

              {/* Classic Hardware Presets */}
              <div className="grid grid-cols-3 gap-1 pt-1 tabular-nums text-[9px]">
                {[
                  { w: '1x', h: '1x', label: '1×1 正文' },
                  { w: '2x', h: '1x', label: '2×1 倍宽' },
                  { w: '1x', h: '2x', label: '1×2 倍高' },
                  { w: '2x', h: '2x', label: '2×2 醒目' },
                  { w: '3x', h: '3x', label: '3×3 大标' },
                  { w: '4x', h: '4x', label: '4×4 呼叫' },
                ].map((item) => (
                  <button
                    key={`combo-${item.label}`}
                    type="button"
                    onClick={() => handleSetScaleCombo(item.w as NodeScale, item.h as NodeScale)}
                    className="py-1 bg-[#FAF9F6] hover:bg-[#F4F2EC] text-[#524F47] hover:text-[#18181B] rounded border border-[#E5E2D9] transition"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 1.5 粗细与着墨冲击 (Font Weight & Strike Intensity) */}
            <div className="space-y-2.5 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-baseline text-[11px]">
                <span className="font-semibold text-[#18181B]">粗细与着墨冲击 (Weight & Strike)</span>
                <span className="tabular-nums text-[8.5px] bg-[#FAF9F6] text-[#7B776C] px-1 rounded border border-[#E5E2D9]">
                  ESC E / ESC G
                </span>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-[#524F47] block">精细字重阶梯 (Font Weight)</span>
                <div className="grid grid-cols-5 gap-1 tabular-nums text-[9px]">
                  {[
                    { key: 'normal', label: '细 400' },
                    { key: 'medium', label: '中 500' },
                    { key: 'semibold', label: '半粗 600' },
                    { key: 'bold', label: '粗 700' },
                    { key: 'black', label: '特黑 900' },
                  ].map((w) => (
                    <button
                      key={w.key}
                      type="button"
                      onClick={() => handleSetFontWeight(w.key as FontWeight)}
                      className={`py-1 rounded border text-center transition ${
                        currentWeight === w.key
                          ? 'bg-[#18181B] text-white font-bold border-[#18181B]'
                          : 'bg-white border-[#E5E2D9] text-[#7B776C] hover:border-[#18181B]'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* ESC E & ESC G Switches */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <div
                  onClick={handleToggleBold}
                  className={`flex items-center justify-between p-1.5 rounded-lg border transition cursor-pointer ${
                    isBold ? 'border-[#18181B] bg-[#FAF9F6]' : 'border-[#E5E2D9] bg-white hover:border-[#D5D0C3]'
                  }`}
                >
                  <div className="flex flex-col">
                    <span className="text-[10px] font-medium text-[#18181B]">加粗强调</span>
                    <span className="text-[8px] tabular-nums text-[#A9A496]">ESC E 1</span>
                  </div>
                  <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] tabular-nums ${isBold ? 'bg-[#18181B] text-white' : 'border border-[#D5D0C3]'}`}>
                    {isBold && '✓'}
                  </span>
                </div>

                <div
                  onClick={handleToggleDoubleStrikeG}
                  className={`flex items-center justify-between p-1.5 rounded-lg border transition cursor-pointer ${
                    doubleStrikeG ? 'border-[#18181B] bg-[#FAF9F6]' : 'border-[#E5E2D9] bg-white hover:border-[#D5D0C3]'
                  }`}
                >
                  <div className="flex flex-col">
                    <span className="text-[10px] font-medium text-[#18181B]">重叠击打加黑</span>
                    <span className="text-[8px] tabular-nums text-[#A9A496]">ESC G 1</span>
                  </div>
                  <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] tabular-nums ${doubleStrikeG ? 'bg-[#18181B] text-white' : 'border border-[#D5D0C3]'}`}>
                    {doubleStrikeG && '✓'}
                  </span>
                </div>
              </div>

              {/* 点阵着墨浓度增益 (Inking Gain) */}
              <div className="space-y-1 pt-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-[#524F47]">点阵着墨浓度增益 (Inking Gain)</span>
                  <span className="tabular-nums text-[#18181B] font-bold">{inkingDensity}%</span>
                </div>
                <div className="flex items-center space-x-2">
                  <input
                    type="range"
                    min={80}
                    max={150}
                    step={5}
                    value={inkingDensity}
                    onChange={(e) => handleInkingDensityChange(Number(e.target.value))}
                    className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                  />
                </div>
                <div className="grid grid-cols-4 gap-1 tabular-nums text-[9px]">
                  {[80, 100, 120, 150].map((d) => (
                    <button
                      key={`ink-${d}`}
                      type="button"
                      onClick={() => handleInkingDensityChange(d)}
                      className={`py-0.5 rounded border text-center transition ${
                        inkingDensity === d ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                      }`}
                    >
                      {d === 100 ? '基准 100%' : `${d}%`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Invert Banner */}
              <div
                onClick={handleToggleInvert}
                className={`flex items-center justify-between p-1.5 rounded-lg border transition cursor-pointer ${
                  isInverted ? 'border-[#18181B] bg-[#FAF9F6]' : 'border-[#E5E2D9] bg-white hover:border-[#D5D0C3]'
                }`}
              >
                <div className="flex flex-col">
                  <span className="text-[10px] font-medium text-[#18181B]">反白通栏 (黑底白字)</span>
                  <span className="text-[8px] tabular-nums text-[#A9A496]">GS B 1</span>
                </div>
                <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] tabular-nums ${isInverted ? 'bg-[#18181B] text-white' : 'border border-[#D5D0C3]'}`}>
                  {isInverted && '✓'}
                </span>
              </div>
            </div>

            {/* 1.6 视觉对齐矩阵与边框包裹 */}
            <div className="space-y-2 pb-1">
              <label className="text-[11px] font-semibold text-[#18181B] block">视觉对齐矩阵 (ESC a)</label>
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#F4F2EC] rounded-lg border border-[#E5E2D9]">
                <button
                  type="button"
                  onClick={() => handleSetAlign('left')}
                  className={`py-1 flex justify-center rounded cursor-pointer transition ${
                    currentAlign === 'left' ? 'bg-white text-[#18181B] shadow-2xs font-bold' : 'text-[#7B776C] hover:text-[#18181B]'
                  }`}
                  title="左对齐 (ESC a 0)"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={currentAlign === 'left' ? '2.2' : '1.8'} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h10M4 18h14" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAlign('center')}
                  className={`py-1 flex justify-center rounded cursor-pointer transition ${
                    currentAlign === 'center' ? 'bg-white text-[#18181B] shadow-2xs font-bold' : 'text-[#7B776C] hover:text-[#18181B]'
                  }`}
                  title="居中对齐 (ESC a 1)"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={currentAlign === 'center' ? '2.2' : '1.8'} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M7 12h10M5 18h14" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAlign('right')}
                  className={`py-1 flex justify-center rounded cursor-pointer transition ${
                    currentAlign === 'right' ? 'bg-white text-[#18181B] shadow-2xs font-bold' : 'text-[#7B776C] hover:text-[#18181B]'
                  }`}
                  title="右对齐 (ESC a 2)"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={currentAlign === 'right' ? '2.2' : '1.8'} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M10 12h10M6 18h14" />
                  </svg>
                </button>
              </div>

              <div className="space-y-1 pt-1">
                <label className="text-[10px] text-[#524F47] block">边框包裹样式 (Wrap Style)</label>
                <select
                  value={wrapStyle}
                  onChange={(e) => {
                    printerAudio.playBeep();
                    onUpdateNode({ wrapStyle: e.target.value as NodeWrapStyle });
                  }}
                  className="w-full bg-white border border-[#E5E2D9] rounded p-1.5 text-[11px] text-[#18181B] focus:outline-none"
                >
                  <option value="none">无边框 (None)</option>
                  <option value="standard_border">标准实线方框 (Standard 1px)</option>
                  <option value="stamp_voucher">虚线副券撕切凭证 (Stamp Voucher)</option>
                  <option value="black_invert_banner">黑金通栏反白 (Invert Black Gold)</option>
                  <option value="dashed_divider">上下双细虚线 (Dashed Hairline)</option>
                </select>
              </div>
            </div>
          </>
        )}

        {/* ========================================================
            TAB 2: 容器与网格布局 (Flow, Justify, Multi-Column, Gap)
           ======================================================== */}
        {activeTabSection === 'layout' && (
          <>
            {/* 2.1 容器上下文信息 */}
            <div className="p-2.5 bg-[#FAF9F6] rounded-lg border border-[#E5E2D9] space-y-1">
              <div className="flex items-center justify-between text-[10px] font-semibold text-[#18181B]">
                <span>结构容器 (Structure Container)</span>
                <span className="tabular-nums text-[8.5px] bg-[#EFECE3] text-[#524F47] px-1 rounded">
                  {container?.type || 'CONT-BODY'}
                </span>
              </div>
              <div className="text-[10px] text-[#524F47] font-medium truncate">
                {container?.name || '主体商品明细账容器'}
              </div>
              <div className="text-[8.5px] text-[#A9A496] leading-tight">
                包含 {container?.nodeIds.length || 1} 个子图元节点 · 起始点阵 #{container?.startDotRow || 120}
              </div>
            </div>

            {/* 2.2 排列流向 (Flow Direction) */}
            <div className="space-y-1.5 pb-2 border-b border-[#E5E2D9]">
              <span className="font-semibold text-[#18181B] text-[11px] block">元素排列流向 (Direction)</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSetContainerDirection('column')}
                  className={`p-2 rounded border text-left flex items-center justify-between cursor-pointer transition ${
                    currentDirection === 'column'
                      ? 'border-[#18181B] bg-[#FAF9F6] text-[#18181B] font-semibold shadow-2xs'
                      : 'border-[#E5E2D9] bg-white text-[#7B776C] hover:border-[#18181B]'
                  }`}
                >
                  <div className="flex flex-col">
                    <span className="text-[10px]">垂直堆叠 (Column)</span>
                    <span className="text-[8.5px] text-[#A9A496]">经典自上而下列表</span>
                  </div>
                  <span className="tabular-nums text-xs">⬇</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSetContainerDirection('row')}
                  className={`p-2 rounded border text-left flex items-center justify-between cursor-pointer transition ${
                    currentDirection === 'row'
                      ? 'border-[#18181B] bg-[#FAF9F6] text-[#18181B] font-semibold shadow-2xs'
                      : 'border-[#E5E2D9] bg-white text-[#7B776C] hover:border-[#18181B]'
                  }`}
                >
                  <div className="flex flex-col">
                    <span className="text-[10px]">水平横排 (Row)</span>
                    <span className="text-[8.5px] text-[#A9A496]">左右分栏/并排微标</span>
                  </div>
                  <span className="tabular-nums text-xs">➡</span>
                </button>
              </div>
            </div>

            {/* 2.3 空间对齐与分布 (Justify Content) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <span className="font-semibold text-[#18181B] text-[11px] block">空间对齐与分布 (Justify Content)</span>
              <div className="grid grid-cols-1 gap-1">
                {[
                  { key: 'between', title: '两端对齐 (Space-Between)', desc: '经典小票排版：品名靠左，金额靠右顶格' },
                  { key: 'around', title: '分散均匀 (Space-Around)', desc: '中间等距分布，适合徽章状态行' },
                  { key: 'start', title: '居左靠齐 (Flex-Start)', desc: '左侧紧凑排布' },
                  { key: 'center', title: '居中对齐 (Center)', desc: '居中紧凑排布' },
                  { key: 'end', title: '靠右靠齐 (Flex-End)', desc: '右侧金额汇总' },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSetContainerJustify(item.key as ContainerJustify)}
                    className={`p-1.5 rounded border text-left flex items-center justify-between cursor-pointer transition ${
                      currentJustify === item.key
                        ? 'border-[#18181B] bg-[#FAF9F6] text-[#18181B] font-semibold'
                        : 'border-[#E5E2D9] bg-white text-[#7B776C] hover:border-[#18181B]'
                    }`}
                  >
                    <span className="text-[10px]">{item.title}</span>
                    <span className="text-[8.5px] text-[#A9A496] truncate max-w-[130px]">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 2.4 多列网格/栏目 (Column Grid Layout) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <span className="font-semibold text-[#18181B] text-[11px] block">多列分栏与账单网格 (Column Layout)</span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { key: '1-col', name: '单列通栏', ratio: '100% 满宽' },
                  { key: '2-col-kv', name: '双列键值对', ratio: '标签 40% : 数值 60%' },
                  { key: '3-col-table', name: '三列流水账', ratio: '品名 50% / 数 20% / 款 30%' },
                  { key: '4-col-dense', name: '四列密集表', ratio: '序 15% / 品 45% / 价 20% / 款 20%' },
                ].map((col) => (
                  <button
                    key={col.key}
                    type="button"
                    onClick={() => handleSetColumnLayout(col.key as ContainerColumnLayout)}
                    className={`p-1.5 rounded border text-left transition ${
                      currentColumns === col.key
                        ? 'border-[#18181B] bg-[#FAF9F6] text-[#18181B] font-semibold shadow-2xs'
                        : 'border-[#E5E2D9] bg-white text-[#7B776C] hover:border-[#18181B]'
                    }`}
                  >
                    <div className="text-[10px] font-medium">{col.name}</div>
                    <div className="text-[8.5px] text-[#A9A496] leading-tight">{col.ratio}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 2.5 明细引出点线 (Leader Dots) */}
            <div className="space-y-1.5 pb-2 border-b border-[#E5E2D9]">
              <div
                onClick={() => {
                  printerAudio.playBeep();
                  onUpdateNode({ leaderDots: !leaderDots });
                  if (onShowToast) onShowToast(leaderDots ? '已关闭引出点线' : '已开启点阵引出线 ······');
                }}
                className={`flex items-center justify-between p-2 rounded-lg border transition cursor-pointer ${
                  leaderDots ? 'border-[#18181B] bg-[#FAF9F6]' : 'border-[#E5E2D9] bg-white hover:border-[#D5D0C3]'
                }`}
              >
                <div className="flex flex-col">
                  <span className="text-[10px] font-semibold text-[#18181B]">品名-价格点阵引出线</span>
                  <span className="text-[8.5px] text-[#A9A496]">自动填充 ················ 引导视觉连贯</span>
                </div>
                <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] tabular-nums ${leaderDots ? 'bg-[#18181B] text-white' : 'border border-[#D5D0C3]'}`}>
                  {leaderDots && '✓'}
                </span>
              </div>
            </div>

            {/* 2.6 容器内边距与子元素间隙 (Padding & Gap) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-baseline text-[11px]">
                <span className="font-semibold text-[#18181B]">容器垂直留白 (Container Padding)</span>
                <span className="tabular-nums text-[#18181B] font-bold">{containerPaddingY}d / {(containerPaddingY * 0.125).toFixed(1)}mm</span>
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={2}
                  value={containerPaddingY}
                  onChange={(e) => handleContainerPaddingYChange(Number(e.target.value))}
                  className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                />
              </div>

              <div className="flex justify-between items-baseline text-[11px] pt-1">
                <span className="font-semibold text-[#18181B]">子元素间距 (Row Gap)</span>
                <span className="tabular-nums text-[#18181B] font-bold">{containerGap} px</span>
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="range"
                  min={0}
                  max={16}
                  step={2}
                  value={containerGap}
                  onChange={(e) => handleContainerGapChange(Number(e.target.value))}
                  className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                />
              </div>
            </div>

            {/* 2.7 容器分隔线风格 (Divider Style) */}
            <div className="space-y-1.5 pb-1">
              <span className="font-semibold text-[#18181B] text-[11px] block">容器分隔线 (Divider Style)</span>
              <div className="grid grid-cols-3 gap-1 text-[9px] tabular-nums">
                {[
                  { key: 'none', label: '无分隔' },
                  { key: 'solid_1px', label: '单实细线' },
                  { key: 'dashed_2x', label: '双细虚线' },
                  { key: 'dotted', label: '密集点线' },
                  { key: 'sawtooth', label: '齿轮撕口' },
                ].map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => handleSetContainerDivider(d.key as ContainerDivider)}
                    className={`py-1 rounded border text-center transition ${
                      containerDivider === d.key
                        ? 'bg-[#18181B] text-white font-bold border-[#18181B]'
                        : 'bg-white border-[#E5E2D9] text-[#7B776C] hover:border-[#18181B]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ========================================================
            TAB 3: 条码与图元 (Barcode, QR & Graphics Engine)
           ======================================================== */}
        {activeTabSection === 'barcode' && (
          <>
            {/* 3.1 码制格式选择 (Barcode Format) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#18181B]">
                <span>条码码制 (Barcode Symbology)</span>
                <span className="text-[9px] tabular-nums text-[#A9A496]">GS k</span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-[9px] tabular-nums">
                {[
                  { key: 'CODE128', label: 'CODE128' },
                  { key: 'EAN13', label: 'EAN-13' },
                  { key: 'CODE39', label: 'CODE39' },
                  { key: 'UPCA', label: 'UPC-A' },
                  { key: 'ITF14', label: 'ITF-14' },
                ].map((fmt) => (
                  <button
                    key={fmt.key}
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      onUpdateNode({ barcodeFormat: fmt.key as any, type: 'BARCODE' });
                      if (onShowToast) onShowToast(`条码格式: ${fmt.label}`);
                    }}
                    className={`py-1 rounded border text-center transition ${
                      barcodeFormat === fmt.key
                        ? 'bg-[#18181B] text-white font-bold border-[#18181B]'
                        : 'bg-white border-[#E5E2D9] text-[#7B776C] hover:border-[#18181B]'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3.2 条码高度微调 (GS h n: 24 ~ 192 dots) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-baseline text-[11px]">
                <div className="flex items-center space-x-1.5">
                  <span className="font-semibold text-[#18181B]">条码高度 (GS h)</span>
                  <span className="tabular-nums text-[8.5px] bg-[#FAF9F6] text-[#7B776C] px-1 rounded border border-[#E5E2D9]">
                    GS h
                  </span>
                </div>
                <span className="tabular-nums text-[#18181B] font-bold text-xs">
                  {barcodeHeight}d / {(barcodeHeight * 0.125).toFixed(1)}mm
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="range"
                  min={24}
                  max={160}
                  step={8}
                  value={barcodeHeight}
                  onChange={(e) => onUpdateNode({ barcodeHeight: Number(e.target.value) })}
                  className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                />
              </div>
              <div className="grid grid-cols-4 gap-1 tabular-nums text-[9px]">
                {[48, 72, 96, 128].map((h) => (
                  <button
                    key={`bh-${h}`}
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      onUpdateNode({ barcodeHeight: h });
                      if (onShowToast) onShowToast(`条码高: ${h} dots (~${(h * 0.125).toFixed(1)}mm)`);
                    }}
                    className={`py-0.5 rounded border text-center transition ${
                      barcodeHeight === h ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                    }`}
                  >
                    {h}d
                  </button>
                ))}
              </div>
            </div>

            {/* 3.3 模块条宽 (Module Width: GS w n) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-baseline text-[11px]">
                <span className="font-semibold text-[#18181B]">模块单条宽度 (GS w)</span>
                <span className="tabular-nums text-[#18181B] font-bold text-xs">{barcodeWidth} dots</span>
              </div>
              <div className="grid grid-cols-4 gap-1 tabular-nums text-[9px]">
                {[1, 2, 3, 4].map((w) => (
                  <button
                    key={`bw-${w}`}
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      onUpdateNode({ barcodeWidth: w });
                      if (onShowToast) onShowToast(`条宽: ${w} 点阵`);
                    }}
                    className={`py-1 rounded border text-center transition ${
                      barcodeWidth === w ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                    }`}
                  >
                    {w}d {w === 2 ? '(标准)' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* 3.4 可读字符 HRI 打印位置与字库 (GS H & GS f) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#18181B]">
                <span>可读字符位置 (HRI Interpretation)</span>
                <span className="text-[9px] tabular-nums text-[#A9A496]">GS H</span>
              </div>
              <div className="grid grid-cols-4 gap-1 tabular-nums text-[9px]">
                {[
                  { key: 'none', label: '不打印' },
                  { key: 'below', label: '下方(标)' },
                  { key: 'above', label: '上方' },
                  { key: 'both', label: '上下双显' },
                ].map((hri) => (
                  <button
                    key={hri.key}
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      onUpdateNode({ barcodeHri: hri.key as any });
                    }}
                    className={`py-1 rounded border text-center transition ${
                      barcodeHri === hri.key ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                    }`}
                  >
                    {hri.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1 pt-1">
                <span className="text-[10px] text-[#524F47] block">HRI 字体 (GS f)</span>
                <div className="grid grid-cols-2 gap-1 tabular-nums text-[9px]">
                  <button
                    type="button"
                    onClick={() => onUpdateNode({ barcodeHriFont: 'fontA' })}
                    className={`py-1 rounded border ${barcodeHriFont === 'fontA' ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'}`}
                  >
                    Font A (12×24)
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateNode({ barcodeHriFont: 'fontB' })}
                    className={`py-1 rounded border ${barcodeHriFont === 'fontB' ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'}`}
                  >
                    Font B (9×17 紧凑)
                  </button>
                </div>
              </div>
            </div>

            {/* 3.5 二维码专属纠错与尺寸 (QR Code Engine) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-center text-[11px] font-semibold text-[#18181B]">
                <span>二维码参数 (QR Matrix Engine)</span>
                <span className="tabular-nums text-[9px] text-[#A9A496]">GS ( k</span>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] text-[#524F47] block">纠错等级 (ECC Level)</span>
                <div className="grid grid-cols-4 gap-1.5 tabular-nums text-[9px]">
                  {(['L', 'M', 'Q', 'H'] as const).map((ecc) => (
                    <button
                      key={ecc}
                      type="button"
                      onClick={() => {
                        printerAudio.playBeep();
                        onUpdateNode({ qrEcc: ecc, type: 'QR2D' });
                      }}
                      className={`py-1.5 rounded border text-center transition ${
                        qrEcc === ecc ? 'bg-[#18181B] text-white font-bold shadow-2xs' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                      }`}
                    >
                      <div>{ecc}</div>
                      <div className="text-[8px] opacity-80">{ecc === 'L' ? '7%' : ecc === 'M' ? '15%' : ecc === 'Q' ? '25%' : '30%'}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1 pt-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-[#524F47]">二维码单元大小 (Module Size)</span>
                  <span className="tabular-nums text-[#18181B] font-bold">{qrSize} dots/mod</span>
                </div>
                <div className="grid grid-cols-4 gap-1 tabular-nums text-[9px]">
                  {[3, 4, 5, 6].map((s) => (
                    <button
                      key={`qrs-${s}`}
                      type="button"
                      onClick={() => onUpdateNode({ qrSize: s })}
                      className={`py-0.5 rounded border text-center ${qrSize === s ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'}`}
                    >
                      {s}d
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 3.6 图形点阵半色调与抖动算法 (Dithering Algorithm) */}
            <div className="space-y-1.5 pb-1">
              <span className="font-semibold text-[#18181B] text-[11px] block">光栅点阵抖动算法 (Dithering)</span>
              <div className="grid grid-cols-2 gap-1 text-[9px]">
                {[
                  { key: 'floyd_steinberg', label: 'Floyd 误差扩散' },
                  { key: 'bayer_4x4', label: 'Bayer 4×4 有序' },
                  { key: 'threshold', label: '硬阈值切分 (128)' },
                  { key: 'atkinson', label: 'Atkinson 复古点阵' },
                ].map((dith) => (
                  <button
                    key={dith.key}
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      onUpdateNode({ ditherMode: dith.key as any });
                      if (onShowToast) onShowToast(`点阵抖动: ${dith.label}`);
                    }}
                    className={`p-1.5 rounded border text-left tabular-nums transition ${
                      ditherMode === dith.key ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                    }`}
                  >
                    {dith.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ========================================================
            TAB 4: 硬件与指令 (Density, Cut, Cash Drawer, Buzzer, Export)
           ======================================================== */}
        {activeTabSection === 'hardware' && (
          <>
            {/* 4.1 字符间距 (Letter Spacing: -2 ~ +8 dots) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-baseline text-[11px]">
                <div className="flex items-center space-x-1.5">
                  <span className="font-semibold text-[#18181B]">1. 字符间距 (Letter Spacing)</span>
                  <span className="text-[9px] tabular-nums text-[#7B776C] bg-[#FAF9F6] px-1 rounded border border-[#E5E2D9]">
                    ESC SP n
                  </span>
                </div>
                <span className="tabular-nums text-[#18181B] font-bold text-xs">
                  {charSpacing > 0 ? `+${charSpacing}` : charSpacing} dots
                  <span className="text-[9px] text-[#A9A496] font-normal ml-1">
                    (~{(charSpacing * 0.125).toFixed(2)}mm)
                  </span>
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    printerAudio.playBeep();
                    handleCharSpacingChange(charSpacing - 1);
                  }}
                  className="w-6 h-6 rounded border border-[#E5E2D9] hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-[#34322C] cursor-pointer"
                >
                  -
                </button>
                <input
                  type="range"
                  min={-2}
                  max={8}
                  step={1}
                  value={charSpacing}
                  onChange={(e) => handleCharSpacingChange(Number(e.target.value))}
                  className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                />
                <button
                  type="button"
                  onClick={() => {
                    printerAudio.playBeep();
                    handleCharSpacingChange(charSpacing + 1);
                  }}
                  className="w-6 h-6 rounded border border-[#E5E2D9] hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-[#34322C] cursor-pointer"
                >
                  +
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1 tabular-nums text-[9px]">
                {[
                  { val: -2, label: '紧缩 -2d' },
                  { val: 0, label: '标准 0d' },
                  { val: 2, label: '舒缓 +2d' },
                  { val: 4, label: '宽松 +4d' },
                  { val: 8, label: '极宽 +8d' },
                ].map((item) => (
                  <button
                    key={`sp-${item.val}`}
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      handleCharSpacingChange(item.val);
                      if (onShowToast) onShowToast(`已设置字间距: ${item.label}`);
                    }}
                    className={`py-0.5 rounded border text-center transition cursor-pointer ${
                      charSpacing === item.val
                        ? 'bg-[#18181B] text-white font-bold border-[#18181B] shadow-2xs'
                        : 'bg-white border-[#E5E2D9] text-[#7B776C] hover:border-[#18181B]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4.2 打印浓度 (Density: 70% ~ 130%) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-baseline text-[11px]">
                <div className="flex items-center space-x-1.5">
                  <span className="font-semibold text-[#18181B]">2. 打印浓度 (Print Density)</span>
                  <span className="text-[9px] tabular-nums text-[#7B776C] bg-[#FAF9F6] px-1 rounded border border-[#E5E2D9]">
                    ESC 7 n
                  </span>
                </div>
                <span className="tabular-nums text-[#18181B] font-bold text-xs">
                  {printDensity}%
                  <span className="text-[#A9A496] font-normal text-[9px] ml-1">
                    {printDensity < 90 ? '(节能浅灰)' : printDensity > 110 ? '(高热浓黑)' : '(标准出厂)'}
                  </span>
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    printerAudio.playBeep();
                    handleDensityChange(printDensity - 5);
                  }}
                  className="w-6 h-6 rounded border border-[#E5E2D9] hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-[#34322C] cursor-pointer"
                >
                  -
                </button>
                <input
                  type="range"
                  min={70}
                  max={130}
                  step={5}
                  value={printDensity}
                  onChange={(e) => handleDensityChange(Number(e.target.value))}
                  className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                />
                <button
                  type="button"
                  onClick={() => {
                    printerAudio.playBeep();
                    handleDensityChange(printDensity + 5);
                  }}
                  className="w-6 h-6 rounded border border-[#E5E2D9] hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-[#34322C] cursor-pointer"
                >
                  +
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1 tabular-nums text-[9px]">
                {[
                  { val: 70, label: '70% 浅' },
                  { val: 85, label: '85% 柔' },
                  { val: 100, label: '100% 准' },
                  { val: 115, label: '115% 浓' },
                  { val: 130, label: '130% 黑' },
                ].map((item) => (
                  <button
                    key={`den-${item.val}`}
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      handleDensityChange(item.val);
                      if (onShowToast) onShowToast(`热敏加热等级: ${item.val}%`);
                    }}
                    className={`py-0.5 rounded border text-center transition cursor-pointer ${
                      printDensity === item.val
                        ? 'bg-[#18181B] text-white font-bold border-[#18181B] shadow-2xs'
                        : 'bg-white border-[#E5E2D9] text-[#7B776C] hover:border-[#18181B]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4.3 纸张切割位移偏移量 (Cut Offset) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-baseline text-[11px]">
                <div className="flex items-center space-x-1.5">
                  <span className="font-semibold text-[#18181B]">3. 切纸位移偏移 (Cut Offset)</span>
                  <span className="text-[9px] tabular-nums text-[#7B776C] bg-[#FAF9F6] px-1 rounded border border-[#E5E2D9]">
                    GS V 66 n
                  </span>
                </div>
                <span className="tabular-nums text-[#18181B] font-bold text-xs">
                  {cutOffset > 0 ? `+${cutOffset}` : cutOffset} dots
                  <span className="text-[#A9A496] font-normal text-[9px] ml-1">
                    (~{(cutOffset * 0.125).toFixed(2)}mm)
                  </span>
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    printerAudio.playBeep();
                    handleCutOffsetChange(cutOffset - 2);
                  }}
                  className="w-6 h-6 rounded border border-[#E5E2D9] hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-[#34322C] cursor-pointer"
                >
                  -
                </button>
                <input
                  type="range"
                  min={-16}
                  max={32}
                  step={2}
                  value={cutOffset}
                  onChange={(e) => handleCutOffsetChange(Number(e.target.value))}
                  className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                />
                <button
                  type="button"
                  onClick={() => {
                    printerAudio.playBeep();
                    handleCutOffsetChange(cutOffset + 2);
                  }}
                  className="w-6 h-6 rounded border border-[#E5E2D9] hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-[#34322C] cursor-pointer"
                >
                  +
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1 tabular-nums text-[9px]">
                {[
                  { val: -16, label: '-16d 向上' },
                  { val: 0, label: '0d 基准' },
                  { val: 16, label: '+16d 预留' },
                  { val: 32, label: '+32d 宽松' },
                ].map((item) => (
                  <button
                    key={`cut-${item.val}`}
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      handleCutOffsetChange(item.val);
                      if (onShowToast) onShowToast(`切纸位移: ${item.label}`);
                    }}
                    className={`py-0.5 rounded border text-center transition cursor-pointer ${
                      cutOffset === item.val
                        ? 'bg-[#18181B] text-white font-bold border-[#18181B] shadow-2xs'
                        : 'bg-white border-[#E5E2D9] text-[#7B776C] hover:border-[#18181B]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4.4 字符集代码页与外设联动 (CodePage, Drawer & Buzzer) */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-center text-[11px] font-semibold text-[#18181B]">
                <span>字符集代码页 (Code Page)</span>
                <span className="tabular-nums text-[9px] text-[#7B776C]">ESC t</span>
              </div>
              <div className="grid grid-cols-2 gap-1 text-[9px] tabular-nums">
                {[
                  { key: 'GB18030', label: 'GB18030 中文' },
                  { key: 'PC437', label: 'PC437 标准美标' },
                  { key: 'CP850', label: 'CP850 西欧拉丁' },
                  { key: 'UTF-8', label: 'UTF-8 直通' },
                ].map((cp) => (
                  <button
                    key={cp.key}
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      setSettings((p) => ({ ...p, codePage: cp.key as any }));
                      if (onShowToast) onShowToast(`代码页: ${cp.label}`);
                    }}
                    className={`py-1 rounded border text-center transition ${
                      codePage === cp.key ? 'bg-[#18181B] text-white font-bold' : 'bg-white border-[#E5E2D9] text-[#7B776C]'
                    }`}
                  >
                    {cp.label}
                  </button>
                ))}
              </div>

              {/* 外设控制：钱箱与蜂鸣器 */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div
                  onClick={() => {
                    printerAudio.playBeep();
                    const nVal = !cashDrawerKick;
                    onUpdateNode({ cashDrawerKick: nVal });
                    setSettings((p) => ({ ...p, cashDrawerKick: nVal }));
                    if (onShowToast) onShowToast(nVal ? '已开启打印弹钱箱脉冲 (ESC p)' : '已关闭弹钱箱');
                  }}
                  className={`p-1.5 rounded-lg border cursor-pointer transition flex items-center justify-between ${
                    cashDrawerKick ? 'bg-[#FAF9F6] border-[#18181B]' : 'bg-white border-[#E5E2D9]'
                  }`}
                >
                  <div className="flex flex-col">
                    <span className="text-[10px] font-medium text-[#18181B]">弹出钱箱</span>
                    <span className="text-[8px] tabular-nums text-[#A9A496]">ESC p 0 25 250</span>
                  </div>
                  <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] tabular-nums ${cashDrawerKick ? 'bg-[#18181B] text-white' : 'border border-[#D5D0C3]'}`}>
                    {cashDrawerKick && '✓'}
                  </span>
                </div>

                <div
                  onClick={() => {
                    printerAudio.playBeep();
                    const nextCount = buzzerBeepCount >= 3 ? 0 : buzzerBeepCount + 1;
                    onUpdateNode({ buzzerBeepCount: nextCount });
                    setSettings((p) => ({ ...p, buzzerBeepCount: nextCount }));
                    if (onShowToast) onShowToast(nextCount > 0 ? `蜂鸣器提点: ${nextCount} 声 (ESC B)` : '蜂鸣器已静音');
                  }}
                  className={`p-1.5 rounded-lg border cursor-pointer transition flex items-center justify-between ${
                    buzzerBeepCount > 0 ? 'bg-[#FAF9F6] border-[#18181B]' : 'bg-white border-[#E5E2D9]'
                  }`}
                >
                  <div className="flex flex-col">
                    <span className="text-[10px] font-medium text-[#18181B]">蜂鸣器提点</span>
                    <span className="text-[8px] tabular-nums text-[#A9A496]">{buzzerBeepCount > 0 ? `响鸣 ${buzzerBeepCount} 声` : '静音'}</span>
                  </div>
                  <span className="tabular-nums text-xs">{buzzerBeepCount > 0 ? '🔔' : '🔕'}</span>
                </div>
              </div>
            </div>

            {/* 4.5 步进行间距与硬件字形 */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E2D9]">
              <div className="flex justify-between items-baseline text-[11px]">
                <span className="font-semibold text-[#34322C]">步进行间距 (Line Pitch)</span>
                <span className="tabular-nums text-[#18181B] font-bold">
                  {settings.lineSpacingPx} px <span className="text-[#A9A496] font-normal">/ {(settings.lineSpacingPx * 0.125).toFixed(1)}mm</span>
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => handleLinePitchChange(settings.lineSpacingPx - 1)}
                  className="w-6 h-6 rounded border border-[#E5E2D9] hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-[#34322C]"
                >
                  -
                </button>
                <input
                  type="range"
                  min={0}
                  max={24}
                  value={settings.lineSpacingPx}
                  onChange={(e) => handleLinePitchChange(Number(e.target.value))}
                  className="flex-1 h-1.5 bg-[#E5E2D9] rounded-lg appearance-none cursor-pointer accent-[#18181B]"
                />
                <button
                  type="button"
                  onClick={() => handleLinePitchChange(settings.lineSpacingPx + 1)}
                  className="w-6 h-6 rounded border border-[#E5E2D9] hover:bg-[#F4F2EC] flex items-center justify-center font-bold text-[#34322C]"
                >
                  +
                </button>
              </div>

              {/* Hardware Font A / B */}
              <div className="space-y-1 pt-1">
                <span className="text-[10px] text-[#524F47] block">点阵字库字形 (ESC M n)</span>
                <div className="grid grid-cols-2 gap-1 text-[10px] tabular-nums">
                  <button
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      onUpdateNode({ hardwareFont: 'fontA' });
                    }}
                    className={`py-1 rounded border ${hardwareFont === 'fontA' ? 'bg-[#18181B] text-white font-semibold' : 'border-[#E5E2D9] text-[#7B776C] bg-white'}`}
                  >
                    Font A (12×24)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      onUpdateNode({ hardwareFont: 'fontB' });
                    }}
                    className={`py-1 rounded border ${hardwareFont === 'fontB' ? 'bg-[#18181B] text-white font-semibold' : 'border-[#E5E2D9] text-[#7B776C] bg-white'}`}
                  >
                    Font B (9×17 紧凑)
                  </button>
                </div>
              </div>
            </div>

            {/* 4.6 实时 ESC/POS 底层指令流与驱动源码导出 */}
            <div className="space-y-2">
              <div className="flex justify-between items-baseline text-[10px]">
                <span className="font-semibold text-[#34322C]">实时 ESC/POS 底层指令流</span>
                <span className="tabular-nums text-[#A9A496]">{byteCount} Bytes</span>
              </div>
              <div className="p-2.5 rounded bg-[#18181B] text-[#7fae76] tabular-nums text-[10px] break-all leading-relaxed shadow-inner">
                {getEscStream()}
              </div>

              {/* 多语言驱动导出按钮组 */}
              <div className="grid grid-cols-2 gap-1 tabular-nums text-[9px] pt-1">
                <button
                  type="button"
                  onClick={() => handleCopyCode('c')}
                  className="py-1 px-1.5 rounded bg-white border border-[#E5E2D9] hover:border-[#18181B] text-[#524F47] hover:text-[#18181B] text-left transition-colors"
                >
                  📋 复制 C/C++ 数组
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyCode('python')}
                  className="py-1 px-1.5 rounded bg-white border border-[#E5E2D9] hover:border-[#18181B] text-[#524F47] hover:text-[#18181B] text-left transition-colors"
                >
                  🐍 复制 Python bytes
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyCode('kotlin')}
                  className="py-1 px-1.5 rounded bg-white border border-[#E5E2D9] hover:border-[#18181B] text-[#524F47] hover:text-[#18181B] text-left transition-colors"
                >
                  ☕ 复制 Kotlin 驱动
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyCode('hex')}
                  className="py-1 px-1.5 rounded bg-white border border-[#E5E2D9] hover:border-[#18181B] text-[#524F47] hover:text-[#18181B] text-left transition-colors"
                >
                  🔢 复制纯 Hex 字节
                </button>
              </div>
            </div>

            {/* 4.7 行业排版工坊一键预设 (Quick Studio Presets) */}
            <div className="space-y-1.5 pt-2 border-t border-[#E5E2D9]">
              <span className="font-semibold text-[#18181B] text-[10px] block">行业经典排版一键预设</span>
              <div className="grid grid-cols-3 gap-1 tabular-nums text-[9px]">
                {[
                  { name: '极简北欧', font: 'mono', wrap: 'none', sc: '1x' },
                  { name: '黑金餐饮', font: 'serif', wrap: 'vip_black_gold', sc: '2x' },
                  { name: '药局处方', font: 'hei', wrap: 'standard_border', sc: '1x' },
                  { name: '仓储物流', font: 'mono', wrap: 'none', sc: '3x' },
                  { name: '复古票券', font: 'serif', wrap: 'stamp_voucher', sc: '2x' },
                  { name: '紧凑小票', font: 'hei', wrap: 'none', sc: '1x' },
                ].map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      onUpdateNode({
                        wrapStyle: p.wrap as any,
                        scale: p.sc as any,
                        scaleWidth: p.sc as any,
                        scaleHeight: p.sc as any,
                      });
                      if (onShowToast) onShowToast(`已应用【${p.name}】构件版式`);
                    }}
                    className="py-1 rounded bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E5E2D9] text-[#524F47] hover:text-[#18181B] transition-colors"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bottom Quick Action Bar */}
      <div className="p-3 border-t border-[#E5E2D9] bg-[#FAF9F6] flex items-center justify-between gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            printerAudio.playBeep();
            if (onResetDefaults) onResetDefaults();
          }}
          className="px-2 py-1 text-[#524F47] hover:text-[#18181B] text-[10px] font-medium transition cursor-pointer"
          title="重置阻尼与样式至工厂基准"
        >
          重置默认
        </button>

        {onDeleteNode && (
          <button
            type="button"
            onClick={() => {
              if (node) onDeleteNode(node.id);
            }}
            className="px-2 py-1 bg-[#fdf0ef] hover:bg-[#f7dcda] text-[#881313] border border-[#f0c9c6] rounded text-[10px] font-medium transition cursor-pointer"
            title="从当前联别移出/取消注入此构件"
          >
            移出构件
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            printerAudio.playBeep();
            if (onShowToast) onShowToast(`构件 [${node.name}] 属性已实时同步`);
          }}
          className="px-3 py-1 bg-[#18181B] hover:bg-black text-white rounded text-[10px] font-medium shadow-2xs transition cursor-pointer"
        >
          更新构件
        </button>
      </div>
    </aside>
  );
};
