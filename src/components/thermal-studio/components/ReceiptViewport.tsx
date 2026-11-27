import React from 'react';
import { ReceiptCopy, ReceiptNode, MechanicalSettings, NodeWrapStyle } from '../types/receipt';
import { printerAudio } from '../utils/audio';
import { calculateReceiptMetrics } from '../utils/escposStudio';
import { getPrinterGeometry, previewLayoutViaBridge, type BridgePrintStyle } from '../../../utils/localPrintBridge';
import { textToQrMatrix } from '../../../utils/escpos';
import { ReceiptLinePreview } from '../../merchant/printer/ReceiptLinePreview';
import { compileReceiptCopyToLayoutLines } from '../utils/receiptCompiler';

interface ReceiptViewportProps {
  copies?: ReceiptCopy[];
  activeCopy: ReceiptCopy;
  activeContainerId?: string;
  onSelectContainer?: (containerId: string) => void;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onSelectCopy?: (copyId: string) => void;
  onMoveNode?: (nodeId: string, direction: 'up' | 'down') => void;
  onMoveNodeUp?: (nodeId: string) => void;
  onMoveNodeDown?: (nodeId: string) => void;
  onDuplicateNode?: (nodeId: string) => void;
  onToggleNodeInvert?: (nodeId: string) => void;
  onToggleNodeStrike?: (nodeId: string) => void;
  onDeleteNode?: (nodeId: string) => void;
  settings: MechanicalSettings;
  setSettings: React.Dispatch<React.SetStateAction<MechanicalSettings>>;
}

export const ReceiptViewport: React.FC<ReceiptViewportProps> = ({
  copies = [],
  activeCopy,
  activeContainerId,
  onSelectContainer,
  selectedNodeId,
  onSelectNode,
  onSelectCopy,
  onMoveNode,
  onMoveNodeUp,
  onMoveNodeDown,
  onDuplicateNode,
  onToggleNodeInvert,
  onToggleNodeStrike,
  onDeleteNode,
  settings,
  setSettings,
}) => {
  const is80mm = settings.rollWidth === '80';
  const paperWidthPx = is80mm ? 370 : 280;

  // 非打印死区 (票联审计遗留 A)：从桥端 geometry 拉取驱动可打印宽，
  // 纸宽超出部分在视口右侧以斜纹死区条呈现 —— 视口 ↔ 真实纸面 100% 对照
  const [deadZoneMm, setDeadZoneMm] = React.useState<number | null>(null);
  const [printableWmm, setPrintableWmm] = React.useState<number>(71.95);
  const [paperLengthMm, setPaperLengthMm] = React.useState<number>(0);
  React.useEffect(() => {
    let alive = true;
    getPrinterGeometry().then((g) => {
      if (!alive) return;
      const dead = Number(settings.rollWidth) - g.printableWmm;
      setDeadZoneMm(dead > 0.5 ? Number(dead.toFixed(1)) : 0);
      setPrintableWmm(g.printableWmm);
    });
    return () => { alive = false; };
  }, [settings.rollWidth]);
  const deadZonePx = deadZoneMm ? Math.round((deadZoneMm / Number(settings.rollWidth)) * paperWidthPx) : 0;

  // Real-time engineering metrics calculation
  const metrics = calculateReceiptMetrics(activeCopy.nodes, settings);

  // Horizontal Draggable Guidelines state
  const [guidelines, setGuidelines] = React.useState<number[]>([]); // 模拟渲染坐标体系：默认无参考线（Y:140 残线曾横穿反白块）

  // 路线二：结构树 → 行指令（模拟渲染器与纸面 ps1 消费同一份指令）
  // BridgePrintStyle（ReceiptLinePreview 渲染参数）——与 buildBridgeStyleFromSettings 同映射
  const bridgeStyle: BridgePrintStyle = React.useMemo(
    () => ({
      fontFamily: settings.fontType === 'serif' ? 'simsun' : settings.fontType === 'mono' ? 'light' : 'regular',
      fontSizePt: settings.fontSizePt,
      marginLeftMm: settings.marginMm,
      marginRightMm: settings.marginMm,
      marginTopMm: settings.marginMm,
      marginBottomMm: settings.marginMm,
      paperWidthMm: Number(settings.rollWidth) as 58 | 80,
      lineSpacing: settings.lineSpacingPx <= 3 ? 'compact' : settings.lineSpacingPx <= 5 ? 'normal' : 'relaxed',
      feedLines: Math.min(6, Math.max(1, settings.cutFeedRows ?? 4)),
      showPrice: true,
      showQrCode: true,
      showFoodSafetySeal: true,
      showWifi: true,
      qrScale: 'md',
    }),
    [settings]
  );
  const simLines = React.useMemo(
    () => compileReceiptCopyToLayoutLines(activeCopy, undefined, settings, { mode: 'test' }),
    [activeCopy, settings]
  );


  // 预览模式：默认 GDI 样张（ps1 本尊渲染 → 与纸面 100% 一致）；可切美化版（即时重排编辑）
  const [previewMode, setPreviewMode] = React.useState<'gdi' | 'beautified'>('gdi');
  const [gdiPng, setGdiPng] = React.useState<string | null>(null);
  const [gdiLoading, setGdiLoading] = React.useState(false);
  const [gdiError, setGdiError] = React.useState('');
  const gdiSeqRef = React.useRef(0);

  // GDI 样张按需渲染（防抖 500ms；mode/行指令/参数变化即刷新；不消耗纸张）
  React.useEffect(() => {
    if (previewMode !== 'gdi') return;
    const seq = ++gdiSeqRef.current;
    setGdiLoading(true);
    setGdiError('');
    const timer = window.setTimeout(async () => {
      try {
        const res = await previewLayoutViaBridge(
          simLines,
          `设计器 GDI 样张 · ${activeCopy.title}`,
          bridgeStyle,
          'customer'
        );
        if (seq !== gdiSeqRef.current) return;
        if (res.ok && res.pngBase64) {
          setGdiPng(`data:image/png;base64,${res.pngBase64}`);
          setGdiError('');
        } else {
          setGdiPng(null);
          setGdiError(res.error || 'GDI 样张渲染失败');
        }
      } catch (e) {
        if (seq === gdiSeqRef.current) {
          setGdiPng(null);
          setGdiError((e as Error)?.message || '打印桥连接失败');
        }
      } finally {
        if (seq === gdiSeqRef.current) setGdiLoading(false);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [previewMode, simLines, bridgeStyle, activeCopy.title]);

  const handleAddGuideline = () => {
    printerAudio.playBeep();
    setGuidelines((prev) => [...prev, Math.min(800, 120 + prev.length * 70)]);
  };

  const handleRemoveGuideline = (idx: number) => {
    printerAudio.playBeep(440, 0.04);
    setGuidelines((prev) => prev.filter((_, i) => i !== idx));
  };

  // Zoom handlers
  const handleZoomIn = () => {
    printerAudio.playBeep();
    setSettings((prev) => ({ ...prev, zoom: Math.min(150, prev.zoom + 10) }));
  };

  const handleZoomOut = () => {
    printerAudio.playBeep();
    setSettings((prev) => ({ ...prev, zoom: Math.max(70, prev.zoom - 10) }));
  };

  const handleZoomReset = () => {
    printerAudio.playBeep();
    setSettings((prev) => ({ ...prev, zoom: 100 }));
  };

  const [copyFeedback, setCopyFeedback] = React.useState(false);

  const handleCopyPlainText = () => {
    const textLines = activeCopy.nodes.map((n) => n.text).filter(Boolean).join('\n');
    navigator.clipboard.writeText(textLines);
    printerAudio.playBeep();
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  const handlePlayMotorSound = () => {
    printerAudio.playPrintingSound(1.8);
  };

  // Font family resolution
  // 字体族与纸面 GDI fontChains 同源（偏差 4）：hei→雅黑 / mono→雅黑Light / serif→宋体
  const getFontFamily = () => {
    switch (settings.fontType) {
      case 'mono':
        return "'Microsoft YaHei Light', 'Microsoft YaHei UI Light', 'Microsoft YaHei', sans-serif";
      case 'serif':
        return "'SimSun', 'NSimSun', 'STSong', serif";
      case 'hei':
      default:
        return "'Microsoft YaHei', 'Microsoft YaHei UI', 'SimHei', sans-serif";
    }
  };

  // Node helper
  const getNode = (idOrName: string): ReceiptNode | undefined => {
    const cleanId = idOrName.replace('node-', 'n-');
    const oldId = idOrName.replace('n-', 'node-');
    return (
      activeCopy.nodes.find((n) => n.id === idOrName) ||
      activeCopy.nodes.find((n) => n.id === cleanId) ||
      activeCopy.nodes.find((n) => n.id === oldId) ||
      activeCopy.nodes.find((n) => n.name === idOrName)
    );
  };

  // Frosted glass blurred shadow selection ring
  const getSelectionRing = (isSel: boolean) =>
    isSel
      ? "ring-1 ring-[#18181B] ring-offset-1 shadow-[0_12px_28px_-4px_rgba(28,25,23,0.18)] backdrop-blur-md rounded-xs"
      : "hover:ring-1 hover:ring-[#A8A6A1]/30 rounded-xs transition";

  // Dynamic comprehensive node styling: 字符边距、大小、粗细、缩进与字间距
  const getNodeStyle = (node?: ReceiptNode): React.CSSProperties => {
    if (!node) return {};
    const styles: React.CSSProperties = {};

    // 1. 字符间距 (Letter spacing)
    if (node.charSpacingDots !== undefined && node.charSpacingDots !== 0) {
      styles.letterSpacing = `${node.charSpacingDots * 0.5}px`;
    }

    // 2. 字符内边距 (Padding)
    if (node.paddingTopDots !== undefined && node.paddingTopDots > 0) {
      styles.paddingTop = `${node.paddingTopDots * 0.5}px`;
    }
    if (node.paddingBottomDots !== undefined && node.paddingBottomDots > 0) {
      styles.paddingBottom = `${node.paddingBottomDots * 0.5}px`;
    }
    if (node.paddingXDots !== undefined && node.paddingXDots > 0) {
      styles.paddingLeft = `${node.paddingXDots * 0.5}px`;
      styles.paddingRight = `${node.paddingXDots * 0.5}px`;
    }

    // 3. 缩进 (Left Indent)
    if (node.indentDots !== undefined && node.indentDots > 0) {
      styles.marginLeft = `${node.indentDots * 0.5}px`;
    }

    // 4. 字号大小 (Font Size Pt)
    if (node.fontSizePt !== undefined && node.fontSizePt > 0) {
      styles.fontSize = `${node.fontSizePt}pt`;
    }

    // 5. 粗细 (Weight)
    if (node.fontWeight) {
      const weightMap: Record<string, number> = {
        normal: 400,
        medium: 500,
        semibold: 600,
        bold: 700,
        black: 900,
      };
      styles.fontWeight = weightMap[node.fontWeight] || 400;
    } else if (node.doubleStrike) {
      styles.fontWeight = 700;
    }

    // 6. 重叠加黑打印 (ESC G)
    if (node.doubleStrikeG) {
      styles.textShadow = '0.35px 0.1px 0px currentColor';
    }

    // 7. 着墨浓度增益
    if (node.inkingDensity && node.inkingDensity !== 100) {
      styles.filter = `contrast(${node.inkingDensity}%)`;
    }

    // 8. 行高与行隙 (Line Height)
    if (node.lineHeight !== undefined) {
      styles.lineHeight = node.lineHeight;
    }

    // 9. 字符变换 (Text Transform)
    if (node.textTransform && node.textTransform !== 'none') {
      styles.textTransform = node.textTransform;
    }

    // 10. 删除线 (Strikethrough)
    if (node.strikethrough) {
      styles.textDecoration = 'line-through';
    }

    return styles;
  };

  const getNodeLetterSpacing = getNodeStyle;

  // Dynamic text renderer with prefix & suffix
  const getNodeText = (node?: ReceiptNode, fallback: string = ''): string => {
    if (!node) return fallback;
    const base = node.text || fallback;
    return `${node.prefixText || ''}${base}${node.suffixText || ''}`;
  };

  // Dynamic container layout classes and style
  const getContainerStyle = (containerId?: string): React.CSSProperties => {
    const c = activeCopy.containers?.find((cont) => cont.id === containerId);
    if (!c) return {};
    const s: React.CSSProperties = {};
    if (c.paddingYDots) {
      s.paddingTop = `${c.paddingYDots * 0.5}px`;
      s.paddingBottom = `${c.paddingYDots * 0.5}px`;
    }
    if (c.gapDots !== undefined) {
      s.gap = `${c.gapDots * 0.5}px`;
    }
    return s;
  };

  // Dynamic wrapper style classes
  const getWrapClass = (wrapStyle: NodeWrapStyle, isInvert: boolean) => {
    // 偏差 9 修复：反白块宽度语义与纸面对齐 —— ps1 invert 是「内容自适应宽 + 居中」
    // （boxW = min(WrapW, maxW+padX*2)），视口从块级全宽改为 w-fit 收缩居中；
    // padX 10px@203dpi ≈ 1.25mm → 视口 6px
    if (wrapStyle === 'black_invert_banner' || isInvert) {
      return 'bg-[#111111] text-[#ffffff] px-[6px] py-1 w-fit mx-auto';
    }
    if (wrapStyle === 'vip_black_gold') {
      return 'bg-[#111111] text-[#ffffff] px-[6px] py-1 w-fit mx-auto rounded shadow-sm';
    }
    if (wrapStyle === 'standard_border') {
      return 'border border-[#111111] p-2 bg-white text-[#111111]';
    }
    if (wrapStyle === 'stamp_voucher') {
      return 'border-2 border-dashed border-[#111111] p-2 bg-[#fcfcfb] text-[#111111]';
    }
    return '';
  };

  return (
    <div
      id="receipt-bento"
      className="flex-1 flex flex-col grid-draft-bg overflow-hidden relative h-full select-none"
    >
      {/* Stage Toolbar / Metric Status Ribbon */}
      <div className="min-h-9 px-3 sm:px-4 py-1 bg-white/85 backdrop-blur-sm border-b border-[#E5E2D9] flex items-center justify-between text-[11px] text-[#524F47] z-10 flex-shrink-0 overflow-x-auto scrollbar-none gap-2">
        <div className="flex items-center space-x-2 shrink-0">
          <span className="hidden sm:inline tabular-nums text-[#A9A496] text-[10px]">CANVAS</span>
          <span className="hidden sm:inline text-[#D5D0C3]">|</span>
          <span className="font-medium text-[#18181B]">{is80mm ? '80mm 纸' : '58mm 纸'}</span>
          <span className="text-[#7B776C] tabular-nums text-[10px] hidden md:inline">
            ({is80mm ? '72mm · 576 dots' : '48mm · 384 dots'})
          </span>

          {/* Real-time Engineering Metrics Badges */}
          {/* 预览模式切换：GDI 样张（默认·像素真相）/ 美化版（即时重排编辑） */}
          <div className="flex items-center rounded-md border border-[#E5E2D9] overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => setPreviewMode('gdi')}
              title="打印桥 GDI 本尊渲染 → 与纸面 100% 一致"
              className={`px-2 py-1 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                previewMode === 'gdi' ? 'bg-[#0F6E56] text-white' : 'bg-white text-[#5F5E5A] hover:bg-[#F4F2EC]'
              }`}
            >
              <span className="material-symbols-outlined text-[13px]">verified</span>
              GDI 样张
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('beautified')}
              title="美化版即时重排（编辑选中交互）"
              className={`px-2 py-1 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                previewMode === 'beautified' ? 'bg-[#3f4a5b] text-white' : 'bg-white text-[#5F5E5A] hover:bg-[#F4F2EC]'
              }`}
            >
              <span className="material-symbols-outlined text-[13px]">auto_awesome</span>
              美化版
            </button>
          </div>
          <div className="hidden lg:flex items-center space-x-1.5 tabular-nums text-[10px]">
            <span className="text-[#D5D0C3]">|</span>
            <span
              title="当前小票物理耗材累计长度 (基于 203 DPI = 8 dots/mm 精确测算)"
              className="px-1.5 py-0.5 rounded bg-white border border-[#E5E2D9] text-[#201F1C] flex items-center gap-1 shadow-2xs"
            >
              <span>长度:</span>
              <strong className="font-bold text-[#111827]">{paperLengthMm}mm</strong>
            </span>
            <span
              title="出纸耗时预估 (@ 工业机具标称 200 mm/s 走纸速度)"
              className="px-1.5 py-0.5 rounded bg-white border border-[#E5E2D9] text-[#201F1C] flex items-center gap-1 shadow-2xs"
            >
              <span>耗时:</span>
              <strong className="font-bold text-[#111827]">~{(paperLengthMm / 200).toFixed(2)}s</strong>
            </span>
            <span
              title="全票黑白点阵着墨覆盖率 (高墨量需防范热敏头降频保护)"
              className={`px-1.5 py-0.5 rounded border flex items-center gap-1 shadow-2xs ${
                metrics.isDutyHigh
                  ? 'bg-[#fdf6e3] border-[#dcbd7e] text-[#6b3900] font-bold animate-pulse'
                  : 'bg-[#edf3ec]/80 border-[#c4dcbc] text-[#1f4230]'
              }`}
            >
              <span>着墨:</span>
              <strong>{metrics.inkDutyCycle}%</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
          {/* Add Guideline button */}
          <button
            type="button"
            onClick={handleAddGuideline}
            title="在小票画布上添加一条水平对齐参考线"
            className="flex items-center space-x-1 px-2 py-0.5 rounded bg-white border border-[#E5E2D9] hover:bg-[#F4F2EC] text-[10px] text-[#524F47] transition cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[13px] text-[#1a4d88]">straighten</span>
            <span>+ 参考线</span>
          </button>

          {/* Quick Sound Simulation */}
          <button
            type="button"
            onClick={handlePlayMotorSound}
            title="试听步进电机走纸与裁切机械声效"
            className="hidden sm:flex items-center space-x-1 px-2 py-0.5 rounded bg-white border border-[#E5E2D9] hover:bg-[#F4F2EC] text-[10px] text-[#524F47] transition cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[13px] text-[#a85b00]">volume_up</span>
            <span>走纸声效</span>
          </button>

          {/* Copy Plaintext Receipt */}
          <button
            type="button"
            onClick={handleCopyPlainText}
            title="复制小票纯文本排版内容到剪贴板"
            className="flex items-center space-x-1 px-2 py-0.5 rounded bg-white border border-[#E5E2D9] hover:bg-[#F4F2EC] text-[10px] text-[#524F47] transition cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[13px] text-[#1a4d88]">content_copy</span>
            <span className="hidden sm:inline">{copyFeedback ? '已复制!' : '复制文本'}</span>
          </button>

          <div className="h-3 w-px bg-[#E5E2D9]"></div>

          <label className="hidden sm:flex items-center space-x-1.5 cursor-pointer text-[#524F47] text-[11px] select-none shrink-0">
            <input
              type="checkbox"
              checked={settings.rasterOverlay}
              onChange={() => {
                printerAudio.playBeep();
                setSettings((p) => ({ ...p, rasterOverlay: !p.rasterOverlay }));
              }}
              className="rounded border-[#D5D0C3] text-[#18181B] focus:ring-0 w-3 h-3 cursor-pointer"
            />
            <span>对齐辅助线</span>
          </label>
          <div className="h-3 w-px bg-[#E5E2D9] hidden sm:block"></div>
          <div className="flex items-center space-x-1 bg-white border border-[#E5E2D9] rounded px-1.5 py-0.5 text-[10px] tabular-nums shrink-0">
            <button
              onClick={handleZoomOut}
              className="hover:text-[#18181B] px-1 font-bold cursor-pointer"
            >
              -
            </button>
            <button
              onClick={handleZoomReset}
              className="text-[#34322C] font-medium cursor-pointer"
            >
              {settings.zoom}%
            </button>
            <button
              onClick={handleZoomIn}
              className="hover:text-[#18181B] px-1 font-bold cursor-pointer"
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Canvas Area with Metric Ruler */}
      <div className="flex-1 overflow-y-auto p-2 sm:p-4 md:p-8 flex justify-center items-start">
        <div
          className="relative flex flex-col items-center"
          style={{ transform: `scale(${settings.zoom / 100})`, transformOrigin: 'top center' }}
        >
          {/* Precision Top Millimeter Ruler */}
          <div
            style={{ width: `${paperWidthPx}px` }}
            className="h-6 flex flex-col justify-end select-none mb-1"
          >
            <div className="flex justify-between text-[9px] tabular-nums text-[#A9A496] px-1">
              <span>0mm</span>
              <span>10</span>
              <span>20</span>
              <span>30</span>
              <span>40</span>
              <span>50</span>
              <span>60</span>
              <span>70</span>
              <span>{is80mm ? '80mm' : '58mm'}</span>
            </div>
            {/* Fine Tick Marks */}
            <div className="w-full h-1.5 border-b border-[#D5D0C3] flex justify-between px-1 items-end">
              <span className="h-1.5 w-px bg-[#A9A496]"></span>
              <span className="h-1 w-px bg-[#D5D0C3]"></span>
              <span className="h-1 w-px bg-[#D5D0C3]"></span>
              <span className="h-1 w-px bg-[#D5D0C3]"></span>
              <span className="h-1 w-px bg-[#D5D0C3]"></span>
              <span className="h-1.5 w-px bg-[#A9A496]"></span>
              <span className="h-1 w-px bg-[#D5D0C3]"></span>
              <span className="h-1 w-px bg-[#D5D0C3]"></span>
              <span className="h-1 w-px bg-[#D5D0C3]"></span>
              <span className="h-1.5 w-px bg-[#A9A496]"></span>
            </div>
          </div>

          {/* Margin Boundary Marker Labels */}
          <div
            style={{ width: `${paperWidthPx}px` }}
            className="flex justify-between text-[8px] tabular-nums text-[#A9A496] mb-1 px-2.5"
          >
            <span className="text-[#7a4200] bg-[#fdf6e3] px-1 rounded border border-[#ecd9a8]/80">
              4mm 边缘留白区
            </span>
            <span className="text-[#7B776C] font-sans tracking-wide">
              可打印区域 ({is80mm ? '576 点阵' : '384 点阵'})
            </span>
            <span className="text-[#7a4200] bg-[#fdf6e3] px-1 rounded border border-[#ecd9a8]/80">
              4mm 边缘留白区
            </span>
          </div>

          {/* Thermal Receipt Sheet */}
          <div
            id="receipt-paper"
            style={{
              width: `${paperWidthPx}px`,
              fontFamily: getFontFamily(),
              fontSize: `${settings.fontSizePt}pt`,
              paddingLeft: `${Math.max(16, settings.marginMm * 4.5)}px`,
              // 偏差 1 修复：右侧 padding 避开非打印死区——内容排版宽度与纸面 contentWmm 同源，
              // 换行点/文字挤压问题在预览端根除（死区条只是可视化标识，内容物理避让）
              paddingRight: `${Math.max(16, settings.marginMm * 4.5) + deadZonePx}px`,
              // 偏差 5 修复：行距与 ps1 同公式（fontHeight×0.75×factor；factor 与桥端三档一致）
              lineHeight: `${(settings.fontSizePt * 1.3333 * 0.75 * (settings.lineSpacingPx <= 3 ? 1.25 : settings.lineSpacingPx <= 5 ? 1.4 : 1.6)).toFixed(2)}px`,
              filter: (settings.printDensity ?? 100) !== 100
                ? `contrast(${settings.printDensity ?? 100}%) brightness(${100 - ((settings.printDensity ?? 100) - 100) * 0.12}%)`
                : undefined,
              opacity: (settings.printDensity ?? 100) < 90 ? Math.max(0.72, (settings.printDensity ?? 100) / 100) : 1,
            }}
            className={`receipt-sheet rounded-t-sm px-6 py-6 tabular-nums text-[#2b2b33] relative shrink-0 transition-[filter,opacity] duration-normal ${
              settings.rasterOverlay ? 'thermal-dotmatrix-effect' : ''
            }`}
          >
            {/* 偏差 10 修复：顶部裁切危险区 —— cutOffset 落在纸缘时首行会被物理裁切，
                红纹带提前暴露该风险（高度 = |cutOffsetDots| × 0.125mm 换算） */}
            {(settings.cutOffsetDots ?? 0) > 0 && (
              <div
                className="absolute top-0 left-0 right-0 z-20 pointer-events-none select-none"
                style={{
                  height: `${Math.round((settings.cutOffsetDots ?? 0) * 0.125 * (paperWidthPx / (is80mm ? 80 : 58)))}px`,
                  background: 'repeating-linear-gradient(45deg, rgba(185,28,28,0.10) 0 5px, transparent 5px 10px)',
                  borderBottom: '1px solid rgba(185,28,28,0.45)',
                }}
              >
                <span className="absolute right-2 bottom-0.5 text-[8px] tabular-nums text-[#751010] bg-white/85 px-1 rounded border border-[#e5aba6]">
                  ⚠ 首行裁切风险区
                </span>
              </div>
            )}
            {/* 非打印死区条 (票联审计遗留 A)：纸宽超出驱动可打印宽的右侧区域，斜纹+标注 */}
            {deadZonePx > 0 && (
              <div
                className="absolute top-0 bottom-0 right-0 z-20 select-none pointer-events-none"
                style={{
                  width: `${deadZonePx}px`,
                  background:
                    'repeating-linear-gradient(135deg, rgba(120,113,108,0.16) 0 6px, transparent 6px 12px)',
                  borderLeft: '1px dashed rgba(120,113,108,0.5)',
                }}
              >
                <span
                  className="absolute top-1/2 -translate-y-1/2 right-1 text-[8px] tabular-nums text-[#78716c] bg-white/85 px-1 py-0.5 rounded border border-[#D3D1CB] whitespace-nowrap"
                  style={{ writingMode: 'vertical-rl' }}
                >
                  非打印区 {deadZoneMm}mm
                </span>
              </div>
            )}
            {/* Subtle Paper Top Edge Cut Marker */}
            <div
              className="absolute left-1/2 -translate-x-1/2 flex items-center space-x-1.5 text-[9px] text-[#7B776C] tabular-nums bg-white px-2.5 py-0.5 rounded-full border border-[#E5E2D9] shadow-2xs z-10 select-none transition duration-fast"
              style={{
                top: `${-10 + (settings.cutOffsetDots ?? 0) * 0.5}px`,
              }}
            >
              <svg className="w-3 h-3 text-[#A9A496]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879M12 12L9.121 9.121m0 5.758a3 3 0 10-4.243 4.243 3 3 0 004.243-4.243zm0-5.758a3 3 0 10-4.243-4.243 3 3 0 004.243 4.243z" />
              </svg>
              <span>
                自动切纸线 (CUT {(settings.cutOffsetDots ?? 0) >= 0 ? `+${settings.cutOffsetDots ?? 0}` : settings.cutOffsetDots} dots · {((settings.cutOffsetDots ?? 0) * 0.125).toFixed(2)}mm)
              </span>
            </div>

            {/* Draggable Horizontal Guidelines Overlay */}
            {guidelines.map((y, idx) => (
              <div
                key={idx}
                style={{ top: `${y}px` }}
                className="absolute inset-x-0 z-30 flex items-center group cursor-row-resize select-none"
                title="水平对齐参考线 (上下拖拽移动，双击删除)"
                onMouseDown={(e) => {
                  const startY = e.clientY;
                  const origY = y;
                  const handleMouseMove = (moveEvent: MouseEvent) => {
                    const deltaY = moveEvent.clientY - startY;
                    setGuidelines((prev) =>
                      prev.map((val, i) => (i === idx ? Math.max(10, Math.round(origY + deltaY)) : val))
                    );
                  };
                  const handleMouseUp = () => {
                    window.removeEventListener('mousemove', handleMouseMove);
                    window.removeEventListener('mouseup', handleMouseUp);
                  };
                  window.addEventListener('mousemove', handleMouseMove);
                  window.addEventListener('mouseup', handleMouseUp);
                }}
                onDoubleClick={() => handleRemoveGuideline(idx)}
              >
                <div className="w-full border-t border-[#1c5598]/80 border-dashed"></div>
                <span className="text-[8px] tabular-nums bg-[#1a4d88] text-white px-1 py-0.2 rounded shadow-xs ml-1 shrink-0">
                  Y:{y}px
                </span>
              </div>
            ))}

            {/* Selected Node Quick Floating Action Bar */}
            {selectedNodeId && (
              <div className="sticky top-2 z-40 bg-white/95 backdrop-blur-md px-2 py-1 rounded-lg border border-[#E5E2D9] shadow-md flex items-center justify-between text-[10px] mb-2 tabular-nums">
                <div className="flex items-center space-x-1 truncate max-w-[130px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4d7a45] shrink-0"></span>
                  <span className="font-semibold text-[#37352F] truncate">
                    {activeCopy.nodes.find((n) => n.id === selectedNodeId)?.name || '当前图元'}
                  </span>
                </div>
                <div className="flex items-center space-x-0.5">
                  {(onMoveNodeUp || onMoveNode) && (
                    <button
                      type="button"
                      onClick={() => (onMoveNodeUp ? onMoveNodeUp(selectedNodeId) : onMoveNode?.(selectedNodeId, 'up'))}
                      title="上移一层"
                      className="px-1.5 py-0.5 rounded hover:bg-[#F4F2EC] text-[#5A5854] cursor-pointer"
                    >
                      ↑ 上移
                    </button>
                  )}
                  {(onMoveNodeDown || onMoveNode) && (
                    <button
                      type="button"
                      onClick={() => (onMoveNodeDown ? onMoveNodeDown(selectedNodeId) : onMoveNode?.(selectedNodeId, 'down'))}
                      title="下移一层"
                      className="px-1.5 py-0.5 rounded hover:bg-[#F4F2EC] text-[#5A5854] cursor-pointer"
                    >
                      ↓ 下移
                    </button>
                  )}
                  {onDuplicateNode && (
                    <button
                      type="button"
                      onClick={() => onDuplicateNode(selectedNodeId)}
                      title="克隆复制当前图元 (Ctrl+D)"
                      className="px-1.5 py-0.5 rounded hover:bg-[#F4F2EC] text-[#174578] cursor-pointer font-bold"
                    >
                      ⧉ 克隆
                    </button>
                  )}
                  {onToggleNodeStrike && (
                    <button
                      type="button"
                      onClick={() => onToggleNodeStrike(selectedNodeId)}
                      title="ESC E 粗体强化"
                      className="px-1.5 py-0.5 rounded hover:bg-[#F4F2EC] text-[#5A5854] cursor-pointer font-bold"
                    >
                      B 粗体
                    </button>
                  )}
                  {onToggleNodeInvert && (
                    <button
                      type="button"
                      onClick={() => onToggleNodeInvert(selectedNodeId)}
                      title="GS B 黑白反白"
                      className="px-1.5 py-0.5 rounded hover:bg-[#F4F2EC] text-[#5A5854] cursor-pointer"
                    >
                      ◐ 反白
                    </button>
                  )}
                  {onDeleteNode && (
                    <button
                      type="button"
                      onClick={() => onDeleteNode(selectedNodeId)}
                      title="移除此图元 (Delete)"
                      className="px-1.5 py-0.5 rounded hover:bg-[#fdf0ef] text-[#a01616] cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            )}

          {/* Paper Content Body */}
            {/* 预览主体：GDI 样张（默认，ps1 本尊 PNG）或美化版（ReceiptLinePreview） */}
            {previewMode === 'gdi' ? (
              <div className="flex flex-col items-center">
                {gdiLoading && (
                  <div className="mb-2 px-3 py-1 rounded-full bg-white border border-[#E5E2D9] shadow-2xs text-[10px] tabular-nums text-[#7B776C] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[14px] animate-spin">sync</span>
                    GDI 样张渲染中…
                  </div>
                )}
                {gdiPng ? (
                  <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async"
                    src={gdiPng}
                    alt="GDI 样张（与纸面 100% 一致）"
                    className="block shadow-xl shadow-[#001020]/10 border border-[#D3D1CB]/80 rounded-b-sm"
                    style={{ width: `${paperWidthPx}px` }}
                  />
                ) : (
                  !gdiLoading && (
                    <div className="px-4 py-6 rounded-lg bg-white border border-dashed border-[#E5E2D9] text-center text-[11px] text-[#7B776C] tabular-nums max-w-[320px]">
                      {gdiError || 'GDI 样张待渲染…'}
                      <div className="mt-1 text-[10px] text-[#A9A496]">确认打印桥已启动（start-bridge.cmd）</div>
                    </div>
                  )
                )}
              </div>
            ) : (
            <ReceiptLinePreview
              lines={simLines}
              style={bridgeStyle}
              fontFamilyCss={getFontFamily()}
              paperPx={paperWidthPx}
              printableMm={printableWmm}
              deadPct={deadZoneMm && deadZoneMm > 0 ? (deadZoneMm / Number(settings.rollWidth)) * 100 : 0}
              padLeftPct={(settings.marginMm / Number(settings.rollWidth)) * 100}
              padRightPct={((settings.marginMm + (deadZoneMm || 0)) / Number(settings.rollWidth)) * 100}
              editable={true}
              selectedKey={selectedNodeId}
              onSelect={onSelectNode || (() => {})}
            />
            )}
            {/* Bottom Feed White Space (ESC d n + Cut Offset) */}
            <div style={{ height: `${Math.max(4, settings.cutFeedRows * 8 + (settings.cutOffsetDots ?? 0) * 0.5)}px` }}></div>
          </div>

          {/* Bottom Decorative Tear Sawtooth with realistic 3D paper curl shadow */}
          <div className="relative w-full">
            <div className="perforation-sawtooth"></div>
            {/* Paper curl shadow with physical depth */}
            <div className="absolute -bottom-3.5 left-1 right-1 h-3.5 bg-gradient-to-b from-black/12 via-black/4 to-transparent pointer-events-none rounded-b-lg blur-[0.5px]"></div>
          </div>
        </div>
      </div>

    {/* Bottom Status Strip */}
    <div className="h-7 bg-white/95 border-t border-[#E5E2D9] px-3 sm:px-4 flex items-center justify-between text-[10px] text-[#7B776C] flex-shrink-0 z-10 select-none overflow-x-auto scrollbar-none whitespace-nowrap gap-3">
      <div className="flex items-center space-x-2 shrink-0">
        <span className="inline-block w-2 h-2 rounded-full bg-[#4d7a45]"></span>
        <span className="hidden sm:inline">硬件驱动:</span>
        <span className="tabular-nums text-[#37352F] font-medium">ESC/POS Stream</span>
        <span className="text-[#D5D0C3] hidden sm:inline">|</span>
        <span className="tabular-nums hidden sm:inline">GB18030</span>
      </div>
      <div className="flex items-center space-x-2 sm:space-x-3 tabular-nums text-[9px] text-[#7B776C] shrink-0">
        <span>纸长: <strong className="text-[#18181B] font-semibold">{paperLengthMm}mm</strong></span>
        <span className="text-[#D5D0C3]">·</span>
        <span>走纸耗时: <strong className="text-[#18181B] font-semibold">{(paperLengthMm / 200).toFixed(2)}s</strong> <span className="text-[#7B776C]">@200mm/s</span></span>
        <span className="text-[#D5D0C3]">·</span>
        <span>浓度: <strong className="text-[#18181B] font-semibold">{settings.printDensity ?? 100}%</strong></span>
        <span className="text-[#D5D0C3] hidden sm:inline">·</span>
        <span className="hidden sm:inline">切纸: <strong className="text-[#18181B] font-semibold">{(settings.cutOffsetDots ?? 0) >= 0 ? `+${settings.cutOffsetDots ?? 0}` : settings.cutOffsetDots}d</strong></span>
      </div>
    </div>
  </div>
  );
};
