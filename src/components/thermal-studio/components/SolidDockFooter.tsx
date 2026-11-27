import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ReceiptCopy,
  AestheticPreset,
  FontType,
  MechanicalSettings,
} from '../types/receipt';
import { BottomDockBar, DockItemData } from './BottomDock';
import { CopyBigIcon } from './CopyBigIcon';
import { printerAudio } from '../utils/audio';

export type DockTab = 'copies' | 'presets' | 'elements' | 'fonts';

interface SolidDockFooterProps {
  activeTab: DockTab;
  setActiveTab: (tab: DockTab) => void;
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

export const SolidDockFooter: React.FC<SolidDockFooterProps> = ({
  activeTab,
  setActiveTab,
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
  // 折叠开关状态：默认折叠或根据点击触发
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [quickInput, setQuickInput] = useState('');

  // 悬停动画状态跟踪：用于卡片大图标的悬停激活动效与悬停结束后的恢复静默
  const [hoveredCardKey, setHoveredCardKey] = useState<string | null>(null);

  // 点击 Dock 纯图标时切换折叠或切换面板
  const handleToggleTab = (tab: DockTab) => {
    if (activeTab === tab) {
      // 再次点击同个图标，触发折叠/展开开关
      setIsExpanded((prev) => !prev);
    } else {
      setActiveTab(tab);
      setIsExpanded(true);
    }
  };

  // 4 个主要 Dock 入口纯图标导航配置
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
      badge: '7',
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

  // Helper for preset icons
  const getPresetIcon = (presetId: string) => {
    switch (presetId) {
      case 'p1':
        return 'diamond'; // 居中殿堂
      case 'p2':
        return 'contrast'; // 反白先锋
      case 'p3':
        return 'format_align_justify'; // 极致紧凑
      case 'p4':
        return 'crop_portrait'; // 巨幕极简
      case 'p5':
        return 'receipt_long'; // 传统账单
      case 'p6':
        return 'wine_bar'; // 小资餐吧
      case 'p7':
        return 'local_cafe'; // 精品咖啡
      case 'p8':
        return 'two_wheeler'; // 外卖骑手
      default:
        return 'style';
    }
  };

  // Helper for element node icons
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
        return 'data_object';
    }
  };

  return (
    <footer className="mt-auto bg-transparent border-none flex flex-col shrink-0 select-none pb-3 z-40">
      {/* 
        1. 顶部：卡片容器悬浮显示（带 AnimatePresence 折叠/展开平滑动画）
        2. 底部：图标层作为独立的浮岛触发容器，点击任意图标可触发展开/折叠收起
      */}

      {/* 1. 折叠式卡片容器（增加了展开折叠动画、统一大图标、悬停动效与静止收敛） */}
      <AnimatePresence mode="wait">
        {isExpanded && (
          <motion.div
            key="floating-card-wrapper"
            initial={{ opacity: 0, y: 22, scale: 0.96 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: {
                type: 'spring',
                stiffness: 280,
                damping: 24,
                mass: 0.8,
              },
            }}
            exit={{
              opacity: 0,
              y: 20,
              scale: 0.95,
              transition: { duration: 0.2, ease: 'easeInOut' },
            }}
            className="w-full flex justify-center pt-2 pb-2.5 px-4 bg-transparent pointer-events-none"
          >
            <div
              className="w-full max-w-full md:w-1/3 min-w-[340px] bg-white/95 backdrop-blur-md border border-[#E2E2DF]/90 rounded-3xl p-4 shadow-[0_12px_36px_-6px_rgba(0,0,0,0.08),0_4px_16px_-2px_rgba(0,0,0,0.03)] flex flex-col transition pointer-events-auto"
            >
              {/* 1. 经营联别体系 */}
              {activeTab === 'copies' && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-[#5A5854]">layers</span>
                      <span className="tabular-nums text-xs font-bold text-[#37352F]">
                        经营联别体系 (7 Copies)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-[10px] px-2 py-0.5 rounded-md bg-[#F6F6F4] border border-[#E2E2DF] text-[#5A5854] font-semibold">
                        统一平铺 · 1排3列
                      </span>
                      {/* 折叠收起按钮 */}
                      <button
                        type="button"
                        onClick={() => {
                          printerAudio.playBeep();
                          setIsExpanded(false);
                        }}
                        title="收起容器"
                        className="text-[#A8A6A1] hover:text-[#5A5854] transition-colors cursor-pointer flex items-center"
                      >
                        <span className="material-symbols-outlined text-[18px]">expand_more</span>
                      </button>
                    </div>
                  </div>

                  {/* 统一平铺正方形大图标网格：严格还原用户截图设计 */}
                  <div className="grid grid-cols-3 gap-3" style={{ perspective: 1200 }}>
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
                            rotateX: 35,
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
                            stiffness: 350,
                            damping: 24,
                            mass: 0.8,
                            delay: index * 0.065,
                          }}
                          onAnimationStart={() => {
                            setTimeout(() => {
                              printerAudio.playMahjongTileClack(index);
                            }, index * 65);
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
                                onShowToast(`已切换至联别: ${copy.title}`);
                              }}
                              onMouseEnter={() => setHoveredCardKey(cardKey)}
                              onMouseLeave={() => setHoveredCardKey(null)}
                            />
                            <div
                              className={`checkbox-tile w-full h-[142px] min-h-[142px] max-h-[142px] box-border p-3 rounded-[22px] flex flex-col justify-between items-center text-center cursor-pointer relative transition duration-normal overflow-hidden ${
                                isActive
                                  ? '!border-[#2260ff] !bg-white/85 !backdrop-blur-md shadow-[0_8px_24px_-4px_rgba(34,96,255,0.22),0_4px_12px_rgba(0,0,0,0.06)] ring-2 ring-[#2260ff]/30 text-[#2260ff]'
                                  : 'bg-white hover:border-[#2260ff]/70 border-[#E2E2DF] text-[#5A5854] shadow-2xs hover:shadow-md'
                              }`}
                            >
                              {/* 顶部微型标头: 左侧 #编号 (避让勾选圆圈), 右侧 业务标签 */}
                              <div className="w-full h-4.5 flex items-center justify-between pointer-events-none shrink-0 pl-6.5 pr-0.5">
                                <span
                                  className={`tabular-nums text-[10px] px-1.5 py-0.5 rounded-md font-bold leading-none ${
                                    isActive
                                      ? 'bg-[#2260ff]/10 text-[#2260ff] border border-[#2260ff]/30'
                                      : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                                  }`}
                                >
                                  #{copy.number}
                                </span>

                                <div className="h-4 flex items-center justify-end shrink-0">
                                  <span
                                    className={`font-sans text-[11px] font-semibold leading-none ${
                                      isActive ? 'text-[#2260ff]' : 'text-[#A8A6A1]'
                                    }`}
                                  >
                                    {copy.tag}
                                  </span>
                                </div>
                              </div>

                              {/* 居中：重新设计的高清大图标与悬停微动画 */}
                              <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-1.5 w-full px-0.5 overflow-hidden my-0.5">
                                <div className="h-9 flex items-center justify-center shrink-0 checkbox-icon">
                                  <CopyBigIcon
                                    id={copy.id}
                                    isActive={isActive}
                                    isHovered={isHovered}
                                  />
                                </div>
                                <span
                                  className={`text-[12.5px] font-bold tracking-tight leading-snug line-clamp-1 shrink-0 checkbox-label transition-colors duration-normal ${
                                    isActive ? 'text-[#2260ff]' : 'text-[#37352F]'
                                  }`}
                                >
                                  {copy.title.replace(/^\d+\.\s*/, '')}
                                </span>
                              </div>

                              {/* 底部微小状态 (正在编辑 / 就绪 / 硬件自检) */}
                              <div className="w-full h-4 flex items-center justify-center border-t border-[#F6F6F4]/90 pt-1 shrink-0 leading-none">
                                <span
                                  className={`text-[10px] tracking-wide leading-none ${
                                    isActive ? 'text-[#2260ff] font-semibold' : 'text-[#A8A6A1] font-normal'
                                  }`}
                                >
                                  {isActive ? '正在编辑' : copy.tag === '测试' ? '硬件自检' : '就绪'}
                                </span>
                              </div>
                            </div>
                          </label>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. 美学预设库 (8 Presets) */}
              {activeTab === 'presets' && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-black">
                        grid_view
                      </span>
                      <span className="tabular-nums text-xs font-bold text-black">
                        美学预设库 (8 Presets)
                      </span>
                    </div>
                    <div className="flex items-center gap-2 tabular-nums text-[11px]">
                      <button
                        type="button"
                        onClick={onSavePreset}
                        className="text-[#8A9096] hover:text-black font-medium transition-colors cursor-pointer"
                      >
                        另存
                      </button>
                      <span className="text-[#D3D1CB]">/</span>
                      <button
                        type="button"
                        onClick={onResetPreset}
                        className="text-[#8A9096] hover:text-black font-medium transition-colors cursor-pointer"
                      >
                        重置
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          printerAudio.playBeep();
                          setIsExpanded(false);
                        }}
                        title="收起容器"
                        className="text-[#A8A6A1] hover:text-black transition-colors cursor-pointer flex items-center ml-1"
                      >
                        <span className="material-symbols-outlined text-[18px]">expand_more</span>
                      </button>
                    </div>
                  </div>

                  {/* 统一平铺 1排3个正方形大图标网格 */}
                  <div className="grid grid-cols-3 gap-3">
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
                          className={`aspect-square p-3.5 rounded-[22px] transition duration-normal border flex flex-col justify-between items-center text-center cursor-pointer relative shadow-2xs hover:shadow-md ${
                            isActive
                              ? 'bg-[#FCFCFB] text-[#37352F] border-[#A8A6A1] z-10 shadow-xs ring-2 ring-[#D3D1CB]/80'
                              : 'bg-white hover:bg-[#FCFCFB]/80 border-[#E2E2DF] text-[#5A5854]'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between">
                            <span
                              className={`tabular-nums text-[10px] px-1.5 py-0.5 rounded-md font-bold ${
                                isActive
                                  ? 'bg-[#E2E2DF]/80 text-[#37352F] border border-[#D3D1CB]'
                                  : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                              }`}
                            >
                              {preset.fontType.toUpperCase()}
                            </span>
                            {isActive && (
                              <span className="w-2.5 h-2.5 rounded-full bg-[#2b593f] shrink-0 shadow-[0_0_8px_#2b593f]"></span>
                            )}
                          </div>

                          {/* 统一 36px 大图标与平滑悬停动效 */}
                          <div className="flex flex-col items-center gap-1.5 my-auto w-full px-0.5">
                            <motion.span
                              animate={
                                isHovered
                                  ? {
                                      scale: 1.18,
                                      y: -3,
                                      transition: { type: 'spring', stiffness: 350, damping: 15 },
                                    }
                                  : {
                                      scale: 1,
                                      y: 0,
                                      transition: { duration: 0.25, ease: 'easeOut' },
                                    }
                              }
                              className={`material-symbols-outlined text-[36px] leading-none select-none inline-block origin-center transform-gpu ${
                                isActive ? 'text-[#37352F]' : 'text-[#5A5854]'
                              }`}
                            >
                              {getPresetIcon(preset.id)}
                            </motion.span>
                            <span className="text-[13px] font-bold tracking-tight leading-snug text-[#37352F]">
                              {preset.name}
                            </span>
                          </div>

                          <span
                            className={`text-[10px] tracking-wide truncate w-full ${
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
              )}

              {/* 3. 联别内容要素控制 */}
              {activeTab === 'elements' && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-black">tune</span>
                      <span className="tabular-nums text-xs font-bold text-black truncate">
                        要素控制 · {activeCopy.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-[10px] text-[#A8A6A1]">
                        {activeCopy.nodes.length} 个要素
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          printerAudio.playBeep();
                          setIsExpanded(false);
                        }}
                        title="收起容器"
                        className="text-[#A8A6A1] hover:text-black transition-colors cursor-pointer flex items-center ml-1"
                      >
                        <span className="material-symbols-outlined text-[18px]">expand_more</span>
                      </button>
                    </div>
                  </div>

                  {/* 统一平铺 1排3个正方形大图标网格 */}
                  <div className="grid grid-cols-3 gap-3">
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
                          className={`aspect-square p-3 rounded-[22px] border transition duration-normal flex flex-col justify-between items-center text-center relative shadow-2xs hover:shadow-md cursor-pointer ${
                            isSelected
                              ? 'bg-[#FCFCFB] text-[#37352F] border-[#A8A6A1] z-10 shadow-xs ring-2 ring-[#D3D1CB]/80'
                              : 'bg-white hover:bg-[#FCFCFB]/80 border-[#E2E2DF] text-[#5A5854]'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between pointer-events-none">
                            <span
                              className={`tabular-nums text-[10px] px-1.5 py-0.5 rounded-md font-bold ${
                                isSelected ? 'bg-[#E2E2DF]/80 text-[#37352F] border border-[#D3D1CB]' : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                              }`}
                            >
                              #{node.type}
                            </span>
                            {isSelected && (
                              <span className="w-2.5 h-2.5 rounded-full bg-[#2b593f] shadow-[0_0_8px_#2b593f]"></span>
                            )}
                          </div>

                          {/* 统一大图标展示与编辑 */}
                          {isEditing ? (
                            <div
                              className="flex flex-col items-center gap-1 w-full my-auto px-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                value={quickInput}
                                onChange={(e) => setQuickInput(e.target.value)}
                                className="w-full bg-[#FCFCFB] text-[#37352F] tabular-nums text-[10px] px-1 py-0.5 rounded border border-[#D3D1CB] focus:outline-none text-center"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateNodeText(node.id, quickInput);
                                  setEditingNodeId(null);
                                  onShowToast(`已更新 [${node.name}] 文案`);
                                }}
                                className="bg-[#2b593f] text-white px-2 py-0.5 rounded tabular-nums text-[9px] font-semibold cursor-pointer"
                              >
                                保存
                              </button>
                            </div>
                          ) : (
                            <div
                              className="flex flex-col items-center gap-1 my-auto w-full px-0.5 cursor-pointer group"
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
                                        scale: 1.18,
                                        y: -3,
                                        transition: { type: 'spring', stiffness: 350, damping: 15 },
                                      }
                                    : {
                                        scale: 1,
                                        y: 0,
                                        transition: { duration: 0.25, ease: 'easeOut' },
                                      }
                                }
                                className={`material-symbols-outlined text-[36px] leading-none select-none inline-block origin-center transform-gpu ${
                                  isSelected ? 'text-[#37352F]' : 'text-[#5A5854]'
                                }`}
                              >
                                {getNodeIcon(node.type)}
                              </motion.span>
                              <span className="text-[12px] font-bold truncate w-full text-[#37352F]">
                                {node.name}
                              </span>
                            </div>
                          )}

                          {/* 底部微调切换 */}
                          <div className="w-full flex items-center justify-between pt-1 border-t border-[#F6F6F4] text-[9px] tabular-nums">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                printerAudio.playBeep();
                                onToggleNodeInvert(node.id);
                              }}
                              className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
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
                              className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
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
              )}

              {/* 4. 点阵字库 */}
              {activeTab === 'fonts' && (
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
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-[10px] text-[#A8A6A1]">1排3个字模</span>
                      <button
                        type="button"
                        onClick={() => {
                          printerAudio.playBeep();
                          setIsExpanded(false);
                        }}
                        title="收起容器"
                        className="text-[#A8A6A1] hover:text-[#5A5854] transition-colors cursor-pointer flex items-center ml-1"
                      >
                        <span className="material-symbols-outlined text-[18px]">expand_more</span>
                      </button>
                    </div>
                  </div>

                  {/* 统一平铺 1排3个正方形大图标网格 */}
                  <div className="grid grid-cols-3 gap-3">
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
                          className={`aspect-square p-3.5 rounded-[22px] transition duration-normal border flex flex-col justify-between items-center text-center cursor-pointer relative shadow-2xs hover:shadow-md ${
                            isActive
                              ? 'bg-[#FCFCFB] text-[#37352F] border-[#A8A6A1] z-10 shadow-xs ring-2 ring-[#D3D1CB]/80'
                              : 'bg-white hover:bg-[#FCFCFB]/80 border-[#E2E2DF] text-[#5A5854]'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between">
                            <span
                              className={`tabular-nums text-[10px] px-1.5 py-0.5 rounded-md font-bold ${
                                isActive
                                  ? 'bg-[#E2E2DF]/80 text-[#37352F] border border-[#D3D1CB]'
                                  : 'bg-[#F6F6F4] text-[#71767B] border border-[#E2E2DF]'
                              }`}
                            >
                              #{f.tag}
                            </span>
                            {isActive && (
                              <span className="w-2.5 h-2.5 rounded-full bg-[#2b593f] shadow-[0_0_8px_#2b593f]"></span>
                            )}
                          </div>

                          {/* 统一 36px 大图标与悬停微动画 */}
                          <div className="flex flex-col items-center gap-1.5 my-auto w-full px-0.5">
                            <motion.span
                              animate={
                                isHovered
                                  ? {
                                      scale: 1.18,
                                      y: -3,
                                      transition: { type: 'spring', stiffness: 350, damping: 15 },
                                    }
                                  : {
                                      scale: 1,
                                      y: 0,
                                      transition: { duration: 0.25, ease: 'easeOut' },
                                    }
                              }
                              className={`material-symbols-outlined text-[36px] leading-none select-none inline-block origin-center transform-gpu ${
                                isActive ? 'text-[#37352F]' : 'text-[#5A5854]'
                              }`}
                            >
                              {f.icon}
                            </motion.span>
                            <span className="text-[13px] font-bold tracking-tight leading-snug text-[#37352F]">
                              {f.name}
                            </span>
                          </div>

                          <span
                            className={`text-[10px] tracking-wide truncate w-full ${
                              isActive ? 'text-[#8A9096] font-semibold' : 'text-[#A8A6A1] font-normal'
                            }`}
                          >
                            {f.sample}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. 纯图标 Dock 浮岛：通过图标按钮触发开关 */}
      <div className="w-full flex justify-center items-center px-4 bg-transparent">
        <BottomDockBar
          items={dockNavItems}
          activeId={activeTab}
          isOpen={isExpanded}
        />
      </div>
    </footer>
  );
};
