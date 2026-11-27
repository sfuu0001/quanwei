import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from 'motion/react';
import {
  ReceiptCopy,
  AestheticPreset,
  FontType,
  MechanicalSettings,
  ReceiptNode,
} from '../types/receipt';
import { CopyBigIcon } from './CopyBigIcon';
import { printerAudio } from '../utils/audio';

export type DockTab = 'copies' | 'presets' | 'elements' | 'fonts';

export interface DockItemData {
  id: DockTab;
  title: string;
  subtitle: string;
  icon: string;
  badge?: string;
  onClick: () => void;
}

interface PrimaryTagSection {
  id: string;
  name: string;
  tag: string;
  icon: string;
  desc: string;
  nodeIds: string[];
}

interface LeftVerticalDockProps {
  activeTab: DockTab;
  setActiveTab: (tab: DockTab) => void;
  isExpanded: boolean;
  setIsExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  // 1. 经营联别体系
  copies: ReceiptCopy[];
  activeCopyId: string;
  onSelectCopy: (copyId: string) => void;
  // 2. 美学预设库 (8 Presets)
  presets: AestheticPreset[];
  activePresetId: string;
  onSelectPreset: (presetId: string) => void;
  onSavePreset: () => void;
  onResetPreset: () => void;
  // 3. 联别内容要素控制
  activeCopy: ReceiptCopy;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onToggleNodeInvert: (nodeId: string) => void;
  onToggleNodeStrike: (nodeId: string) => void;
  onUpdateNodeText: (nodeId: string, text: string) => void;
  // 4. 点阵字库:
  fontType: FontType;
  setFontType: (f: FontType) => void;
  settings: MechanicalSettings;
  setSettings: React.Dispatch<React.SetStateAction<MechanicalSettings>>;
  onShowToast: (msg: string) => void;
}

const BASE_SIZE = 48;
const DISTANCE_THRESHOLD = 120;
const MAGNIFIED_SIZE = 58;

function VerticalDockRailItem({
  item,
  mouseY,
  isActive,
}: {
  item: DockItemData;
  mouseY: ReturnType<typeof useMotionValue<number>>;
  isActive: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);

  // 鼠标与项目垂直中心的距离差
  const distance = useTransform(mouseY, (val) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { y: 0, height: 0 };
    return val - bounds.y - bounds.height / 2;
  });

  const sizeTransform = useTransform(
    distance,
    [-DISTANCE_THRESHOLD, 0, DISTANCE_THRESHOLD],
    [BASE_SIZE, MAGNIFIED_SIZE, BASE_SIZE]
  );

  const iconSizeTransform = useTransform(
    distance,
    [-DISTANCE_THRESHOLD, 0, DISTANCE_THRESHOLD],
    [22, 26, 22]
  );

  const xTransform = useTransform(
    distance,
    [-DISTANCE_THRESHOLD, 0, DISTANCE_THRESHOLD],
    [0, 4, 0]
  );

  const size = useSpring(sizeTransform, { mass: 0.1, stiffness: 240, damping: 16 });
  const iconSize = useSpring(iconSizeTransform, { mass: 0.1, stiffness: 240, damping: 16 });
  const x = useSpring(xTransform, { mass: 0.1, stiffness: 240, damping: 16 });

  return (
    <motion.div
      ref={ref}
      style={{ width: size, height: size, x }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={() => {
        printerAudio.playBeep();
        item.onClick();
      }}
      className={`group relative rounded-2xl cursor-pointer select-none flex items-center justify-center shrink-0 shadow-2xs transition duration-normal active:scale-95 ${
        isActive
          ? 'bg-[#F6F6F4] text-[#111827] border-2 border-[#A8A6A1] shadow-xs ring-2 ring-[#E2E2DF]'
          : 'bg-white hover:bg-[#FCFCFB] text-[#71767B] border border-[#E2E2DF] hover:border-[#D3D1CB] hover:text-[#111827]'
      }`}
    >
      {/* 悬停弹出气泡：向右侧弹出 */}
      {isHovered && (
        <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-[#37352F] text-white tabular-nums text-[10px] rounded-lg shadow-xl pointer-events-none whitespace-nowrap z-50 flex flex-col items-start leading-tight">
          <span className="font-bold flex items-center gap-1.5">
            {item.title}
            {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[#7fae76]"></span>}
          </span>
          <span className="text-[9px] text-[#D3D1CB] mt-0.5">{item.subtitle}</span>
          <div className="w-2 h-2 bg-[#37352F] rotate-45 absolute -left-1 top-1/2 -translate-y-1/2"></div>
        </div>
      )}

      {/* 纯图标与微动画 */}
      <motion.span
        style={{ fontSize: iconSize }}
        animate={
          isHovered
            ? {
                scale: [1, 1.15, 1.1],
                rotate: [0, -5, 5, 0],
                transition: { duration: 0.3, ease: 'easeOut' },
              }
            : {
                scale: 1,
                rotate: 0,
                transition: { duration: 0.2, ease: 'easeInOut' },
              }
        }
        className="material-symbols-outlined leading-none select-none inline-block origin-center transform-gpu"
      >
        {item.icon}
      </motion.span>

      {/* 激活指示器：右侧指示条 */}
      {isActive && (
        <motion.div
          layoutId="active-left-dock-indicator"
          className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-1.5 h-4 rounded-full bg-[#71767B] shadow-xs"
        />
      )}

      {/* 右上角角标徽章 */}
      {item.badge && (
        <span
          className={`absolute -top-1.5 -right-1.5 tabular-nums text-[9px] font-bold px-1.5 py-0.2 rounded-full border shadow-2xs ${
            isActive
              ? 'bg-[#37352F] text-white border-transparent'
              : 'bg-[#F6F6F4] text-[#71767B] border-[#E2E2DF]'
          }`}
        >
          {item.badge}
        </span>
      )}
    </motion.div>
  );
}

// 容器边框样式名称映射
export const getContainerWrapLabel = (wrapStyle: string) => {
  switch (wrapStyle) {
    case 'black_invert_banner':
      return '通栏反白';
    case 'stamp_voucher':
      return '邮票撕口';
    case 'vip_black_gold':
      return '黑金VIP';
    case 'standard_border':
      return '标准边框';
    default:
      return '常规正文';
  }
};

// 动态解析当前联别的一级结构分区（Primary Tag Sections）
export const getPrimarySections = (copy: ReceiptCopy): PrimaryTagSection[] => {
  if (copy.containers && copy.containers.length > 0) {
    return copy.containers.map((c) => ({
      id: c.id,
      name: c.name,
      tag: c.tag,
      icon: c.icon,
      desc: c.desc,
      nodeIds: c.nodeIds,
    }));
  }

  const sections: PrimaryTagSection[] = [];

  const headNodes = copy.nodes.filter(
    (n) =>
      n.id.includes('101') ||
      n.name.includes('header') ||
      n.name.includes('title') ||
      n.path.includes('header') ||
      n.type === 'BMP'
  );
  if (headNodes.length > 0) {
    sections.push({
      id: 'sec-head',
      name: '门头店招区',
      tag: 'HEAD',
      icon: 'storefront',
      desc: '店标LOGO/抬头通栏',
      nodeIds: headNodes.map((n) => n.id),
    });
  }

  const orderNodes = copy.nodes.filter(
    (n) =>
      n.id.includes('104') ||
      n.name.includes('table') ||
      n.name.includes('Table') ||
      n.name.includes('pickup') ||
      n.name.includes('station') ||
      n.name.includes('phone')
  );
  if (orderNodes.length > 0) {
    sections.push({
      id: 'sec-order',
      name: '桌台单号区',
      tag: 'ORDER',
      icon: 'table_restaurant',
      desc: '翻台桌号/自提码',
      nodeIds: orderNodes.map((n) => n.id),
    });
  }

  const itemsNodes = copy.nodes.filter(
    (n) =>
      n.id.includes('102') ||
      n.name.includes('dish') ||
      n.name.includes('check') ||
      n.name.includes('item') ||
      n.name.includes('stall') ||
      n.name.includes('allergy') ||
      n.type === 'GRID'
  );
  if (itemsNodes.length > 0) {
    sections.push({
      id: 'sec-items',
      name: '菜品明细区',
      tag: 'ITEMS',
      icon: 'restaurant_menu',
      desc: '点阵清单/出餐品名',
      nodeIds: itemsNodes.map((n) => n.id),
    });
  }

  const totalsNodes = copy.nodes.filter(
    (n) =>
      n.id.includes('103') ||
      n.name.includes('total') ||
      n.name.includes('revenue') ||
      n.name.includes('summary') ||
      n.name.includes('sign')
  );
  if (totalsNodes.length > 0) {
    sections.push({
      id: 'sec-totals',
      name: '结算对账区',
      tag: 'PAY',
      icon: 'payments',
      desc: '实收净额/流水对账',
      nodeIds: totalsNodes.map((n) => n.id),
    });
  }

  const vipNodes = copy.nodes.filter(
    (n) =>
      n.id.includes('105') ||
      n.name.includes('vip') ||
      n.wrapStyle === 'vip_black_gold'
  );
  if (vipNodes.length > 0) {
    sections.push({
      id: 'sec-vip',
      name: '会员私享区',
      tag: 'VIP',
      icon: 'workspace_premium',
      desc: '黑金权益/积分返利',
      nodeIds: vipNodes.map((n) => n.id),
    });
  }

  const voucherNodes = copy.nodes.filter(
    (n) =>
      n.id.includes('106') ||
      n.name.includes('voucher') ||
      n.name.includes('stamp') ||
      n.name.includes('seal') ||
      n.wrapStyle === 'stamp_voucher'
  );
  if (voucherNodes.length > 0) {
    sections.push({
      id: 'sec-voucher',
      name: '营销礼券区',
      tag: 'MKT',
      icon: 'confirmation_number',
      desc: '双剪刀副券/满减抵扣',
      nodeIds: voucherNodes.map((n) => n.id),
    });
  }

  const footNodes = copy.nodes.filter(
    (n) =>
      n.id.includes('107') ||
      n.name.includes('footer') ||
      n.name.includes('barcode') ||
      n.name.includes('qr') ||
      n.name.includes('diag') ||
      n.name.includes('test') ||
      n.type === 'QR2D' ||
      n.type === 'BARCODE'
  );
  if (footNodes.length > 0) {
    sections.push({
      id: 'sec-foot',
      name: '底栏防伪区',
      tag: 'FOOT',
      icon: 'qr_code_scanner',
      desc: '发票二维码/自检测试',
      nodeIds: footNodes.map((n) => n.id),
    });
  }

  return sections;
};

export const LeftVerticalDock: React.FC<LeftVerticalDockProps> = ({
  activeTab,
  setActiveTab,
  isExpanded,
  setIsExpanded,
  copies,
  activeCopyId,
  onSelectCopy,
  presets,
  activePresetId,
  onSelectPreset,
  onSavePreset,
  onResetPreset,
  activeCopy,
  selectedNodeId,
  onSelectNode,
  onToggleNodeInvert,
  onToggleNodeStrike,
  onUpdateNodeText,
  fontType,
  setFontType,
  onShowToast,
}) => {
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [quickInput, setQuickInput] = useState('');
  const [hoveredCardKey, setHoveredCardKey] = useState<string | null>(null);
  const [shuffleKey, setShuffleKey] = useState<number>(0);

  // 解析当前联别的一级结构分区（Primary Tag Sections）
  const primarySections = getPrimarySections(activeCopy);
  const initialSection = primarySections.find((s) => s.nodeIds.includes(selectedNodeId)) || primarySections[0];

  // 三列多级结构穿透控制：
  // 1. 经营联别 (7 Copies) [Level 1]
  // 2. 一级结构网格 (Primary Section Grid) [Level 2]
  // 3. 二级标签容器网格 (Secondary Tag Containers Grid) [Level 3]
  const [isPrimaryTagsOpen, setIsPrimaryTagsOpen] = useState<boolean>(true);
  const [isSubTagsOpen, setIsSubTagsOpen] = useState<boolean>(true);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(initialSection ? initialSection.id : null);
  const [showAllSections, setShowAllSections] = useState<boolean>(false);
  const [subtagFilter, setSubtagFilter] = useState<'all' | 'invert' | 'graphic'>('all');

  const activeSection = primarySections.find((s) => s.id === selectedSectionId);

  // 类别层级是从左往右穿透：当选中的构件发生改变时，自动将中间栏的一级结构联动穿透至该构件所在的分区
  useEffect(() => {
    const currentSections = getPrimarySections(activeCopy);
    if (currentSections.length === 0) return;

    if (!showAllSections) {
      const match = currentSections.find((s) => s.nodeIds.includes(selectedNodeId));
      if (match) {
        setSelectedSectionId(match.id);
      } else if (!selectedSectionId || !currentSections.some((s) => s.id === selectedSectionId)) {
        setSelectedSectionId(currentSections[0].id);
      }
    }
  }, [activeCopyId, selectedNodeId, showAllSections]);

  const mouseY = useMotionValue(Infinity);

  const handleToggleTab = (tab: DockTab) => {
    if (activeTab === tab) {
      setIsExpanded((prev) => !prev);
    } else {
      setActiveTab(tab);
      setIsExpanded(true);
    }
  };

  const dockNavItems: DockItemData[] = [
    {
      id: 'copies',
      title: '经营联别体系',
      subtitle: `7 Copies · 当前: #${copies.find((c) => c.id === activeCopyId)?.number ?? '1'}`,
      icon: 'layers',
      badge: '7',
      onClick: () => handleToggleTab('copies'),
    },
    {
      id: 'presets',
      title: '美学预设库 (8 Presets)',
      subtitle: `当前: ${presets.find((p) => p.id === activePresetId)?.name || '居中殿堂'}`,
      icon: 'grid_view',
      badge: '8',
      onClick: () => handleToggleTab('presets'),
    },
    {
      id: 'elements',
      title: '联别内容要素控制',
      subtitle: `已选: ${activeCopy.nodes.find((n) => n.id === selectedNodeId)?.name || '未选'}`,
      icon: 'tune',
      badge: `${activeCopy.nodes.length}`,
      onClick: () => handleToggleTab('elements'),
    },
    {
      id: 'fonts',
      title: '点阵字库',
      subtitle:
        fontType === 'hei'
          ? '点阵黑体 (203dpi)'
          : fontType === 'mono'
          ? '等宽针打 (12CPI)'
          : '雅宋衬线 (HighDensity)',
      icon: 'spellcheck',
      badge: fontType.toUpperCase(),
      onClick: () => handleToggleTab('fonts'),
    },
  ];

  const FONTS_LIST: { id: FontType; name: string; tag: string; icon: string; desc: string; sample: string }[] = [
    {
      id: 'hei',
      name: '点阵黑体',
      tag: '203DPI',
      icon: 'format_bold',
      desc: '24×24点阵双字节字模，加热均衡防褪色',
      sample: '桌台[A-08] ¥96',
    },
    {
      id: 'mono',
      name: '等宽针打',
      tag: '12CPI',
      icon: 'pin',
      desc: '专为数字对齐、点阵表格计算优化',
      sample: 'NET: ¥370.80',
    },
    {
      id: 'serif',
      name: '雅宋衬线',
      tag: 'Serif',
      icon: 'menu_book',
      desc: '高对比衬线角，适合餐酒馆品鉴',
      sample: 'BISTRO 19:42',
    },
  ];

  const getPresetIcon = (presetId: string) => {
    switch (presetId) {
      case 'p1':
        return 'diamond';
      case 'p2':
        return 'contrast';
      case 'p3':
        return 'format_align_justify';
      case 'p4':
        return 'crop_portrait';
      case 'p5':
        return 'receipt_long';
      case 'p6':
        return 'wine_bar';
      case 'p7':
        return 'local_cafe';
      case 'p8':
        return 'two_wheeler';
      default:
        return 'style';
    }
  };

  const getNodeIcon = (type: string) => {
    switch (type) {
      case 'BMP':
        return 'photo_size_select_actual';
      case 'TXT':
        return 'title';
      case 'GRID':
        return 'table_chart';
      case 'QR2D':
        return 'qr_code_2';
      case 'BARCODE':
        return 'barcode';
      case 'STAMP':
        return 'confirmation_number';
      default:
        return 'widgets';
    }
  };

  // 过滤后的二级标签容器卡片（从左往右穿透联动）
  const filteredSubtagNodes = activeCopy.nodes.filter((node) => {
    // 穿透筛选：若选定了一级结构分区且未开启 showAllSections，则只显示属于该分区的二级容器
    if (selectedSectionId && !showAllSections) {
      const activeSection = primarySections.find((s) => s.id === selectedSectionId);
      if (activeSection && !activeSection.nodeIds.includes(node.id)) {
        return false;
      }
    }

    if (subtagFilter === 'invert') {
      return (
        node.invertPrint ||
        node.wrapStyle === 'black_invert_banner' ||
        node.wrapStyle === 'vip_black_gold'
      );
    }
    if (subtagFilter === 'graphic') {
      return (
        node.type === 'BMP' ||
        node.type === 'GRID' ||
        node.type === 'QR2D' ||
        node.type === 'STAMP'
      );
    }
    return true;
  });

  // 第一列：经营联别 (7 Copies)
  const renderCopiesColumn = () => (
    <div className="w-[280px] h-full bg-white/95 backdrop-blur-md border border-[#E2E2DF]/90 rounded-2xl p-3.5 shadow-[0_4px_24px_rgba(0,0,0,0.04)] flex flex-col justify-between overflow-y-auto shrink-0">
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px] text-[#5A5854]">layers</span>
            <span className="tabular-nums text-xs font-bold text-[#37352F]">
              经营联别 (7 Copies)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {!isPrimaryTagsOpen && (
              <button
                type="button"
                onClick={() => {
                  printerAudio.playBeep();
                  setIsPrimaryTagsOpen(true);
                  onShowToast('已展开一级结构网格栏');
                }}
                className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#F6F6F4] text-[#5A5854] border border-[#E2E2DF] font-semibold cursor-pointer hover:bg-[#E2E2DF] transition-colors"
                title="展开一级结构网格栏"
              >
                + 一级结构
              </button>
            )}
            {!isSubTagsOpen && (
              <button
                type="button"
                onClick={() => {
                  printerAudio.playBeep();
                  setIsSubTagsOpen(true);
                  onShowToast('已展开二级标签容器网格栏');
                }}
                className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#F6F6F4] text-[#5A5854] border border-[#E2E2DF] font-semibold cursor-pointer hover:bg-[#E2E2DF] transition-colors"
                title="展开二级标签容器网格栏"
              >
                + 二级容器
              </button>
            )}
            <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#F6F6F4] text-[#71767B] font-semibold border border-[#E2E2DF]">
              2列平铺
            </span>
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setShuffleKey((k) => k + 1);
                onShowToast('麻将机推牌重新排列');
              }}
              title="重新播放麻将机顺序推升排牌动画"
              className="flex items-center gap-0.5 tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#5A5854] font-semibold border border-[#E2E2DF] cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[12px]">cached</span>
              排牌
            </button>
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setIsExpanded(false);
              }}
              title="收起整个左侧面板"
              className="text-[#A8A6A1] hover:text-[#5A5854] transition-colors cursor-pointer flex items-center p-0.5"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        {/* 2 列平铺正方形卡片网格 - 麻将机顺序排牌推升透视网格 */}
        <div
          key={`mahjong-grid-${activeCopy.suiteId || 'def'}-${shuffleKey}`}
          style={{ perspective: 1200 }}
          className="grid grid-cols-2 gap-2.5"
        >
          {copies.map((copy, index) => {
            const isActive = copy.id === activeCopyId;
            const cardKey = `copy-${copy.id}`;
            const isHovered = hoveredCardKey === cardKey;

            return (
              <motion.div
                key={copy.id}
                initial={{
                  opacity: 0,
                  y: 36,
                  rotateX: 38,
                  scale: 0.9,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                  rotateX: 0,
                  scale: 1,
                }}
                transition={{
                  type: 'spring',
                  stiffness: 340,
                  damping: 24,
                  mass: 0.8,
                  delay: index * 0.075,
                }}
                onAnimationStart={() => {
                  setTimeout(() => {
                    printerAudio.playMahjongTileClack(index);
                  }, index * 75);
                }}
                className="checkbox-wrapper-16 w-full"
              >
                <label className="checkbox-wrapper block w-full cursor-pointer relative select-none">
                  <input
                    type="checkbox"
                    className="checkbox-input"
                    checked={isActive}
                    onChange={() => {
                      printerAudio.playBeep();
                      onSelectCopy(copy.id);
                      setShowAllSections(false);
                      const sections = getPrimarySections(copy);
                      if (sections.length > 0) {
                        setSelectedSectionId(sections[0].id);
                        if (sections[0].nodeIds.length > 0) {
                          onSelectNode(sections[0].nodeIds[0]);
                        }
                      }
                      onShowToast(`已切换至联别: ${copy.title}，从左往右穿透至一级结构与二级容器`);
                    }}
                    onMouseEnter={() => setHoveredCardKey(cardKey)}
                    onMouseLeave={() => setHoveredCardKey(null)}
                  />
                  <div
                    className={`checkbox-tile w-full h-[126px] min-h-[126px] max-h-[126px] box-border p-2 rounded-2xl flex flex-col justify-between items-center text-center cursor-pointer relative transition duration-normal overflow-hidden ${
                      isActive
                        ? '!border-[#2260ff] !bg-white/85 !backdrop-blur-md shadow-[0_8px_24px_-4px_rgba(34,96,255,0.22),0_4px_12px_rgba(0,0,0,0.06)] ring-2 ring-[#2260ff]/30 text-[#2260ff]'
                        : 'bg-white hover:border-[#2260ff]/70 border-[#E2E2DF] text-[#5A5854] shadow-2xs hover:shadow-md'
                    }`}
                  >
                    {/* 类别层级从左往右穿透：右向浮动穿透徽标 */}
                    {isActive && (
                      <div className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 bg-[#2260ff] text-white rounded-full flex items-center justify-center shadow-xs z-20 pointer-events-none ring-2 ring-white">
                        <span className="material-symbols-outlined text-[11px]">chevron_right</span>
                      </div>
                    )}

                    {/* 顶部标头: 左侧 #编号（留出左侧对勾空间）, 右侧 业务标签 */}
                    <div className="w-full h-4 flex items-center justify-between pointer-events-none shrink-0 pl-6 pr-0.5">
                      <span
                        className={`tabular-nums text-[9px] px-1.5 py-0.2 rounded font-bold leading-none ${
                          isActive
                            ? 'bg-[#2260ff]/10 text-[#2260ff] border border-[#2260ff]/30'
                            : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                        }`}
                      >
                        #{copy.number}
                      </span>
                      <div className="h-4 flex items-center justify-end shrink-0">
                        <span
                          className={`font-sans text-[10px] font-semibold leading-none ${
                            isActive ? 'text-[#2260ff]' : 'text-[#A8A6A1]'
                          }`}
                        >
                          {copy.tag}
                        </span>
                      </div>
                    </div>

                    {/* 居中图标与标题 */}
                    <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-1 w-full px-0.5 overflow-hidden my-0.5">
                      <div className="h-8 flex items-center justify-center shrink-0 checkbox-icon">
                        <CopyBigIcon
                          id={copy.id}
                          isActive={isActive}
                          isHovered={isHovered}
                        />
                      </div>
                      <span
                        className={`text-[11px] font-bold tracking-tight leading-tight line-clamp-1 shrink-0 checkbox-label transition-colors duration-normal ${
                          isActive ? 'text-[#2260ff]' : 'text-[#37352F]'
                        }`}
                      >
                        {copy.title.replace(/^\d+\.\s*/, '')}
                      </span>
                      <span
                        className={`tabular-nums text-[8.5px] leading-none shrink-0 ${
                          isActive ? 'text-[#2260ff]/80 font-medium' : 'text-[#A8A6A1]'
                        }`}
                      >
                        {copy.nodes.length} 个二级容器
                      </span>
                    </div>

                    {/* 底部微小状态与穿透指示 */}
                    <div className="w-full h-4 flex items-center justify-between pt-1 border-t border-[#F6F6F4]/90 text-[8.5px] tabular-nums shrink-0 leading-none">
                      <span className={isActive ? 'text-[#2260ff] font-semibold' : 'text-[#A8A6A1]'}>
                        {isActive ? '正在编辑' : '就绪'}
                      </span>
                      <div className="h-3 flex items-center justify-end shrink-0 leading-none">
                        {isActive ? (
                          <span className="flex items-center gap-0.5 text-[#2260ff] font-bold leading-none">
                            穿透 <span className="material-symbols-outlined text-[11px] leading-none">chevron_right</span>
                          </span>
                        ) : (
                          <span className="text-[#A8A6A1] leading-none">点击切换</span>
                        )}
                      </div>
                    </div>
                  </div>
                </label>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* 底部快速提示 */}
      <div className="mt-2 pt-2 border-t border-[#F6F6F4] flex items-center justify-between text-[9px] tabular-nums text-[#A8A6A1]">
        <span>L1 经营联别体系</span>
        <span className="text-[#244c35] font-medium flex items-center gap-0.5">
          穿透中 <span className="material-symbols-outlined text-[10px]">arrow_forward</span>
        </span>
      </div>
    </div>
  );

  // 第二列（新增列：位于二级标签容器网格之前）：一级结构分区网格 (Primary Tag Sections Grid)
  const renderPrimaryTagsColumn = () => (
    <div className="w-[280px] h-full bg-white/95 backdrop-blur-md border border-[#E2E2DF]/90 rounded-2xl p-3.5 shadow-[0_4px_24px_rgba(0,0,0,0.04)] flex flex-col justify-between overflow-y-auto shrink-0">
      <div className="flex flex-col gap-2.5">
        {/* 顶部标题与操作栏 */}
        <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-[18px] text-[#5A5854]">
              format_list_bulleted
            </span>
            <div className="flex flex-col min-w-0">
              <span className="tabular-nums text-xs font-bold text-[#37352F] truncate">
                一级结构网格
              </span>
              <span className="tabular-nums text-[9px] text-[#8A9096] font-medium truncate flex items-center gap-0.5">
                <span className="text-[#A8A6A1]">↳</span> #{activeCopy.number} {activeCopy.title.replace(/^\d+\.\s*/, '')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setShowAllSections(true);
                setSelectedSectionId(null);
                onShowToast('已展开全量二级容器');
              }}
              className={`tabular-nums text-[9px] px-1.5 py-0.5 rounded border font-semibold cursor-pointer transition-colors ${
                showAllSections || !selectedSectionId
                  ? 'bg-[#E2E2DF] text-[#111827] border-[#D3D1CB] font-bold shadow-2xs'
                  : 'bg-[#F6F6F4] text-[#71767B] hover:text-[#111827] border-[#E2E2DF]'
              }`}
              title="展示全部二级容器"
            >
              全部
            </button>
            <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#eef3fa] text-[#174578] font-semibold border border-[#c9d8ec]/60">
              {primarySections.length} 分区
            </span>
            {/* 收起此列按钮 */}
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setIsPrimaryTagsOpen(false);
                onShowToast('已收起一级结构网格栏');
              }}
              title="收起此栏"
              className="text-[#A8A6A1] hover:text-[#5A5854] transition-colors cursor-pointer flex items-center p-0.5"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        {/* 说明副标 */}
        <div className="flex items-center justify-between text-[9.5px] tabular-nums text-[#8A9096] bg-[#FCFCFB]/80 p-1.5 rounded-xl border border-[#F6F6F4]">
          <span>点击一级分区卡片穿透至二级</span>
          <span className="text-[#5A5854] font-semibold">2列平铺网格</span>
        </div>

        {/* 2 列平铺正方形一级结构分区卡片网格 */}
        <div className="grid grid-cols-2 gap-2.5">
          {primarySections.map((sec) => {
            const isSelected = !showAllSections && selectedSectionId === sec.id;
            const cardKey = `sec-${activeCopy.id}-${sec.id}`;
            const isHovered = hoveredCardKey === cardKey;

            return (
              <button
                key={sec.id}
                type="button"
                onMouseEnter={() => setHoveredCardKey(cardKey)}
                onMouseLeave={() => setHoveredCardKey(null)}
                onClick={() => {
                  printerAudio.playBeep();
                  setShowAllSections(false);
                  setSelectedSectionId(sec.id);
                  if (sec.nodeIds.length > 0) {
                    onSelectNode(sec.nodeIds[0]);
                  }
                  onShowToast(`已穿透至 [${sec.name}]，右栏联动展示对应二级容器`);
                }}
                className={`w-full h-[122px] min-h-[122px] max-h-[122px] box-border p-2 rounded-2xl transition duration-normal border flex flex-col justify-between items-center text-center cursor-pointer relative overflow-hidden ${
                  isSelected
                    ? 'border-[#2260ff] bg-white/85 backdrop-blur-md shadow-[0_8px_24px_-4px_rgba(34,96,255,0.22),0_4px_12px_rgba(0,0,0,0.06)] z-10 ring-2 ring-[#2260ff]/30 text-[#2260ff]'
                    : 'bg-white hover:border-[#2260ff]/70 border-[#E2E2DF] text-[#5A5854] shadow-2xs hover:shadow-md'
                }`}
              >
                {/* 类别层级从左往右穿透：右向浮动穿透徽标 */}
                {isSelected && (
                  <div className="absolute -right-2 top-1/2 -translate-y-1/2 w-4.5 h-4.5 bg-[#37352F] text-white rounded-full flex items-center justify-center shadow-xs z-20 pointer-events-none ring-2 ring-white">
                    <span className="material-symbols-outlined text-[12px]">chevron_right</span>
                  </div>
                )}

                {/* 顶部标头 */}
                <div className="w-full h-4 flex items-center justify-between pointer-events-none shrink-0">
                  <span
                    className={`tabular-nums text-[9px] px-1.5 py-0.2 rounded font-bold leading-none ${
                      isSelected
                        ? 'bg-[#E2E2DF]/80 text-[#37352F] border border-[#D3D1CB]'
                        : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                    }`}
                  >
                    #{sec.tag}
                  </span>
                  <div className="h-4 flex items-center gap-1 shrink-0">
                    <span
                      className={`tabular-nums text-[8.5px] leading-none ${
                        isSelected ? 'text-[#71767B] font-semibold' : 'text-[#A8A6A1]'
                      }`}
                    >
                      {sec.nodeIds.length} 容器
                    </span>
                    {isSelected && (
                      <span className="w-2 h-2 rounded-full bg-[#2b593f] shadow-[0_0_6px_#2b593f]"></span>
                    )}
                  </div>
                </div>

                {/* 居中大图标与名称 */}
                <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-1 w-full px-0.5 overflow-hidden my-0.5">
                  <div className="h-7 flex items-center justify-center shrink-0">
                    <motion.span
                      animate={
                        isHovered
                          ? {
                              scale: 1.15,
                              y: -2,
                              transition: { type: 'spring', stiffness: 350, damping: 15 },
                            }
                          : {
                              scale: 1,
                              y: 0,
                              transition: { duration: 0.25, ease: 'easeOut' },
                            }
                      }
                      className={`material-symbols-outlined text-[26px] leading-none select-none inline-block origin-center transform-gpu ${
                        isSelected ? 'text-[#37352F]' : 'text-[#5A5854]'
                      }`}
                    >
                      {sec.icon}
                    </motion.span>
                  </div>
                  <span className="text-[11px] font-bold tracking-tight leading-tight line-clamp-1 text-[#37352F] shrink-0">
                    {sec.name}
                  </span>
                  <span
                    className={`text-[8.5px] truncate w-full tabular-nums leading-none shrink-0 ${
                      isSelected ? 'text-[#8A9096]' : 'text-[#A8A6A1]'
                    }`}
                  >
                    {sec.desc}
                  </span>
                </div>

                {/* 底部微小状态与穿透指示 */}
                <div className="w-full h-4 flex items-center justify-between pt-1 border-t border-[#F6F6F4] text-[8.5px] tabular-nums shrink-0 leading-none">
                  <span className={isSelected ? 'text-[#244c35] font-semibold' : 'text-[#A8A6A1]'}>
                    {isSelected ? '已穿透' : '点击穿透'}
                  </span>
                  <div className="h-3 flex items-center justify-end shrink-0 leading-none">
                    {isSelected ? (
                      <span className="flex items-center gap-0.5 text-[#5A5854] font-bold leading-none">
                        穿透 <span className="material-symbols-outlined text-[10px] leading-none">chevron_right</span>
                      </span>
                    ) : (
                      <span className="text-[#A8A6A1] leading-none">待选</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 底部硬件修饰状态 */}
      <div className="mt-2 pt-2 border-t border-[#F6F6F4] flex items-center justify-between text-[9px] tabular-nums text-[#A8A6A1]">
        <span>L2 一级结构层级</span>
        <span className="text-[#244c35] font-medium flex items-center gap-0.5">
          穿透中 <span className="material-symbols-outlined text-[10px]">arrow_forward</span>
        </span>
      </div>
    </div>
  );

  // 第三列：二级标签容器卡片网格 (Secondary Tag Containers Grid)
  const renderSubtagsColumn = () => (
    <div className="w-[290px] h-full bg-white/95 backdrop-blur-md border border-[#E2E2DF]/90 rounded-2xl p-3.5 shadow-[0_4px_24px_rgba(0,0,0,0.04)] flex flex-col justify-between overflow-y-auto shrink-0">
      <div className="flex flex-col gap-2.5">
        {/* 顶部标题与状态 */}
        <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-[18px] text-[#5A5854]">
              dashboard_customize
            </span>
            <div className="flex flex-col min-w-0">
              <span className="tabular-nums text-xs font-bold text-[#37352F] truncate">
                二级标签容器网格
              </span>
              <span className="tabular-nums text-[9px] text-[#8A9096] font-medium truncate flex items-center gap-0.5">
                <span className="text-[#A8A6A1]">↳</span>
                {activeSection && !showAllSections
                  ? `[${activeSection.name}] 包含`
                  : `[全部结构] 包含`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span className="tabular-nums text-[9px] px-1.5 py-0.5 rounded bg-[#edf3ec] text-[#244c35] font-semibold border border-[#c4dcbc]/60">
              {filteredSubtagNodes.length} 容器
            </span>

            {/* 收起此二级栏 */}
            <button
              type="button"
              onClick={() => {
                printerAudio.playBeep();
                setIsSubTagsOpen(false);
                onShowToast('已收起二级容器网格栏');
              }}
              title="收起此栏"
              className="text-[#A8A6A1] hover:text-[#5A5854] transition-colors cursor-pointer flex items-center p-0.5"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        {/* 快速分类筛选 Filter Chips */}
        <div className="flex items-center gap-1 bg-[#F6F6F4]/90 p-1 rounded-xl border border-[#E2E2DF]/60">
          <button
            type="button"
            onClick={() => setSubtagFilter('all')}
            className={`flex-1 py-1 text-[9.5px] tabular-nums rounded-lg transition cursor-pointer text-center font-semibold ${
              subtagFilter === 'all'
                ? 'bg-white text-[#37352F] shadow-2xs border border-[#D3D1CB]'
                : 'text-[#8A9096] hover:text-[#37352F]'
            }`}
          >
            全部 ({filteredSubtagNodes.length})
          </button>
          <button
            type="button"
            onClick={() => setSubtagFilter('invert')}
            className={`flex-1 py-1 text-[9.5px] tabular-nums rounded-lg transition cursor-pointer text-center font-semibold ${
              subtagFilter === 'invert'
                ? 'bg-white text-[#37352F] shadow-2xs border border-[#D3D1CB]'
                : 'text-[#8A9096] hover:text-[#37352F]'
            }`}
          >
            反白通栏
          </button>
          <button
            type="button"
            onClick={() => setSubtagFilter('graphic')}
            className={`flex-1 py-1 text-[9.5px] tabular-nums rounded-lg transition cursor-pointer text-center font-semibold ${
              subtagFilter === 'graphic'
                ? 'bg-white text-[#37352F] shadow-2xs border border-[#D3D1CB]'
                : 'text-[#8A9096] hover:text-[#37352F]'
            }`}
          >
            图形/表格
          </button>
        </div>

        {/* 2 列平铺正方形容器卡片网格 */}
        <div className="grid grid-cols-2 gap-2.5">
          {filteredSubtagNodes.map((node) => {
            const isSelected = node.id === selectedNodeId;
            const cardKey = `subtag-${activeCopy.id}-${node.id}`;
            const isHovered = hoveredCardKey === cardKey;

            return (
              <div
                key={node.id}
                onMouseEnter={() => setHoveredCardKey(cardKey)}
                onMouseLeave={() => setHoveredCardKey(null)}
                onClick={() => {
                  printerAudio.playBeep();
                  onSelectNode(node.id);
                  onShowToast(`已选中容器: [${node.name}] (${getContainerWrapLabel(node.wrapStyle)})`);
                }}
                className={`w-full h-[122px] min-h-[122px] max-h-[122px] box-border p-2 rounded-2xl border transition duration-normal flex flex-col justify-between items-center text-center relative cursor-pointer overflow-hidden ${
                  isSelected
                    ? 'border-[#2260ff] bg-white/85 backdrop-blur-md shadow-[0_8px_24px_-4px_rgba(34,96,255,0.22),0_4px_12px_rgba(0,0,0,0.06)] z-10 ring-2 ring-[#2260ff]/30 text-[#2260ff]'
                    : 'bg-white hover:border-[#2260ff]/70 border-[#E2E2DF] text-[#5A5854] shadow-2xs hover:shadow-md'
                }`}
              >
                {/* 顶部微型标头 */}
                <div className="w-full h-4 flex items-center justify-between pointer-events-none shrink-0">
                  <span
                    className={`tabular-nums text-[9px] px-1.5 py-0.2 rounded font-bold leading-none ${
                      isSelected
                        ? 'bg-[#E2E2DF]/80 text-[#37352F] border border-[#D3D1CB]'
                        : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                    }`}
                  >
                    #{node.type}
                  </span>

                  <div className="h-4 flex items-center gap-1 shrink-0">
                    <span
                      className={`text-[8px] px-1 py-0.2 rounded font-sans leading-none ${
                        isSelected ? 'text-[#8A9096]' : 'text-[#A8A6A1]'
                      }`}
                    >
                      {getContainerWrapLabel(node.wrapStyle)}
                    </span>
                    {isSelected && (
                      <span className="w-2 h-2 rounded-full bg-[#2b593f] shadow-[0_0_6px_#2b593f]"></span>
                    )}
                  </div>
                </div>

                {/* 居中大图标与容器名 */}
                <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-0.5 w-full px-0.5 overflow-hidden my-0.5">
                  <div className="h-7 flex items-center justify-center shrink-0">
                    <motion.span
                      animate={
                        isHovered
                          ? {
                              scale: 1.15,
                              y: -2,
                              transition: { type: 'spring', stiffness: 350, damping: 15 },
                            }
                          : {
                              scale: 1,
                              y: 0,
                              transition: { duration: 0.25, ease: 'easeOut' },
                            }
                      }
                      className={`material-symbols-outlined text-[24px] leading-none select-none inline-block origin-center transform-gpu ${
                        isSelected ? 'text-[#37352F]' : 'text-[#5A5854]'
                      }`}
                    >
                      {getNodeIcon(node.type)}
                    </motion.span>
                  </div>
                  <span className="text-[11px] font-bold truncate w-full tracking-tight text-[#37352F] leading-tight shrink-0">
                    {node.name}
                  </span>
                  <span
                    className={`text-[8.5px] truncate w-full tabular-nums leading-none shrink-0 ${
                      isSelected ? 'text-[#8A9096]' : 'text-[#A8A6A1]'
                    }`}
                  >
                    {node.text}
                  </span>
                </div>

                {/* 底部硬件修饰符切换 (GS B 反白 / ESC E 粗体) */}
                <div className="w-full h-4 flex items-center justify-between pt-1 border-t border-[#F6F6F4] text-[8px] tabular-nums shrink-0 leading-none">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      printerAudio.playBeep();
                      onToggleNodeInvert(node.id);
                    }}
                    title="切换 GS B 反显打印"
                    className={`px-1 py-0.5 rounded transition-colors cursor-pointer ${
                      node.invertPrint
                        ? 'bg-[#E2E2DF] text-[#37352F] font-semibold border border-[#D3D1CB]'
                        : 'bg-white hover:bg-[#FCFCFB] text-[#71767B] border border-[#E2E2DF]'
                    }`}
                  >
                    {node.invertPrint ? 'GS B反白' : '正显'}
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      printerAudio.playBeep();
                      onToggleNodeStrike(node.id);
                    }}
                    title="切换 ESC E 加粗打印"
                    className={`px-1 py-0.5 rounded transition-colors cursor-pointer ${
                      node.doubleStrike
                        ? 'bg-[#E2E2DF] text-[#37352F] font-semibold border border-[#D3D1CB]'
                        : 'bg-white hover:bg-[#FCFCFB] text-[#71767B] border border-[#E2E2DF]'
                    }`}
                  >
                    {node.doubleStrike ? 'ESC E粗体' : '常规'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 底部小提示 */}
      <div className="mt-2 pt-2 border-t border-[#F6F6F4] flex items-center justify-between text-[9px] tabular-nums text-[#A8A6A1]">
        <span>L3 二级标签容器</span>
        <span className="text-[#244c35] font-medium">● 终端构件就绪</span>
      </div>
    </div>
  );

  return (
    <aside className="flex flex-row items-stretch gap-2.5 shrink-0 select-none z-30">
      {/* 1. 左侧竖向导航 Rail (Vertical Dock Bar) */}
      <div
        onMouseMove={(e) => mouseY.set(e.pageY)}
        onMouseLeave={() => mouseY.set(Infinity)}
        className="flex flex-col items-center justify-between py-3 px-1.5 bg-white/95 backdrop-blur-md rounded-2xl border border-[#E2E2DF]/90 shadow-[0_4px_20px_rgba(0,0,0,0.04)] h-full min-h-[580px]"
      >
        {/* 顶部标签 */}
        <div className="flex flex-col items-center gap-1 mb-2">
          <span className="tabular-nums text-[9px] text-[#A8A6A1] font-bold uppercase tracking-wider -rotate-90 origin-center my-2">
            DOCK
          </span>
          <div className="w-4 h-0.5 bg-[#E2E2DF] rounded-full"></div>
        </div>

        {/* 4 个竖向导航纯图标按钮 */}
        <div className="flex flex-col items-center gap-3.5 my-auto">
          {dockNavItems.map((item) => (
            <VerticalDockRailItem
              key={item.id}
              item={item}
              mouseY={mouseY}
              isActive={isExpanded && item.id === activeTab}
            />
          ))}
        </div>

        {/* 底部展开/折叠切换按钮 */}
        <div className="flex flex-col items-center gap-1.5 mt-2 pt-2 border-t border-[#F6F6F4]">
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              setIsExpanded((prev) => !prev);
            }}
            title={isExpanded ? '收起左侧面板' : '展开左侧面板'}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#A8A6A1] hover:text-[#37352F] hover:bg-[#F6F6F4] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">
              {isExpanded ? 'chevron_left' : 'chevron_right'}
            </span>
          </button>
        </div>
      </div>

      {/* 2. 左侧展开式内容面板 (Vertical Content Panels) */}
      <AnimatePresence mode="wait">
        {isExpanded && (
          <motion.div
            key={`left-panel-${activeTab}`}
            initial={{ opacity: 0, x: -16, width: 0 }}
            animate={{
              opacity: 1,
              x: 0,
              width: 'auto',
              transition: {
                type: 'spring',
                stiffness: 280,
                damping: 26,
              },
            }}
            exit={{
              opacity: 0,
              x: -16,
              width: 0,
              transition: { duration: 0.18, ease: 'easeInOut' },
            }}
            className="overflow-hidden flex flex-row items-stretch gap-2.5 h-full min-h-[580px]"
          >
            {/* Tab 1: 经营联别体系 (7 Copies) + 一级结构网格 (新增列) + 二级标签容器网格 */}
            {activeTab === 'copies' && (
              <div className="flex flex-col gap-2 h-full">
                {/* 类别层级是从左往右穿透: 全局层级穿透导览指示条 */}
                <div className="flex items-center justify-between px-3 py-1.5 bg-white/95 backdrop-blur-md rounded-xl border border-[#E2E2DF]/90 shadow-[0_2px_8px_rgba(0,0,0,0.02)] text-[10.5px] tabular-nums text-[#71767B] shrink-0">
                  <div className="flex items-center gap-1.5 overflow-hidden">
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#F6F6F4] text-[#5A5854] font-bold border border-[#E2E2DF] shrink-0">
                      层级穿透
                    </span>
                    <div className="flex items-center gap-1 font-semibold text-[#37352F] truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1c5598] shrink-0"></span>
                      <span className="text-[#A8A6A1] text-[9px]">L1</span>
                      <span className="truncate">{activeCopy.title.replace(/^\d+\.\s*/, '')}</span>
                    </div>
                    <span className="material-symbols-outlined text-[13px] text-[#A8A6A1] shrink-0">chevron_right</span>
                    <div className="flex items-center gap-1 font-semibold text-[#37352F] truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1c5598] shrink-0"></span>
                      <span className="text-[#A8A6A1] text-[9px]">L2</span>
                      <span className="truncate">{activeSection ? activeSection.name : (showAllSections ? '全量结构' : '未定结构')}</span>
                    </div>
                    <span className="material-symbols-outlined text-[13px] text-[#A8A6A1] shrink-0">chevron_right</span>
                    <div className="flex items-center gap-1 font-semibold text-[#37352F] truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#4d7a45] shrink-0"></span>
                      <span className="text-[#A8A6A1] text-[9px]">L3</span>
                      <span className="truncate">{activeCopy.nodes.find((n) => n.id === selectedNodeId)?.name || `${filteredSubtagNodes.length}个二级容器`}</span>
                    </div>
                  </div>

                  <span className="text-[9px] text-[#A8A6A1] tabular-nums shrink-0 hidden sm:inline-block">
                    从左往右穿透联动
                  </span>
                </div>

                <div className="flex flex-row items-stretch gap-2.5 flex-1 min-h-0">
                  {/* 1. 经营联别 7 Copies (居左) */}
                  {renderCopiesColumn()}

                  {/* 2. 一级结构网格 (新增列：位于二级标签容器网格之前) */}
                  {isPrimaryTagsOpen && renderPrimaryTagsColumn()}

                  {/* 3. 二级标签容器网格 */}
                  {isSubTagsOpen && renderSubtagsColumn()}
                </div>
              </div>
            )}

            {/* Tab 2: 美学预设库 (8 Presets) */}
            {activeTab === 'presets' && (
              <div className="w-[320px] h-full bg-white/95 backdrop-blur-md border border-[#E2E2DF]/90 rounded-2xl p-3.5 shadow-[0_4px_24px_rgba(0,0,0,0.04)] flex flex-col justify-between overflow-y-auto">
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-[#5A5854]">
                        grid_view
                      </span>
                      <span className="tabular-nums text-xs font-bold text-[#37352F]">
                        美学预设库 (8)
                      </span>
                    </div>
                    <div className="flex items-center gap-2 tabular-nums text-[10px]">
                      <button
                        type="button"
                        onClick={onSavePreset}
                        className="text-[#8A9096] hover:text-[#111827] font-medium transition-colors cursor-pointer"
                      >
                        另存
                      </button>
                      <span className="text-[#D3D1CB]">/</span>
                      <button
                        type="button"
                        onClick={onResetPreset}
                        className="text-[#8A9096] hover:text-[#111827] font-medium transition-colors cursor-pointer"
                      >
                        重置
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          printerAudio.playBeep();
                          setIsExpanded(false);
                        }}
                        title="收起面板"
                        className="text-[#A8A6A1] hover:text-[#5A5854] transition-colors cursor-pointer flex items-center ml-1"
                      >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                      </button>
                    </div>
                  </div>

                  {/* 2 列平铺预设卡片网格 */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {presets.map((preset) => {
                      const isActive = preset.id === activePresetId;
                      const cardKey = `preset-${preset.id}`;
                      const isHovered = hoveredCardKey === cardKey;

                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onMouseEnter={() => setHoveredCardKey(cardKey)}
                          onMouseLeave={() => setHoveredCardKey(null)}
                          onClick={() => {
                            printerAudio.playBeep();
                            onSelectPreset(preset.id);
                          }}
                          className={`aspect-square p-2.5 rounded-2xl transition duration-normal border flex flex-col justify-between items-center text-center cursor-pointer relative overflow-hidden ${
                            isActive
                              ? 'border-[#2260ff] bg-white/85 backdrop-blur-md shadow-[0_8px_24px_-4px_rgba(34,96,255,0.22),0_4px_12px_rgba(0,0,0,0.06)] z-10 ring-2 ring-[#2260ff]/30 text-[#2260ff]'
                              : 'bg-white hover:border-[#2260ff]/70 border-[#E2E2DF] text-[#5A5854] shadow-2xs hover:shadow-md'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between">
                            <span
                              className={`tabular-nums text-[9px] px-1.5 py-0.5 rounded font-bold ${
                                isActive
                                  ? 'bg-[#E2E2DF]/80 text-[#37352F] border border-[#D3D1CB]'
                                  : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                              }`}
                            >
                              {preset.fontType.toUpperCase()}
                            </span>
                            {isActive && (
                              <span className="w-2 h-2 rounded-full bg-[#2b593f] shrink-0 shadow-[0_0_6px_#2b593f]"></span>
                            )}
                          </div>

                          <div className="flex flex-col items-center gap-1 my-auto w-full px-0.5">
                            <motion.span
                              animate={
                                isHovered
                                  ? {
                                      scale: 1.15,
                                      y: -2,
                                      transition: { type: 'spring', stiffness: 350, damping: 15 },
                                    }
                                  : {
                                      scale: 1,
                                      y: 0,
                                      transition: { duration: 0.25, ease: 'easeOut' },
                                    }
                              }
                              className={`material-symbols-outlined text-[32px] leading-none select-none inline-block origin-center transform-gpu ${
                                isActive ? 'text-[#37352F]' : 'text-[#5A5854]'
                              }`}
                            >
                              {getPresetIcon(preset.id)}
                            </motion.span>
                            <span className="text-[12px] font-bold tracking-tight leading-snug line-clamp-1 text-[#37352F]">
                              {preset.name}
                            </span>
                          </div>

                          <span
                            className={`text-[9px] tracking-wide truncate w-full ${
                              isActive ? 'text-[#8A9096] font-semibold' : 'text-[#A8A6A1] font-normal'
                            }`}
                          >
                            {preset.desc.split('·')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: 联别内容要素控制 */}
            {activeTab === 'elements' && (
              <div className="w-[320px] h-full bg-white/95 backdrop-blur-md border border-[#E2E2DF]/90 rounded-2xl p-3.5 shadow-[0_4px_24px_rgba(0,0,0,0.04)] flex flex-col justify-between overflow-y-auto">
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-[#5A5854]">tune</span>
                      <span className="tabular-nums text-xs font-bold text-[#37352F] truncate max-w-[170px]">
                        要素 · {activeCopy.title.replace(/^\d+\.\s*/, '')}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="tabular-nums text-[9px] text-[#A8A6A1]">
                        {activeCopy.nodes.length} 个
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          printerAudio.playBeep();
                          setIsExpanded(false);
                        }}
                        title="收起面板"
                        className="text-[#A8A6A1] hover:text-[#5A5854] transition-colors cursor-pointer flex items-center p-0.5"
                      >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                      </button>
                    </div>
                  </div>

                  {/* 2 列平铺要素卡片 */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {activeCopy.nodes.map((node) => {
                      const isSelected = node.id === selectedNodeId;
                      const isEditing = editingNodeId === node.id;
                      const cardKey = `node-${node.id}`;
                      const isHovered = hoveredCardKey === cardKey;

                      return (
                        <div
                          key={node.id}
                          onMouseEnter={() => setHoveredCardKey(cardKey)}
                          onMouseLeave={() => setHoveredCardKey(null)}
                          onClick={() => onSelectNode(node.id)}
                          className={`aspect-square p-2.5 rounded-2xl border transition duration-normal flex flex-col justify-between items-center text-center relative cursor-pointer overflow-hidden ${
                            isSelected
                              ? 'border-[#2260ff] bg-white/85 backdrop-blur-md shadow-[0_8px_24px_-4px_rgba(34,96,255,0.22),0_4px_12px_rgba(0,0,0,0.06)] z-10 ring-2 ring-[#2260ff]/30 text-[#2260ff]'
                              : 'bg-white hover:border-[#2260ff]/70 border-[#E2E2DF] text-[#5A5854] shadow-2xs hover:shadow-md'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between pointer-events-none">
                            <span
                              className={`tabular-nums text-[9px] px-1.5 py-0.5 rounded font-bold ${
                                isSelected ? 'bg-[#E2E2DF]/80 text-[#37352F] border border-[#D3D1CB]' : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                              }`}
                            >
                              #{node.type}
                            </span>
                            {isSelected && (
                              <span className="w-2 h-2 rounded-full bg-[#2b593f] shadow-[0_0_6px_#2b593f]"></span>
                            )}
                          </div>

                          {isEditing ? (
                            <div
                              className="flex flex-col items-center gap-1 w-full my-auto px-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                value={quickInput}
                                onChange={(e) => setQuickInput(e.target.value)}
                                className="w-full bg-[#FCFCFB] text-[#37352F] tabular-nums text-[9px] px-1 py-0.5 rounded border border-[#D3D1CB] focus:outline-none text-center"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateNodeText(node.id, quickInput);
                                  setEditingNodeId(null);
                                  onShowToast(`已更新 [${node.name}] 文案`);
                                }}
                                className="bg-[#2b593f] text-white px-2 py-0.5 rounded tabular-nums text-[8px] font-semibold cursor-pointer"
                              >
                                保存
                              </button>
                            </div>
                          ) : (
                            <div
                              className="flex flex-col items-center gap-1 my-auto w-full px-0.5 cursor-pointer"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectNode(node.id);
                                setEditingNodeId(node.id);
                                setQuickInput(node.text);
                              }}
                              title="点击快速修改文案"
                            >
                              <motion.span
                                animate={
                                  isHovered
                                    ? {
                                        scale: 1.15,
                                        y: -2,
                                        transition: { type: 'spring', stiffness: 350, damping: 15 },
                                      }
                                    : {
                                        scale: 1,
                                        y: 0,
                                        transition: { duration: 0.25, ease: 'easeOut' },
                                      }
                                }
                                className={`material-symbols-outlined text-[30px] leading-none select-none inline-block origin-center transform-gpu ${
                                  isSelected ? 'text-[#37352F]' : 'text-[#5A5854]'
                                }`}
                              >
                                {getNodeIcon(node.type)}
                              </motion.span>
                              <span className="text-[11px] font-bold truncate w-full text-[#37352F]">
                                {node.name}
                              </span>
                            </div>
                          )}

                          <div className="w-full flex items-center justify-between pt-1 border-t border-[#F6F6F4] text-[8.5px] tabular-nums">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                printerAudio.playBeep();
                                onToggleNodeInvert(node.id);
                              }}
                              className={`px-1 py-0.5 rounded transition-colors cursor-pointer ${
                                node.invertPrint
                                  ? 'bg-[#E2E2DF] text-[#37352F] font-semibold border border-[#D3D1CB]'
                                  : 'bg-white hover:bg-[#FCFCFB] text-[#71767B] border border-[#E2E2DF]'
                              }`}
                            >
                              {node.invertPrint ? '反白' : '正显'}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                printerAudio.playBeep();
                                onToggleNodeStrike(node.id);
                              }}
                              className={`px-1 py-0.5 rounded transition-colors cursor-pointer ${
                                node.doubleStrike
                                  ? 'bg-[#E2E2DF] text-[#37352F] font-semibold border border-[#D3D1CB]'
                                  : 'bg-white hover:bg-[#FCFCFB] text-[#71767B] border border-[#E2E2DF]'
                              }`}
                            >
                              {node.doubleStrike ? '粗体' : '常规'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: 点阵字库 */}
            {activeTab === 'fonts' && (
              <div className="w-[320px] h-full bg-white/95 backdrop-blur-md border border-[#E2E2DF]/90 rounded-2xl p-3.5 shadow-[0_4px_24px_rgba(0,0,0,0.04)] flex flex-col justify-between overflow-y-auto">
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-[#5A5854]">
                        spellcheck
                      </span>
                      <span className="tabular-nums text-xs font-bold text-[#37352F]">
                        点阵字库选择
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="tabular-nums text-[9px] text-[#A8A6A1]">3 种字模</span>
                      <button
                        type="button"
                        onClick={() => {
                          printerAudio.playBeep();
                          setIsExpanded(false);
                        }}
                        title="收起面板"
                        className="text-[#A8A6A1] hover:text-[#5A5854] transition-colors cursor-pointer flex items-center p-0.5"
                      >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {FONTS_LIST.map((f) => {
                      const isActive = fontType === f.id;
                      const cardKey = `font-${f.id}`;
                      const isHovered = hoveredCardKey === cardKey;

                      return (
                        <button
                          key={f.id}
                          type="button"
                          onMouseEnter={() => setHoveredCardKey(cardKey)}
                          onMouseLeave={() => setHoveredCardKey(null)}
                          onClick={() => {
                            printerAudio.playBeep();
                            setFontType(f.id);
                            onShowToast(`已切换点阵字库: ${f.name}`);
                          }}
                          className={`p-3 rounded-2xl transition duration-normal border flex flex-col gap-2 text-left cursor-pointer relative overflow-hidden ${
                            isActive
                              ? 'border-[#2260ff] bg-white/85 backdrop-blur-md shadow-[0_8px_24px_-4px_rgba(34,96,255,0.22),0_4px_12px_rgba(0,0,0,0.06)] z-10 ring-2 ring-[#2260ff]/30 text-[#2260ff]'
                              : 'bg-white hover:border-[#2260ff]/70 border-[#E2E2DF] text-[#5A5854] shadow-2xs hover:shadow-md'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="material-symbols-outlined text-[22px] text-[#5A5854]">
                                {f.icon}
                              </span>
                              <span className="text-[13px] font-bold text-[#37352F]">{f.name}</span>
                            </div>
                            <span
                              className={`tabular-nums text-[9px] px-1.5 py-0.5 rounded font-bold ${
                                isActive
                                  ? 'bg-[#E2E2DF]/80 text-[#37352F] border border-[#D3D1CB]'
                                  : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                              }`}
                            >
                              #{f.tag}
                            </span>
                          </div>

                          <p
                            className={`text-[10px] leading-relaxed ${
                              isActive ? 'text-[#8A9096]' : 'text-[#8A9096]'
                            }`}
                          >
                            {f.desc}
                          </p>

                          <div
                            className={`tabular-nums text-[11px] p-2 rounded-lg border font-semibold text-center ${
                              isActive
                                ? 'bg-[#F6F6F4]/90 border-[#D3D1CB] text-[#37352F]'
                                : 'bg-[#FCFCFB] border-[#E2E2DF] text-[#5A5854]'
                            }`}
                          >
                            {f.sample}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
};
