import React, { useState, useMemo } from 'react';
import { ReceiptContainer, ReceiptCopy, ReceiptNode } from '../types/receipt';
import { PALETTE_COMPONENTS, PALETTE_CATEGORIES, PaletteComponent } from '../data/paletteComponents';
import { printerAudio } from '../utils/audio';

interface LeftStudioNavProps {
  containers: ReceiptContainer[];
  nodes: ReceiptNode[];
  copies: ReceiptCopy[];
  activeCopy: ReceiptCopy;
  activeCopyId: string;
  onSelectCopy: (copyId: string) => void;
  activeContainerId: string;
  onSelectContainer: (containerId: string) => void;
  activeNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onToggleInvert?: (nodeId: string) => void;
  onInsertNode?: (node: ReceiptNode, targetContainerId: string) => void;
  onRemoveNode?: (nodeId: string) => void;
  onMoveNode?: (nodeId: string, direction: 'up' | 'down') => void;
  onMoveNodeUp?: (nodeId: string) => void;
  onMoveNodeDown?: (nodeId: string) => void;
  onDuplicateNode?: (nodeId: string) => void;
  onShowToast?: (msg: string) => void;
  onClose?: () => void;
}

export const LeftStudioNav: React.FC<LeftStudioNavProps> = ({
  containers,
  nodes,
  copies,
  activeCopy,
  activeCopyId,
  onSelectCopy,
  activeContainerId,
  onSelectContainer,
  activeNodeId,
  onSelectNode,
  onToggleInvert,
  onInsertNode,
  onRemoveNode,
  onMoveNode,
  onMoveNodeUp,
  onMoveNodeDown,
  onDuplicateNode,
  onShowToast,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'tree' | 'palette'>('tree');
  const [isCopyDropdownOpen, setIsCopyDropdownOpen] = useState(false);
  const [collapsedContainers, setCollapsedContainers] = useState<Record<string, boolean>>({});
  
  // Palette filters & Starred system
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [starredIds, setStarredIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('thermal_starred_components') || '[]');
    } catch {
      return ['head_logo_banner', 'head_desk_banner', 'body_item_matrix', 'calc_total_block', 'foot_qr_verify'];
    }
  });

  const toggleStar = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    printerAudio.playBeep(980, 0.04);
    setStarredIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem('thermal_starred_components', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleContainerCollapse = (containerId: string) => {
    printerAudio.playBeep();
    setCollapsedContainers((prev) => ({
      ...prev,
      [containerId]: !prev[containerId],
    }));
  };

  const getContainerIndex = (idx: number) => {
    return (idx + 1).toString().padStart(2, '0');
  };

  const defaultContainerInfo: Record<string, { label: string; tag: string }> = {
    'c-head-1': { label: '门店招容器 (HEAD)', tag: 'HEAD' },
    'c-meta-1': { label: '业务识别容器 (META)', tag: 'META' },
    'c-body-1': { label: '明细数据容器 (BODY)', tag: 'BODY' },
    'c-calc-1': { label: '财务精算容器 (CALC)', tag: 'CALC' },
    'c-perk-1': { label: '权益与营销 (PERK)', tag: 'PERK' },
    'c-foot-1': { label: '防伪与交互容器 (FOOT)', tag: 'FOOT' },
  };

  // Find target container ID for component category
  const getTargetContainerId = (category: string) => {
    const matched = containers.find(
      (c) => c.type.includes(category) || c.id.toLowerCase().includes(category.toLowerCase())
    );
    if (matched) return matched.id;
    return `c-${category.toLowerCase()}-1`;
  };

  // Check if component already exists in current copy
  const findExistingNode = (paletteComp: PaletteComponent) => {
    return nodes.find(
      (n) =>
        n.name === paletteComp.templateNode.name ||
        n.text === paletteComp.templateNode.text ||
        (n.name.includes(paletteComp.id.replace('head_', '').replace('body_', '').replace('calc_', '')))
    );
  };

  // Filtered components list
  const filteredComponents = useMemo(() => {
    return PALETTE_COMPONENTS.filter((comp) => {
      const matchCat =
        selectedCategory === 'ALL'
          ? true
          : selectedCategory === 'STARRED'
          ? starredIds.includes(comp.id)
          : comp.category === selectedCategory;
      const matchSearch =
        !searchQuery ||
        comp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        comp.desc.toLowerCase().includes(searchQuery.toLowerCase()) ||
        comp.scenario.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [selectedCategory, searchQuery, starredIds]);

  // Handle Palette component click
  const handlePaletteClick = (comp: PaletteComponent) => {
    printerAudio.playBeep();
    const existing = findExistingNode(comp);
    if (existing) {
      onSelectNode(existing.id);
      if (onShowToast) onShowToast(`已在当前版面中定位构件: [${existing.name}]`);
      return;
    }

    const targetContainerId = getTargetContainerId(comp.category);
    if (onInsertNode) {
      const newNode: ReceiptNode = {
        id: `node-${Date.now().toString().slice(-4)}`,
        containerId: targetContainerId,
        name: comp.templateNode.name,
        type: comp.templateNode.type,
        path: `ROOT/COPY_${activeCopy.number || 1}/${comp.category}/${comp.templateNode.name}`,
        text: comp.templateNode.text,
        wrapStyle: comp.templateNode.wrapStyle,
        align: comp.templateNode.align,
        scale: comp.templateNode.scale,
        doubleStrike: comp.templateNode.doubleStrike,
        invertPrint: comp.templateNode.invertPrint,
        meta: comp.templateNode.meta,
      };
      onInsertNode(newNode, targetContainerId);
    } else {
      // Fallback: select first node in container
      const containerNodes = nodes.filter((n) => n.containerId === targetContainerId);
      if (containerNodes.length > 0) onSelectNode(containerNodes[0].id);
      if (onShowToast) onShowToast(`构件 [${comp.name}] 已就绪`);
    }
  };

  // Quick palette items
  const handleQuickPaletteClick = (type: 'invert' | 'grid' | 'qr') => {
    printerAudio.playBeep();
    if (type === 'invert') {
      if (onToggleInvert && activeNodeId) {
        onToggleInvert(activeNodeId);
      } else {
        const headNode = nodes.find(
          (n) => n.containerId?.includes('head') || n.wrapStyle === 'black_invert_banner'
        );
        if (headNode) onSelectNode(headNode.id);
      }
    } else if (type === 'grid') {
      const tableNode = nodes.find(
        (n) =>
          n.containerId?.includes('body') ||
          n.name.includes('table') ||
          n.name.includes('grid')
      );
      if (tableNode) onSelectNode(tableNode.id);
    } else if (type === 'qr') {
      const qrNode = nodes.find(
        (n) =>
          n.name.includes('qr') ||
          n.name.includes('barcode') ||
          n.containerId?.includes('foot')
      );
      if (qrNode) onSelectNode(qrNode.id);
    }
  };

  return (
    <aside
      className="w-[320px] bg-white border-r border-[#E5E2D9] flex flex-col flex-shrink-0 z-20 select-none h-full overflow-hidden"
      data-purpose="tree-component-navigator"
    >
      {/* Segment Switcher: Hierarchy vs Blocks */}
      <div className="p-2 border-b border-[#E5E2D9] bg-[#FAF9F6] shrink-0 flex items-center gap-1.5">
        <div className="flex-1 grid grid-cols-2 p-0.5 bg-[#EFECE3] rounded-md text-[11px] font-medium">
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              setActiveTab('tree');
            }}
            className={`py-1 text-center rounded transition cursor-pointer ${
              activeTab === 'tree'
                ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                : 'text-[#7B776C] hover:text-[#201F1C]'
            }`}
          >
            排版结构树
          </button>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              setActiveTab('palette');
            }}
            className={`py-1 text-center rounded transition cursor-pointer ${
              activeTab === 'palette'
                ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                : 'text-[#7B776C] hover:text-[#201F1C]'
            }`}
          >
            构件库 (36款)
          </button>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onClose();
            }}
            title="关闭大纲导航"
            className="w-7 h-7 rounded-md border border-[#E5E2D9] bg-white hover:bg-[#F4F2EC] text-[#7B776C] hover:text-[#18181B] flex items-center justify-center transition cursor-pointer shrink-0 text-xs font-bold"
          >
            ✕
          </button>
        )}
      </div>

      {/* Active Copy Card Selector */}
      <div className="relative shrink-0">
        <div
          onClick={() => {
            printerAudio.playBeep();
            setIsCopyDropdownOpen(!isCopyDropdownOpen);
          }}
          className="px-3.5 py-2.5 border-b border-[#E5E2D9] flex items-center justify-between bg-white hover:bg-[#FAF9F6] transition-colors cursor-pointer"
        >
          <div className="flex items-center space-x-2">
            <span className="w-5 h-5 rounded bg-[#18181B] text-white tabular-nums text-[10px] flex items-center justify-center font-bold">
              {copies.findIndex((c) => c.id === activeCopyId) + 1 || 1}
            </span>
            <div>
              <div className="font-bold text-[#18181B] text-[11px] leading-tight">
                {activeCopy?.title || '尊享结账单 (顾客联)'}
              </div>
              <div className="text-[10px] text-[#A9A496]">
                80mm 标准热敏幅面 · {containers.length || 6}个结构分区
              </div>
            </div>
          </div>
          <button
            type="button"
            className="text-[#A9A496] hover:text-[#34322C] p-1 transition-transform"
          >
            <svg
              className={`w-3.5 h-3.5 transition-transform ${isCopyDropdownOpen ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 9l4-4 4 4m0 6l-4 4-4-4" />
            </svg>
          </button>
        </div>

        {/* Copy selector popover */}
        {isCopyDropdownOpen && (
          <div className="absolute top-full left-0 right-0 bg-white/95 backdrop-blur-md border-b border-[#E5E2D9] shadow-xl z-30 p-2 space-y-1 max-h-60 overflow-y-auto">
            <div className="text-[10px] text-[#A9A496] px-2 py-0.5 tabular-nums uppercase">
              选择套系联别 ({copies.length} 联)
            </div>
            {copies.map((c, i) => (
              <div
                key={c.id}
                onClick={() => {
                  printerAudio.playBeep();
                  onSelectCopy(c.id);
                  setIsCopyDropdownOpen(false);
                }}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] cursor-pointer transition-colors ${
                  c.id === activeCopyId
                    ? 'bg-[#18181B] text-white font-medium shadow-2xs'
                    : 'text-[#34322C] hover:bg-[#F4F2EC]'
                }`}
              >
                <div className="flex items-center space-x-2">
                  <span className="tabular-nums text-[10px] opacity-70">#{i + 1}</span>
                  <span>{c.title}</span>
                </div>
                <span className="text-[9px] tabular-nums opacity-80">{c.tag}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeTab === 'tree' ? (
        <div className="flex-1 overflow-y-auto p-2 space-y-1 text-[11px]" data-purpose="hierarchy-tree">
          {containers.map((container, idx) => {
            const isContainerActive = activeContainerId === container.id;
            const isCollapsed = !!collapsedContainers[container.id];
            const containerNodes = nodes.filter(
              (n) => container.nodeIds?.includes(n.id) || n.containerId === container.id
            );
            const fallbackInfo = defaultContainerInfo[container.id] || {
              label: container.name || `分区容器 ${idx + 1}`,
              tag: `SEC-${idx + 1}`,
            };

            return (
              <div
                key={container.id}
                className={`rounded-lg border transition ${
                  isContainerActive
                    ? 'border-[#D5D0C3] bg-[#FAF9F6]/90 shadow-2xs'
                    : 'border-transparent hover:border-[#E5E2D9] bg-white'
                } p-1.5`}
              >
                {/* Container header row */}
                <div
                  onClick={() => {
                    printerAudio.playBeep();
                    onSelectContainer(container.id);
                  }}
                  className="flex items-center justify-between px-1.5 py-1 text-[#201F1C] font-semibold cursor-pointer"
                >
                  <div className="flex items-center space-x-2">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isContainerActive ? 'bg-[#18181B]' : 'bg-[#D5D0C3]'
                      }`}
                    ></span>
                    <span className="tabular-nums text-[10px] text-[#A9A496]">
                      {getContainerIndex(idx)}
                    </span>
                    <span className="truncate max-w-[170px]">
                      {container.name || fallbackInfo.label}
                    </span>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#EFECE3] text-[#524F47] tabular-nums">
                      {containerNodes.length} Item{containerNodes.length !== 1 ? 's' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleContainerCollapse(container.id);
                      }}
                      className="text-[#A9A496] hover:text-[#34322C] p-0.5"
                    >
                      <svg
                        className={`w-3 h-3 transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* Container Children / Leaves */}
                {!isCollapsed && containerNodes.length > 0 && (
                  <div className="mt-1 pl-3 space-y-1 border-l-2 border-[#E5E2D9] ml-2">
                    {containerNodes.map((node) => {
                      const isNodeActive = activeNodeId === node.id;
                      const byteCount = Math.max(16, (node.text?.length || 10) * 2 + 12);

                      return (
                        <div
                          key={node.id}
                          onClick={() => {
                            printerAudio.playBeep();
                            onSelectNode(node.id);
                          }}
                          className={`group/row flex items-center justify-between px-2 py-1.5 rounded-md cursor-pointer transition ${
                            isNodeActive
                              ? 'frosted-glass-active text-[#18181B] font-medium'
                              : 'bg-white hover:bg-[#F4F2EC] text-[#524F47] border border-transparent'
                          }`}
                        >
                          <div className="flex items-center space-x-1.5 truncate max-w-[150px]">
                            {node.invertPrint && (
                              <span className="text-[9px] px-1 rounded bg-[#18181B] text-white tabular-nums shrink-0">
                                反白
                              </span>
                            )}
                            <span className="truncate">↳ {node.name}</span>
                          </div>
                          
                          {/* Right area: Byte indicator or hover actions toolbar */}
                          <div className="flex items-center space-x-1 shrink-0">
                            {/* Hover Quick Action Icons */}
                            <div className="hidden group-hover/row:flex items-center space-x-0.5 bg-white/90 backdrop-blur-xs px-1 py-0.5 rounded border border-[#E5E2D9] shadow-2xs">
                              {(onMoveNodeUp || onMoveNode) && (
                                <button
                                  type="button"
                                  title="上移一层 (Alt+↑)"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (onMoveNodeUp) onMoveNodeUp(node.id);
                                    else if (onMoveNode) onMoveNode(node.id, 'up');
                                  }}
                                  className="w-4 h-4 rounded text-[#524F47] hover:bg-[#F4F2EC] hover:text-[#18181B] flex items-center justify-center text-[10px] cursor-pointer"
                                >
                                  ↑
                                </button>
                              )}
                              {(onMoveNodeDown || onMoveNode) && (
                                <button
                                  type="button"
                                  title="下移一层 (Alt+↓)"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (onMoveNodeDown) onMoveNodeDown(node.id);
                                    else if (onMoveNode) onMoveNode(node.id, 'down');
                                  }}
                                  className="w-4 h-4 rounded text-[#524F47] hover:bg-[#F4F2EC] hover:text-[#18181B] flex items-center justify-center text-[10px] cursor-pointer"
                                >
                                  ↓
                                </button>
                              )}
                              {onDuplicateNode && (
                                <button
                                  type="button"
                                  title="克隆复制构件 (Ctrl+D)"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDuplicateNode(node.id);
                                  }}
                                  className="w-4 h-4 rounded text-[#524F47] hover:bg-[#F4F2EC] hover:text-[#174578] flex items-center justify-center text-[10px] cursor-pointer tabular-nums"
                                >
                                  ⧉
                                </button>
                              )}
                              {onToggleInvert && (
                                <button
                                  type="button"
                                  title="切换黑白反白 (GS B)"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleInvert(node.id);
                                  }}
                                  className={`w-4 h-4 rounded flex items-center justify-center text-[9px] cursor-pointer ${
                                    node.invertPrint ? 'bg-[#18181B] text-white' : 'text-[#7B776C] hover:bg-[#F4F2EC]'
                                  }`}
                                >
                                  ◐
                                </button>
                              )}
                              {onRemoveNode && (
                                <button
                                  type="button"
                                  title="移出当前构件 (Delete)"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onRemoveNode(node.id);
                                  }}
                                  className="w-4 h-4 rounded text-[#A9A496] hover:bg-[#fdf0ef] hover:text-[#a01616] flex items-center justify-center text-[10px] transition-colors cursor-pointer"
                                >
                                  ✕
                                </button>
                              )}
                            </div>

                            {/* Byte Count (Visible when not hovered) */}
                            <span className="group-hover/row:hidden text-[10px] text-[#A9A496] tabular-nums">
                              {byteCount}b
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Palette Component Library (36 Industrial Hardware Components) */
        <div className="flex-1 flex flex-col overflow-hidden text-[11px]" data-purpose="component-palette">
          {/* Palette Search & Category Tabs */}
          <div className="p-2 border-b border-[#E5E2D9] bg-[#FAF9F6] space-y-1.5 shrink-0">
            {/* Search Input */}
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索 36 款热敏硬件构件..."
                className="w-full bg-white border border-[#E5E2D9] rounded-md px-2.5 py-1 text-[11px] placeholder-[#A9A496] text-[#18181B] focus:outline-none focus:border-[#18181B]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#A9A496] hover:text-[#18181B] text-xs"
                >
                  ×
                </button>
              )}
            </div>

            {/* Horizontal Category Filter Pills */}
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`px-2 py-0.5 rounded text-[10px] tabular-nums whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? 'bg-[#18181B] text-white font-semibold'
                    : 'bg-white border border-[#E5E2D9] text-[#7B776C] hover:border-[#18181B]'
                }`}
              >
                全部 ({PALETTE_COMPONENTS.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedCategory('STARRED')}
                className={`px-2 py-0.5 rounded text-[10px] tabular-nums whitespace-nowrap transition cursor-pointer flex items-center gap-1 ${
                  selectedCategory === 'STARRED'
                    ? 'bg-[#c26d00] text-white font-semibold'
                    : 'bg-white border border-[#dcbd7e] text-[#7a4200] hover:border-[#c26d00]'
                }`}
              >
                <span>★ 常用收藏</span>
                <span>({starredIds.length})</span>
              </button>
              {PALETTE_CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`px-2 py-0.5 rounded text-[10px] tabular-nums whitespace-nowrap transition cursor-pointer ${
                    selectedCategory === cat.key
                      ? 'bg-[#18181B] text-white font-semibold'
                      : 'bg-white border border-[#E5E2D9] text-[#7B776C] hover:border-[#18181B]'
                  }`}
                >
                  {cat.tag} (6)
                </button>
              ))}
            </div>
          </div>

          {/* Components Scroll List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            {filteredComponents.length === 0 ? (
              <div className="p-4 text-center text-[#A9A496] text-xs">
                未匹配到相关构件，请尝试其他关键词
              </div>
            ) : (
              filteredComponents.map((comp) => {
                const existingNode = findExistingNode(comp);
                const isSelected = existingNode && activeNodeId === existingNode.id;
                const isStarred = starredIds.includes(comp.id);

                return (
                  <div
                    key={comp.id}
                    onClick={() => handlePaletteClick(comp)}
                    className={`p-2.5 rounded-lg border transition cursor-pointer bg-white relative group ${
                      isSelected
                        ? 'frosted-glass-active border-[#18181B]'
                        : 'border-[#E5E2D9] hover:border-[#18181B] hover:shadow-2xs'
                    }`}
                  >
                    {/* Header: Icon, Name, Category & Byte Tag */}
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-center space-x-1.5 truncate">
                        <button
                          type="button"
                          onClick={(e) => toggleStar(comp.id, e)}
                          title={isStarred ? '取消常用收藏' : '标星为常用收藏'}
                          className={`w-5 h-5 rounded flex items-center justify-center text-xs shrink-0 cursor-pointer transition-colors ${
                            isStarred
                              ? 'text-[#c26d00] bg-[#fdf6e3]'
                              : 'text-[#C5C0B3] hover:text-[#c26d00] bg-[#FAF9F6]'
                          }`}
                        >
                          {isStarred ? '★' : '☆'}
                        </button>
                        <span className="w-5 h-5 rounded bg-[#FAF9F6] border border-[#E5E2D9] flex items-center justify-center tabular-nums font-bold text-xs shrink-0">
                          {comp.icon}
                        </span>
                        <div className="truncate">
                          <span className="font-semibold text-[#18181B] text-[11px] block truncate">
                            {comp.name}
                          </span>
                          <span className="text-[9px] tabular-nums text-[#A9A496] block truncate">
                            {comp.scenario}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center space-x-1 shrink-0">
                        <span className="text-[9px] tabular-nums bg-[#EFECE3] px-1 rounded text-[#524F47]">
                          {comp.byteCount}b
                        </span>
                        {existingNode ? (
                          <div className="flex items-center space-x-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectNode(existingNode.id);
                                if (onShowToast) onShowToast(`已在当前版面定位构件: [${existingNode.name}]`);
                              }}
                              className="text-[9px] px-1.5 py-0.5 rounded tabular-nums font-medium bg-[#edf3ec] text-[#244c35] border border-[#c4dcbc] hover:bg-[#dfe9dc] transition-colors"
                              title="在小票中聚焦此构件"
                            >
                              定位
                            </button>
                            {onRemoveNode && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveNode(existingNode.id);
                                }}
                                className="text-[9px] px-1.5 py-0.5 rounded tabular-nums font-medium bg-[#fdf0ef] text-[#a01616] border border-[#f0c9c6] hover:bg-[#f7dcda] transition-colors"
                                title="取消注入 / 移出当前联别"
                              >
                                取消注入
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePaletteClick(comp);
                            }}
                            className="text-[9px] px-2 py-0.5 rounded tabular-nums font-medium bg-[#18181B] text-white hover:bg-black transition-colors"
                            title="注入此构件至当前小票分区"
                          >
                            + 注入
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Description */}
                    <div className="text-[10px] text-[#7B776C] mt-1.5 leading-snug line-clamp-2">
                      {comp.desc}
                    </div>

                    {/* Mini Code/Hardware Spec Hint */}
                    <div className="mt-1 pt-1 border-t border-[#F4F2EC] flex items-center justify-between text-[8px] tabular-nums text-[#A9A496]">
                      <span>分区: {comp.categoryLabel}</span>
                      <span>
                        {comp.templateNode.wrapStyle !== 'none'
                          ? comp.templateNode.wrapStyle
                          : `${comp.templateNode.scale} · ${comp.templateNode.align}`}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Quick Component Drag Palette / Add block footer */}
      <div className="p-3 border-t border-[#E5E2D9] bg-[#FAF9F6] shrink-0">
        <div className="text-[10px] uppercase tracking-wider font-semibold text-[#A9A496] mb-2">
          常用硬件图元组件
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
          <button
            type="button"
            onClick={() => handleQuickPaletteClick('invert')}
            className="p-1.5 rounded-md bg-white border border-[#E5E2D9] hover:border-[#7B776C] text-[#34322C] flex flex-col items-center cursor-pointer transition shadow-2xs"
            title="反白通栏图元"
          >
            <span className="tabular-nums font-bold text-xs">◐</span>
            <span className="mt-0.5">反白条</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickPaletteClick('grid')}
            className="p-1.5 rounded-md bg-white border border-[#E5E2D9] hover:border-[#7B776C] text-[#34322C] flex flex-col items-center cursor-pointer transition shadow-2xs"
            title="三列商品明细表"
          >
            <span className="tabular-nums font-bold text-xs">☷</span>
            <span className="mt-0.5">三列网格</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickPaletteClick('qr')}
            className="p-1.5 rounded-md bg-white border border-[#E5E2D9] hover:border-[#7B776C] text-[#34322C] flex flex-col items-center cursor-pointer transition shadow-2xs"
            title="点阵二维码"
          >
            <span className="tabular-nums font-bold text-xs">▣</span>
            <span className="mt-0.5">点阵二维码</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
