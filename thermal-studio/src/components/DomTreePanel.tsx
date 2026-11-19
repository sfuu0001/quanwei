import React, { useState } from 'react';
import { ReceiptContainer, ReceiptNode } from '../types/receipt';
import { printerAudio } from '../utils/audio';
import { SpotlightCard } from './reactbits/SpotlightCard';

interface DomTreePanelProps {
  containers?: ReceiptContainer[];
  nodes: ReceiptNode[];
  activeContainerId?: string;
  onSelectContainer?: (containerId: string) => void;
  activeNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onInsertChar: (char: string) => void;
  activeCopyTitle?: string;
  activeCopyTag?: string;
}

const THERMAL_CHARS = [
  { char: '✦', title: '闪烁星 / 徽标点缀' },
  { char: '♛', title: '皇冠 / VIP黑金' },
  { char: '★', title: '五角星 / 评价推荐' },
  { char: '♥', title: '心形 / 喜好感恩' },
  { char: '✂', title: '撕纸剪刀 / 优惠副券' },
  { char: '⚡', title: '加急闪电 / 后厨催菜' },
  { char: '☎', title: '电话 / 外卖客服' },
  { char: '☕', title: '咖啡 / 饮品专区' },
  { char: '❖', title: '菱花 / 经典分割' },
  { char: '✪', title: '星徽 / 特别订制' },
  { char: '✁', title: '裁切虚线 / 票联分离' },
  { char: '⚑', title: '旗帜 / 档口标牌' },
  { char: '⌧', title: '手单方框 / 传菜划单' },
  { char: '✉', title: '信封 / 电子发票' },
  { char: '✓', title: '对勾 / 验单' },
  { char: '✿', title: '花朵 / 美化' },
  { char: '❂', title: '日轮 / 特惠' },
  { char: '■', title: '全黑块 / 冲头' },
  { char: '□', title: '空心方块 / 待选' },
  { char: '◆', title: '实心菱形 / 点缀' },
];

export const DomTreePanel: React.FC<DomTreePanelProps> = ({
  containers = [],
  nodes,
  activeContainerId,
  onSelectContainer,
  activeNodeId,
  onSelectNode,
  onInsertChar,
  activeCopyTitle = '当前选中联别',
  activeCopyTag = '联别',
}) => {
  // Tab view: 'grid' (一级网格+二级布局) | 'tree' (大纲树) | 'chars' (字符库)
  const [activeTab, setActiveTab] = useState<'grid' | 'tree' | 'chars'>('grid');

  // Helper for node icon
  const getNodeIcon = (type: string) => {
    switch (type) {
      case 'BMP':
        return 'image';
      case 'TXT':
        return 'format_bold';
      case 'GRID':
        return 'table_rows';
      case 'QR2D':
        return 'qr_code_2';
      case 'BARCODE':
        return 'barcode';
      case 'STAMP':
        return 'loyalty';
      default:
        return 'data_object';
    }
  };

  // Resolve current container
  const currentContainer =
    containers.find((c) => c.id === activeContainerId) ||
    containers.find((c) => c.nodeIds.includes(activeNodeId)) ||
    containers[0];

  // Resolve nodes under active container
  const containerChildNodes = currentContainer
    ? nodes.filter((n) => currentContainer.nodeIds.includes(n.id) || n.containerId === currentContainer.id)
    : nodes;

  return (
    <SpotlightCard
      spotlightColor="rgba(0, 0, 0, 0.05)"
      className="p-3.5 flex flex-col gap-2.5 bg-white/95 backdrop-blur-sm border-gray-200 h-full"
    >
      {/* Header and View Mode Switcher */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[18px] text-amber-600">
            {activeTab === 'grid' ? 'grid_view' : activeTab === 'tree' ? 'account_tree' : 'font_download'}
          </span>
          <span className="font-mono text-xs font-bold text-slate-800 uppercase tracking-wider">
            {activeTab === 'grid' ? '一级网格与二级布局' : activeTab === 'tree' ? '节点大纲树' : 'GB18030 字库'}
          </span>
        </div>

        {/* Tab switch buttons */}
        <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-mono">
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              setActiveTab('grid');
            }}
            className={`bg-white/70! backdrop-blur-xl! border! border-white/60! px-2 py-0.5 rounded-md font-semibold transition-all cursor-pointer ${
              activeTab === 'grid'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            结构网格
          </button>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              setActiveTab('tree');
            }}
            className={`bg-white/70! backdrop-blur-xl! border! border-white/60! px-2 py-0.5 rounded-md font-semibold transition-all cursor-pointer ${
              activeTab === 'tree'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            大纲树
          </button>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              setActiveTab('chars');
            }}
            className={`bg-white/70! backdrop-blur-xl! border! border-white/60! px-2 py-0.5 rounded-md font-semibold transition-all cursor-pointer ${
              activeTab === 'chars'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            字库
          </button>
        </div>
      </div>

      {/* Copy Context indicator */}
      <div className="bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200/80 flex items-center justify-between text-[10px] font-mono">
        <div className="flex items-center gap-1.5 truncate">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"></span>
          <span className="text-slate-500">网格来源:</span>
          <span className="font-bold text-slate-800 truncate">{activeCopyTitle}</span>
        </div>
        <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-bold shrink-0">
          {activeCopyTag}
        </span>
      </div>

      {/* ========================================================
          VIEW 1: 一级结构网格 + 二级元素布局 (Grid & Element Layout)
         ======================================================== */}
      {activeTab === 'grid' && (
        <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-1">
          {/* 一级结构网格 (Primary Container Level Grid) */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="font-bold text-slate-700 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px] text-amber-600">view_compact</span>
                <span>一级结构容器网格 ({containers.length} 容器)</span>
              </span>
              <span className="text-[9px] text-slate-400">点击聚焦查看二级布局</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {containers.map((c) => {
                const isContainerSelected = currentContainer?.id === c.id;
                const hasActiveNode = c.nodeIds.includes(activeNodeId);

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      if (onSelectContainer) onSelectContainer(c.id);
                      if (c.nodeIds.length > 0) onSelectNode(c.nodeIds[0]);
                    }}
                    className={`bg-white/70! backdrop-blur-xl! border! border-white/60! text-left p-2.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                      isContainerSelected || hasActiveNode
                        ? 'bg-amber-50/80 border-amber-400 text-slate-900 shadow-2xs ring-2 ring-amber-300'
                        : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px] text-slate-600">
                          {c.icon}
                        </span>
                        <span className="font-mono text-[9px] font-bold px-1 rounded bg-slate-100 text-slate-700">
                          {c.tag}
                        </span>
                      </div>
                      <span className="font-mono text-[9px] text-slate-400 font-medium">
                        {c.nodeIds.length} 元素
                      </span>
                    </div>

                    <div className="font-bold text-[11px] truncate leading-tight text-slate-900">
                      {c.name}
                    </div>

                    {c.hardwareOpcodes && c.hardwareOpcodes.length > 0 && (
                      <div className="flex items-center gap-1 flex-wrap my-1">
                        {c.hardwareOpcodes.map((op, i) => (
                          <span
                            key={i}
                            className="font-mono text-[8px] px-1 py-0.2 rounded bg-slate-100 border border-slate-200 text-slate-600"
                          >
                            {op}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 mt-1 pt-1 border-t border-slate-100">
                      <span>Dot {c.startDotRow}~{c.startDotRow + c.heightDots}</span>
                      <span className="text-amber-700 font-bold">{c.heightDots}d</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 分隔装饰线 */}
          <div className="border-b border-dashed border-slate-200"></div>

          {/* 二级结构布局 (Secondary Element Layout for Active Container) */}
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="font-bold text-slate-700 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px] text-amber-600">account_tree</span>
                <span>
                  二级元素布局: <strong className="text-slate-900">{currentContainer?.name || '容器元素'}</strong>
                </span>
              </span>
              <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-mono">
                {containerChildNodes.length} 元素原子
              </span>
            </div>

            {/* Elements list under this container */}
            <div className="flex flex-col gap-1.5">
              {containerChildNodes.map((node) => {
                const isNodeActive = node.id === activeNodeId;
                return (
                  <div
                    key={node.id}
                    onClick={() => {
                      printerAudio.playBeep();
                      if (currentContainer && onSelectContainer) {
                        onSelectContainer(currentContainer.id);
                      }
                      onSelectNode(node.id);
                    }}
                    className={`p-2.5 rounded-xl border text-xs font-mono transition-all duration-150 cursor-pointer flex flex-col gap-1 ${
                      isNodeActive
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs ring-2 ring-slate-400/40'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`material-symbols-outlined text-[15px] ${
                            isNodeActive ? 'text-amber-400' : 'text-slate-600'
                          }`}
                        >
                          {getNodeIcon(node.type)}
                        </span>
                        <span className="font-bold text-[11px] truncate max-w-[130px]">
                          {node.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <span
                          className={`text-[9px] px-1 py-0.2 rounded font-bold uppercase ${
                            isNodeActive ? 'bg-slate-800 text-amber-400' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {node.type}
                        </span>
                        <span
                          className={`text-[9px] px-1 py-0.2 rounded font-bold ${
                            node.invertPrint
                              ? isNodeActive
                                ? 'bg-amber-400 text-black'
                                : 'bg-black text-white'
                              : isNodeActive
                              ? 'bg-slate-800 text-slate-300'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {node.invertPrint ? 'GS B' : node.scale}
                        </span>
                      </div>
                    </div>

                    {/* Content text snippet */}
                    <div
                      className={`text-[10.5px] truncate font-sans ${
                        isNodeActive ? 'text-slate-200' : 'text-slate-600'
                      }`}
                    >
                      {node.text}
                    </div>

                    {node.meta?.subtext && (
                      <div
                        className={`text-[9.5px] truncate ${
                          isNodeActive ? 'text-slate-400' : 'text-slate-400'
                        }`}
                      >
                        {node.meta.subtext}
                      </div>
                    )}

                    {/* Hardware flags */}
                    <div
                      className={`flex items-center gap-2 text-[8.5px] pt-1 border-t ${
                        isNodeActive ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-400'
                      }`}
                    >
                      <span>对齐: {node.align}</span>
                      <span>·</span>
                      <span>双重打: {node.doubleStrike ? '开' : '关'}</span>
                      <span>·</span>
                      <span>环绕: {node.wrapStyle}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          VIEW 2: 节点大纲树 (Tree Structure with Two-Way Sync)
         ======================================================== */}
      {activeTab === 'tree' && (
        <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-2 max-h-[520px] scrollbar-thin">
          <div className="text-[10px] font-mono text-slate-400 flex items-center justify-between px-1">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              <span>节点大纲树 (与一级结构网格全同步)</span>
            </span>
            <span>{nodes.length} 个节点</span>
          </div>

          {/* Grouped by container */}
          {containers.map((c) => {
            const isContainerActive = currentContainer?.id === c.id;
            const cNodes = nodes.filter((n) => c.nodeIds.includes(n.id) || n.containerId === c.id);

            return (
              <div
                key={c.id}
                className={`flex flex-col border rounded-xl overflow-hidden transition-all ${
                  isContainerActive
                    ? 'border-amber-400 shadow-2xs bg-amber-50/20'
                    : 'border-slate-200/90 bg-slate-50/50'
                }`}
              >
                {/* Container folder header */}
                <div
                  onClick={() => {
                    printerAudio.playBeep();
                    if (onSelectContainer) onSelectContainer(c.id);
                    if (c.nodeIds.length > 0) onSelectNode(c.nodeIds[0]);
                  }}
                  className={`px-2.5 py-1.5 flex items-center justify-between cursor-pointer transition-colors ${
                    isContainerActive ? 'bg-amber-100/80 text-slate-900 font-bold' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="material-symbols-outlined text-[16px] text-amber-600">
                      folder_open
                    </span>
                    <span className="font-mono text-xs font-bold">{c.name}</span>
                    <span className="text-[9px] px-1 rounded bg-slate-200 text-slate-700 font-mono">
                      {c.tag}
                    </span>
                  </div>
                  <span className="font-mono text-[9px] text-slate-400">
                    Dot {c.startDotRow}~{c.startDotRow + c.heightDots} · {cNodes.length} 项
                  </span>
                </div>

                {/* Children nodes inside container */}
                <div className="p-1 flex flex-col gap-1 bg-white">
                  {cNodes.map((node) => {
                    const isNodeActive = node.id === activeNodeId;
                    return (
                      <div
                        key={node.id}
                        onClick={() => {
                          printerAudio.playBeep();
                          if (onSelectContainer) onSelectContainer(c.id);
                          onSelectNode(node.id);
                        }}
                        className={`pl-3 pr-2 py-1 rounded-lg text-xs font-mono transition-all cursor-pointer flex items-center justify-between ${
                          isNodeActive
                            ? 'bg-slate-900 text-white font-semibold shadow-2xs'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 truncate pr-1">
                          <span className="text-slate-400">└</span>
                          <span
                            className={`material-symbols-outlined text-[14px] ${
                              isNodeActive ? 'text-amber-400' : 'text-slate-500'
                            }`}
                          >
                            {getNodeIcon(node.type)}
                          </span>
                          <span className="truncate text-[11px]">{node.name}</span>
                        </div>
                        <span
                          className={`text-[9px] px-1 rounded uppercase shrink-0 font-bold ${
                            isNodeActive ? 'bg-slate-800 text-amber-300' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {node.type}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================
          VIEW 3: GB18030 热敏字库 (Char Palette)
         ======================================================== */}
      {activeTab === 'chars' && (
        <div className="flex-1 flex flex-col gap-2 overflow-y-auto">
          <div className="text-[10px] font-mono text-slate-500 flex items-center justify-between">
            <span>点击追加字符至当前节点:</span>
            <span className="text-[9px] text-slate-400">GB18030 点阵符号</span>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {THERMAL_CHARS.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  printerAudio.playBeep();
                  onInsertChar(item.char);
                }}
                title={item.title}
                className="bg-white/70! backdrop-blur-xl! border! border-white/60! h-10 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/90 text-slate-800 text-base flex items-center justify-center font-mono cursor-pointer transition-all active:scale-95 shadow-2xs hover:border-slate-300"
              >
                {item.char}
              </button>
            ))}
          </div>

          <div className="mt-auto p-2 rounded-xl bg-slate-50 border border-slate-200 text-[10px] font-mono text-slate-600">
            <div className="font-bold text-slate-800 mb-0.5">点阵字库指令映射</div>
            <div>• 闪烁星 ✦: 门头装饰符 (ESC !)</div>
            <div>• 剪刀 ✂: 撕纸齿孔断线 (ESC 3)</div>
            <div>• 皇冠 ♛: VIP 反白钻卡 (GS B 01)</div>
          </div>
        </div>
      )}
    </SpotlightCard>
  );
};
