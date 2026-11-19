import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  X, 
  RefreshCw, 
  Save, 
  SlidersHorizontal, 
  AlertCircle, 
  Printer, 
  Utensils, 
  ShoppingBag, 
  Bike, 
  Flame, 
  ClipboardCheck, 
  Receipt, 
  Cpu, 
  Wifi, 
  QrCode, 
  Scissors, 
  Check, 
  Sparkles, 
  Smartphone, 
  Layers,
  CheckCircle2,
  Sliders
} from 'lucide-react';
import {
  BridgePrintStyle,
  BridgeTicketType,
  BridgeLayoutLine,
  DEFAULT_PRINT_STYLES,
  getPrintStyle,
  savePrintStyle,
  previewLayoutViaBridge,
  printLayoutViaBridge,
  probeLocalBridge
} from '../../src/utils/localPrintBridge';
import { Order, ReceiptTemplateConfig } from '../../src/types';
import {
  buildOrderReceiptLayoutLines,
  buildKitchenTicketLayoutLines,
  buildKitchenStationLayoutLines,
  buildPassCheckLayoutLines,
  buildShiftSettleLayoutLines,
  buildSelfTestLayoutLines
} from '../../src/utils/escpos';

/**
 * 打印样式调校弹窗 — 7 套经营联别独立调校与分票别管理
 * 具备双轨渲染引擎（打印桥 GDI 203dpi 硬件仿真 + 虚拟热敏纸纯前端自愈仿真）
 */
interface PrintStyleTunerModalProps {
  open: boolean;
  onClose: () => void;
  showToast: (msg: string) => void;
  sampleOrder: Order;
  sampleTemplate: ReceiptTemplateConfig;
  sampleChannel: 'dine_in' | 'pickup' | 'delivery';
  autoPrintEnabled: boolean;
}

const FONT_OPTIONS: { key: BridgePrintStyle['fontFamily']; label: string; desc: string }[] = [
  { key: 'light', label: '雅黑 Light', desc: '细笔画·省墨不糊字' },
  { key: 'regular', label: '微软雅黑', desc: '工控标准·现代黑体' },
  { key: 'simsun', label: '传统宋体', desc: '复古针打·清晰工整' }
];

const TICKET_TABS: { 
  key: BridgeTicketType; 
  label: string; 
  icon: React.ElementType; 
  hint: string;
  theme: {
    border: string;
    text: string;
    ring: string;
    bgBadge: string;
  };
}[] = [
  { 
    key: 'dine_in', 
    label: '堂食桌台联', 
    icon: Utensils, 
    hint: '大字桌号 · 就餐分区 · 车边WiFi',
    theme: {
      border: 'border-amber-600',
      text: 'text-amber-700',
      ring: 'ring-amber-500/15',
      bgBadge: 'bg-amber-50 text-amber-700 border-amber-200'
    }
  },
  { 
    key: 'pickup', 
    label: '顾客自提联', 
    icon: ShoppingBag, 
    hint: '★取餐码 · 保温自提柜 · 扫码核销',
    theme: {
      border: 'border-emerald-600',
      text: 'text-emerald-700',
      ring: 'ring-emerald-500/15',
      bgBadge: 'bg-emerald-50 text-emerald-700 border-emerald-200'
    }
  },
  { 
    key: 'delivery', 
    label: '专送外卖联', 
    icon: Bike, 
    hint: '加急地址特大 · 食安封签 · 骑手备注',
    theme: {
      border: 'border-blue-600',
      text: 'text-blue-700',
      ring: 'ring-blue-500/15',
      bgBadge: 'bg-blue-50 text-blue-700 border-blue-200'
    }
  },
  { 
    key: 'kitchen_station', 
    label: '档口拆单联', 
    icon: Flame, 
    hint: '无价格 · 烧烤/水吧分流 · 口重标旗',
    theme: {
      border: 'border-rose-600',
      text: 'text-rose-700',
      ring: 'ring-rose-500/15',
      bgBadge: 'bg-rose-50 text-rose-700 border-rose-200'
    }
  },
  { 
    key: 'pass_check', 
    label: '传菜复核总联', 
    icon: ClipboardCheck, 
    hint: '配齐划单[□] · 席位进度 · 传菜签名',
    theme: {
      border: 'border-purple-600',
      text: 'text-purple-700',
      ring: 'ring-purple-500/15',
      bgBadge: 'bg-purple-50 text-purple-700 border-purple-200'
    }
  },
  { 
    key: 'shift_settle', 
    label: '交接班对账联', 
    icon: Receipt, 
    hint: '日结平账 · 聚合支付明细 · 财务归档',
    theme: {
      border: 'border-teal-600',
      text: 'text-teal-700',
      ring: 'ring-teal-500/15',
      bgBadge: 'bg-teal-50 text-teal-700 border-teal-200'
    }
  },
  { 
    key: 'selftest', 
    label: '硬件自检诊断联', 
    icon: Cpu, 
    hint: '203dpi测试 · 切刀蜂鸣 · 链路验真',
    theme: {
      border: 'border-neutral-900',
      text: 'text-neutral-950',
      ring: 'ring-neutral-900/15',
      bgBadge: 'bg-neutral-100 text-neutral-800 border-neutral-300'
    }
  }
];

export const PrintStyleTunerModal: React.FC<PrintStyleTunerModalProps> = ({
  open,
  onClose,
  showToast,
  sampleOrder,
  sampleTemplate,
  sampleChannel,
  autoPrintEnabled
}) => {
  const [activeType, setActiveType] = useState<BridgeTicketType>('dine_in');
  const [styles, setStyles] = useState<Record<BridgeTicketType, BridgePrintStyle>>(() => ({ ...DEFAULT_PRINT_STYLES }));
  const [bridgeOk, setBridgeOk] = useState<boolean | null>(null);
  const [previewPng, setPreviewPng] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string>('');
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isTestPrinting, setIsTestPrinting] = useState(false);
  const previewTimer = useRef<number | null>(null);
  const previewSeq = useRef(0);

  // 动态构建当前票别的结构化排版行
  const getSample = useCallback(
    (type: BridgeTicketType): { title: string; lines: BridgeLayoutLine[] } => {
      const curStyle = styles[type] || DEFAULT_PRINT_STYLES[type] || DEFAULT_PRINT_STYLES.dine_in;
      const pw: '58mm' | '80mm' = curStyle.paperWidthMm === 58 ? '58mm' : '80mm';

      if (type === 'dine_in') {
        return {
          title: '堂食桌台联预览',
          lines: buildOrderReceiptLayoutLines(sampleOrder, sampleTemplate, pw, 'dine_in')
        };
      }
      if (type === 'pickup') {
        return {
          title: '顾客自提联预览',
          lines: buildOrderReceiptLayoutLines(sampleOrder, sampleTemplate, pw, 'pickup')
        };
      }
      if (type === 'delivery') {
        return {
          title: '专送外卖联预览',
          lines: buildOrderReceiptLayoutLines(sampleOrder, sampleTemplate, pw, 'delivery')
        };
      }
      if (type === 'kitchen_station') {
        return {
          title: '档口拆单联预览',
          lines: buildKitchenStationLayoutLines({
            order: sampleOrder,
            stationName: '烧烤档口',
            paperWidth: pw
          })
        };
      }
      if (type === 'pass_check') {
        return {
          title: '传菜复核总联预览',
          lines: buildPassCheckLayoutLines({
            order: sampleOrder,
            paperWidth: pw
          })
        };
      }
      if (type === 'shift_settle') {
        return {
          title: '交接班对账联预览',
          lines: buildShiftSettleLayoutLines({
            cashierName: '01号收银车长',
            shiftName: '早中晚全日营运班',
            paperWidth: pw,
            orders: [sampleOrder]
          })
        };
      }
      if (type === 'selftest') {
        return {
          title: '硬件自检样张预览',
          lines: buildSelfTestLayoutLines({
            deviceName: 'POS-80 极速热敏小票机',
            paperWidth: pw,
            channelLabel: '本机打印桥 · Windows 队列直连',
            hardwareId: 'USB-POS001',
            isDefault: true,
            autoPrint: autoPrintEnabled,
            timestamp: new Date().toLocaleString('zh-CN', { hour12: false })
          })
        };
      }
      // fallback customer / kitchen
      return {
        title: '顾客联预览',
        lines: buildOrderReceiptLayoutLines(sampleOrder, sampleTemplate, pw, sampleChannel)
      };
    },
    [styles, sampleOrder, sampleTemplate, sampleChannel, autoPrintEnabled]
  );

  // 初始化打开时探测打印桥，并并行读取各联别样式
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPreviewPng(null);
    setPreviewError('');

    (async () => {
      const probeRes = await probeLocalBridge();
      if (cancelled) return;
      setBridgeOk(probeRes.online);

      // 读取所有 7 套联别的持久化配置 (支持本地降级)
      const tabs: BridgeTicketType[] = ['dine_in', 'pickup', 'delivery', 'kitchen_station', 'pass_check', 'shift_settle', 'selftest'];
      const stylePromises = tabs.map(t => getPrintStyle(t));
      const results = await Promise.all(stylePromises);
      if (cancelled) return;

      const loadedMap: Partial<Record<BridgeTicketType, BridgePrintStyle>> = {};
      tabs.forEach((t, idx) => {
        loadedMap[t] = results[idx]?.style || DEFAULT_PRINT_STYLES[t];
      });
      setStyles((prev) => ({ ...prev, ...loadedMap }));
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  // 调用打印桥实时渲染预览图 (若桥在线)
  const runPreview = useCallback(
    async (type: BridgeTicketType, s: BridgePrintStyle) => {
      if (bridgeOk !== true) {
        setPreviewPng(null);
        return;
      }
      const seq = ++previewSeq.current;
      setPreviewing(true);
      setPreviewError('');
      const sample = getSample(type);
      const res = await previewLayoutViaBridge(sample.lines, sample.title, s, type);
      if (seq !== previewSeq.current) return;
      if (res.ok && res.pngBase64) {
        setPreviewPng(res.pngBase64);
      } else {
        setPreviewError(res.error || '预览渲染失败');
        setPreviewPng(null);
      }
      setPreviewing(false);
    },
    [bridgeOk, getSample]
  );

  // 防抖触发预览
  useEffect(() => {
    if (!open) return;
    if (previewTimer.current) window.clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => {
      runPreview(activeType, styles[activeType] || DEFAULT_PRINT_STYLES[activeType]);
    }, 450);
    return () => {
      if (previewTimer.current) window.clearTimeout(previewTimer.current);
    };
  }, [styles, activeType, open, runPreview]);

  // 更新当前联别参数
  const patch = (p: Partial<BridgePrintStyle>) => {
    setStyles((all) => ({
      ...all,
      [activeType]: {
        ...(all[activeType] || DEFAULT_PRINT_STYLES[activeType]),
        ...p
      }
    }));
  };

  // 单独保存当前联别
  const handleSaveCurrent = async () => {
    if (saving) return;
    setSaving(true);
    const curStyle = styles[activeType] || DEFAULT_PRINT_STYLES[activeType];
    const res = await savePrintStyle(curStyle, activeType);
    setSaving(false);
    const tabLabel = TICKET_TABS.find((t) => t.key === activeType)?.label || activeType;
    if (res.ok) {
      showToast(`【${tabLabel}】排版样式已成功保存，出单立即生效！`);
    } else {
      showToast(`保存失败: ${res.error || '未知错误'}`);
    }
  };

  // 保存全部 7 套联别
  const handleSaveAll = async () => {
    if (saving) return;
    setSaving(true);
    const tabs: BridgeTicketType[] = ['dine_in', 'pickup', 'delivery', 'kitchen_station', 'pass_check', 'shift_settle', 'selftest'];
    const results = await Promise.all(
      tabs.map((t) => savePrintStyle(styles[t] || DEFAULT_PRINT_STYLES[t], t))
    );
    setSaving(false);
    if (results.every((r) => r.ok)) {
      showToast('7 套经营联别样式已全部保存，出票矩阵同步生效！');
      onClose();
    } else {
      showToast('部分联别已写入本地，打印桥未完全同步');
    }
  };

  // 重置当前联别默认值
  const handleResetCurrent = () => {
    setStyles((all) => ({
      ...all,
      [activeType]: { ...DEFAULT_PRINT_STYLES[activeType] }
    }));
    showToast(`已重置【${TICKET_TABS.find((t) => t.key === activeType)?.label}】为系统初始预设`);
  };

  // 重新检测本地打印桥
  const handleRetryBridge = async () => {
    setBridgeOk(null);
    const res = await probeLocalBridge();
    setBridgeOk(res.online);
    if (res.online) {
      showToast('本地打印桥已连接就绪！已启用 203dpi 硬件级仿真渲染');
      runPreview(activeType, styles[activeType]);
    } else {
      showToast('未检测到本地打印桥，已自动使用高保真前端虚拟热敏纸渲染');
    }
  };

  // 发送物理测试打印
  const handlePhysicalTestPrint = async () => {
    if (isTestPrinting) return;
    setIsTestPrinting(true);
    const sample = getSample(activeType);
    const activeLabel = TICKET_TABS.find((t) => t.key === activeType)?.label || '小票';
    try {
      if (bridgeOk === true) {
        const res = await printLayoutViaBridge(sample.lines, sample.title, activeType);
        if (res.ok) {
          showToast(`已成功向本机热敏机下发【${activeLabel}】实物出纸样张！`);
          setIsTestPrinting(false);
          return;
        }
      }
      // 降级为系统浏览器打印
      window.print();
      showToast(`已调起打印机打样窗口`);
    } catch (e: any) {
      showToast(`打印异常: ${e?.message || '通信中断'}`);
    } finally {
      setIsTestPrinting(false);
    }
  };

  if (!open) return null;

  const currentTab = TICKET_TABS.find((t) => t.key === activeType) || TICKET_TABS[0];
  const style = styles[activeType] || DEFAULT_PRINT_STYLES[activeType] || DEFAULT_PRINT_STYLES.dine_in;
  const is58mm = style.paperWidthMm === 58;

  // 字体名称映射
  const fontFamilyCss = 
    style.fontFamily === 'light' ? '"Microsoft YaHei Light", "PingFang SC", sans-serif' :
    style.fontFamily === 'simsun' ? '"SimSun", "STSong", serif' :
    '"Microsoft YaHei", "PingFang SC", sans-serif';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-5xl h-[92vh] max-h-[860px] rounded-xl border border-neutral-200/90 shadow-2xl overflow-hidden flex flex-col">
        
        {/* =============================================================== */}
        {/* 1. 顶部标头栏 (单排一体化调度 + 关闭)                            */}
        {/* =============================================================== */}
        <div className="px-4 py-2.5 bg-white border-b border-neutral-200/90 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-800 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-sm text-neutral-900 truncate">
                  打印样式调校 · 分票别管理
                </h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 shrink-0">
                  7大联别矩阵
                </span>
                <span className="text-[10px] text-neutral-400 hidden md:inline">
                  独立样式记忆 · 双轨实时打样
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* 打印桥在线胶囊 */}
            <button
              type="button"
              onClick={handleRetryBridge}
              className="h-8 px-2.5 rounded-lg border border-neutral-200/90 bg-white hover:bg-neutral-50 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
              title="点击刷新本地打印桥状态"
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${
                bridgeOk === null ? 'bg-neutral-300 animate-pulse' :
                bridgeOk ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]' :
                'bg-amber-500'
              }`} />
              <span className="text-[11px] text-neutral-700">
                {bridgeOk === null ? '检测打印桥' : bridgeOk ? '打印桥 GDI 直连' : '前端高保真仿真'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* =============================================================== */}
        {/* 2. 7 大联别流线型单排胶囊选择器 (严格遵循规范：h-8, rounded-full) */}
        {/* =============================================================== */}
        <div className="px-4 py-2 bg-neutral-50/80 border-b border-neutral-200/90 flex items-center gap-1.5 overflow-x-auto scrollbar-none shrink-0">
          {TICKET_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeType === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveType(t.key)}
                className={`h-8 px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-2xs active:scale-[0.98] ${
                  active
                    ? `bg-white ${t.theme.text} border-[1.5px] ${t.theme.border} ring-1.5 ${t.theme.ring} shadow-xs`
                    : 'bg-white text-neutral-600 border border-neutral-200/90 hover:bg-neutral-100 hover:text-neutral-900'
                }`}
                title={t.hint}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? t.theme.text : 'text-neutral-400'}`} />
                <span>{t.label}</span>
                {active && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* =============================================================== */}
        {/* 3. 中间主体双栏：左侧调校控制台 + 右侧虚拟热敏纸舞台              */}
        {/* =============================================================== */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[360px_1fr] overflow-hidden min-h-0">
          
          {/* ------------------------------------------------------------- */}
          {/* 左侧控制台：精细化参数矩阵                                    */}
          {/* ------------------------------------------------------------- */}
          <div className="border-r border-neutral-200/90 overflow-y-auto p-4 space-y-4 bg-white">
            
            {/* 联别说明卡片 */}
            <div className={`p-2.5 rounded-xl border ${currentTab.theme.bgBadge} flex items-start gap-2 text-xs`}>
              <currentTab.icon className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-bold block">{currentTab.label} · 独立样式</span>
                <span className="text-[11px] opacity-80 leading-relaxed block mt-0.5">{currentTab.hint}</span>
              </div>
            </div>

            {/* A. 字体库选择 */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-neutral-900 flex items-center justify-between">
                <span>打印字体</span>
                <span className="text-[10px] text-neutral-400 font-normal">热敏针打仿真</span>
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {FONT_OPTIONS.map((f) => {
                  const isSelected = style.fontFamily === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => patch({ fontFamily: f.key })}
                      className={`p-2 rounded-lg border text-left cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-neutral-900 text-white border-neutral-900 shadow-xs'
                          : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                      }`}
                    >
                      <span className="block text-xs font-bold truncate">{f.label}</span>
                      <span className={`block text-[9.5px] truncate mt-0.5 ${isSelected ? 'text-neutral-300' : 'text-neutral-400'}`}>
                        {f.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* B. 字号体系与强调倍率 */}
            <div className="space-y-2.5 p-3 bg-neutral-50/70 rounded-xl border border-neutral-200/80">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-900">正文字号 (磅值)</span>
                <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  {style.fontSizePt} pt
                </span>
              </div>
              <input
                type="range"
                min={7}
                max={13}
                step={0.5}
                value={style.fontSizePt}
                onChange={(e) => patch({ fontSizePt: Number(e.target.value) })}
                className="w-full accent-emerald-600 cursor-pointer h-1.5 bg-neutral-200 rounded-lg touch-manipulation"
              />
              <div className="flex justify-between text-[10px] text-neutral-400">
                <span>7pt 精细小字</span>
                <span>标准 9pt</span>
                <span>13pt 特大加粗</span>
              </div>

              {/* 关键大字强调倍率 */}
              <div className="pt-2 border-t border-neutral-200/80 flex items-center justify-between">
                <span className="text-xs font-medium text-neutral-700">标题/单号/桌号强调</span>
                <div className="flex items-center gap-1">
                  {([1.0, 1.5, 2.0] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => patch({ headerScale: sc })}
                      className={`h-6 px-2 rounded text-[11px] font-bold cursor-pointer transition-all ${
                        (style.headerScale || 1.5) === sc
                          ? 'bg-neutral-900 text-white'
                          : 'bg-white text-neutral-600 border border-neutral-200 hover:bg-neutral-100'
                      }`}
                    >
                      {sc}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* C. 纸卷规格与紧凑度 */}
            <div className="space-y-2 p-3 bg-neutral-50/70 rounded-xl border border-neutral-200/80">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-900">纸卷宽度</span>
                <span className="text-[10px] text-neutral-400">热敏打印机标准规格</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {([80, 58] as const).map((w) => {
                  const isSel = style.paperWidthMm === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => patch({ paperWidthMm: w })}
                      className={`h-8 px-2 rounded-lg border text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5 ${
                        isSel
                          ? 'bg-white text-neutral-950 border-neutral-900 shadow-xs ring-1 ring-neutral-900/10'
                          : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                      }`}
                    >
                      <span>{w}mm</span>
                      <span className="text-[10px] font-normal text-neutral-400">
                        {w === 80 ? '档口主力' : '随车便携'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 行间距紧凑度 */}
              <div className="pt-2 border-t border-neutral-200/80 flex items-center justify-between">
                <span className="text-xs font-medium text-neutral-700">行距紧凑度</span>
                <div className="flex items-center gap-1">
                  {(['compact', 'normal', 'relaxed'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => patch({ lineSpacing: mode })}
                      className={`h-6 px-2 rounded text-[10.5px] font-bold cursor-pointer transition-all ${
                        (style.lineSpacing || 'normal') === mode
                          ? 'bg-emerald-700 text-white'
                          : 'bg-white text-neutral-600 border border-neutral-200 hover:bg-neutral-100'
                      }`}
                    >
                      {mode === 'compact' ? '紧凑省纸' : mode === 'normal' ? '标准' : '宽松'}
                    </button>
                  ))}
                </div>
              </div>

              {/* 切纸送纸留白 Feed Lines */}
              <div className="pt-2 border-t border-neutral-200/80 flex items-center justify-between">
                <div className="flex items-center gap-1 text-xs text-neutral-700">
                  <Scissors className="w-3 h-3 text-neutral-400" />
                  <span>切刀送纸留白</span>
                </div>
                <div className="flex items-center gap-1">
                  {([1, 2, 3, 4, 5] as const).map((lines) => (
                    <button
                      key={lines}
                      type="button"
                      onClick={() => patch({ feedLines: lines })}
                      className={`w-6 h-6 rounded text-[11px] font-bold cursor-pointer transition-all flex items-center justify-center ${
                        (style.feedLines || 3) === lines
                          ? 'bg-neutral-900 text-white'
                          : 'bg-white text-neutral-600 border border-neutral-200 hover:bg-neutral-100'
                      }`}
                    >
                      {lines}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* D. 4 向微米边距 (mm) */}
            <div className="space-y-2 p-3 bg-neutral-50/70 rounded-xl border border-neutral-200/80">
              <span className="text-xs font-bold text-neutral-900 block">4 向页边距 (mm)</span>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {([
                  { key: 'marginLeftMm' as const, label: '左边距' },
                  { key: 'marginRightMm' as const, label: '右边距' },
                  { key: 'marginTopMm' as const, label: '上边距' },
                  { key: 'marginBottomMm' as const, label: '下边距' }
                ]).map((m) => (
                  <div key={m.key} className="space-y-0.5">
                    <div className="flex justify-between text-[11px] text-neutral-600">
                      <span>{m.label}</span>
                      <span className="font-bold text-neutral-900">{style[m.key]}mm</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={8}
                      step={0.5}
                      value={style[m.key]}
                      onChange={(e) => patch({ [m.key]: Number(e.target.value) })}
                      className="w-full accent-emerald-600 cursor-pointer h-1.5 bg-neutral-200 rounded-lg touch-manipulation"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* E. 联别专属开关 (内容与元素控制) */}
            <div className="space-y-2 p-3 bg-neutral-50/70 rounded-xl border border-neutral-200/80">
              <span className="text-xs font-bold text-neutral-900 block">联别内容要素控制</span>
              <div className="space-y-1.5">
                {/* 金额开关 */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-700">打印菜品金额与结算</span>
                  <button
                    type="button"
                    onClick={() => patch({ showPrice: !(style.showPrice !== false) })}
                    className={`h-6 px-2.5 rounded-full text-[10px] font-bold cursor-pointer transition-all flex items-center gap-1 ${
                      style.showPrice !== false
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                        : 'bg-neutral-200 text-neutral-500'
                    }`}
                  >
                    {style.showPrice !== false ? '已开启' : '已隐藏'}
                  </button>
                </div>

                {/* 随车 WiFi 开关 */}
                {activeType === 'dine_in' && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-700">车边高速 WiFi 信息</span>
                    <button
                      type="button"
                      onClick={() => patch({ showWifi: !(style.showWifi !== false) })}
                      className={`h-6 px-2.5 rounded-full text-[10px] font-bold cursor-pointer transition-all flex items-center gap-1 ${
                        style.showWifi !== false
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                          : 'bg-neutral-200 text-neutral-500'
                      }`}
                    >
                      {style.showWifi !== false ? '已显示' : '已隐藏'}
                    </button>
                  </div>
                )}

                {/* 食安封签开关 */}
                {activeType === 'delivery' && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-700">骑手食安封签标尺</span>
                    <button
                      type="button"
                      onClick={() => patch({ showFoodSafetySeal: !(style.showFoodSafetySeal !== false) })}
                      className={`h-6 px-2.5 rounded-full text-[10px] font-bold cursor-pointer transition-all flex items-center gap-1 ${
                        style.showFoodSafetySeal !== false
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                          : 'bg-neutral-200 text-neutral-500'
                      }`}
                    >
                      {style.showFoodSafetySeal !== false ? '带封签' : '无封签'}
                    </button>
                  </div>
                )}

                {/* 二维码开关与尺寸 */}
                {(activeType === 'dine_in' || activeType === 'pickup' || activeType === 'selftest') && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-700">底部核销/发票二维码</span>
                    <button
                      type="button"
                      onClick={() => patch({ showQrCode: !(style.showQrCode !== false) })}
                      className={`h-6 px-2.5 rounded-full text-[10px] font-bold cursor-pointer transition-all flex items-center gap-1 ${
                        style.showQrCode !== false
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                          : 'bg-neutral-200 text-neutral-500'
                      }`}
                    >
                      {style.showQrCode !== false ? '已开启' : '已隐藏'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* F. 保存与操作调度条 */}
            <div className="pt-2 border-t border-neutral-200 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleResetCurrent}
                  className="h-8 px-2.5 bg-white hover:bg-neutral-50 text-neutral-600 border border-neutral-200 rounded-lg text-xs font-semibold cursor-pointer flex items-center justify-center gap-1 transition-colors shadow-2xs"
                  title="恢复当前联别初始预设"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-neutral-400" />
                  <span>恢复默认</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveCurrent}
                  disabled={saving}
                  className="h-8 px-2.5 bg-white hover:bg-neutral-50 text-neutral-900 border border-neutral-900 rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-1 transition-all shadow-2xs active:scale-[0.98]"
                >
                  <Save className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{saving ? '保存中...' : '保存本联别'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveAll}
                disabled={saving}
                className="w-full h-8 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 transition-all shadow-xs active:scale-[0.98]"
              >
                <Check className="w-4 h-4" />
                <span>7 套联别全部保存生效</span>
              </button>
            </div>
          </div>

          {/* ------------------------------------------------------------- */}
          {/* 右侧舞台：双轨渲染引擎（打印桥 GDI 渲染 vs 虚拟热敏纸 Canvas） */}
          {/* ------------------------------------------------------------- */}
          <div className="bg-[#ededeb] overflow-y-auto flex flex-col items-center select-none relative">
            
            {/* 舞台顶栏 */}
            <div className="w-full px-4 py-2 bg-white/95 border-b border-neutral-200/90 backdrop-blur-md flex items-center justify-between sticky top-0 z-20 shadow-2xs">
              <div className="flex items-center gap-2">
                <Printer className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="text-xs font-bold text-neutral-900">
                  {currentTab.label} · 实时出纸仿真 ({style.paperWidthMm}mm 卷纸)
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                  bridgeOk
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-blue-50 text-blue-700 border border-blue-200'
                }`}>
                  <Sparkles className="w-2.5 h-2.5" />
                  {bridgeOk ? '打印桥 GDI 203dpi 硬件仿真' : '双轨自愈：虚拟热敏纸即时重排'}
                </span>

                <button
                  type="button"
                  onClick={handlePhysicalTestPrint}
                  disabled={isTestPrinting}
                  className="h-7 px-2.5 rounded-md bg-white border border-neutral-200/90 hover:bg-neutral-50 text-neutral-800 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
                  title="向当前选定打印机下发实物样张"
                >
                  <Printer className="w-3 h-3 text-emerald-600" />
                  <span>{isTestPrinting ? '发送中...' : '测试出纸'}</span>
                </button>
              </div>
            </div>

            {/* 纸张容器展示区 */}
            <div className="flex-1 w-full p-4 sm:p-6 flex flex-col items-center justify-start">
              
              {/* 顶部打印出纸口金属阴影导轨 */}
              <div className="w-48 sm:w-64 h-2 bg-neutral-300 rounded-full shadow-inner mb-2 shrink-0" />

              {/* 轨道 A: 打印桥 GDI 渲染位图 */}
              {bridgeOk === true && previewPng && (
                <div 
                  className="bg-white shadow-[0_4px_20px_rgba(0,0,0,0.15)] relative transition-opacity mb-8"
                  style={{ 
                    width: is58mm ? 220 : 310, 
                    opacity: previewing ? 0.6 : 1 
                  }}
                >
                  <img src={`data:image/png;base64,${previewPng}`} alt="打印桥GDI实时渲染" className="w-full block" />
                  {/* 撕纸锯齿装饰 */}
                  <div
                    className="absolute left-0 right-0 -bottom-2 h-2"
                    style={{
                      background: 'linear-gradient(45deg, transparent 33%, #ffffff 33%, #ffffff 66%, transparent 66%), linear-gradient(-45deg, transparent 33%, #ffffff 33%, #ffffff 66%, transparent 66%)',
                      backgroundSize: '8px 8px'
                    }}
                  />
                </div>
              )}

              {/* 轨道 B: 高保真虚拟热敏纸 Canvas (当桥离线、加载中或无 png 时无缝呈现) */}
              {(!bridgeOk || !previewPng) && (
                <div
                  style={{
                    fontFamily: fontFamilyCss,
                    fontSize: `${style.fontSizePt}pt`,
                    paddingLeft: `${style.marginLeftMm * 2 + 10}px`,
                    paddingRight: `${style.marginRightMm * 2 + 10}px`,
                    paddingTop: `${style.marginTopMm * 2 + 12}px`,
                    paddingBottom: `${style.marginBottomMm * 2 + 16}px`,
                    lineHeight: style.lineSpacing === 'compact' ? 1.25 : style.lineSpacing === 'relaxed' ? 1.6 : 1.4
                  }}
                  className={`w-full bg-[#fffffb] text-neutral-900 border border-neutral-300/80 rounded-b-sm shadow-xl shadow-neutral-950/10 space-y-3 transition-all relative mb-8 ${
                    is58mm ? 'max-w-[280px]' : 'max-w-[390px]'
                  }`}
                >
                  {/* 顶部挂纸打孔与撕纸装饰 */}
                  <div className="absolute top-0 left-0 right-0 h-1 bg-neutral-200/50 border-b border-dashed border-neutral-300/80" />

                  {/* 1. 票头区域 */}
                  <div className="text-center pb-2 border-b border-dashed border-neutral-300 space-y-1">
                    <h3 
                      style={{ fontSize: `${style.fontSizePt * (style.headerScale || 1.5) * 0.9}pt` }}
                      className="font-black tracking-tight text-neutral-950 block"
                    >
                      {sampleTemplate.headerTitle || 'Urban Radar 流动餐车'}
                    </h3>

                    {sampleTemplate.subHeader && (
                      <p className="text-[10px] text-neutral-500">
                        {sampleTemplate.subHeader}
                      </p>
                    )}

                    {/* 联别标识 */}
                    <div className="pt-0.5">
                      <span className="font-bold text-[11px] text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200">
                        【{currentTab.label}】
                      </span>
                    </div>

                    <div className="text-[9.5px] text-neutral-400 pt-0.5">
                      {sampleTemplate.customerCopyText || '【顾客联 · 请妥善保管小票】'}
                    </div>

                    {/* 流水单号 */}
                    <div 
                      style={{ fontSize: `${style.fontSizePt * (style.headerScale || 1.5) * 1.2}pt` }}
                      className="font-black tracking-wider text-neutral-950 pt-1"
                    >
                      #{sampleOrder.orderNo || 'A108'}
                    </div>
                  </div>

                  {/* 2. 联别专属核心聚焦块 */}
                  <div className="py-2 border-b border-dashed border-neutral-300 space-y-1.5">
                    
                    {/* 堂食专属 */}
                    {activeType === 'dine_in' && (
                      <div className="text-center space-y-1">
                        <div className="text-[10px] text-neutral-400">堂食就餐席位</div>
                        <div 
                          style={{ fontSize: `${style.fontSizePt * (style.headerScale || 1.5) * 1.4}pt` }}
                          className="font-black text-neutral-950 tracking-wider"
                        >
                          {sampleOrder.tableCode || 'A-08'} 桌
                        </div>
                        <div className="text-[10.5px] text-neutral-600 flex items-center justify-center gap-1.5">
                          <span>分区: {sampleOrder.tableZone || '餐车外摆休闲区'}</span>
                          <span>·</span>
                          <span>{sampleOrder.dinerCount || 4} 位就餐</span>
                        </div>
                        <div className="text-[9.5px] text-neutral-400 flex justify-between pt-1">
                          <span>单号: #{sampleOrder.orderNo || 'A108'}</span>
                          <span>服务: 01号车长</span>
                        </div>
                      </div>
                    )}

                    {/* 自提专属 */}
                    {activeType === 'pickup' && (
                      <div className="text-center space-y-1.5">
                        <div className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider">
                          取餐核销校验码
                        </div>
                        <div 
                          style={{ fontSize: `${style.fontSizePt * (style.headerScale || 2.0) * 1.5}pt` }}
                          className="font-black tracking-widest text-emerald-800 bg-emerald-50/80 p-2 rounded-lg border border-emerald-300 shadow-inner"
                        >
                          ★ {sampleOrder.pickupCode || '6812'} ★
                        </div>
                        <div className="text-[11px] text-neutral-700 font-bold">
                          提货柜位: {sampleOrder.pickupShelfCode || '02号保温自提柜'}
                        </div>
                        <div className="text-[10px] text-neutral-500">
                          预约: {sampleOrder.estimatedDeliveryTime || '约15分钟后'} · 食客: {sampleOrder.customerName} ({sampleOrder.userPhone?.slice(-4) || '8821'})
                        </div>
                      </div>
                    )}

                    {/* 外卖专属 */}
                    {activeType === 'delivery' && (
                      <div className="space-y-1 text-left">
                        <div className="flex justify-between text-[10px] text-neutral-400">
                          <span>加急专送目的地</span>
                          <span className="text-blue-700 font-bold">ETA 25分钟</span>
                        </div>
                        <div 
                          style={{ fontSize: `${style.fontSizePt * (style.headerScale || 1.5) * 0.95}pt` }}
                          className="font-black text-neutral-950 leading-tight"
                        >
                          {sampleOrder.deliveryAddress || '黑石科技园区 1 号楼 B 座 1204 室'}
                        </div>
                        <div className="text-[10.5px] text-neutral-600">
                          联系人: {sampleOrder.customerName} ({sampleOrder.userPhone || '138****8888'})
                        </div>
                        {sampleOrder.remark && (
                          <div className="text-[10px] font-bold text-neutral-800 bg-neutral-100 p-1 rounded">
                            骑手备注: {sampleOrder.remark}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 档口拆单专属 */}
                    {activeType === 'kitchen_station' && (
                      <div className="text-center space-y-1">
                        <div className="inline-block bg-rose-50 text-rose-700 font-black text-xs px-2.5 py-0.5 rounded border border-rose-300">
                          【烧烤档口出品单】
                        </div>
                        <div className="flex justify-between text-[10.5px] font-bold text-neutral-800 pt-1">
                          <span>渠道: {sampleOrder.tableCode ? `堂食 ${sampleOrder.tableCode}桌` : '自提/外卖'}</span>
                          <span>出单: {sampleOrder.createdTime || '刚刚'}</span>
                        </div>
                      </div>
                    )}

                    {/* 传菜复核专属 */}
                    {activeType === 'pass_check' && (
                      <div className="space-y-1 text-left">
                        <div className="flex justify-between items-center text-xs font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                          <span>传菜配齐总联</span>
                          <span>总计 {sampleOrder.items.reduce((s, it) => s + it.quantity, 0)} 份</span>
                        </div>
                        <div className="text-[10px] text-neutral-500">
                          席位: {sampleOrder.tableCode ? `${sampleOrder.tableCode}桌 (${sampleOrder.tableZone})` : '外卖自提'} · 单号: #{sampleOrder.orderNo}
                        </div>
                      </div>
                    )}

                    {/* 对账凭单专属 */}
                    {activeType === 'shift_settle' && (
                      <div className="space-y-1 text-left">
                        <div className="text-[10px] text-neutral-400">收银营运数据汇总结算</div>
                        <div className="flex justify-between text-[11px] font-bold text-neutral-800">
                          <span>当班车长: 01号收银</span>
                          <span>交班: 21:30</span>
                        </div>
                        <div className="flex justify-between text-xs font-black text-neutral-900 bg-neutral-100 p-1.5 rounded">
                          <span>营业总额:</span>
                          <span className="text-emerald-700">¥5,820.00 (86笔)</span>
                        </div>
                      </div>
                    )}

                    {/* 硬件自检专属 */}
                    {activeType === 'selftest' && (
                      <div className="text-center space-y-1">
                        <div className="text-[10px] font-bold text-neutral-700 bg-neutral-100 py-0.5 rounded">
                          URBAN RADAR · BR RawPrinter READY
                        </div>
                        <div className="text-[10px] text-neutral-500 flex justify-between">
                          <span>信道: USB / 局域网 9100</span>
                          <span>自检: PASS</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. 菜品细目列表 */}
                  <div className="space-y-1.5 py-1.5 border-b border-dashed border-neutral-300">
                    <div className="flex justify-between text-[10px] font-bold text-neutral-400 pb-0.5 border-b border-neutral-200">
                      <span>品名 / 规格要求</span>
                      <span>数量 {style.showPrice !== false && '金额'}</span>
                    </div>

                    {sampleOrder.items.map((it, idx) => (
                      <div key={idx} className="space-y-0.5 text-xs">
                        <div className="flex justify-between items-baseline font-bold">
                          <span className="truncate pr-1">
                            {activeType === 'pass_check' && <span className="font-normal text-neutral-400 mr-1">[ □ ]</span>}
                            {it.name}
                          </span>
                          <span className="shrink-0 text-right">
                            x{it.quantity} {style.showPrice !== false && `¥${it.price.toFixed(1)}`}
                          </span>
                        </div>
                        {it.options && (
                          <div className="text-[9.5px] text-neutral-500 pl-2">
                            {activeType === 'kitchen_station' ? `⚑ 口重: ${it.options}` : `↳ ${it.options}`}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* 4. 金额与结算 */}
                  {style.showPrice !== false && (
                    <div className="space-y-1 py-1.5 border-b border-dashed border-neutral-300 text-xs">
                      <div className="flex justify-between text-neutral-600 text-[11px]">
                        <span>商品小计</span>
                        <span>¥{sampleOrder.totalAmount.toFixed(2)}</span>
                      </div>
                      {activeType === 'delivery' && (
                        <div className="flex justify-between text-neutral-600 text-[11px]">
                          <span>配送运费</span>
                          <span>¥5.00 (专送包邮)</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center font-black text-sm pt-0.5">
                        <span>实付总额</span>
                        <span className="text-base text-neutral-950">¥{sampleOrder.totalAmount.toFixed(2)}</span>
                      </div>
                      <div className="text-[9.5px] text-neutral-400 flex justify-between">
                        <span>支付渠道</span>
                        <span>聚合扫码已清算</span>
                      </div>
                    </div>
                  )}

                  {/* 5. 车边 WiFi 模块 (堂食显示) */}
                  {activeType === 'dine_in' && style.showWifi !== false && (
                    <div className="p-2 bg-neutral-50 rounded border border-neutral-200 text-center space-y-0.5">
                      <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-neutral-700">
                        <Wifi className="w-3 h-3" />
                        <span>随车高速 WiFi</span>
                      </div>
                      <div className="text-[10px] text-neutral-600">
                        SSID: <span className="font-bold text-neutral-900">{sampleTemplate.wifiName || 'Obsidian_Guest_5G'}</span> · 
                        密码: <span className="font-bold text-neutral-900">{sampleTemplate.wifiPassword || 'eat-good-food'}</span>
                      </div>
                    </div>
                  )}

                  {/* 6. 食安封签标尺 (外卖显示) */}
                  {activeType === 'delivery' && style.showFoodSafetySeal !== false && (
                    <div className="p-2 rounded border border-dashed border-neutral-400 bg-neutral-50 text-center space-y-0.5">
                      <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-neutral-800">
                        <Scissors className="w-3 h-3 text-neutral-600" />
                        <span>食安封签 (完好请签收 · 破损请拒收)</span>
                      </div>
                      <div className="text-[8.5px] text-neutral-400">
                        剪刀虚线沿此封贴于保温餐袋封口处
                      </div>
                    </div>
                  )}

                  {/* 7. 二维码或条形码 */}
                  {style.showQrCode !== false && (
                    <div className="pt-1 flex flex-col items-center justify-center space-y-1">
                      <div className="w-14 h-14 bg-neutral-900 text-white rounded flex items-center justify-center shadow-xs">
                        <QrCode className="w-10 h-10 text-white" />
                      </div>
                      <span className="text-[9px] text-neutral-400 font-medium">
                        {activeType === 'pickup' ? `[ 条形码: *${sampleOrder.pickupCode || '6812'}* ]` : '扫码核验 · 开票加菜'}
                      </span>
                    </div>
                  )}

                  {/* 8. 页脚温馨提示 */}
                  <div className="pt-2 border-t border-dashed border-neutral-200 text-center space-y-1">
                    <p className="text-[10px] text-neutral-500 leading-tight">
                      {sampleTemplate.footerNotes || '现点现烤请稍候，感谢您的惠顾，祝您用餐愉快！'}
                    </p>
                    <div className="text-[8.5px] text-neutral-300">
                      打印时间: {new Date().toLocaleTimeString('zh-CN', { hour12: false })} · 纸宽: {style.paperWidthMm}mm
                    </div>
                  </div>

                  {/* 撕纸锯齿装饰下边缘 */}
                  <div
                    className="absolute left-0 right-0 -bottom-2 h-2"
                    style={{
                      background: 'linear-gradient(45deg, transparent 33%, #fffffb 33%, #fffffb 66%, transparent 66%), linear-gradient(-45deg, transparent 33%, #fffffb 33%, #fffffb 66%, transparent 66%)',
                      backgroundSize: '8px 8px'
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
