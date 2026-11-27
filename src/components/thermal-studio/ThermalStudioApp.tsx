/**
 * Thermal Studio · 热敏票面样式设计器（零污染副本）
 * ---------------------------------------------------------------------------
 * 来源：组件源码/1remix-…-thermal-studio---esc_pos-hardware-ide打印机/src/App.tsx
 * （单电脑端 IDE 工作台，19881 行/30+ 文件全量植入；utils/escpos 因与宿主同名
 *   不同物，改名 escposStudio.ts 并同步 5 处 import）。
 * 植入规范：zero-pollution-ui-implant 技能（阶段〇三问已与用户核对——本副本为
 * 「高级票面设计器」，与打印新版内的票面预览/样式能力并存）。
 * 作用域：宿主挂载容器带 .thermal-studio-shell 类，scoped CSS 见宿主 index.css
 *   末尾「Thermal Studio Scoped Styles」段（零全局注入）。
 * 挂载：printClusterV2/source/App.tsx 弹窗容器（Toolbar「票面设计器」按钮触发）。
 * 接线：一期仅设计植入（IDE 自带数据闭环）；二期待接 BridgePrintStyle/styles JSON。
 */
import { useState, useEffect } from 'react';
import { savePrintStyle, printLayoutViaBridge, BRICKET_TYPE_LABELS, type BridgeTicketType, type BridgePrintStyle, type BridgeLayoutLine } from '../../utils/localPrintBridge';
import { downloadReceiptPng } from './utils/imagePrintEngine';
import { textToQrMatrix } from '../../utils/escpos';
import { compileReceiptCopyToLayoutLines, copyTicketTypeOf, suiteTicketTypeOf } from './utils/receiptCompiler';
import { animPaperFeed, feedDurationSec } from './utils/studioAnimations';
import {
  ReceiptCopy,
  ReceiptNode,
  AestheticPreset,
  MechanicalSettings,
  RollWidth,
  FontType,
  RenderMode,
  TemplateSuite,
  ReceiptContainer,
} from './types/receipt';
import {
  INITIAL_COPIES,
  INITIAL_PRESETS,
  INITIAL_MECHANICAL_SETTINGS,
  TEMPLATE_SUITES,
} from './data/receiptTemplates';
import { Header } from './components/Header';
import { LeftStudioNav } from './components/LeftStudioNav';
import { ReceiptViewport } from './components/ReceiptViewport';
import { RightStudioInspector } from './components/RightStudioInspector';
import { PrintModal } from './components/PrintModal';
import { PrintChannelSwitcher } from './components/PrintChannelSwitcher';
import { printTicketAutoViaBridge } from '../../utils/ticketPrintDispatcher';
import { EscposHexModal } from './components/EscposHexModal';
import { TourModal } from './components/TourModal';
import { SavePresetModal } from './components/SavePresetModal';
import { ShowcaseModal } from './components/ShowcaseModal';
import { ComponentDocsModal } from './components/ComponentDocsModal';
import { SolidDockFooter, DockTab } from './components/SolidDockFooter';
import { printerAudio } from './utils/audio';

export function ThermalStudioApp() {
  const CUSTOM_SUITES_KEY = 'thermal_studio_custom_suites';
  const [suites, setSuites] = useState<TemplateSuite[]>(() => {
    try {
      const custom = JSON.parse(localStorage.getItem(CUSTOM_SUITES_KEY) || '[]') as TemplateSuite[];
      if (Array.isArray(custom) && custom.length > 0) return [...TEMPLATE_SUITES, ...custom];
    } catch { /* 忽略损坏数据 */ }
    return TEMPLATE_SUITES;
  });

  // 自定义套系持久化（导入的/非内置的）
  const persistCustomSuites = (next: TemplateSuite[]) => {
    const builtinIds = new Set(TEMPLATE_SUITES.map((s) => s.id));
    try {
      localStorage.setItem(CUSTOM_SUITES_KEY, JSON.stringify(next.filter((s) => !builtinIds.has(s.id))));
    } catch { /* 存储满时静默 */ }
  };

  // 模板管理：导入（id 冲突已在 Modal 侧重生成）
  const handleImportSuite = (suite: TemplateSuite) => {
    setSuites((prev) => {
      const next = [...prev, suite];
      persistCustomSuites(next);
      return next;
    });
    showToast(`已导入套系: ${suite.title}（${suite.copies.length} 联别）`);
  };

  // 模板管理：删除（内置套系也可删，confirm 在 Modal 侧）
  const handleDeleteSuite = (suiteId: string) => {
    setSuites((prev) => {
      const next = prev.filter((s) => s.id !== suiteId);
      persistCustomSuites(next);
      if (activeSuiteId === suiteId && next.length > 0) {
        setActiveSuiteId(next[0].id);
        setCopies(next[0].copies);
        setActiveCopyId(next[0].copies[0]?.id || '');
      }
      return next;
    });
    showToast('套系已删除');
  };
  const [activeSuiteId, setActiveSuiteId] = useState<string>('suite-1');
  const activeSuite = suites.find((s) => s.id === activeSuiteId) || suites[0];

  const [copies, setCopies] = useState<ReceiptCopy[]>(activeSuite.copies);
  const [activeCopyId, setActiveCopyId] = useState<string>(activeSuite.copies[0].id);
  const [activeContainerId, setActiveContainerId] = useState<string>(
    activeSuite.copies[0].containers?.[0]?.id || 'c-head-1'
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    activeSuite.copies[0].nodes[0]?.id || 'n-101'
  );

  const [presets, setPresets] = useState<AestheticPreset[]>(INITIAL_PRESETS);
  const [activePresetId, setActivePresetId] = useState<string>('p1');
  const [settings, setSettings] = useState<MechanicalSettings>(INITIAL_MECHANICAL_SETTINGS);

  // Active Copy & Node
  const activeCopy = copies.find((c) => c.id === activeCopyId) || copies[0];
  const selectedNode = activeCopy.nodes.find((n) => n.id === selectedNodeId) || activeCopy.nodes[0];

  // Dock 导航布局状态：'left' (左侧竖向) | 'bottom' (底部横向)
  const [dockPosition, setDockPosition] = useState<'left' | 'bottom'>('left');
  const [dockTab, setDockTab] = useState<DockTab>('copies');

  // Responsive sidebar drawer states for narrow screen optimization
  const [isLeftNavOpen, setIsLeftNavOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 1024 : true);
  const [isRightInspectorOpen, setIsRightInspectorOpen] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 1280 : true);
  const [isMobileScreen, setIsMobileScreen] = useState(() => typeof window !== 'undefined' ? window.innerWidth < 1024 : false);

  // ==================== 二期接线：设计样式 → 宿主真实出票 ====================
  // 把当前机械参数映射为宿主 BridgePrintStyle，经 savePrintStyle 双轨持久化
  // （本地缓存 + 打印桥 styles/<ticketType>.json），真实出票即时生效。
  const [applyTicket, setApplyTicket] = useState<BridgeTicketType>('customer');
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyStatus, setApplyStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const FONT_TYPE_TO_BRIDGE: Record<FontType, BridgePrintStyle['fontFamily']> = {
    hei: 'regular',
    mono: 'light',
    serif: 'simsun',
  };

  const buildBridgeStyleFromSettings = (s: MechanicalSettings): BridgePrintStyle => ({
    fontFamily: FONT_TYPE_TO_BRIDGE[s.fontType] || 'regular',
    fontSizePt: s.fontSizePt,
    marginLeftMm: s.marginMm,
    marginRightMm: s.marginMm,
    marginTopMm: s.marginMm,
    marginBottomMm: s.marginMm,
    paperWidthMm: Number(s.rollWidth) as 58 | 80,
    lineSpacing: s.lineSpacingPx <= 3 ? 'compact' : s.lineSpacingPx <= 5 ? 'normal' : 'relaxed',
    feedLines: Math.min(6, Math.max(1, s.cutFeedRows ?? 4)),
    showPrice: true,
    showQrCode: true,
    showFoodSafetySeal: true,
    showWifi: true,
    qrScale: 'md',
  });

  const handleApplyToBridge = async () => {
    setApplyBusy(true);
    setApplyStatus(null);
    try {
      const style = buildBridgeStyleFromSettings(settings);
      const r = await savePrintStyle(style, applyTicket);
      setApplyStatus({
        ok: true,
        text: `已应用至「${BRICKET_TYPE_LABELS[applyTicket]}」· ${r.error || '打印桥已同步'}`,
      });
    } catch (e) {
      setApplyStatus({ ok: false, text: `应用失败: ${(e as Error)?.message || '未知错误'}` });
    } finally {
      setApplyBusy(false);
    }
  };

  /** 样式验证票行组：覆盖分栏 / 分割线 / 反白 / 描边胶囊 / 二维码全部行型 */
  const buildStyleTestLines = (s: MechanicalSettings): BridgeLayoutLine[] => {
    const W = Number(s.rollWidth) === 58 ? 32 : 44;
    const lines: BridgeLayoutLine[] = [];
    const push = (l: BridgeLayoutLine) => lines.push(l);
    push({ t: 'Urban Radar 流动餐车', a: 'center', b: true, size: 1.5 });
    push({ t: '【 票面样式验证票 】', a: 'center', b: true, invert: true });
    push({ rule: 'double' });
    push({ l: '设计字号:', r: `${s.fontSizePt}pt` });
    push({ l: '字族:', r: String(s.fontType) });
    push({ l: '边距:', r: `${s.marginMm}mm × 4边` });
    push({ l: '行距:', r: `${s.lineSpacingPx}px` });
    push({ l: '纸宽:', r: `${s.rollWidth}mm` });
    push({ rule: 'solid' });
    push({ t: '分栏对齐验证', a: 'center', b: true });
    push({ l: '左侧品名示意', r: 'x2  ¥18.0' });
    push({ l: '更长品名示意 · 黑金私享', r: 'x1  ¥268.0' });
    push({ rule: 'solid' });
    push({ t: '反白强调验证', a: 'center', b: true, invert: true });
    push({ box: true, boxFit: true, boxPadX: 6, boxPadY: 2, radius: 6, t: '描边胶囊验证', a: 'center' });
    if (orderHasQrSample) push({ qr: textToQrMatrix('URBAN-RADAR-STYLE-TEST'), a: 'center', qrScale: 4 });
    push({ t: '· · · 二维码验证（上方）· · ·', a: 'center' });
    push({ rule: 'double' });
    push({ t: `打印时间: ${new Date().toLocaleString('zh-CN', { hour12: false })}`, a: 'center' });
    push({ t: '· · · 样式验证票 · 不作为交易凭证 · · ·', a: 'center' });
    return lines;
  };

  const orderHasQrSample = true;

  /** 测试当前模板真实出票：先同步样式到桥端，再走真实打印通道出一张样式验证票 */
  const [testBusy, setTestBusy] = useState(false);
  const [testStatus, setTestStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const handleTestRealPrint = async () => {
    setTestBusy(true);
    setTestStatus(null);
    try {
      // 1. 先把当前设计参数同步到桥端样式（保证本次打印即用最新样式）
      const style = buildBridgeStyleFromSettings(settings);
      await savePrintStyle(style, applyTicket);
      // 2. 结构树直出（所见即所得闭环）：优先编译当前联别的结构树出票；
      //    结构为空或编译异常时回退固定验证票
      let lines: BridgeLayoutLine[];
      try {
        lines = compileReceiptCopyToLayoutLines(activeCopy, activeSuite, settings);
        if (lines.length <= 6) throw new Error('结构树内容过少');
      } catch {
        lines = buildStyleTestLines(settings);
      }
      // 3. 走真实打印通道出票（经打印桥 GDI → Windows 打印队列）
      const r = await printLayoutViaBridge(lines, `设计器出票 · ${activeCopy.title}`, applyTicket);
      // 出纸动画 + 走纸声（声画同源同长；打印请求已在途，动画为乐观出纸感）
      const paperEl = document.getElementById('receipt-paper');
      if (paperEl) {
        printerAudio.playPrintingSound(feedDurationSec(lines.length, settings.lineSpacingPx));
        animPaperFeed(paperEl, { durationSec: feedDurationSec(lines.length, settings.lineSpacingPx) });
      }
      if (r.ok) {
        setTestStatus({ ok: true, text: `验证票已出 · 耗时 ${r.ms ?? '—'}ms · 请查收纸质样张核对样式` });
      } else {
        setTestStatus({ ok: false, text: `打印桥返回失败: ${r.error || '未知原因'}` });
      }
    } catch (e) {
      setTestStatus({ ok: false, text: `测试出票失败: ${(e as Error)?.message || '未知错误'}` });
    } finally {
      setTestBusy(false);
    }
  };

  useEffect(() => {
    const handleResize = () => {
      const isMobile = window.innerWidth < 1024;
      setIsMobileScreen(isMobile);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // ==================== 转图片打印通道（2026-09-30 追加，纯新增旁路） ====================
  // 点阵铁律：80mm 机画布 576px / 无抗锯齿（整帧二值化）/ 恒粗体黑体 ≥24px /
  // 纯黑 #000000 + 纯白 #FFFFFF / PNG 无损 / 桥端 1:1 直出（100% 缩放、关自适应）。
  const [imageBusy, setImageBusy] = useState(false);
  const [imageStatus, setImageStatus] = useState<{ ok: boolean; text: string } | null>(null);

  /** 编译当前联别 → 点阵化 PNG → 打印桥 image 通道 1:1 出票（失败静默降级，不影响文字通道） */
  const handleImagePrint = async () => {
    setImageBusy(true);
    setImageStatus(null);
    try {
      let lines: BridgeLayoutLine[];
      try {
        lines = compileReceiptCopyToLayoutLines(activeCopy, activeSuite, settings);
        if (lines.length <= 0) throw new Error('结构树内容为空');
      } catch {
        lines = buildStyleTestLines(settings);
      }
      // 出票通道由界面切换器决定（自动/RAW/GDI/文字排版），失败仍静默降级保出单；
      // 「下载 PNG」始终导出 576px 点阵原图，不受通道影响
      const r = await printTicketAutoViaBridge(lines, {
        title: `设计器出票 · ${activeCopy.title}`,
        ticketType: applyTicket,
        paperWidthMm: Number(settings.rollWidth) === 58 ? 58 : 80,
        feedLines: Math.max(4, settings.cutFeedRows ?? 4),
      });
      if (r.ok) {
        setImageStatus({
          ok: true,
          text: `已出票 · 通道「${r.channel}」· 耗时 ${r.ms ?? '—'}ms${r.fallbackReason ? ` · 降级原因: ${r.fallbackReason}` : ''}`,
        });
      } else {
        setImageStatus({ ok: false, text: `出票失败: ${r.error || '未知原因'}（可切换到「文字排版」通道重试）` });
      }
    } catch (e) {
      setImageStatus({ ok: false, text: `转图片打印失败: ${(e as Error)?.message || '未知错误'}` });
    } finally {
      setImageBusy(false);
    }
  };

  /** 当前联别点阵化 PNG 无损下载（本地导出，不经打印桥） */
  const handleDownloadPng = () => {
    try {
      let lines: BridgeLayoutLine[];
      try {
        lines = compileReceiptCopyToLayoutLines(activeCopy, activeSuite, settings);
        if (lines.length <= 0) throw new Error('结构树内容为空');
      } catch {
        lines = buildStyleTestLines(settings);
      }
      downloadReceiptPng(
        lines,
        `receipt_${activeCopy.id}_${Date.now()}`,
        { paperWidthMm: Number(settings.rollWidth) === 58 ? 58 : 80 }
      );
      setImageStatus({ ok: true, text: 'PNG 已导出（无损 · 纯黑白 · 无抗锯齿）' });
    } catch (e) {
      setImageStatus({ ok: false, text: `PNG 导出失败: ${(e as Error)?.message || '未知错误'}` });
    }
  };

  // Modals state
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [isHexOpen, setIsHexOpen] = useState(false);
  const [isSavePresetOpen, setIsSavePresetOpen] = useState(false);
  const [isShowcaseOpen, setIsShowcaseOpen] = useState(false);
  const [isDocsOpen, setIsDocsOpen] = useState(false);

  // Toast notification state
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Undo / Redo history state
  const [history, setHistory] = useState<ReceiptCopy[][]>([]);
  const [redoStack, setRedoStack] = useState<ReceiptCopy[][]>([]);

  const recordHistory = (currentCopies: ReceiptCopy[]) => {
    setHistory((prev) => [...prev.slice(-24), JSON.parse(JSON.stringify(currentCopies))]);
    setRedoStack([]);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    printerAudio.playBeep();
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, JSON.parse(JSON.stringify(copies))]);
    setCopies(previous);
    showToast('已撤销排版修改 (Undo)');
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    printerAudio.playBeep();
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setHistory((prev) => [...prev, JSON.parse(JSON.stringify(copies))]);
    setCopies(next);
    showToast('已重做排版修改 (Redo)');
  };

  // Keyboard navigation & shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input or textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      // Undo / Redo shortcuts
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Duplicate shortcut: Ctrl+D / Cmd+D
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (selectedNodeId) {
          handleDuplicateNode(selectedNodeId);
        }
        return;
      }

      // Reorder with Alt+ArrowUp / Alt+ArrowDown
      if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        if (selectedNodeId) handleMoveNode(selectedNodeId, 'up');
        return;
      }
      if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault();
        if (selectedNodeId) handleMoveNode(selectedNodeId, 'down');
        return;
      }

      // ArrowUp / ArrowDown navigation across nodes
      if (e.key === 'ArrowUp' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const currIdx = activeCopy.nodes.findIndex((n) => n.id === selectedNodeId);
        if (currIdx > 0) {
          printerAudio.playBeep();
          setSelectedNodeId(activeCopy.nodes[currIdx - 1].id);
        }
        return;
      }
      if (e.key === 'ArrowDown' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const currIdx = activeCopy.nodes.findIndex((n) => n.id === selectedNodeId);
        if (currIdx >= 0 && currIdx < activeCopy.nodes.length - 1) {
          printerAudio.playBeep();
          setSelectedNodeId(activeCopy.nodes[currIdx + 1].id);
        }
        return;
      }

      // Delete / Backspace to remove node
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (selectedNodeId && activeCopy.nodes.length > 1) {
          handleRemoveNode(selectedNodeId);
        }
        return;
      }

      // Modal shortcuts
      if (e.key === '?' || (e.key === 'd' && !e.ctrlKey && !e.metaKey)) {
        e.preventDefault();
        setIsDocsOpen((prev) => !prev);
      } else if (e.key === 'p' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setIsPrintOpen((prev) => !prev);
      } else if (e.key === 'x' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setIsHexOpen((prev) => !prev);
      } else if (e.key === 's' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setIsShowcaseOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedNodeId, activeCopy, history, redoStack, copies]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  // Select suite handler (穿透模板主入口总控)
  const handleSelectSuite = (suiteId: string) => {
    const targetSuite = suites.find((s) => s.id === suiteId);
    if (!targetSuite) return;
    setActiveSuiteId(suiteId);
    setCopies(targetSuite.copies);
    const firstCopy = targetSuite.copies[0];
    if (firstCopy) {
      setActiveCopyId(firstCopy.id);
      setSelectedNodeId(firstCopy.nodes[0]?.id || '');
      if (firstCopy.containers && firstCopy.containers[0]) {
        setActiveContainerId(firstCopy.containers[0].id);
      }
    }
    // Auto sync preset tokens
    const matchedPreset = presets.find((p) => p.screenId === targetSuite.screenId);
    if (matchedPreset) {
      setActivePresetId(matchedPreset.id);
    }
    setSettings((prev) => ({
      ...prev,
      fontType: targetSuite.fontType,
      lineSpacingPx: targetSuite.lineSpacing,
      fontSizePt: targetSuite.fontSizePt,
      tableScale: targetSuite.tableScale,
    }));
    // 二期接线联动：套系/联别切换时，出票票别自动跟随（用户仍可在工具条手动覆盖）
    setApplyTicket(suiteTicketTypeOf(targetSuite.title, firstCopy?.title) as typeof applyTicket);
    // 套系切换状态隔离：撤销/重做栈跨套系残留会导致回退到旧套系状态（三联动排查 P1）
    setHistory([]);
    setRedoStack([]);
    showToast(`已穿透切换至套系: ${targetSuite.title} (${targetSuite.copies.length} 联别已加载)`);
  };

  // Select copy handler (经营联别切换)
  const handleSelectCopy = (copyId: string) => {
    setActiveCopyId(copyId);
    const targetCopy = copies.find((c) => c.id === copyId);
    if (targetCopy && targetCopy.nodes.length > 0) {
      setSelectedNodeId(targetCopy.nodes[0].id);
      if (targetCopy.containers && targetCopy.containers[0]) {
        setActiveContainerId(targetCopy.containers[0].id);
      }
      // 联别切换 → 出票票别自动跟随（三联动）
      setApplyTicket(copyTicketTypeOf(targetCopy.title) as typeof applyTicket);
      showToast(`已切换至联别: ${targetCopy.title}`);
    }
  };

  // Select container handler (一级结构网格选中)
  const handleSelectContainer = (containerId: string) => {
    setActiveContainerId(containerId);
    const targetContainer = activeCopy.containers?.find((c) => c.id === containerId);
    if (targetContainer && targetContainer.nodeIds.length > 0) {
      setSelectedNodeId(targetContainer.nodeIds[0]);
    }
  };

  // Select node handler (双向同步更新节点和容器)
  const handleSelectNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    const matchedContainer = activeCopy.containers?.find(
      (c) =>
        c.nodeIds.includes(nodeId) ||
        c.id === activeCopy.nodes.find((n) => n.id === nodeId)?.containerId
    );
    if (matchedContainer) {
      setActiveContainerId(matchedContainer.id);
    }
  };

  // Update selected node properties
  const handleUpdateNode = (updated: Partial<ReceiptNode>) => {
    recordHistory(copies);
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        return {
          ...copy,
          nodes: copy.nodes.map((node) => {
            if (node.id === selectedNodeId) {
              return { ...node, ...updated };
            }
            return node;
          }),
        };
      })
    );
  };

  // Toggle invert print for specific node (GS B)
  const handleToggleNodeInvert = (nodeId: string) => {
    recordHistory(copies);
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        return {
          ...copy,
          nodes: copy.nodes.map((node) => {
            if (node.id === nodeId) {
              const nextInvert = !node.invertPrint;
              return {
                ...node,
                invertPrint: nextInvert,
                wrapStyle: nextInvert ? 'black_invert_banner' : 'standard_border',
              };
            }
            return node;
          }),
        };
      })
    );
  };

  // Toggle double strike for specific node (ESC E)
  const handleToggleNodeStrike = (nodeId: string) => {
    recordHistory(copies);
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        return {
          ...copy,
          nodes: copy.nodes.map((node) => {
            if (node.id === nodeId) {
              return { ...node, doubleStrike: !node.doubleStrike };
            }
            return node;
          }),
        };
      })
    );
  };

  // Update node text content directly
  const handleUpdateNodeText = (nodeId: string, text: string) => {
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        return {
          ...copy,
          nodes: copy.nodes.map((node) => {
            if (node.id === nodeId) {
              return { ...node, text };
            }
            return node;
          }),
        };
      })
    );
  };

  // Insert new node from Palette into active copy
  const handleInsertNode = (newNode: ReceiptNode, targetContainerId: string) => {
    recordHistory(copies);
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        const updatedContainers = (copy.containers || []).map((cont) => {
          if (
            cont.id === targetContainerId ||
            cont.type.toLowerCase().includes(targetContainerId.toLowerCase().replace('c-', ''))
          ) {
            return {
              ...cont,
              nodeIds: [...(cont.nodeIds || []), newNode.id],
            };
          }
          return cont;
        });
        return {
          ...copy,
          containers: updatedContainers,
          nodes: [...copy.nodes, newNode],
        };
      })
    );
    setSelectedNodeId(newNode.id);
    setActiveContainerId(targetContainerId);
    showToast(`已向小票成功注入构件: [${newNode.name}]`);
  };

  // Move node up or down in current copy
  const handleMoveNode = (nodeId: string, direction: 'up' | 'down') => {
    printerAudio.playBeep();
    recordHistory(copies);
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        const idx = copy.nodes.findIndex((n) => n.id === nodeId);
        if (idx === -1) return copy;
        if (direction === 'up' && idx === 0) return copy;
        if (direction === 'down' && idx === copy.nodes.length - 1) return copy;

        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        const newNodes = [...copy.nodes];
        const temp = newNodes[idx];
        newNodes[idx] = newNodes[targetIdx];
        newNodes[targetIdx] = temp;

        const updatedContainers = (copy.containers || []).map((cont) => {
          const cIdx = cont.nodeIds?.indexOf(nodeId) ?? -1;
          if (cIdx !== -1) {
            const targetCIdx = direction === 'up' ? cIdx - 1 : cIdx + 1;
            if (targetCIdx >= 0 && targetCIdx < cont.nodeIds.length) {
              const newNodeIds = [...cont.nodeIds];
              const t = newNodeIds[cIdx];
              newNodeIds[cIdx] = newNodeIds[targetCIdx];
              newNodeIds[targetCIdx] = t;
              return { ...cont, nodeIds: newNodeIds };
            }
          }
          return cont;
        });

        return { ...copy, nodes: newNodes, containers: updatedContainers };
      })
    );
    showToast(direction === 'up' ? '构件已上移一层' : '构件已下移一层');
  };

  // Duplicate selected node with full properties
  const handleDuplicateNode = (nodeId: string) => {
    printerAudio.playBeep();
    recordHistory(copies);
    const targetNode = activeCopy.nodes.find((n) => n.id === nodeId);
    if (!targetNode) return;

    const newNode: ReceiptNode = {
      ...JSON.parse(JSON.stringify(targetNode)),
      id: `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: `${targetNode.name} (副本)`,
    };

    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        const idx = copy.nodes.findIndex((n) => n.id === nodeId);
        const newNodes = [...copy.nodes];
        newNodes.splice(idx + 1, 0, newNode);

        const updatedContainers = (copy.containers || []).map((cont) => {
          if (cont.nodeIds?.includes(nodeId)) {
            const cIdx = cont.nodeIds.indexOf(nodeId);
            const newNodeIds = [...cont.nodeIds];
            newNodeIds.splice(cIdx + 1, 0, newNode.id);
            return { ...cont, nodeIds: newNodeIds };
          }
          return cont;
        });

        return { ...copy, nodes: newNodes, containers: updatedContainers };
      })
    );

    setSelectedNodeId(newNode.id);
    showToast(`已克隆构件: [${newNode.name}]`);
  };

  // Reverse import parsed ESC/POS nodes
  const handleImportNodes = (newNodes: ReceiptNode[]) => {
    if (!newNodes || newNodes.length === 0) return;
    printerAudio.playBeep();
    recordHistory(copies);
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        const targetContainer = copy.containers?.[2] || copy.containers?.[0];
        const newNodeIds = newNodes.map((n) => n.id);
        const updatedContainers = (copy.containers || []).map((c) => {
          if (targetContainer && c.id === targetContainer.id) {
            return { ...c, nodeIds: [...(c.nodeIds || []), ...newNodeIds] };
          }
          return c;
        });
        return {
          ...copy,
          nodes: [...copy.nodes, ...newNodes],
          containers: updatedContainers,
        };
      })
    );
    if (newNodes[0]) {
      setSelectedNodeId(newNodes[0].id);
    }
    showToast(`成功逆向导入 ${newNodes.length} 个 ESC/POS 图元节点！`);
  };

  // Remove node / cancel injection from active copy
  const handleRemoveNode = (nodeId: string) => {
    printerAudio.playBeep();
    recordHistory(copies);
    const nodeToRemove = activeCopy.nodes.find((n) => n.id === nodeId);
    const nodeName = nodeToRemove?.name || '构件';

    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        const updatedNodes = copy.nodes.filter((n) => n.id !== nodeId);
        const updatedContainers = (copy.containers || []).map((cont) => ({
          ...cont,
          nodeIds: (cont.nodeIds || []).filter((id) => id !== nodeId),
        }));
        return {
          ...copy,
          nodes: updatedNodes,
          containers: updatedContainers,
        };
      })
    );

    if (selectedNodeId === nodeId) {
      const remainingNodes = activeCopy.nodes.filter((n) => n.id !== nodeId);
      if (remainingNodes.length > 0) {
        setSelectedNodeId(remainingNodes[0].id);
      }
    }
    showToast(`已从当前联别移出构件: [${nodeName}]`);
  };

  // Select preset handler
  const handleSelectPreset = (presetId: string) => {
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(presetId);
    setSettings((prev) => ({
      ...prev,
      fontType: preset.fontType,
      lineSpacingPx: preset.lineSpacing,
      fontSizePt: preset.fontSizePt,
      tableScale: preset.tableScale,
    }));

    if (selectedNode) {
      handleUpdateNode({
        wrapStyle: preset.primaryWrap,
        align: preset.align,
        invertPrint: preset.invertTable,
      });
    }
    showToast(`已应用美学预设: ${preset.name}`);
  };

  // Save new preset
  const handleSavePreset = (newPreset: AestheticPreset) => {
    setPresets((prev) => [newPreset, ...prev]);
    setActivePresetId(newPreset.id);
    showToast(`美学预设 "${newPreset.name}" 保存成功`);
  };

  // Reset presets
  const handleResetPreset = () => {
    printerAudio.playBeep();
    setPresets(INITIAL_PRESETS);
    setActivePresetId('p1');
    setSettings(INITIAL_MECHANICAL_SETTINGS);
    showToast('已重置所有美学预设与阻尼参数至工厂基准');
  };

  // Update selected container properties
  const handleUpdateContainer = (updated: Partial<ReceiptContainer>) => {
    setCopies((prev) =>
      prev.map((copy) => {
        if (copy.id !== activeCopyId) return copy;
        return {
          ...copy,
          containers: copy.containers?.map((c) =>
            c.id === activeContainerId ? { ...c, ...updated } : c
          ),
        };
      })
    );
  };

  const activeContainer = activeCopy.containers?.find((c) => c.id === activeContainerId);

  return (
    <div className="bg-white text-[#37352F] font-sans text-xs antialiased selection:bg-[#E2E2DF] selection:text-[#111827] h-full min-h-0 flex flex-col justify-between overflow-hidden">
      {/* 顶部 Minimalist Studio Header 导航条 */}
      <Header
        rollWidth={settings.rollWidth}
        setRollWidth={(w: RollWidth) => setSettings((prev) => ({ ...prev, rollWidth: w }))}
        fontType={settings.fontType}
        setFontType={(f: FontType) => setSettings((prev) => ({ ...prev, fontType: f }))}
        renderMode={settings.renderMode}
        setRenderMode={(m: RenderMode) => setSettings((prev) => ({ ...prev, renderMode: m }))}
        dockPosition={dockPosition}
        setDockPosition={(pos) => setDockPosition(pos)}
        activeSuite={activeSuite}
        canUndo={history.length > 0}
        canRedo={redoStack.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenTour={() => setIsTourOpen(true)}
        onOpenPrint={() => setIsPrintOpen(true)}
        onOpenHex={() => setIsHexOpen(true)}
        onOpenShowcase={() => setIsShowcaseOpen(true)}
        onOpenDocs={() => setIsDocsOpen(true)}
        isLeftNavOpen={isLeftNavOpen}
        onToggleLeftNav={() => setIsLeftNavOpen((p) => !p)}
        isRightInspectorOpen={isRightInspectorOpen}
        onToggleRightInspector={() => setIsRightInspectorOpen((p) => !p)}
      />

      {/* 出单通道手动切换器（2026-10-01）：全局生效 —— 设计器出票 + 客户点单自动出单 */}
      <div className="px-4 py-1.5 bg-[#eef2f4] border-b border-[#dbe3e8] flex items-center gap-2 text-[11px] flex-wrap">
        <PrintChannelSwitcher />
      </div>

      {/* 二期接线工具条：把当前设计参数应用到宿主真实出票（savePrintStyle 双轨持久化） */}
      <div className="px-4 py-1.5 bg-[#f5f4ee] border-b border-[#e5e2d9] flex items-center gap-2 text-[11px] flex-wrap">
        <span className="material-symbols-outlined text-[14px] text-[#3f4a5b]">sync_alt</span>
        <span className="font-semibold text-[#5a5854]">应用到真实出票:</span>
        <select
          value={applyTicket}
          onChange={(e) => setApplyTicket(e.target.value as BridgeTicketType)}
          className="h-6 px-1.5 bg-white border border-[#d5d0c3] rounded-[3px] text-[11px] text-[#111827] outline-none cursor-pointer"
          title="选择要覆盖样式的票别"
        >
          {Object.entries(BRICKET_TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleApplyToBridge}
          disabled={applyBusy}
          className="h-6 px-2.5 rounded-[3px] bg-[#3f4a5b] text-white text-[11px] font-semibold cursor-pointer hover:bg-[#004e75] disabled:opacity-60 inline-flex items-center gap-1 shadow-2xs"
        >
          <span className={`material-symbols-outlined text-[13px] ${applyBusy ? 'animate-spin' : ''}`}>
            {applyBusy ? 'sync' : 'bolt'}
          </span>
          {applyBusy ? '应用中…' : '应用样式到打印桥'}
        </button>
        <button
          type="button"
          onClick={handleTestRealPrint}
          disabled={testBusy}
          title="先同步当前样式，再经打印桥真实打印一张样式验证票（覆盖分栏/分割线/反白/胶囊/二维码全部行型）"
          className="h-6 px-2.5 rounded-[3px] bg-[#d9730d] text-white text-[11px] font-semibold cursor-pointer hover:bg-[#b06000] disabled:opacity-60 inline-flex items-center gap-1 shadow-2xs"
        >
          <span className={`material-symbols-outlined text-[13px] ${testBusy ? 'animate-spin' : ''}`}>
            {testBusy ? 'sync' : 'print'}
          </span>
          {testBusy ? '出票中…' : '测试真实出票'}
        </button>
        <button
          type="button"
          onClick={handleImagePrint}
          disabled={imageBusy}
          title="按上方「出单通道」切换器的设定出票：自动 / RAW 点阵直发（1px=1dot，绕开驱动） / GDI 图片 / 文字排版；失败自动降级保出单"
          className="h-6 px-2.5 rounded-[3px] bg-[#0f766e] text-white text-[11px] font-semibold cursor-pointer hover:bg-[#0c5d57] disabled:opacity-60 inline-flex items-center gap-1 shadow-2xs"
        >
          <span className={`material-symbols-outlined text-[13px] ${imageBusy ? 'animate-spin' : ''}`}>
            {imageBusy ? 'sync' : 'image'}
          </span>
          {imageBusy ? '出票中…' : '按通道出票'}
        </button>
        <button
          type="button"
          onClick={handleDownloadPng}
          title="把当前联别点阵化为 PNG 文件下载（无损、纯黑白、无抗锯齿，不经打印桥）"
          className="h-6 px-2.5 rounded-[3px] bg-white border border-[#d5d0c3] text-[#5a5854] text-[11px] font-semibold cursor-pointer hover:bg-[#efece2] inline-flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[13px]">download</span>
          下载 PNG
        </button>
        {imageStatus && (
          <span className={`font-semibold ${imageStatus.ok ? 'text-[#2b593f]' : 'text-[#ba1a1a]'}`}>
            {imageStatus.text}
          </span>
        )}
        {testStatus && (
          <span className={`font-semibold ${testStatus.ok ? 'text-[#2b593f]' : 'text-[#ba1a1a]'}`}>
            {testStatus.text}
          </span>
        )}
        {applyStatus && (
          <span className={`font-semibold ${applyStatus.ok ? 'text-[#2b593f]' : 'text-[#ba1a1a]'}`}>
            {applyStatus.text}
          </span>
        )}
        <span className="text-[10px] text-[#747878] ml-auto">
          映射范围: 纸宽 / 字族 / 字号 / 四边边距 / 行距 / 走纸行数（桥端 styles JSON 持久化）
        </span>
      </div>

      {/* Workspace Core: Flexible architecture (Left Hierarchy + Center Viewport + Right Inspector) */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Desktop Left Column (Tree Hierarchy & Visual Component Palette) - Shown when !isMobileScreen */}
        {!isMobileScreen && dockPosition === 'left' && isLeftNavOpen && (
          <LeftStudioNav
            containers={activeCopy.containers || []}
            nodes={activeCopy.nodes}
            copies={copies}
            activeCopy={activeCopy}
            activeCopyId={activeCopyId}
            onSelectCopy={handleSelectCopy}
            activeContainerId={activeContainerId}
            onSelectContainer={handleSelectContainer}
            activeNodeId={selectedNodeId}
            onSelectNode={handleSelectNode}
            onToggleInvert={handleToggleNodeInvert}
            onInsertNode={handleInsertNode}
            onRemoveNode={handleRemoveNode}
            onMoveNodeUp={(id) => handleMoveNode(id, 'up')}
            onMoveNodeDown={(id) => handleMoveNode(id, 'down')}
            onDuplicateNode={handleDuplicateNode}
            onShowToast={showToast}
            onClose={() => setIsLeftNavOpen(false)}
          />
        )}

        {/* Central Stage (Minimalist Architectural Viewport) */}
        <main
          className="flex-1 flex flex-col grid-draft-bg overflow-hidden relative w-full"
          data-purpose="thermal-viewport"
        >
          <ReceiptViewport
            copies={copies}
            activeCopy={activeCopy}
            activeContainerId={activeContainerId}
            onSelectContainer={handleSelectContainer}
            selectedNodeId={selectedNodeId}
            onSelectNode={handleSelectNode}
            onSelectCopy={handleSelectCopy}
            settings={settings}
            setSettings={setSettings}
            onMoveNode={handleMoveNode}
            onDuplicateNode={handleDuplicateNode}
            onToggleNodeInvert={handleToggleNodeInvert}
            onToggleNodeStrike={handleToggleNodeStrike}
            onDeleteNode={handleRemoveNode}
          />
        </main>

        {/* Desktop Right Column (Streamlined Visual Typography & Spacing Inspector) - Shown when !isMobileScreen */}
        {!isMobileScreen && isRightInspectorOpen && (
          <RightStudioInspector
            node={selectedNode}
            onUpdateNode={handleUpdateNode}
            container={activeContainer}
            onUpdateContainer={handleUpdateContainer}
            onDeleteNode={handleRemoveNode}
            onMoveNode={handleMoveNode}
            onDuplicateNode={handleDuplicateNode}
            settings={settings}
            setSettings={setSettings}
            presets={presets}
            onSelectPreset={handleSelectPreset}
            onResetDefaults={handleResetPreset}
            onShowToast={showToast}
            onClose={() => setIsRightInspectorOpen(false)}
          />
        )}

        {/* Mobile/Narrow Screen Overlay Drawer: Left Navigator */}
        {isMobileScreen && dockPosition === 'left' && isLeftNavOpen && (
          <div className="fixed inset-0 z-40 flex">
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-xs transition-opacity"
              onClick={() => setIsLeftNavOpen(false)}
            ></div>
            <div className="relative z-50 w-80 max-w-[85vw] h-full shadow-2xl bg-white flex flex-col">
              <LeftStudioNav
                containers={activeCopy.containers || []}
                nodes={activeCopy.nodes}
                copies={copies}
                activeCopy={activeCopy}
                activeCopyId={activeCopyId}
                onSelectCopy={(id) => {
                  handleSelectCopy(id);
                }}
                activeContainerId={activeContainerId}
                onSelectContainer={handleSelectContainer}
                activeNodeId={selectedNodeId}
                onSelectNode={(id) => {
                  handleSelectNode(id);
                }}
                onToggleInvert={handleToggleNodeInvert}
                onInsertNode={handleInsertNode}
                onRemoveNode={handleRemoveNode}
                onMoveNodeUp={(id) => handleMoveNode(id, 'up')}
                onMoveNodeDown={(id) => handleMoveNode(id, 'down')}
                onDuplicateNode={handleDuplicateNode}
                onShowToast={showToast}
                onClose={() => setIsLeftNavOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Mobile/Narrow Screen Overlay Drawer: Right Inspector */}
        {isMobileScreen && isRightInspectorOpen && (
          <div className="fixed inset-0 z-40 flex justify-end">
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-xs transition-opacity"
              onClick={() => setIsRightInspectorOpen(false)}
            ></div>
            <div className="relative z-50 w-80 max-w-[85vw] h-full shadow-2xl bg-white flex flex-col">
              <RightStudioInspector
                node={selectedNode}
                onUpdateNode={handleUpdateNode}
                container={activeContainer}
                onUpdateContainer={handleUpdateContainer}
                onDeleteNode={handleRemoveNode}
                onMoveNode={handleMoveNode}
                onDuplicateNode={handleDuplicateNode}
                settings={settings}
                setSettings={setSettings}
                presets={presets}
                onSelectPreset={handleSelectPreset}
                onResetDefaults={handleResetPreset}
                onShowToast={showToast}
                onClose={() => setIsRightInspectorOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Mobile Screen Floating Pill Switcher Bar */}
        {isMobileScreen && (
          <div className="fixed bottom-3 inset-x-0 flex justify-center z-30 pointer-events-none">
            <div className="pointer-events-auto bg-[#18181B]/90 backdrop-blur-md text-white px-2 py-1 rounded-full shadow-2xl border border-white/10 flex items-center gap-1 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => {
                  printerAudio.playBeep();
                  setIsLeftNavOpen((p) => !p);
                  setIsRightInspectorOpen(false);
                }}
                className={`px-3 py-1 rounded-full transition flex items-center gap-1 cursor-pointer ${
                  isLeftNavOpen ? 'bg-white text-[#18181B] font-bold shadow-xs' : 'text-[#D3D1CB] hover:text-white'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">format_list_bulleted</span>
                <span>大纲构件</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  printerAudio.playBeep();
                  setIsLeftNavOpen(false);
                  setIsRightInspectorOpen(false);
                }}
                className={`px-3 py-1 rounded-full transition flex items-center gap-1 cursor-pointer ${
                  !isLeftNavOpen && !isRightInspectorOpen
                    ? 'bg-white text-[#18181B] font-bold shadow-xs'
                    : 'text-[#D3D1CB] hover:text-white'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">receipt_long</span>
                <span>画布主区</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  printerAudio.playBeep();
                  setIsRightInspectorOpen((p) => !p);
                  setIsLeftNavOpen(false);
                }}
                className={`px-3 py-1 rounded-full transition flex items-center gap-1 cursor-pointer ${
                  isRightInspectorOpen ? 'bg-white text-[#18181B] font-bold shadow-xs' : 'text-[#D3D1CB] hover:text-white'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">tune</span>
                <span>参数检视</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating/Dock Mode - Mounted when dockPosition === 'bottom' */}
      {dockPosition === 'bottom' && (
        <SolidDockFooter
          activeTab={dockTab}
          setActiveTab={setDockTab}
          copies={copies}
          activeCopyId={activeCopyId}
          onSelectCopy={handleSelectCopy}
          presets={presets}
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
          onSavePreset={() => setIsSavePresetOpen(true)}
          onResetPreset={handleResetPreset}
          activeCopy={activeCopy}
          selectedNodeId={selectedNodeId}
          onSelectNode={handleSelectNode}
          onToggleNodeInvert={handleToggleNodeInvert}
          onToggleNodeStrike={handleToggleNodeStrike}
          onUpdateNodeText={handleUpdateNodeText}
          fontType={settings.fontType}
          setFontType={(f: FontType) => setSettings((prev) => ({ ...prev, fontType: f }))}
          settings={settings}
          setSettings={setSettings}
          onShowToast={showToast}
        />
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-10 right-6 z-50 bg-white/95 text-[#18181B] px-4 py-2.5 rounded-xl shadow-xl border border-[#E5E2D9] tabular-nums text-xs flex items-center gap-2.5 backdrop-blur-md animate-bounce">
          <span className="w-2 h-2 rounded-full bg-[#4d7a45] shadow-[0_0_6px_rgba(16,185,129,0.4)]"></span>
          <span className="font-medium">{toastMessage}</span>
        </div>
      )}

      {/* 实物打样模态框 */}
      <PrintModal
        isOpen={isPrintOpen}
        onClose={() => setIsPrintOpen(false)}
        activeCopy={activeCopy}
        settings={settings}
      />

      {/* 巡检漫游模态框 */}
      <TourModal
        isOpen={isTourOpen}
        onClose={() => setIsTourOpen(false)}
      />

      {/* ESC/POS Hex / Opcode 指令流模态框 */}
      <EscposHexModal
        isOpen={isHexOpen}
        onClose={() => setIsHexOpen(false)}
        activeCopy={activeCopy}
        settings={settings}
        onShowToast={showToast}
        onImportNodes={handleImportNodes}
        onSelectNode={handleSelectNode}
      />

      {/* 另存美学预设模态框 */}
      <SavePresetModal
        isOpen={isSavePresetOpen}
        onClose={() => setIsSavePresetOpen(false)}
        onSave={handleSavePreset}
      />

      {/* 7套小票模板全景展台 (Stitch) */}
      <ShowcaseModal
        isOpen={isShowcaseOpen}
        onClose={() => setIsShowcaseOpen(false)}
        suites={suites}
        activeSuiteId={activeSuiteId}
        onSelectSuite={handleSelectSuite}
        presets={presets}
        onSelectPreset={handleSelectPreset}
        onImportSuite={handleImportSuite}
        onDeleteSuite={handleDeleteSuite}
      />

      {/* 全景组件架构手册与工程设计说明模态框 */}
      <ComponentDocsModal
        isOpen={isDocsOpen}
        onClose={() => setIsDocsOpen(false)}
      />
    </div>
  );
}
