import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'motion/react';
import { DiningTable, WaitingQueueItem } from '../../types';
import { sound } from '../../utils/audio';
import { AnimatedButton } from '../ui/AnimatedButton';
import { CashRegisterTicker, StateMachineText } from '../ui/CashRegisterTicker';

export interface NewTablePayload {
  id: string;
  name: string;
  area: 'patio' | 'indoor' | 'bar';
  areaLabel: string;
  capacity: number;
}

interface QuickSeatModalProps {
  isOpen: boolean;
  onClose: () => void;
  tables: DiningTable[];
  queue: WaitingQueueItem[];
  preSelectedTableId?: string;
  preSelectedQueueId?: string;
  onSeatSuccess: (
    tableId: string,
    diners: number,
    queueId?: string,
    newTablePayload?: NewTablePayload
  ) => void;
}

const ALL_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const QUICK_LETTERS = ['A', 'B', 'C', 'D', 'E', 'Z'];

const AREA_BY_LETTER: Record<
  string,
  { area: 'patio' | 'indoor' | 'bar'; areaLabel: string; desc: string }
> = {
  A: { area: 'patio', areaLabel: '外摆区', desc: '餐车前广场露台区' },
  B: { area: 'indoor', areaLabel: '室内散座', desc: '联营室内标准散座区' },
  C: { area: 'bar', areaLabel: '餐车吧台', desc: '车载高脚凳互动吧台' },
  D: { area: 'patio', areaLabel: '东侧外摆', desc: '外摆扩展机动坐席' },
  E: { area: 'indoor', areaLabel: 'VIP卡座', desc: '半包围静谧卡座区' },
  Z: { area: 'patio', areaLabel: '验证机动区', desc: '高峰期临时加桌与测试台' },
};

const getAreaMetaForLetter = (letter: string) => {
  return (
    AREA_BY_LETTER[letter] || {
      area: 'patio' as const,
      areaLabel: `${letter}区机动席`,
      desc: `${letter}序列扩展机动台位`,
    }
  );
};

/**
 * 解析桌台号的首字母与末尾递增序号 (例如 "A10" -> { prefix: 'A', num: 10 })
 */
const parseTableCode = (tableId: string): { prefix: string; num: number } | null => {
  const match = tableId.trim().match(/^([A-Za-z]+)(\d+)$/);
  if (!match) return null;
  return {
    prefix: match[1].toUpperCase(),
    num: parseInt(match[2], 10),
  };
};

export const QuickSeatModal: React.FC<QuickSeatModalProps> = ({
  isOpen,
  onClose,
  tables,
  queue,
  preSelectedTableId,
  preSelectedQueueId,
  onSeatSuccess,
}) => {
  // 当前选中的字母分组 (支持 A ~ Z 任意切换)
  const [activeLetter, setActiveLetter] = useState<string>('A');
  // 是否展开全量 A-Z 字母矩阵抽屉
  const [showFullAlphabet, setShowFullAlphabet] = useState<boolean>(false);
  // 当前选中的目标桌号 (可以是已有桌号如 A1/Z9，也可以是递增新建桌号如 A4/A11)
  const [selectedTableId, setSelectedTableId] = useState<string>(
    preSelectedTableId || tables.find((t) => t.status === 'idle')?.id || 'A4'
  );
  // 关联排队号
  const [selectedQueueId, setSelectedQueueId] = useState<string>(
    preSelectedQueueId || ''
  );
  // 就餐人数
  const [diners, setDiners] = useState<number>(2);

  // 计算每个字母分组下的台位映射、最大序号、下一递增序号与统计
  const letterGroups = useMemo(() => {
    const map: Record<
      string,
      {
        existingTables: DiningTable[];
        byNumber: Record<number, DiningTable>;
        maxNum: number;
        nextIncrementNum: number;
        nextTableId: string;
        idleCount: number;
        diningCount: number;
        cleaningCount: number;
        reservedCount: number;
      }
    > = {};

    ALL_LETTERS.forEach((letter) => {
      const existing: DiningTable[] = [];
      const byNum: Record<number, DiningTable> = {};
      let maxNum = 0;

      tables.forEach((t) => {
        const parsed = parseTableCode(t.id) || parseTableCode(t.name);
        if (parsed && parsed.prefix === letter) {
          existing.push(t);
          byNum[parsed.num] = t;
          if (parsed.num > maxNum) {
            maxNum = parsed.num;
          }
        }
      });

      const nextIncrementNum = maxNum + 1;
      const nextTableId = `${letter}${nextIncrementNum}`;

      map[letter] = {
        existingTables: existing,
        byNumber: byNum,
        maxNum,
        nextIncrementNum,
        nextTableId,
        idleCount: existing.filter((t) => t.status === 'idle').length,
        diningCount: existing.filter((t) => t.status === 'dining').length,
        cleaningCount: existing.filter((t) => t.status === 'cleaning').length,
        reservedCount: existing.filter((t) => t.status === 'reserved').length,
      };
    });

    return map;
  }, [tables]);

  // 初始化打开弹窗时的默认字母与选中桌号
  useEffect(() => {
    if (!isOpen) return;

    if (preSelectedTableId) {
      setSelectedTableId(preSelectedTableId);
      const parsed = parseTableCode(preSelectedTableId);
      if (parsed) {
        setActiveLetter(parsed.prefix);
      }
    } else {
      // 默认定位到 A 区，如果 A 区有空闲桌优先选空闲桌，否则自动指向 A 区下一递增桌号
      const groupA = letterGroups['A'];
      const firstIdleInA = groupA?.existingTables.find((t) => t.status === 'idle');
      if (firstIdleInA) {
        setActiveLetter('A');
        setSelectedTableId(firstIdleInA.id);
      } else if (groupA) {
        setActiveLetter('A');
        setSelectedTableId(groupA.nextTableId);
      }
    }

    if (preSelectedQueueId) {
      setSelectedQueueId(preSelectedQueueId);
      const q = queue.find((item) => item.id === preSelectedQueueId);
      if (q) setDiners(q.people);
    }
  }, [isOpen, preSelectedTableId, preSelectedQueueId, queue]);

  if (!isOpen) return null;

  const currentGroup = letterGroups[activeLetter] || letterGroups['A'];
  const currentAreaMeta = getAreaMetaForLetter(activeLetter);

  // 构建当前字母下的可视化桌号网格 (Visual Table Number Grid)
  // 规则：最少展示 1~12 号（若当前字母已有桌号或选中递增号超过 11，则动态扩展网格上限至 max + 2），
  // 从而直观呈现 1~N 的已建台位状态、空缺槽位以及末尾自动递增新台位 (如已有 1-10 则高亮显示 11 新建位)
  const gridSlots = useMemo(() => {
    const selectedParsed = parseTableCode(selectedTableId);
    const selectedNumInCurrentLetter =
      selectedParsed && selectedParsed.prefix === activeLetter ? selectedParsed.num : 0;

    const highestNum = Math.max(
      11,
      currentGroup.nextIncrementNum,
      selectedNumInCurrentLetter
    );
    const totalSlots = Math.min(24, Math.ceil((highestNum + 1) / 4) * 4);

    return Array.from({ length: totalSlots }, (_, idx) => {
      const num = idx + 1;
      const slotId = `${activeLetter}${num}`;
      const existingTable = currentGroup.byNumber[num];
      const isNextAutoIncrement = num === currentGroup.nextIncrementNum;
      return {
        num,
        slotId,
        existingTable,
        isNextAutoIncrement,
      };
    });
  }, [activeLetter, currentGroup, selectedTableId]);

  // 切换字母分组并智能选中该字母下的推荐桌台
  const handleSelectLetter = (letter: string, autoPickIncrement = false) => {
    sound.playTick();
    setActiveLetter(letter);
    const grp = letterGroups[letter];
    if (!grp) return;

    if (autoPickIncrement) {
      setSelectedTableId(grp.nextTableId);
      return;
    }

    // 若该字母下有空闲待客桌台则优先选中，否则自动选中末尾递增新桌号 (如 A1~A10 已存在 -> 自动选 A11)
    const idleTable = grp.existingTables.find((t) => t.status === 'idle');
    if (idleTable) {
      setSelectedTableId(idleTable.id);
    } else {
      setSelectedTableId(grp.nextTableId);
    }
  };

  // 首字母 A <-> Z 循环步进切换
  const handleStepLetter = (delta: number) => {
    const idx = ALL_LETTERS.indexOf(activeLetter);
    const nextIdx = (idx + delta + ALL_LETTERS.length) % ALL_LETTERS.length;
    handleSelectLetter(ALL_LETTERS[nextIdx]);
  };

  // 判断当前选中的桌号是否为尚未创建的「新递增桌号」
  const existingSelectedTable = tables.find((t) => t.id === selectedTableId);
  const isCreatingNewTable = !existingSelectedTable;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sound.playCompleteChime();

    if (isCreatingNewTable) {
      const parsed = parseTableCode(selectedTableId);
      const letter = parsed ? parsed.prefix : activeLetter;
      const meta = getAreaMetaForLetter(letter);
      const newPayload: NewTablePayload = {
        id: selectedTableId,
        name: selectedTableId,
        area: meta.area,
        areaLabel: meta.areaLabel,
        capacity: Math.max(2, diners <= 2 ? 2 : diners <= 4 ? 4 : 6),
      };
      onSeatSuccess(selectedTableId, diners, selectedQueueId || undefined, newPayload);
    } else {
      onSeatSuccess(selectedTableId, diners, selectedQueueId || undefined);
    }
    onClose();
  };

  // 顶部快捷字母列表：确保当前选中的非标准字母也能实时出现在快捷栏中
  const displayedQuickLetters = useMemo(() => {
    if (QUICK_LETTERS.includes(activeLetter)) return QUICK_LETTERS;
    return [...QUICK_LETTERS.slice(0, 5), activeLetter, 'Z'];
  }, [activeLetter]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 14 }}
        transition={{ type: 'spring', damping: 26, stiffness: 340 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[408px] max-h-[90vh] bg-white rounded-[6px] shadow-2xl border border-[#d3d1cb] overflow-hidden flex flex-col"
      >
        {/* 1. 弹窗顶栏 Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#e5e7eb] bg-[#FAF9F7] shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[17px] text-[#35404e]">
              grid_on
            </span>
            <span className="text-[13px] font-extrabold text-[#111827] tracking-tight">
              按字母序列开台 · 可视化台位矩阵
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full bg-[#eef3fa] border border-[#c9d8ec] text-[#35404e] tabular-nums text-[10.5px] font-bold flex items-center gap-1">
              <span>目标:</span>
              <CashRegisterTicker value={selectedTableId} />
              {isCreatingNewTable && (
                <span className="text-[9px] bg-[#35404e] text-white px-1 rounded-[2px] leading-tight">
                  新递增
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                onClose();
              }}
              className="p-1 rounded-[4px] text-[#8a9096] hover:text-[#5A5854] hover:bg-[#E2E2DF]/50 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        </div>

        {/* 2. 主体滚动内容区 */}
        <form
          onSubmit={handleSubmit}
          className="p-3 flex flex-col gap-2.5 overflow-y-auto no-scrollbar"
        >
          {/* 模块 A: 首字母切换与自动递增控制台 */}
          <div className="bg-[#FAF9F7] rounded-[5px] border border-[#e5e7eb] p-2.5 flex flex-col gap-2">
            {/* 第一行：字母切换标题 + 首尾字母快速跳转 (A <-> Z) + A-Z 全字母展开按钮 */}
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-3.5 rounded-full bg-[#35404e]" />
                <span className="text-[11.5px] font-extrabold text-[#111827]">
                  首字母分区切换
                </span>
                <span className="text-[10px] text-[#71767b] font-medium">
                  ({currentAreaMeta.areaLabel})
                </span>
              </div>

              <div className="flex items-center gap-1">
                {/* 首字母 A / 末字母 Z 一键切换器 */}
                <button
                  type="button"
                  onClick={() =>
                    handleSelectLetter(activeLetter === 'A' ? 'Z' : 'A')
                  }
                  className="h-6 px-2 rounded-[3px] bg-white border border-[#d3d1cb] hover:border-[#35404e] text-[#35404e] text-[10px] font-bold flex items-center gap-0.5 cursor-pointer transition-colors shadow-2xs btn-press"
                  title="在首字母 A 与最末尾字母 Z 之间一键切换"
                >
                  <span className="material-symbols-outlined text-[12px]">
                    swap_horiz
                  </span>
                  <span>{activeLetter === 'A' ? '切至末字母 Z' : '回首字母 A'}</span>
                </button>

                {/* 展开/收起 A-Z 全部 26 字母选择器 */}
                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setShowFullAlphabet((prev) => !prev);
                  }}
                  className={`h-6 px-2 rounded-[3px] border text-[10px] font-bold flex items-center gap-0.5 cursor-pointer transition-colors btn-press ${
                    showFullAlphabet
                      ? 'bg-[#35404e] border-[#35404e] text-white'
                      : 'bg-white border-[#d3d1cb] text-[#5a5854] hover:text-[#111827]'
                  }`}
                >
                  <span>A-Z全量</span>
                  <span
                    className={`material-symbols-outlined text-[12px] transition-transform duration-300 ${
                      showFullAlphabet ? 'rotate-180' : ''
                    }`}
                  >
                    expand_more
                  </span>
                </button>
              </div>
            </div>

            {/* 第二行：前后字母步进 + 常用字母胶囊栏 */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleStepLetter(-1)}
                className="w-7 h-8 rounded-[4px] bg-white border border-[#d3d1cb] hover:border-[#35404e] text-[#37352f] flex items-center justify-center cursor-pointer shrink-0 btn-press"
                title="上一个字母"
              >
                <span className="material-symbols-outlined text-[15px]">
                  chevron_left
                </span>
              </button>

              <div className="grid grid-cols-6 gap-1 flex-1">
                {displayedQuickLetters.map((letter) => {
                  const isCurrent = activeLetter === letter;
                  const grp = letterGroups[letter];
                  const totalInLetter = grp?.existingTables.length || 0;

                  return (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => handleSelectLetter(letter)}
                      className={`relative h-8 rounded-[4px] border flex flex-col items-center justify-center transition-all cursor-pointer btn-press ${
                        isCurrent
                          ? 'bg-[#35404e] border-[#35404e] text-white shadow-xs'
                          : 'bg-white border-[#d3d1cb] text-[#1a1a17] hover:border-[#35404e]/60'
                      }`}
                    >
                      <span className="tabular-nums text-[12px] font-extrabold leading-none">
                        {letter}区
                      </span>
                      <span
                        className={`tabular-nums text-[8.5px] leading-none mt-0.5 ${
                          isCurrent ? 'text-[#dbe6f5]' : 'text-[#71767b]'
                        }`}
                      >
                        {totalInLetter > 0 ? `${totalInLetter}桌` : `新${letter}1`}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => handleStepLetter(1)}
                className="w-7 h-8 rounded-[4px] bg-white border border-[#d3d1cb] hover:border-[#35404e] text-[#37352f] flex items-center justify-center cursor-pointer shrink-0 btn-press"
                title="下一个字母"
              >
                <span className="material-symbols-outlined text-[15px]">
                  chevron_right
                </span>
              </button>
            </div>

            {/* 可展开的 A ~ Z 26 字母全量切换面板 */}
            {showFullAlphabet && (
              <div className="pt-1.5 border-t border-[#e5e7eb] grid grid-cols-9 gap-1 animate-roll-unfold">
                {ALL_LETTERS.map((letter) => {
                  const isCurrent = activeLetter === letter;
                  const hasTables = (letterGroups[letter]?.existingTables.length || 0) > 0;
                  return (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => handleSelectLetter(letter)}
                      className={`h-6 rounded-[3px] tabular-nums text-[11px] font-bold flex items-center justify-center cursor-pointer transition-all relative ${
                        isCurrent
                          ? 'bg-[#35404e] text-white shadow-2xs'
                          : hasTables
                          ? 'bg-[#eef3fa] text-[#35404e] border border-[#c9d8ec] hover:bg-[#c9d8ec]'
                          : 'bg-white text-[#71767b] border border-[#e2e2df] hover:border-[#35404e]'
                      }`}
                    >
                      <span>{letter}</span>
                      {hasTables && !isCurrent && (
                        <span className="absolute top-0.5 right-0.5 w-1 h-1 rounded-full bg-[#3f4a5b]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 第三行：智能顺延递增开台横幅 (如 A 区已有 1~3 则自动推荐 A4；已有 1~10 则自动推荐 A11) */}
            <div className="mt-0.5 pt-2 border-t border-[#e5e7eb] flex items-center justify-between gap-2">
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1 text-[11px] font-bold text-[#111827]">
                  <span className="material-symbols-outlined text-[14px] text-[#35404e]">
                    auto_awesome
                  </span>
                  <span>
                    {activeLetter}序列最大桌号:{' '}
                    <strong className="tabular-nums text-[#35404e]">
                      {currentGroup.maxNum > 0
                        ? `${activeLetter}1 ~ ${activeLetter}${currentGroup.maxNum}`
                        : '暂无已开台位'}
                    </strong>
                  </span>
                </div>
                <span className="text-[10px] text-[#71767b] truncate">
                  按字母递增规则，下一顺延新桌号自动锁定为{' '}
                  <strong className="tabular-nums text-[#2b593f]">
                    {currentGroup.nextTableId}
                  </strong>
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  sound.playTick();
                  setSelectedTableId(currentGroup.nextTableId);
                }}
                className={`h-7.5 px-2.5 rounded-[4px] tabular-nums text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-all btn-press shadow-2xs ${
                  selectedTableId === currentGroup.nextTableId
                    ? 'bg-[#2b593f] text-white ring-2 ring-[#2b593f]/30'
                    : 'bg-[#edf3ec] border border-[#c4dcbc] text-[#244c35] hover:bg-[#dfe9dc]'
                }`}
              >
                <span className="material-symbols-outlined text-[13px]">
                  add_circle
                </span>
                <span>递增开台</span>
                <CashRegisterTicker value={currentGroup.nextTableId} />
              </button>
            </div>
          </div>

          {/* 模块 B: 当前字母下的可视化桌号网格视图 (Visual Table Number Grid View) */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between px-0.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[11.5px] font-extrabold text-[#111827]">
                  [{activeLetter}区] 可视化桌号网格视图
                </span>
                <span className="text-[10px] tabular-nums text-[#71767b]">
                  (<CashRegisterTicker value={`${ activeLetter }1~${ activeLetter }${ gridSlots.length }`} />)
                </span>
              </div>

              {/* 实时状态图例 */}
              <div className="flex items-center gap-2 text-[9.5px] font-medium text-[#71767b]">
                <span className="flex items-center gap-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2b593f]" />
                  <span>空闲({currentGroup.idleCount})</span>
                </span>
                <span className="flex items-center gap-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#3f4a5b]" />
                  <span>就餐({currentGroup.diningCount})</span>
                </span>
                <span className="flex items-center gap-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#c26d00]" />
                  <span>保洁/锁({currentGroup.cleaningCount + currentGroup.reservedCount})</span>
                </span>
              </div>
            </div>

            {/* 4 列高密度可视化桌号矩阵 */}
            <div className="grid grid-cols-4 gap-1.5 max-h-[210px] overflow-y-auto pr-0.5">
              {gridSlots.map((slot) => {
                const { slotId, existingTable, isNextAutoIncrement } = slot;
                const isSelected = selectedTableId === slotId;
                const status = existingTable?.status;

                // 视觉状态样式计算
                let cardStyle =
                  'border-dashed border-[#d3d1cb] bg-[#fcfcfb] text-[#71767b] hover:border-[#35404e] hover:text-[#35404e]';
                let badgeText = '空置可建';
                let dotColor = 'bg-[#8a9096]';

                if (existingTable) {
                  if (status === 'idle') {
                    cardStyle =
                      'border-[#a3c79a] bg-[#edf3ec]/80 text-[#065f46] hover:bg-[#dfe9dc]';
                    badgeText = `空闲·${existingTable.capacity}人`;
                    dotColor = 'bg-[#2b593f]';
                  } else if (status === 'dining') {
                    cardStyle =
                      'border-[#c9d8ec] bg-[#f0f9ff]/80 text-[#35404e] hover:bg-[#eef3fa]';
                    badgeText = `就餐·${existingTable.currentDiners || existingTable.capacity}人`;
                    dotColor = 'bg-[#3f4a5b]';
                  } else if (status === 'cleaning') {
                    cardStyle =
                      'border-[#ecd9a8] bg-[#fdf6e3] text-[#92400e]';
                    badgeText = '保洁翻台';
                    dotColor = 'bg-[#c26d00]';
                  } else if (status === 'reserved') {
                    cardStyle =
                      'border-[#c9d8ec] bg-[#eef3fa] text-[#5b21b6]';
                    badgeText = '预约锁定';
                    dotColor = 'bg-[#4a5568]';
                  }
                } else if (isNextAutoIncrement) {
                  cardStyle =
                    'border-dashed border-[#2b593f] bg-[#edf3ec]/50 text-[#244c35] hover:bg-[#edf3ec]';
                  badgeText = '⚡顺延递增';
                  dotColor = 'bg-[#2b593f] animate-ping';
                }

                if (isSelected) {
                  cardStyle =
                    'border-[#35404e] bg-[#35404e] text-white font-bold shadow-xs ring-2 ring-[#35404e]/25';
                }

                return (
                  <button
                    key={slotId}
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setSelectedTableId(slotId);
                    }}
                    className={`relative py-2 px-1.5 rounded-[4px] border text-center flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer btn-press ${cardStyle}`}
                  >
                    {/* 右上角顺延新号角标 */}
                    {isNextAutoIncrement && !existingTable && (
                      <span
                        className={`absolute -top-1 -right-1 px-1 rounded-[2px] text-[8px] tabular-nums font-bold leading-tight ${
                          isSelected
                            ? 'bg-[#7fae76] text-[#001020]'
                            : 'bg-[#2b593f] text-white'
                        }`}
                      >
                        +1递增
                      </span>
                    )}

                    <div className="flex items-center gap-1">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isSelected ? 'bg-white' : dotColor
                        }`}
                      />
                      <span className="tabular-nums text-[13px] font-extrabold leading-none">
                        <CashRegisterTicker value={slotId} />
                      </span>
                    </div>

                    <span
                      className={`text-[9.5px] leading-tight truncate max-w-full ${
                        isSelected ? 'text-[#dbe6f5] font-semibold' : 'opacity-85'
                      }`}
                    >
                      <StateMachineText text={badgeText} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 模块 C: 就餐人数选择 */}
          <div className="flex items-center justify-between py-2 px-2.5 rounded-[4px] bg-[#FAF9F7] border border-[#e5e7eb]">
            <div className="flex flex-col">
              <span className="text-[11px] font-bold text-[#5A5854]">
                就餐宾客人数
              </span>
              <span className="text-[9.5px] text-[#8a9096]">
                自动匹配餐具份数与茶位
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 6, 8].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setDiners(num);
                  }}
                  className={`w-7 h-7 rounded-[4px] tabular-nums text-[12px] font-bold transition-all cursor-pointer btn-press flex items-center justify-center ${
                    diners === num
                      ? 'bg-[#35404e] text-white shadow-2xs'
                      : 'bg-white border border-[#d3d1cb] text-[#5A5854] hover:border-[#35404e]'
                  }`}
                >
                  <CashRegisterTicker value={num} />
                </button>
              ))}
            </div>
          </div>

          {/* 模块 D: 关联等位排队号 (可选) */}
          {queue.length > 0 && (
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold text-[#5A5854] flex items-center justify-between">
                <span>关联等位排队号 (可选)</span>
                <span className="tabular-nums text-[10px] text-[#a85b00]">
                  当前 <CashRegisterTicker value={`${queue.length}组`} /> 候补
                </span>
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {queue.map((q) => {
                  const isQueueSelected = selectedQueueId === q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        sound.playTick();
                        setSelectedQueueId(isQueueSelected ? '' : q.id);
                        setDiners(q.people);
                      }}
                      className={`flex items-center justify-between p-2 rounded-[4px] border text-[11px] transition-all cursor-pointer btn-press ${
                        isQueueSelected
                          ? 'border-[#35404e] bg-[#f0f9ff] text-[#35404e] font-bold ring-1 ring-[#35404e]'
                          : 'border-[#d3d1cb] bg-white text-[#5A5854] hover:bg-[#FAF9F7]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="tabular-nums px-1.5 py-0.2 rounded-[2px] bg-[#3f4a5b] text-white text-[10px] font-bold shrink-0">
                          <CashRegisterTicker value={q.id} />
                        </span>
                        <span className="truncate">
                          {q.customerName}(<CashRegisterTicker value={`${q.people}人`} />)
                        </span>
                      </div>
                      <span className="tabular-nums text-[10px] text-[#a85b00] shrink-0 ml-1">
                        <CashRegisterTicker value={`${q.waitingMinutes}m`} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. 底部确认与取消操作栏 */}
          <div className="flex items-center gap-2 pt-2 border-t border-[#e5e7eb]">
            <AnimatedButton
              type="button"
              variant="outline"
              size="sm"
              showArrows={false}
              onClick={onClose}
              className="flex-1 h-8.5 text-[11px] rounded-[4px]"
            >
              取消
            </AnimatedButton>
            <AnimatedButton
              type="submit"
              variant="primary"
              size="sm"
              showArrows={true}
              leftIcon={
                <span className="material-symbols-outlined text-[14px]">
                  {isCreatingNewTable ? 'add_Home_work' : 'check_circle'}
                </span>
              }
              className="flex-2 h-8.5 text-[11.5px] font-bold rounded-[4px]"
            >
              {isCreatingNewTable
                ? `新建并开台 [${selectedTableId}] (${diners}人)`
                : `确认入座 [${selectedTableId}] (${diners}人)`}
            </AnimatedButton>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
};
