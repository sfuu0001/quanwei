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
      className="p-3.5 flex flex-col gap-2.5 bg-white/95 backdrop-blur-sm border-[#E2E2DF] h-full"
    >
      {/* Header and View Mode Switcher */}
      <div className="flex items-center justify-between pb-2 border-b border-[#F6F6F4]">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[18px] text-[#a85b00]">
            {activeTab === 'grid' ? 'grid_view' : activeTab === 'tree' ? 'account_tree' : 'font_download'}
          </span>
          <span className="tabular-nums text-xs font-bold text-[#37352F] uppercase tracking-wider">
            {activeTab === 'grid' ? '一级网格与二级布局' : activeTab === 'tree' ? '节点大纲树' : 'GB18030 字库'}
          </span>
        </div>

        {/* Tab switch buttons */}
        <div className="flex items-center bg-[#F6F6F4] p-0.5 rounded-lg border border-[#E2E2DF] text-[10px] tabular-nums">
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              setActiveTab('grid');
            }}
            className={`px-2 py-0.5 rounded-md font-semibold transition cursor-pointer ${
              activeTab === 'grid'
                ? 'bg-white text-[#111827] shadow-2xs'
                : 'text-[#8A9096] hover:text-[#37352F]'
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
            className={`px-2 py-0.5 rounded-md font-semibold transition cursor-pointer ${
              activeTab === 'tree'
                ? 'bg-white text-[#111827] shadow-2xs'
                : 'text-[#8A9096] hover:text-[#37352F]'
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
            className={`px-2 py-0.5 rounded-md font-semibold transition cursor-pointer ${
              activeTab === 'chars'
                ? 'bg-white text-[#111827] shadow-2xs'
                : 'text-[#8A9096] hover:text-[#37352F]'
            }`}
          >
            字库
          </button>
        </div>
      </div>

      {/* Copy Context indicator */}
      <div className="bg-[#FCFCFB] px-2.5 py-1.5 rounded-xl border border-[#E2E2DF]/80 flex items-center justify-between text-[10px] tabular-nums">
        <div className="flex items-center gap-1.5 truncate">
          <span className="w-1.5 h-1.5 rounded-full bg-[#c26d00] shrink-0"></span>
          <span className="text-[#8A9096]">网格来源:</span>
          <span className="font-bold text-[#37352F] truncate">{activeCopyTitle}</span>
        </div>
        <span className="px-1.5 py-0.2 rounded bg-[#f7e9c9] text-[#6b3900] font-bold shrink-0">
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
            <div className="flex items-center justify-between text-[11px] tabular-nums">
              <span className="font-bold text-[#5A5854] flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px] text-[#a85b00]">view_compact</span>
                <span>一级结构容器网格 ({containers.length} 容器)</span>
              </span>
              <span className="text-[9px] text-[#A8A6A1]">点击聚焦查看二级布局</span>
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
                    className={`text-left p-2.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
                      isContainerSelected || hasActiveNode
                        ? 'bg-[#fdf6e3]/80 border-[#c99b3a] text-[#111827] shadow-2xs ring-2 ring-[#dcbd7e]'
                        : 'bg-white hover:bg-[#FCFCFB] border-[#E2E2DF] text-[#5A5854]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px] text-[#71767B]">
                          {c.icon}
                        </span>
                        <span className="tabular-nums text-[9px] font-bold px-1 rounded bg-[#F6F6F4] text-[#5A5854]">
                          {c.tag}
                        </span>
                      </div>
                      <span className="tabular-nums text-[9px] text-[#A8A6A1] font-medium">
                        {c.nodeIds.length} 元素
                      </span>
                    </div>

                    <div className="font-bold text-[11px] truncate leading-tight text-[#111827]">
                      {c.name}
                    </div>

                    {c.hardwareOpcodes && c.hardwareOpcodes.length > 0 && (
                      <div className="flex items-center gap-1 flex-wrap my-1">
                        {c.hardwareOpcodes.map((op, i) => (
                          <span
                            key={i}
                            className="tabular-nums text-[8px] px-1 py-0.2 rounded bg-[#F6F6F4] border border-[#E2E2DF] text-[#71767B]"
                          >
                            {op}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[9px] tabular-nums text-[#A8A6A1] mt-1 pt-1 border-t border-[#F6F6F4]">
                      <span>Dot {c.startDotRow}~{c.startDotRow + c.heightDots}</span>
                      <span className="text-[#8f4d00] font-bold">{c.heightDots}d</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 分隔装饰线 */}
          <div className="border-b border-dashed border-[#E2E2DF]"></div>

          {/* 二级结构布局 (Secondary Element Layout for Active Container) */}
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px] tabular-nums">
              <span className="font-bold text-[#5A5854] flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px] text-[#a85b00]">account_tree</span>
                <span>
                  二级元素布局: <strong className="text-[#111827]">{currentContainer?.name || '容器元素'}</strong>
                </span>
              </span>
              <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#F6F6F4] text-[#71767B] tabular-nums">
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
                    className={`p-2.5 rounded-xl border text-xs tabular-nums transition duration-fast cursor-pointer flex flex-col gap-1 ${
                      isNodeActive
                        ? 'bg-[#111827] text-white border-[#111827] shadow-xs ring-2 ring-[#A8A6A1]/40'
                        : 'bg-white hover:bg-[#FCFCFB] text-[#5A5854] border-[#E2E2DF]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`material-symbols-outlined text-[15px] ${
                            isNodeActive ? 'text-[#c99b3a]' : 'text-[#71767B]'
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
                            isNodeActive ? 'bg-[#37352F] text-[#c99b3a]' : 'bg-[#F6F6F4] text-[#5A5854]'
                          }`}
                        >
                          {node.type}
                        </span>
                        <span
                          className={`text-[9px] px-1 py-0.2 rounded font-bold ${
                            node.invertPrint
                              ? isNodeActive
                                ? 'bg-[#c99b3a] text-black'
                                : 'bg-black text-white'
                              : isNodeActive
                              ? 'bg-[#37352F] text-[#D3D1CB]'
                              : 'bg-[#F6F6F4] text-[#71767B]'
                          }`}
                        >
                          {node.invertPrint ? 'GS B' : node.scale}
                        </span>
                      </div>
                    </div>

                    {/* Content text snippet */}
                    <div
                      className={`text-[10.5px] truncate font-sans ${
                        isNodeActive ? 'text-[#E2E2DF]' : 'text-[#71767B]'
                      }`}
                    >
                      {node.text}
                    </div>

                    {node.meta?.subtext && (
                      <div
                        className={`text-[9.5px] truncate ${
                          isNodeActive ? 'text-[#A8A6A1]' : 'text-[#A8A6A1]'
                        }`}
                      >
                        {node.meta.subtext}
                      </div>
                    )}

                    {/* Hardware flags */}
                    <div
                      className={`flex items-center gap-2 text-[8.5px] pt-1 border-t ${
                        isNodeActive ? 'border-[#37352F] text-[#A8A6A1]' : 'border-[#F6F6F4] text-[#A8A6A1]'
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
          <div className="text-[10px] tabular-nums text-[#A8A6A1] flex items-center justify-between px-1">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4d7a45]"></span>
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
                className={`flex flex-col border rounded-xl overflow-hidden transition ${
                  isContainerActive
                    ? 'border-[#c99b3a] shadow-2xs bg-[#fdf6e3]/20'
                    : 'border-[#E2E2DF]/90 bg-[#FCFCFB]/50'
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
                    isContainerActive ? 'bg-[#f7e9c9]/80 text-[#111827] font-bold' : 'hover:bg-[#F6F6F4] text-[#5A5854]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="material-symbols-outlined text-[16px] text-[#a85b00]">
                      folder_open
                    </span>
                    <span className="tabular-nums text-xs font-bold">{c.name}</span>
                    <span className="text-[9px] px-1 rounded bg-[#E2E2DF] text-[#5A5854] tabular-nums">
                      {c.tag}
                    </span>
                  </div>
                  <span className="tabular-nums text-[9px] text-[#A8A6A1]">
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
                        className={`pl-3 pr-2 py-1 rounded-lg text-xs tabular-nums transition cursor-pointer flex items-center justify-between ${
                          isNodeActive
                            ? 'bg-[#111827] text-white font-semibold shadow-2xs'
                            : 'hover:bg-[#FCFCFB] text-[#5A5854]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 truncate pr-1">
                          <span className="text-[#A8A6A1]">└</span>
                          <span
                            className={`material-symbols-outlined text-[14px] ${
                              isNodeActive ? 'text-[#c99b3a]' : 'text-[#8A9096]'
                            }`}
                          >
                            {getNodeIcon(node.type)}
                          </span>
                          <span className="truncate text-[11px]">{node.name}</span>
                        </div>
                        <span
                          className={`text-[9px] px-1 rounded uppercase shrink-0 font-bold ${
                            isNodeActive ? 'bg-[#37352F] text-[#dcbd7e]' : 'bg-[#F6F6F4] text-[#71767B]'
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
          <div className="text-[10px] tabular-nums text-[#8A9096] flex items-center justify-between">
            <span>点击追加字符至当前节点:</span>
            <span className="text-[9px] text-[#A8A6A1]">GB18030 点阵符号</span>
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
                className="h-10 rounded-xl bg-[#FCFCFB] hover:bg-[#F6F6F4] border border-[#E2E2DF]/90 text-[#37352F] text-base flex items-center justify-center tabular-nums cursor-pointer transition active:scale-95 shadow-2xs hover:border-[#D3D1CB]"
              >
                {item.char}
              </button>
            ))}
          </div>

          <div className="mt-auto p-2 rounded-xl bg-[#FCFCFB] border border-[#E2E2DF] text-[10px] tabular-nums text-[#71767B]">
            <div className="font-bold text-[#37352F] mb-0.5">点阵字库指令映射</div>
            <div>• 闪烁星 ✦: 门头装饰符 (ESC !)</div>
            <div>• 剪刀 ✂: 撕纸齿孔断线 (ESC 3)</div>
            <div>• 皇冠 ♛: VIP 反白钻卡 (GS B 01)</div>
          </div>
        </div>
      )}
    </SpotlightCard>
  );
};
