import React from 'react';
import { TemplateSuite, AestheticPreset } from '../types/receipt';
import { STITCH_PROJECT_INFO } from '../data/receiptTemplates';
import { printerAudio } from '../utils/audio';

interface ShowcaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  suites: TemplateSuite[];
  activeSuiteId: string;
  onSelectSuite: (suiteId: string) => void;
  presets: AestheticPreset[];
  onSelectPreset: (presetId: string) => void;
  /** 模板管理（偏差外新增）：导入/删除由父级落地（含 localStorage 持久化） */
  onImportSuite?: (suite: TemplateSuite) => void;
  onDeleteSuite?: (suiteId: string) => void;
}

export const ShowcaseModal: React.FC<ShowcaseModalProps> = ({
  isOpen,
  onClose,
  suites,
  activeSuiteId,
  onSelectSuite,
  presets,
  onSelectPreset,
  onImportSuite,
  onDeleteSuite,
}) => {
  const [mgmtOpen, setMgmtOpen] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  if (!isOpen) return null;

  const activeSuite = suites.find((s) => s.id === activeSuiteId) || suites[0];

  const exportSuite = () => {
    const json = JSON.stringify(activeSuite, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${activeSuite.title.replace(/[\\/:*?"<>|]/g, '_')}.suite.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    printerAudio.playBeep();
  };

  const importSuite = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as TemplateSuite;
        if (!parsed.id || !parsed.title || !Array.isArray(parsed.copies) || parsed.copies.length === 0) {
          alert('导入失败：不是有效的套系文件（缺少 id/title/copies）');
          return;
        }
        // id 冲突 → 重生成
        const imported: TemplateSuite = { ...parsed, id: `suite-imp-${Date.now().toString(36)}` };
        imported.copies = imported.copies.map((c, i) => ({ ...c, id: `${imported.id}-c${i + 1}`, suiteId: imported.id }));
        onImportSuite?.(imported);
        printerAudio.playBeep();
      } catch {
        alert('导入失败：JSON 解析错误');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-normal">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-500 shadow-2xs">
              <span className="material-symbols-outlined text-[22px]">layers</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  7套小票模板全景展台
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-mono font-bold">
                  Stitch Design Tokens
                </span>
              </div>
              <p className="text-slate-500 text-xs font-mono mt-0.5">
                项目: <span className="font-semibold text-slate-700">{STITCH_PROJECT_INFO.title}</span> (ID: {STITCH_PROJECT_INFO.id}) · 穿透主入口总控
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-slate-200/70 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>

          {/* 模板管理下拉（导入/导出/删除 集中入口） */}
          <div className="relative ml-2" onMouseLeave={() => setMgmtOpen(false)}>
            <button
              type="button"
              onClick={() => setMgmtOpen((v) => !v)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-semibold cursor-pointer transition-colors shadow-2xs"
            >
              <span className="material-symbols-outlined text-[15px]">database</span>
              模板管理
              <span className="material-symbols-outlined text-[14px]">{mgmtOpen ? 'expand_less' : 'expand_more'}</span>
            </button>
            {mgmtOpen && (
              <div className="absolute right-0 top-full mt-1 w-56 bg-white rounded-lg border border-slate-200 shadow-xl z-10 overflow-hidden">
                <button
                  type="button"
                  onClick={() => { exportSuite(); setMgmtOpen(false); }}
                  className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px] text-emerald-600">download</span>
                  导出当前套系（{activeSuite.title.slice(0, 8)}…）
                </button>
                <button
                  type="button"
                  onClick={() => { fileRef.current?.click(); setMgmtOpen(false); }}
                  className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer border-t border-slate-100"
                >
                  <span className="material-symbols-outlined text-[16px] text-blue-600">upload</span>
                  导入套系 JSON 文件
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) importSuite(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`确认删除套系「${activeSuite.title}」？该操作不可撤销。`)) {
                      printerAudio.playCutterClick();
                      onDeleteSuite?.(activeSuite.id);
                      setMgmtOpen(false);
                    }
                  }}
                  className="w-full px-3 py-2 text-left text-xs text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer border-t border-slate-100"
                >
                  <span className="material-symbols-outlined text-[16px]">delete_forever</span>
                  删除当前套系
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Content Body: Grid of 7 Template Suites */}
        <div className="p-5 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-slate-100/50">
          {suites.map((suite, index) => {
            const isActive = suite.id === activeSuiteId;
            const primaryCopy = suite.copies[0];
            const matchedPreset = presets.find((p) => p.screenId === suite.screenId) || presets[index];

            return (
              <div
                key={suite.id}
                onClick={() => {
                  if (!isActive) {
                    printerAudio.playBeep();
                    onSelectSuite(suite.id);
                    if (matchedPreset) onSelectPreset(matchedPreset.id);
                  }
                }}
                className={`bg-white rounded-xl border transition flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-md select-none ${
                  isActive
                    ? 'border-amber-500 ring-2 ring-amber-400/50'
                    : 'border-slate-200 hover:border-amber-400 hover:ring-2 hover:ring-amber-300/40 cursor-pointer'
                }`}
              >
                {/* Card Header */}
                <div className="p-3.5 border-b border-slate-100 bg-white">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                      SCREEN #{index + 1} · {suite.category}
                    </span>
                    <span
                      className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded ${
                        isActive
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isActive ? '当前套系' : suite.badge}
                    </span>
                  </div>
                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm line-clamp-1">
                    {suite.title}
                  </h4>
                  <p className="text-slate-500 text-[11px] font-mono mt-0.5 line-clamp-1">
                    {suite.subtitle}
                  </p>
                  {/* 7 Business Copies Pills */}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {suite.copies.map((c) => (
                      <span
                        key={c.id}
                        className="text-[8.5px] px-1.5 py-0.2 rounded bg-amber-50 border border-amber-200/70 text-amber-900 font-mono font-medium truncate max-w-[90px]"
                        title={c.title}
                      >
                        #{c.number} {c.tag}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center gap-1 font-mono text-[9px] text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200/60">
                    <span className="text-slate-500 font-semibold">ID:</span>
                    <span className="truncate">{suite.screenId}</span>
                  </div>
                </div>

                {/* Mini Receipt Preview Simulation */}
                <div className="p-3 bg-slate-50/70 border-b border-slate-100 flex justify-center items-center">
                  <div
                    className="w-full max-w-[240px] bg-white border border-gray-300 shadow-xs p-2.5 font-mono text-[9px] text-gray-800 leading-tight space-y-1.5 select-none"
                    style={{
                      fontFamily:
                        suite.fontType === 'serif'
                          ? "Georgia, 'Songti SC', serif"
                          : suite.fontType === 'mono'
                          ? "'JetBrains Mono', monospace"
                          : 'sans-serif',
                    }}
                  >
                    {/* Mini Header */}
                    <div
                      className={`text-center font-bold py-1 px-1 text-[8.5px] truncate ${
                        primaryCopy?.nodes[0]?.invertPrint
                          ? 'bg-black text-white'
                          : 'border border-black'
                      }`}
                    >
                      {primaryCopy?.nodes[0]?.text || suite.title}
                    </div>

                    {/* Mini Node 1 preview */}
                    {primaryCopy?.nodes[1] && (
                      <div className="text-center text-[8px] text-gray-600 border-b border-dotted border-gray-400 pb-1 truncate">
                        {primaryCopy.nodes[1]?.text}
                      </div>
                    )}

                    {/* Mini dishes / items sample */}
                    <div className="space-y-0.5 text-[7.5px] text-gray-600 py-0.5">
                      <div className="flex justify-between">
                        <span className="truncate max-w-[140px]">
                          {primaryCopy?.nodes[2]?.text || '品项明细'}
                        </span>
                        <span className="font-bold">•••</span>
                      </div>
                      <div className="flex justify-between text-black font-bold">
                        <span>{primaryCopy?.nodes[3]?.text || '应收总计'}</span>
                      </div>
                    </div>

                    {/* Mini voucher or note */}
                    {primaryCopy?.nodes[4] && (
                      <div className="text-[7px] text-center p-1 bg-gray-50 border border-dashed border-gray-300 truncate">
                        {primaryCopy.nodes[4]?.text}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="p-3 bg-white flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => {
                      printerAudio.playBeep();
                      onSelectSuite(suite.id);
                      if (matchedPreset) {
                        onSelectPreset(matchedPreset.id);
                      }
                      onClose();
                    }}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-slate-900 text-white hover:bg-black'
                        : 'bg-amber-500 hover:bg-amber-600 text-white shadow-2xs'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]">
                      {isActive ? 'check_circle' : 'swap_horiz'}
                    </span>
                    <span>{isActive ? '正在编辑此套系' : '载入此套系并返回编辑'}</span>
                  </button>

                  {matchedPreset && (
                    <button
                      type="button"
                      onClick={() => {
                        printerAudio.playBeep();
                        onSelectPreset(matchedPreset.id);
                      }}
                      title="仅应用该套系的美学排版令牌 (字体/间距/反显)"
                      className="px-2 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer transition-colors"
                    >
                      <span className="material-symbols-outlined text-[15px]">tune</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer info */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-mono text-slate-500">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>穿透主入口统管 7 套模板 · 切换后经营联别自动刷新加载</span>
          </div>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onClose();
            }}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold cursor-pointer transition-colors"
          >
            完成选览
          </button>
        </div>
      </div>
    </div>
  );
};
