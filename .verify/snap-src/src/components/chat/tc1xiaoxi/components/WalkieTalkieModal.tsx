import React, { useState, useEffect } from 'react';

interface WalkieTalkieModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetOrderTitle?: string;
  onSendVoiceMessage?: (msg: string) => void;
}

export const WalkieTalkieModal: React.FC<WalkieTalkieModalProps> = ({
  isOpen,
  onClose,
  targetOrderTitle,
  onSendVoiceMessage,
}) => {
  const [isPressing, setIsPressing] = useState(false);
  const [channel, setChannel] = useState<'CH#04' | 'CH#01' | 'CH#02' | 'CH#03'>('CH#04');
  const [talkDuration, setTalkDuration] = useState(0);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isPressing) {
      setTalkDuration(0);
      interval = setInterval(() => {
        setTalkDuration((d) => d + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isPressing]);

  if (!isOpen) return null;

  const playRadioChime = (type: 'start' | 'stop') => {
    try {
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.type = 'sine';
      if (type === 'start') {
        osc.frequency.setValueAtTime(880, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1760, audioCtx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.12);
      } else {
        osc.frequency.setValueAtTime(1200, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(600, audioCtx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.12);
      }
    } catch {
      // AudioContext unavailable in headless or restricted mode
    }
  };

  const handleStartTalk = () => {
    setIsPressing(true);
    playRadioChime('start');
  };

  const handleStopTalk = () => {
    if (isPressing) {
      setIsPressing(false);
      playRadioChime('stop');
      if (onSendVoiceMessage) {
        onSendVoiceMessage(`[${channel}] 语音指令: 针对 ${targetOrderTitle || '全车流水'} 催单/协调 (时长 ${talkDuration || 1}s)`);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ptt-modal-title"
      className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in"
    >
      <div className="bg-[#111827] text-white rounded-[3px] border border-slate-700 w-full max-w-sm shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-3.5 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-900">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#38bdf8] animate-ping"></span>
            <span className="material-symbols-outlined text-[18px] text-[#38bdf8]">sensors</span>
            <h2 id="ptt-modal-title" className="font-headline-sm font-bold text-sm tracking-wide">
              单手工控对讲 · PTT TRANSMITTER
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="关闭对讲"
            className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-white rounded-[3px]"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>

        {/* Channels */}
        <div className="px-3 pt-3 flex items-center justify-between">
          <span className="font-mono text-[10px] text-slate-400 font-bold">频段信道</span>
          <div className="flex gap-1">
            {(['CH#04', 'CH#01', 'CH#02', 'CH#03'] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannel(ch)}
                className={`px-2 py-0.5 rounded-[2px] font-mono text-[10px] font-bold border transition-colors ${
                  channel === ch
                    ? 'bg-[#006494] text-white border-[#38bdf8]'
                    : 'bg-slate-800 text-slate-400 border-slate-700 hover:border-slate-500'
                }`}
              >
                {ch}
              </button>
            ))}
          </div>
        </div>

        {/* Display Status */}
        <div className="p-4 flex flex-col items-center justify-center gap-2">
          {targetOrderTitle && (
            <div className="font-mono text-[11px] text-[#38bdf8] bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700">
              目标: {targetOrderTitle}
            </div>
          )}

          <div
            className={`w-32 h-32 rounded-full border-4 flex flex-col items-center justify-center transition-all select-none cursor-pointer ${
              isPressing
                ? 'bg-red-600/30 border-red-500 shadow-[0_0_30px_rgba(239,68,68,0.6)] scale-105'
                : 'bg-slate-800 border-[#006494] hover:border-[#38bdf8] shadow-lg'
            }`}
            onMouseDown={handleStartTalk}
            onMouseUp={handleStopTalk}
            onMouseLeave={handleStopTalk}
            onTouchStart={handleStartTalk}
            onTouchEnd={handleStopTalk}
            role="button"
            tabIndex={0}
            aria-label="按住说话对讲按键"
          >
            <span
              className={`material-symbols-outlined text-[36px] transition-transform ${
                isPressing ? 'text-red-400 scale-110' : 'text-[#38bdf8]'
              }`}
            >
              mic
            </span>
            <span className="font-bold text-xs mt-1">
              {isPressing ? `正在广播 ${talkDuration}s` : '按住讲话'}
            </span>
            <span className="font-mono text-[9px] text-slate-400">
              {isPressing ? '释放发送' : 'HOLD TO TALK'}
            </span>
          </div>

          {/* Sound waves animation */}
          <div className="flex items-center gap-1 h-5 mt-2">
            {[12, 20, 36, 16, 28, 44, 24, 32, 14, 22].map((height, i) => (
              <span
                key={i}
                className={`w-1 rounded-full transition-all ${
                  isPressing ? 'bg-red-400 animate-pulse' : 'bg-slate-700'
                }`}
                style={{
                  height: isPressing ? `${(height % 24) + 8}px` : '4px',
                }}
              />
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-3 py-2.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            RTK: 18ms
          </span>
          <span>按键长按或直接点选快捷回复</span>
        </div>
      </div>
    </div>
  );
};
