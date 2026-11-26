import io, sys

p = 'src/components/merchant/DishParameterRulesModal.tsx'
s = io.open(p, encoding='utf-8').read()
log = []


def rep(a, b, label):
    global s
    if a in s:
        s = s.replace(a, b, 1)
        log.append('OK  ' + label)
    else:
        log.append('MISS ' + label)


# 1) 状态
old_state = """  /* 【2026-11-27】选项组单个选项的实物图选择目标 */
  const [optionChoiceImgTarget, setOptionChoiceImgTarget] = useState<{ gi: number; ci: number } | null>(null);"""

new_state = """  /* 【2026-11-27】选项组单个选项的实物图选择目标 */
  const [optionChoiceImgTarget, setOptionChoiceImgTarget] = useState<{ gi: number; ci: number } | null>(null);

  /* 【2026-11-27】快捷备注（特别偏好）：文案可改、逐项配图、可增删。
     配图按「序号」存本地，保存时才按文案落成 Record，避免改文案把图弄丢。 */
  const DEFAULT_REMARK_PRESETS = ['少放辣', '免葱花', '免香菜', '酱汁另装', '打包加厚'];
  const [editRemarkPresets, setEditRemarkPresets] = useState<string[]>(
    dish.remarkPresets && dish.remarkPresets.length > 0 ? [...dish.remarkPresets] : [...DEFAULT_REMARK_PRESETS]
  );
  const [editRemarkImgByIdx, setEditRemarkImgByIdx] = useState<Record<number, string>>(() => {
    const presets =
      dish.remarkPresets && dish.remarkPresets.length > 0 ? dish.remarkPresets : DEFAULT_REMARK_PRESETS;
    const map: Record<number, string> = {};
    presets.forEach((pr, i) => {
      const url = dish.remarkPresetImages?.[pr];
      if (url) map[i] = url;
    });
    return map;
  });
  const [remarkPresetImgTarget, setRemarkPresetImgTarget] = useState<number | null>(null);"""

rep(old_state, new_state, 'remark state')

# 2) 保存
old_save = "      flavorOptionImages: editFlavorOptionImages,"
new_save = """      flavorOptionImages: editFlavorOptionImages,
      remarkPresets: editRemarkPresets.map((x) => x.trim()).filter(Boolean),
      remarkPresetImages: (() => {
        const rec: Record<string, string> = {};
        editRemarkPresets.forEach((pr, i) => {
          const url = editRemarkImgByIdx[i];
          if (pr.trim() && url) rec[pr.trim()] = url;
        });
        return Object.keys(rec).length > 0 ? rec : undefined;
      })(),"""

rep(old_save, new_save, 'save fields')

# 3) UI 区块
anchor = "              {/* SECTION 4.5: MEDIA CAROUSEL（图片/GIF/视频旋转木马管理） */}"

ui = """              {/* SECTION 4.45: 快捷备注（特别偏好）文案与配图 */}
              {(isTiledView || activeTab === 'variants') && (
                <div id="tab-pane-remark-presets" className="bg-[#ffffff] p-5 border border-[#e2e3e1] shadow-xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-[#e2e3e1] gap-1">
                    <span className="font-label-sm text-xs text-[#474741] font-bold">
                      快捷备注与配图 (QUICK REMARKS)
                    </span>
                    <span className="font-label-micro text-[9px] text-[#787770]">
                      顾客端「特别偏好备注」的芯片 · 可改文案 · 可逐项配图
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {editRemarkPresets.map((preset, ri) => (
                      <div
                        key={ri}
                        className="flex items-center gap-1.5 border border-[#d3d1cb] bg-[#f9f9f7] px-1.5 py-1"
                      >
                        <button
                          type="button"
                          onClick={() => setRemarkPresetImgTarget(ri)}
                          className="w-7 h-7 shrink-0 border border-[#d3d1cb] bg-[#f4f4f2] overflow-hidden flex items-center justify-center cursor-pointer hover:border-[#1a1a17] transition-colors"
                          title="为该备注设置配图（从素材库选用）"
                        >
                          {editRemarkImgByIdx[ri] ? (
                            <img
                              loading="lazy"
                              decoding="async"
                              src={editRemarkImgByIdx[ri]}
                              alt={preset}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-3 h-3 text-[#a8a6a0]" />
                          )}
                        </button>
                        <input
                          value={preset}
                          onChange={(e) => {
                            const v = e.target.value;
                            setEditRemarkPresets((prev) => prev.map((x, i) => (i === ri ? v : x)));
                          }}
                          maxLength={12}
                          placeholder="备注文案，如：少放辣"
                          className="flex-1 min-w-0 h-7 px-2 bg-white border border-[#d3d1cb] font-label-sm text-[11px] text-[#1a1a17] outline-none focus:border-[#1a1a17]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setEditRemarkPresets((prev) => prev.filter((_, i) => i !== ri));
                            setEditRemarkImgByIdx((prev) => {
                              const next: Record<number, string> = {};
                              Object.keys(prev).forEach((k) => {
                                const idx = Number(k);
                                if (idx < ri) next[idx] = prev[idx];
                                else if (idx > ri) next[idx - 1] = prev[idx];
                              });
                              return next;
                            });
                          }}
                          className="font-label-micro text-[9px] text-[#ba1a1a] hover:underline cursor-pointer shrink-0 px-1"
                        >
                          删除
                        </button>
                      </div>
                    ))}
                  </div>
                  {editRemarkPresets.length < 8 && (
                    <button
                      type="button"
                      onClick={() => setEditRemarkPresets((prev) => [...prev, ''])}
                      className="h-7 px-2.5 border border-dashed border-[#d3d1cb] bg-white font-label-micro text-[10px] text-[#5a5854] hover:border-[#1a1a17] hover:text-[#1a1a17] cursor-pointer"
                    >
                      + 添加备注项
                    </button>
                  )}
                </div>
              )}

"""

rep(anchor, ui + anchor, 'remark UI block')

# 4) 图片选择器
old_picker = "        {optionChoiceImgTarget !== null && ("
new_picker = """        {remarkPresetImgTarget !== null && (
          <MediaLibraryPicker
            open
            title={`备注配图 —— ${editRemarkPresets[remarkPresetImgTarget] || '未命名'}`}
            activeDataUrl={editRemarkImgByIdx[remarkPresetImgTarget]}
            showToast={showToast}
            onClose={() => setRemarkPresetImgTarget(null)}
            onPick={(item) => {
              setEditRemarkImgByIdx((prev) => ({ ...prev, [remarkPresetImgTarget]: item.dataUrl }));
              setRemarkPresetImgTarget(null);
            }}
          />
        )}
        {optionChoiceImgTarget !== null && ("""

rep(old_picker, new_picker, 'remark picker')

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('\n'.join(log))
