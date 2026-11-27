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
      <div className="bg-white rounded-2xl shadow-2xl border border-[#E2E2DF] max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-normal">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E2DF] flex items-center justify-between bg-[#FCFCFB]/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#fdf6e3] border border-[#ecd9a8] flex items-center justify-center text-[#c26d00] shadow-2xs">
              <span className="material-symbols-outlined text-[22px]">layers</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-[#111827] text-sm sm:text-base">
                  7套小票模板全景展台
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#f7e9c9] text-[#6b3900] border border-[#dcbd7e] tabular-nums font-bold">
                  Stitch Design Tokens
                </span>
              </div>
              <p className="text-[#8A9096] text-xs tabular-nums mt-0.5">
                项目: <span className="font-semibold text-[#5A5854]">{STITCH_PROJECT_INFO.title}</span> (ID: {STITCH_PROJECT_INFO.id}) · 穿透主入口总控
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-[#E2E2DF]/70 hover:bg-[#D3D1CB] text-[#71767B] flex items-center justify-center transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>

          {/* 模板管理下拉（导入/导出/删除 集中入口） */}
          <div className="relative ml-2" onMouseLeave={() => setMgmtOpen(false)}>
            <button
              type="button"
              onClick={() => setMgmtOpen((v) => !v)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#37352F] hover:bg-[#111827] text-white text-[11px] font-semibold cursor-pointer transition-colors shadow-2xs"
            >
              <span className="material-symbols-outlined text-[15px]">database</span>
              模板管理
              <span className="material-symbols-outlined text-[14px]">{mgmtOpen ? 'expand_less' : 'expand_more'}</span>
            </button>
            {mgmtOpen && (
              <div className="absolute right-0 top-full mt-1 w-56 bg-white rounded-lg border border-[#E2E2DF] shadow-xl z-10 overflow-hidden">
                <button
                  type="button"
                  onClick={() => { exportSuite(); setMgmtOpen(false); }}
                  className="w-full px-3 py-2 text-left text-xs text-[#5A5854] hover:bg-[#FCFCFB] flex items-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px] text-[#2b593f]">download</span>
                  导出当前套系（{activeSuite.title.slice(0, 8)}…）
                </button>
                <button
                  type="button"
                  onClick={() => { fileRef.current?.click(); setMgmtOpen(false); }}
                  className="w-full px-3 py-2 text-left text-xs text-[#5A5854] hover:bg-[#FCFCFB] flex items-center gap-2 cursor-pointer border-t border-[#F6F6F4]"
                >
                  <span className="material-symbols-outlined text-[16px] text-[#1a4d88]">upload</span>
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
                  className="w-full px-3 py-2 text-left text-xs text-[#a01616] hover:bg-[#fdf0ef] flex items-center gap-2 cursor-pointer border-t border-[#F6F6F4]"
                >
                  <span className="material-symbols-outlined text-[16px]">delete_forever</span>
                  删除当前套系
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Content Body: Grid of 7 Template Suites */}
        <div className="p-5 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-[#F6F6F4]/50">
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
                    ? 'border-[#c26d00] ring-2 ring-[#c99b3a]/50'
                    : 'border-[#E2E2DF] hover:border-[#c99b3a] hover:ring-2 hover:ring-[#dcbd7e]/40 cursor-pointer'
                }`}
              >
                {/* Card Header */}
                <div className="p-3.5 border-b border-[#F6F6F4] bg-white">
                  <div className="flex items-center justify-between mb-1">
                    <span className="tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-[#F6F6F4] text-[#5A5854] font-bold">
                      SCREEN #{index + 1} · {suite.category}
                    </span>
                    <span
                      className={`text-[10px] font-bold tabular-nums px-2 py-0.5 rounded ${
                        isActive
                          ? 'bg-[#c26d00] text-white'
                          : 'bg-[#F6F6F4] text-[#71767B]'
                      }`}
                    >
                      {isActive ? '当前套系' : suite.badge}
                    </span>
                  </div>
                  <h4 className="font-bold text-[#111827] text-xs sm:text-sm line-clamp-1">
                    {suite.title}
                  </h4>
                  <p className="text-[#8A9096] text-[11px] tabular-nums mt-0.5 line-clamp-1">
                    {suite.subtitle}
                  </p>
                  {/* 7 Business Copies Pills */}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {suite.copies.map((c) => (
                      <span
                        key={c.id}
                        className="text-[8.5px] px-1.5 py-0.2 rounded bg-[#fdf6e3] border border-[#ecd9a8]/70 text-[#6b3900] tabular-nums font-medium truncate max-w-[90px]"
                        title={c.title}
                      >
                        #{c.number} {c.tag}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center gap-1 tabular-nums text-[9px] text-[#A8A6A1] bg-[#FCFCFB] px-1.5 py-0.5 rounded border border-[#E2E2DF]/60">
                    <span className="text-[#8A9096] font-semibold">ID:</span>
                    <span className="truncate">{suite.screenId}</span>
                  </div>
                </div>

                {/* Mini Receipt Preview Simulation */}
                <div className="p-3 bg-[#FCFCFB]/70 border-b border-[#F6F6F4] flex justify-center items-center">
                  <div
                    className="w-full max-w-[240px] bg-white border border-[#D3D1CB] shadow-xs p-2.5 tabular-nums text-[9px] text-[#37352F] leading-tight space-y-1.5 select-none"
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
                      <div className="text-center text-[8px] text-[#71767B] border-b border-dotted border-[#A8A6A1] pb-1 truncate">
                        {primaryCopy.nodes[1]?.text}
                      </div>
                    )}

                    {/* Mini dishes / items sample */}
                    <div className="space-y-0.5 text-[7.5px] text-[#71767B] py-0.5">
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
                      <div className="text-[7px] text-center p-1 bg-[#FCFCFB] border border-dashed border-[#D3D1CB] truncate">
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
                        ? 'bg-[#111827] text-white hover:bg-black'
                        : 'bg-[#c26d00] hover:bg-[#a85b00] text-white shadow-2xs'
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
                      className="px-2 py-1.5 rounded-lg border border-[#D3D1CB] hover:bg-[#FCFCFB] text-[#5A5854] text-xs font-medium cursor-pointer transition-colors"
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
        <div className="px-5 py-3 border-t border-[#E2E2DF] bg-[#FCFCFB] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs tabular-nums text-[#8A9096]">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#4d7a45] animate-pulse"></span>
            <span>穿透主入口统管 7 套模板 · 切换后经营联别自动刷新加载</span>
          </div>
          <button
            type="button"
            onClick={() => {
              printerAudio.playBeep();
              onClose();
            }}
            className="px-4 py-1.5 rounded-xl bg-[#37352F] hover:bg-[#111827] text-white font-semibold cursor-pointer transition-colors"
          >
            完成选览
          </button>
        </div>
      </div>
    </div>
  );
};
