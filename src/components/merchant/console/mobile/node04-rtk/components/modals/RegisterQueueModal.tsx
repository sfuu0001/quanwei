import React, { useState, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { WaitingQueueItem } from '../../types';
import { sound } from '../../utils/audio';
import { AnimatedButton } from '../ui/AnimatedButton';

const ALL_LETTERS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

const PRESET_LETTER_CONFIGS: Record<string, { label: string; desc: string; peopleDefault: number }> = {
  A: { label: 'A小桌', desc: '1-2人散座', peopleDefault: 2 },
  B: { label: 'B中桌', desc: '3-4人卡座', peopleDefault: 4 },
  C: { label: 'C大桌', desc: '5-8人大桌', peopleDefault: 6 },
  D: { label: 'D包厢', desc: '8人+包厢', peopleDefault: 8 },
  P: { label: 'P自提', desc: '到店打包', peopleDefault: 1 },
  V: { label: 'V贵宾', desc: 'VIP专席', peopleDefault: 4 },
};

// 预点单热门套餐快选推荐
const PRESET_PRE_ORDERS = [
  { name: '主厨推荐双人炙烤精选餐', price: 128, count: 2 },
  { name: '金牌脆皮乳鸽经典双人餐', price: 168, count: 2 },
  { name: '潮汕牛肉丸汤粉+冷泡茶', price: 48, count: 1 },
  { name: '四人合家欢招牌大桌精选', price: 258, count: 4 },
];

export interface RegisterQueueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddQueue: (queueItem: WaitingQueueItem) => void;
  nextQueueNum?: number;
  title?: string;
  subtitle?: string;
  existingIds?: string[];
  initialLetter?: string;
  onAddTicketDetail?: (detail: {
    ticketId: string;
    letter: string;
    numberStr: string;
    customerName: string;
    phone: string;
    people: number;
    preference: string;
    note: string;
    tableTypeLabel: string;
    estimatedWait: number;
    allowPreOrder: boolean;
    preOrderAmount?: number;
    preOrderDishes?: string[];
  }) => void;
}

export const RegisterQueueModal: React.FC<RegisterQueueModalProps> = ({
  isOpen,
  onClose,
  onAddQueue,
  nextQueueNum,
  title = '排队登记',
  subtitle = '现场取号与叫号登记',
  existingIds = [],
  initialLetter = 'A',
  onAddTicketDetail,
}) => {
  // 1. 首字母与号码模式
  const [selectedLetter, setSelectedLetter] = useState<string>(initialLetter.toUpperCase());
  const [showFullLetterGrid, setShowFullLetterGrid] = useState<boolean>(false);
  const [numberMode, setNumberMode] = useState<'auto' | 'custom'>('auto');
  const [customDigits, setCustomDigits] = useState<string>('01');

  // 数字编号生成策略: 光标集中状态追踪
  const [isInputFocused, setIsInputFocused] = useState<boolean>(false);
  const numberInputRef = useRef<HTMLInputElement | null>(null);

  // 2. 预点单开关 (打开允许预点单，关闭不允许)
  const [allowPreOrder, setAllowPreOrder] = useState<boolean>(true);
  const [preOrderAmount, setPreOrderAmount] = useState<number>(128);

  // 3. 顾客基础信息
  const [customerName, setCustomerName] = useState<string>('王先生');
  const [phone, setPhone] = useState<string>('138****6688');
  const [people, setPeople] = useState<number>(2);
  const [preference, setPreference] = useState<string>('餐车外摆区');
  const [needBabyChair, setNeedBabyChair] = useState<boolean>(false);
  const [customNote, setCustomNote] = useState<string>('微信预点已就绪 · 靠窗优先');

  // 计算指定字母的下一个顺序号码
  const calcNextSeqNumber = (letter: string): string => {
    const regex = new RegExp(`^#?${letter}(\\d+)`, 'i');
    let maxNum = 0;
    existingIds.forEach((id) => {
      const match = id.match(regex);
      if (match) {
        const n = parseInt(match[1], 10);
        if (!isNaN(n) && n > maxNum) maxNum = n;
      }
    });
    const nextVal = maxNum > 0 ? maxNum + 1 : (nextQueueNum && letter === 'A' ? nextQueueNum : 1);
    return String(nextVal).padStart(2, '0');
  };

  // 当前生效的号码数字
  const effectiveNumber = useMemo(() => {
    if (numberMode === 'auto') {
      return calcNextSeqNumber(selectedLetter);
    }
    const sanitized = customDigits.replace(/\D/g, '');
    return sanitized ? String(parseInt(sanitized, 10)).padStart(2, '0') : '01';
  }, [numberMode, selectedLetter, customDigits, existingIds, nextQueueNum]);

  // 最终的完整票号
  const finalTicketId = useMemo(() => {
    return `#${selectedLetter}${effectiveNumber}`;
  }, [selectedLetter, effectiveNumber]);

  if (!isOpen) return null;

  // 随机选择首字母并自动按顺序生成
  const handleRandomLetterSequential = () => {
    sound.playTick();
    const commonLetters = ['A', 'B', 'C', 'D', 'P', 'V', 'E', 'F', 'G', 'H', 'K', 'M'];
    const randomL = commonLetters[Math.floor(Math.random() * commonLetters.length)];
    setSelectedLetter(randomL);
    setNumberMode('auto');
    if (PRESET_LETTER_CONFIGS[randomL]) {
      setPeople(PRESET_LETTER_CONFIGS[randomL].peopleDefault);
    }
  };

  // 退出光标聚焦叠加模式（切换回单点直达模式: 按1即1，按2即2）
  const handleExitFocus = () => {
    sound.playTick();
    setIsInputFocused(false);
    numberInputRef.current?.blur();
    if (customDigits) {
      const num = parseInt(customDigits, 10);
      if (!isNaN(num)) {
        setCustomDigits(String(num).padStart(2, '0'));
      }
    }
  };

  // 进入光标聚焦叠加模式
  const handleEnterFocus = () => {
    sound.playTick();
    setNumberMode('custom');
    setIsInputFocused(true);
    setTimeout(() => {
      numberInputRef.current?.focus();
    }, 20);
  };

  // 数字编号生成策略:
  // 单点数字按钮不允许占位向后堆加数字，按数字按钮1就是1，2就是2
  // 只有点击输入数字光标集中以后才可以按顺序叠加数字
  const handleKeypadPress = (val: string) => {
    sound.playTick();
    setNumberMode('custom');

    if (val === 'clear') {
      setCustomDigits(isInputFocused ? '' : '01');
      if (isInputFocused) {
        numberInputRef.current?.focus();
      }
      return;
    }

    if (val === 'backspace') {
      if (isInputFocused) {
        setCustomDigits((prev) => prev.slice(0, -1));
        numberInputRef.current?.focus();
      } else {
        setCustomDigits('01');
      }
      return;
    }

    // 只有点击输入数字光标集中以后才可以按顺序叠加数字
    if (isInputFocused) {
      setCustomDigits((prev) => {
        const sanitized = prev.replace(/^0+/, '');
        const next = sanitized + val;
        return next.slice(0, 4) || val;
      });
      numberInputRef.current?.focus();
    } else {
      // 单点数字按钮不允许占位向后堆加数字，按数字按钮1就是1，2就是2
      const formatted = val.padStart(2, '0');
      setCustomDigits(formatted);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sound.playCompleteChime();
    const now = new Date();
    const pickupTime = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const config = PRESET_LETTER_CONFIGS[selectedLetter];
    const specDesc = config ? config.label : `${selectedLetter}型桌位`;

    // 预估时长根据人数与字母
    const estWait =
      selectedLetter === 'A' ? 12 : selectedLetter === 'B' ? 20 : selectedLetter === 'C' ? 35 : 15;

    // 1. 标准排队回调
    onAddQueue({
      id: finalTicketId.replace(/^#/, ''),
      customerName,
      people,
      phone,
      preference,
      waitingMinutes: 0,
      pickupTime,
      preOrder: allowPreOrder && customNote.trim()
        ? {
            dishCount: 1,
            amount: preOrderAmount,
            dishes: [customNote.trim()],
          }
        : undefined,
    });

    // 2. 全景叫号工作区专有深度明细回调
    if (onAddTicketDetail) {
      onAddTicketDetail({
        ticketId: finalTicketId,
        letter: selectedLetter,
        numberStr: effectiveNumber,
        customerName,
        phone,
        people,
        preference,
        note: allowPreOrder ? (customNote.trim() || '预点精选餐品就绪') : '未开启预点 (仅排位取号)',
        tableTypeLabel: specDesc,
        estimatedWait: estWait,
        allowPreOrder,
        preOrderAmount: allowPreOrder ? preOrderAmount : 0,
        preOrderDishes: allowPreOrder && customNote.trim() ? [customNote.trim()] : [],
      });
    }

    onClose();
  };

  // 称谓快速标签
  const handleQuickTitle = (suffix: string) => {
    sound.playTick();
    const cleanName = customerName.replace(/(先生|女士|贵宾|总|经理|同学)/g, '').trim();
    setCustomerName((cleanName || '王') + suffix);
  };

  // 容量分配提示
  const getCapacityHint = (num: number) => {
    if (num <= 2) return '建议规格：A小桌 (1-2人) 或 餐车吧台 · 翻台最快';
    if (num <= 4) return '建议规格：B中桌 (3-4人) · 标准卡座';
    if (num <= 6) return '建议规格：C大桌 (5-6人) · 外摆长桌';
    return '建议规格：D包厢或联动拼台 (8人+) · 需协调大桌位';
  };

  const areaOptions = [
    { id: '餐车外摆区', name: '餐车外摆区', icon: 'deck', desc: '视野开阔 · 遮阳伞座', speed: '快' },
    { id: '室内散座 / 卡座', name: '室内散座 / 卡座', icon: 'table_restaurant', desc: '恒温空调 · 舒适软包', speed: '适中' },
    { id: '餐车吧台', name: '餐车吧台', icon: 'local_bar', desc: '即点即制 · 快速翻台', speed: '极快' },
    { id: '任意可就座', name: '任意可就座', icon: 'bolt', desc: '系统速配 · 优先叫号', speed: '优先' },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 14 }}
        transition={{ type: 'spring', damping: 26, stiffness: 380 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[430px] bg-white rounded-[4px] shadow-2xl border border-[#d1d5db] overflow-hidden flex flex-col max-h-[94vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#d1d5db] bg-[#FAF9F7]">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-[3px] bg-[#006699] text-white flex items-center justify-center shadow-2xs">
              <span className="material-symbols-outlined text-[16px]">confirmation_number</span>
            </span>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[13px] font-bold text-[#0f172a] leading-tight">
                  {title}
                </span>
                <span className="tabular-nums text-[9px] px-1.5 py-0.2 rounded-[2px] bg-[#006699]/10 text-[#006699] font-bold border border-[#006699]/20">
                  A-Z 全字母调度
                </span>
              </div>
              <p className="text-[9.5px] text-[#64748b] leading-tight mt-0.5">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex flex-col items-end">
              <span className="text-[9px] text-[#64748b] font-medium leading-none">生成凭条号</span>
              <span className="tabular-nums font-black text-[15px] text-[#006699] leading-tight tracking-wider">
                {finalTicketId}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playTick();
                onClose();
              }}
              className="w-6.5 h-6.5 flex items-center justify-center rounded-[3px] text-[#64748b] hover:text-[#0f172a] hover:bg-[#e2e8f0] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-3.5 flex flex-col gap-3 overflow-y-auto max-h-[calc(94vh-115px)]">
          {/* 1. 首字母 A-Z 选择与数字生成中枢 */}
          <div className="bg-[#f8fafc] rounded-[4px] border border-[#e2e8f0] p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-[#006699]">
                  match_case
                </span>
                <span className="text-[11px] font-bold text-[#334155]">
                  叫号首字母
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleRandomLetterSequential}
                  className="px-2 py-0.5 rounded-[2px] bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-[9.5px] tabular-nums font-bold flex items-center gap-0.5 cursor-pointer active:scale-95 transition-all"
                  title="随机首字母按序生成"
                >
                  <span className="material-symbols-outlined text-[12px]">casino</span>
                  <span>随机按序</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setShowFullLetterGrid(!showFullLetterGrid);
                  }}
                  className="px-1.5 py-0.5 rounded-[2px] bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-[9.5px] tabular-nums cursor-pointer"
                >
                  {showFullLetterGrid ? '收起' : '全部字母'}
                </button>
              </div>
            </div>

            {/* 常用前缀快捷选择卡 */}
            <div className="grid grid-cols-6 gap-1 tabular-nums">
              {['A', 'B', 'C', 'D', 'P', 'V'].map((letter) => {
                const cfg = PRESET_LETTER_CONFIGS[letter];
                const isSelected = selectedLetter === letter;
                return (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setSelectedLetter(letter);
                      if (cfg) setPeople(cfg.peopleDefault);
                    }}
                    className={`py-1 rounded-[3px] text-center border transition-all cursor-pointer flex flex-col items-center ${
                      isSelected
                        ? 'bg-[#006699] text-white border-[#006699] shadow-2xs font-bold'
                        : 'bg-white border-[#cbd5e1] text-[#334155] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    <span className="text-[12px] leading-tight font-black">{letter}</span>
                    <span className="text-[8px] opacity-80 leading-none">{cfg?.label.slice(1) || '号'}</span>
                  </button>
                );
              })}
            </div>

            {/* 展开全部 26 字母矩阵 (A-B-C-D-E-F-G...-Z) */}
            <AnimatePresence>
              {showFullLetterGrid && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden pt-1"
                >
                  <div className="p-2 bg-white rounded-[3px] border border-[#cbd5e1] shadow-2xs">
                    <div className="flex items-center justify-between mb-1.5 text-[9px] text-slate-500 tabular-nums">
                      <span>选择字母前缀:</span>
                      <span className="font-bold text-[#006699]">当前: {selectedLetter}</span>
                    </div>
                    <div className="grid grid-cols-9 gap-1 tabular-nums">
                      {ALL_LETTERS.map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => {
                            sound.playTick();
                            setSelectedLetter(l);
                          }}
                          className={`h-6.5 rounded-[2px] text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center ${
                            selectedLetter === l
                              ? 'bg-[#006699] text-white border-[#006699] shadow-2xs scale-105'
                              : 'bg-[#fafafa] border-[#e2e8f0] text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 号码生成策略: 顺序生成 VS 1-0 数字自定义 */}
            <div className="pt-1.5 border-t border-[#e2e8f0] flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-[#475569] flex items-center gap-1 tabular-nums">
                  <span>编号生成:</span>
                </span>
                <div className="flex items-center gap-1 text-[10px] tabular-nums">
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setNumberMode('auto');
                    }}
                    className={`px-2 py-0.5 rounded-[2px] border cursor-pointer ${
                      numberMode === 'auto'
                        ? 'bg-[#006699] text-white border-[#006699] font-bold'
                        : 'bg-white border-[#cbd5e1] text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    按序 ({calcNextSeqNumber(selectedLetter)})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setNumberMode('custom');
                    }}
                    className={`px-2 py-0.5 rounded-[2px] border cursor-pointer ${
                      numberMode === 'custom'
                        ? 'bg-[#006699] text-white border-[#006699] font-bold'
                        : 'bg-white border-[#cbd5e1] text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    自定义数字
                  </button>
                </div>
              </div>

              {/* 当处于自定义数字模式，显示输入框与 1-0 快捷小键盘 */}
              {numberMode === 'custom' && (
                <div className="bg-white p-2.5 rounded-[3px] border border-[#cbd5e1] space-y-2 animate-intro-down">
                  {/* 1. 两种模式清晰指示与切换标签 */}
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-[3px] border border-slate-200 text-[10px] tabular-nums">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleExitFocus}
                      className={`flex-1 py-1 rounded-[2px] font-bold text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${
                        !isInputFocused
                          ? 'bg-white text-[#006699] shadow-2xs border border-slate-300'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[13px]">touch_app</span>
                      <span>单点替换</span>
                    </button>

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleEnterFocus}
                      className={`flex-1 py-1 rounded-[2px] font-bold text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${
                        isInputFocused
                          ? 'bg-amber-500 text-white shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[13px]">edit</span>
                      <span>光标连续输入</span>
                    </button>
                  </div>

                  {/* 2. 输入框与光标激活状态栏 */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold text-slate-700 tabular-nums">
                        当前数字:
                      </span>
                      {isInputFocused ? (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 font-bold">
                          光标聚焦中
                        </span>
                      ) : (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                          单点替换
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {/* 数值减1按钮: 聚焦状态下防止失焦 */}
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          if (isInputFocused) e.preventDefault();
                        }}
                        onClick={() => {
                          sound.playTick();
                          const currentVal = parseInt(customDigits || '1', 10);
                          const n = Math.max(1, (isNaN(currentVal) ? 1 : currentVal) - 1);
                          setCustomDigits(isInputFocused ? String(n) : String(n).padStart(2, '0'));
                          if (isInputFocused) {
                            numberInputRef.current?.focus();
                          }
                        }}
                        className="w-5.5 h-6.5 rounded-[2px] bg-slate-100 border border-slate-300 text-slate-700 flex items-center justify-center font-bold text-[11px] cursor-pointer hover:bg-slate-200 active:scale-95 transition-all"
                        title="数值减1 (聚焦时不退出光标)"
                      >
                        -
                      </button>

                      {/* 核心数字输入框: 点击即可聚焦光标，按 Enter / Esc 均可退出 */}
                      <div className="relative">
                        <input
                          ref={numberInputRef}
                          type="text"
                          value={customDigits}
                          onFocus={() => {
                            setIsInputFocused(true);
                          }}
                          onBlur={() => {
                            setIsInputFocused(false);
                            if (customDigits) {
                              const num = parseInt(customDigits, 10);
                              if (!isNaN(num) && num > 0) {
                                setCustomDigits(String(num).padStart(2, '0'));
                              } else {
                                setCustomDigits('01');
                              }
                            } else {
                              setCustomDigits('01');
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === 'Escape') {
                              e.preventDefault();
                              e.stopPropagation();
                              handleExitFocus();
                            }
                          }}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                            setCustomDigits(val);
                          }}
                          className={`w-18 text-center tabular-nums font-black text-[14px] rounded-[2px] py-0.5 outline-none transition-all cursor-text ${
                            isInputFocused
                              ? 'bg-amber-50/90 text-amber-900 border-2 border-amber-500 shadow-xs ring-1 ring-amber-400/40'
                              : 'bg-[#f8fafc] text-[#006699] border border-[#cbd5e1] hover:border-[#006699]'
                          }`}
                        />
                      </div>

                      {/* 数值加1按钮: 聚焦状态下防止失焦，保持光标持续聚焦 */}
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          if (isInputFocused) e.preventDefault();
                        }}
                        onClick={() => {
                          sound.playTick();
                          const currentVal = parseInt(customDigits || '0', 10);
                          const n = Math.min(9999, (isNaN(currentVal) ? 0 : currentVal) + 1);
                          setCustomDigits(isInputFocused ? String(n) : String(n).padStart(2, '0'));
                          if (isInputFocused) {
                            numberInputRef.current?.focus();
                          }
                        }}
                        className="w-5.5 h-6.5 rounded-[2px] bg-slate-100 border border-slate-300 text-slate-700 flex items-center justify-center font-bold text-[11px] cursor-pointer hover:bg-slate-200 active:scale-95 transition-all"
                        title="数值加1 (聚焦时不退出光标)"
                      >
                        +
                      </button>

                      {/* 快捷聚焦 / 退出聚焦切换按钮 */}
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                        }}
                        onClick={() => {
                          if (isInputFocused) {
                            handleExitFocus();
                          } else {
                            handleEnterFocus();
                          }
                        }}
                        className={`px-2 h-6.5 rounded-[2px] text-[9.5px] tabular-nums font-bold border transition-colors cursor-pointer flex items-center gap-0.5 ${
                          isInputFocused
                            ? 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100'
                            : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                        }`}
                        title={isInputFocused ? '退出聚焦' : '聚焦输入框'}
                      >
                        <span className="material-symbols-outlined text-[13px]">
                          {isInputFocused ? 'close' : 'edit_square'}
                        </span>
                        <span>{isInputFocused ? '完成' : '聚焦'}</span>
                      </button>
                    </div>
                  </div>

                  {/* 3. 1-0 数字微型九宫格键盘 */}
                  <div className="grid grid-cols-6 gap-1 tabular-nums text-[11px]">
                    {['1', '2', '3', '4', '5', '6'].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onMouseDown={(e) => {
                          if (isInputFocused) e.preventDefault();
                        }}
                        onClick={() => handleKeypadPress(d)}
                        className="py-1 rounded-[2px] bg-slate-50 hover:bg-slate-100 border border-slate-200 font-bold text-slate-800 cursor-pointer active:scale-95 transition-all"
                      >
                        {d}
                      </button>
                    ))}
                    {['7', '8', '9', '0'].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onMouseDown={(e) => {
                          if (isInputFocused) e.preventDefault();
                        }}
                        onClick={() => handleKeypadPress(d)}
                        className="py-1 rounded-[2px] bg-slate-50 hover:bg-slate-100 border border-slate-200 font-bold text-slate-800 cursor-pointer active:scale-95 transition-all"
                      >
                        {d}
                      </button>
                    ))}
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        if (isInputFocused) e.preventDefault();
                      }}
                      onClick={() => handleKeypadPress('backspace')}
                      className="py-1 rounded-[2px] bg-rose-50 hover:bg-rose-100 border border-rose-200 font-bold text-rose-700 cursor-pointer active:scale-95 text-[9.5px]"
                    >
                      ⌫退格
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        if (isInputFocused) e.preventDefault();
                      }}
                      onClick={() => handleKeypadPress('clear')}
                      className="py-1 rounded-[2px] bg-slate-100 hover:bg-slate-200 border border-slate-300 font-bold text-slate-600 cursor-pointer active:scale-95 text-[9.5px]"
                    >
                      清空
                    </button>
                  </div>

                  {/* 4. 处于聚焦状态时，显示便捷退出操作按钮 */}
                  {isInputFocused ? (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleExitFocus}
                      className="w-full py-1 rounded-[2px] bg-emerald-600 hover:bg-emerald-700 text-white tabular-nums text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all active:scale-98 shadow-2xs"
                    >
                      <span className="material-symbols-outlined text-[13px]">check</span>
                      <span>完成输入 ({customDigits})</span>
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          {/* 2. 宾客信息 */}
          <div className="bg-[#f8fafc] rounded-[4px] border border-[#e2e8f0] p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-bold text-[#334155] flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px] text-[#006699]">badge</span>
                <span>宾客信息</span>
              </span>
              <span className="text-[9.5px] text-[#94a3b8] tabular-nums">STEP 02</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {/* 称呼 */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-semibold text-[#475569]">称谓 / 姓氏</label>
                  <div className="flex items-center gap-0.5">
                    {['先生', '女士', '贵宾'].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => handleQuickTitle(t)}
                        className={`px-1 py-0.2 text-[8.5px] rounded-[2px] border cursor-pointer ${
                          customerName.includes(t)
                            ? 'bg-[#006699] text-white border-[#006699] font-bold'
                            : 'bg-white text-slate-600 border-slate-300'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="例如：王先生"
                  className="px-2 py-1 rounded-[3px] border border-[#cbd5e1] text-[11px] text-[#0f172a] bg-white outline-hidden focus:border-[#006699] font-medium"
                />
              </div>

              {/* 手机号 */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-semibold text-[#475569]">手机号码 / 尾号</label>
                  <span className="text-[8.5px] text-slate-400">播报通知</span>
                </div>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="13800000000 / 尾号"
                  className="px-2 py-1 rounded-[3px] border border-[#cbd5e1] text-[11px] text-[#0f172a] bg-white outline-hidden focus:border-[#006699] tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* 3. 就餐人数与桌型规格 */}
          <div className="bg-[#f8fafc] rounded-[4px] border border-[#e2e8f0] p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-bold text-[#334155] flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px] text-[#006699]">group</span>
                <span>就餐人数规格</span>
              </span>
              <span className="text-[10px] tabular-nums font-bold text-[#006699] bg-[#006699]/10 px-1.5 py-0.2 rounded-[2px]">
                {people} 位宾客
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="grid grid-cols-5 gap-1 flex-1 tabular-nums">
                {[1, 2, 3, 4, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setPeople(n);
                    }}
                    className={`py-1 rounded-[3px] text-[11.5px] font-bold border transition-all cursor-pointer flex flex-col items-center justify-center ${
                      people === n
                        ? 'border-[#006699] bg-[#006699] text-white shadow-2xs'
                        : 'border-[#cbd5e1] bg-white text-[#334155] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    <span>{n}</span>
                    <span className="text-[8px] font-sans font-normal opacity-80 leading-none">
                      {n === 1 ? '单人' : n === 2 ? '双人' : n <= 4 ? '散座' : '大桌'}
                    </span>
                  </button>
                ))}
              </div>

              {/* 步进器 */}
              <div className="flex items-center border border-[#cbd5e1] rounded-[3px] bg-white overflow-hidden shrink-0">
                <button
                  type="button"
                  onMouseDown={(e) => {
                    if (isInputFocused) e.preventDefault();
                  }}
                  onClick={() => {
                    sound.playTick();
                    setPeople((p) => Math.max(1, p - 1));
                    if (isInputFocused) numberInputRef.current?.focus();
                  }}
                  className="w-6 h-7 flex items-center justify-center text-[#64748b] hover:bg-[#f1f5f9] text-[13px] font-bold cursor-pointer"
                >
                  -
                </button>
                <span className="w-6 text-center tabular-nums font-bold text-[11px] text-[#0f172a]">
                  {people}
                </span>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    if (isInputFocused) e.preventDefault();
                  }}
                  onClick={() => {
                    sound.playTick();
                    setPeople((p) => Math.min(16, p + 1));
                    if (isInputFocused) numberInputRef.current?.focus();
                  }}
                  className="w-6 h-7 flex items-center justify-center text-[#64748b] hover:bg-[#f1f5f9] text-[13px] font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 px-2 py-1 rounded-[2px] bg-[#eff6ff] border border-[#bfdbfe] text-[9.5px] text-[#1e40af]">
              <span className="material-symbols-outlined text-[13px] text-[#2563eb] shrink-0">
                lightbulb
              </span>
              <span className="leading-tight">{getCapacityHint(people)}</span>
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <label className="text-[9.5px] text-[#64748b] flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={needBabyChair}
                  onChange={(e) => setNeedBabyChair(e.target.checked)}
                  className="rounded text-[#006699] focus:ring-0 cursor-pointer"
                />
                <span>需要儿童安全座椅 / 轮椅便利位</span>
              </label>
              {needBabyChair && (
                <span className="text-[9px] text-[#d97706] font-bold">★ 已标注特殊座椅</span>
              )}
            </div>
          </div>

          {/* 4. 意向就餐区域 */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold text-[#334155] flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px] text-[#006699]">
                  storefront
                </span>
                <span>意向就餐区域</span>
              </label>
              <span className="text-[9px] text-[#94a3b8]">可指定偏好席位</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {areaOptions.map((opt) => {
                const isSelected = preference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setPreference(opt.id);
                    }}
                    className={`p-1.5 rounded-[3px] border text-left transition-all cursor-pointer flex flex-col gap-0.5 ${
                      isSelected
                        ? 'border-[#006699] bg-[#f0f9ff] text-[#006699] ring-1 ring-[#006699]/30'
                        : 'border-[#cbd5e1] bg-white text-[#334155] hover:bg-[#f8fafc]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <span className={`material-symbols-outlined text-[13px] ${isSelected ? 'text-[#006699]' : 'text-slate-500'}`}>
                          {opt.icon}
                        </span>
                        <span className="text-[10.5px] font-bold">{opt.name}</span>
                      </div>
                      <span className="text-[8px] px-1 py-0.2 rounded bg-slate-100 text-slate-600 tabular-nums">
                        {opt.speed}
                      </span>
                    </div>
                    <span className="text-[8.5px] text-slate-400 leading-tight">{opt.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. 预点单服务开关 */}
          <div className="bg-[#f8fafc] rounded-[4px] border border-[#e2e8f0] p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px] text-[#006699]">
                  restaurant_menu
                </span>
                <span className="text-[11px] font-bold text-[#334155]">
                  预点单
                </span>
              </div>

              {/* 预点单开关组件 */}
              <div className="flex items-center gap-2">
                <span
                  className={`text-[9.5px] tabular-nums font-bold px-1.5 py-0.5 rounded-[2px] transition-all border ${
                    allowPreOrder
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : 'bg-slate-100 text-slate-500 border-slate-300'
                  }`}
                >
                  {allowPreOrder ? '已开启' : '已关闭'}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    sound.playTick();
                    setAllowPreOrder(!allowPreOrder);
                  }}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                    allowPreOrder ? 'bg-[#006699]' : 'bg-slate-300'
                  }`}
                  role="switch"
                  aria-checked={allowPreOrder}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                      allowPreOrder ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* 当预点单开关打开 (允许预点单) */}
            {allowPreOrder ? (
              <div className="space-y-2 animate-intro-down">
                {/* 常用预点套餐快捷选择 */}
                <div className="flex flex-col gap-1">
                  <span className="text-[9.5px] font-medium text-slate-500">
                    推荐套餐:
                  </span>
                  <div className="grid grid-cols-2 gap-1 font-sans">
                    {PRESET_PRE_ORDERS.map((item) => {
                      const isChosen = customNote.includes(item.name);
                      return (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => {
                            sound.playTick();
                            setCustomNote(item.name);
                            setPreOrderAmount(item.price);
                          }}
                          className={`px-1.5 py-1 rounded-[2px] border text-left cursor-pointer transition-all flex flex-col justify-between ${
                            isChosen
                              ? 'bg-[#006699]/10 border-[#006699] text-[#006699] font-bold shadow-2xs'
                              : 'bg-white border-[#cbd5e1] text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="text-[9.5px] leading-tight truncate">{item.name}</span>
                          <span className="text-[8.5px] tabular-nums text-emerald-700 font-bold mt-0.5">
                            ¥{item.price} · {item.count}人份
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 备注输入 */}
                <div className="flex flex-col gap-1">
                  <label className="text-[9.5px] font-bold text-slate-600">
                    预点餐品 / 客制备注
                  </label>
                  <input
                    type="text"
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="如: 双人精选餐 / 免葱蒜"
                    className="w-full bg-white border border-[#cbd5e1] px-2 py-1 rounded-[3px] text-[11px] text-[#0f172a] outline-none focus:border-[#006699] font-medium"
                  />
                </div>

                <div className="px-2 py-1 bg-emerald-50/70 border border-emerald-200 rounded-[2px] flex items-center justify-between text-[9px] text-emerald-800">
                  <span className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-[12px] text-emerald-600">check_circle</span>
                    <span>已允许预点单</span>
                  </span>
                  <span className="tabular-nums font-bold text-emerald-900">
                    ¥{preOrderAmount}
                  </span>
                </div>
              </div>
            ) : (
              /* 当预点单开关关闭 */
              <div className="p-2 bg-slate-100 rounded-[3px] border border-slate-200 text-slate-500 space-y-1 animate-intro-down">
                <div className="flex items-center gap-1 text-[10px] font-bold text-slate-600">
                  <span className="material-symbols-outlined text-[13px] text-slate-400">
                    block
                  </span>
                  <span>未开启预点单 (仅取号)</span>
                </div>
              </div>
            )}
          </div>

          {/* 6. 凭条预览 */}
          <div className="p-2 rounded-[4px] bg-[#FAF9F7] border border-dashed border-[#006699]/40 flex flex-col gap-1 text-[10px] text-slate-700 tabular-nums">
            <div className="flex items-center justify-between border-b border-dashed border-slate-300 pb-1">
              <div className="flex items-center gap-1 text-[#006699] font-bold">
                <span className="material-symbols-outlined text-[14px]">receipt_long</span>
                <span>凭条存根</span>
              </div>
              <span
                className={`text-[9px] font-bold px-1 rounded-[2px] border ${
                  allowPreOrder
                    ? 'text-emerald-700 bg-emerald-50 border-emerald-300'
                    : 'text-slate-500 bg-slate-100 border-slate-300'
                }`}
              >
                {allowPreOrder ? '预点单' : '纯排队'}
              </span>
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <span>
                票号: <strong className="text-[13px] text-[#006699] font-black">{finalTicketId}</strong>
              </span>
              <span className="text-slate-500">
                {selectedLetter}型桌 · {people}人 · {preference}
              </span>
            </div>

            <div className="flex items-center justify-between text-[9px] text-slate-500">
              <span>顾客: {customerName} ({phone.slice(-4)})</span>
              <span>预估 ~{selectedLetter === 'A' ? 12 : selectedLetter === 'B' ? 20 : 35}m</span>
            </div>

            <div className="pt-0.5 text-[8.5px] border-t border-dashed border-slate-200 flex items-center justify-between">
              <span className="text-slate-600 truncate max-w-[240px]">
                {allowPreOrder
                  ? `餐品: ${customNote || '双人精选餐'}`
                  : '未开预点'}
              </span>
              <span className="tabular-nums text-slate-500">
                {allowPreOrder ? `¥${preOrderAmount}` : '免挂单'}
              </span>
            </div>
          </div>

          {/* 7. Footer Action Buttons */}
          <div className="flex items-center gap-2 pt-1 border-t border-[#d1d5db]">
            <AnimatedButton
              type="button"
              variant="outline"
              size="sm"
              showArrows={false}
              onClick={onClose}
              className="flex-1 h-8 text-[11px]"
            >
              取消
            </AnimatedButton>

            <AnimatedButton
              type="submit"
              variant="primary"
              size="sm"
              showArrows={true}
              leftIcon={<span className="material-symbols-outlined text-[14px]">print</span>}
              className="flex-2 h-8 text-[11px] font-bold"
            >
              打印凭条并创建叫号
            </AnimatedButton>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
};
