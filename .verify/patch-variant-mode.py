import io

# ============================================================
# 1) 类型：抽出统一的 display mode，并给 DishVariant 加上
# ============================================================
p1 = 'src/types.ts'
s1 = io.open(p1, encoding='utf-8').read()

old_t = """export type DishOptionGroupDisplayMode = 'text' | 'image' | 'both';"""
new_t = """export type DishMediaDisplayMode = 'text' | 'image' | 'both';

/** @deprecated 用 DishMediaDisplayMode；保留别名避免旧引用报错 */
export type DishOptionGroupDisplayMode = DishMediaDisplayMode;"""
assert old_t in s1, 'option group display mode type not found'
s1 = s1.replace(old_t, new_t, 1)

old_v = """  /** 按份售卖参数：一份含几个/几串（如 3 串/份），未填默认 1 */"""
new_v = """  /**
   * 商家自设的规格呈现方式（2026-11-27）
   *   text 纯文字胶囊 / both 图文胶囊 / image 纯图卡；不设时按有无图自动判定
   */
  displayMode?: DishMediaDisplayMode;
  /** 按份售卖参数：一份含几个/几串（如 3 串/份），未填默认 1 */"""
assert old_v in s1, 'variant unitsPerServing anchor not found'
s1 = s1.replace(old_v, new_v, 1)
io.open(p1, 'w', encoding='utf-8', newline='').write(s1)
print('OK  types: DishMediaDisplayMode + DishVariant.displayMode')

# ============================================================
# 2) 食客端：份量/规格按 displayMode 渲染（与选项组同款三态）
# ============================================================
p2 = 'src/components/DishDetailModal.tsx'
s2 = io.open(p2, encoding='utf-8').read()

old_block = """                  {dish.variants.map((v) => {
                    const isSelected = v.id === selectedVariantId;
                    const diff = v.price - dish.price;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-neutral-950 text-white border-neutral-950 shadow-xs'
                            : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100 hover:border-neutral-300'
                        }`}
                      >
                        {/* 规格专属图（文字+图片；无图则纯文本展示） */}
                        {v.imageUrl && (
                          <img
                            src={v.imageUrl}
                            alt={v.name}
                            loading="lazy"
                            decoding="async"
                            className={`h-5 w-5 rounded-md object-cover shrink-0 ${
                              isSelected ? 'ring-1 ring-white/50' : 'ring-1 ring-neutral-200'
                            }`}
                          />
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        <span>{v.name}</span>"""

new_block = """                  {dish.variants.map((v) => {
                    const isSelected = v.id === selectedVariantId;
                    const diff = v.price - dish.price;
                    /* 【2026-11-27】规格也支持商家自设呈现方式；未设时按有无变体图自动判定 */
                    const vMode: DishOptionGroupDisplayMode =
                      v.displayMode ?? (dish.variants?.some((x) => x.imageUrl) ? 'both' : 'text');

                    if (vMode === 'image') {
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVariantId(v.id)}
                          aria-pressed={isSelected}
                          className={`w-[86px] shrink-0 rounded-xl border overflow-hidden transition-all cursor-pointer text-left ${
                            isSelected ? 'border-neutral-950 ring-2 ring-neutral-900/10' : 'border-neutral-200 hover:border-neutral-300'
                          }`}
                        >
                          <span className="block w-full aspect-square bg-neutral-100 overflow-hidden">
                            {v.imageUrl ? (
                              <img
                                src={v.imageUrl}
                                alt={v.name}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="w-full h-full grid place-items-center text-neutral-300">
                                <ImageIcon className="w-5 h-5" />
                              </span>
                            )}
                          </span>
                          <span
                            className={`flex items-center justify-between gap-1 px-1.5 py-1 text-[11px] leading-tight ${
                              isSelected ? 'bg-neutral-950 text-white font-semibold' : 'bg-white text-neutral-600'
                            }`}
                          >
                            <span className="truncate">{v.name}</span>
                            {diff !== 0 && (
                              <span className={`shrink-0 ${isSelected ? 'text-amber-300' : 'text-neutral-400'}`}>
                                {diff > 0 ? `+¥${diff}` : `-¥${Math.abs(diff)}`}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    }

                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        aria-pressed={isSelected}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                          isSelected
                            ? 'bg-neutral-950 text-white border-neutral-950 shadow-xs'
                            : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100 hover:border-neutral-300'
                        }`}
                      >
                        {/* 图文胶囊模式才显示缩略图；纯文字模式不显示 */}
                        {vMode === 'both' && v.imageUrl && (
                          <img
                            src={v.imageUrl}
                            alt={v.name}
                            loading="lazy"
                            decoding="async"
                            className={`h-5 w-5 rounded-md object-cover shrink-0 ${
                              isSelected ? 'ring-1 ring-white/50' : 'ring-1 ring-neutral-200'
                            }`}
                          />
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        <span>{v.name}</span>"""

assert old_block in s2, 'variant render block not found'
s2 = s2.replace(old_block, new_block, 1)
io.open(p2, 'w', encoding='utf-8', newline='').write(s2)
print('OK  DishDetailModal: variants 三态渲染')

# ============================================================
# 3) 商家端：规格行「变体图」下加 文字/图文/纯图 开关
# ============================================================
p3 = 'src/components/merchant/DishParameterRulesModal.tsx'
s3 = io.open(p3, encoding='utf-8').read()

old_cell = """                                  {v.imageUrl ? (
                                    <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async" src={v.imageUrl} alt={v.name} className="w-full h-full object-cover" />
                                  ) : (
                                    <ImageIcon className="w-3.5 h-3.5 text-[#a8a6a0] mx-auto" />
                                  )}
                                </button>
                              </td>"""

new_cell = """                                  {v.imageUrl ? (
                                    <img /* 性能手术：非首屏图片懒加载 */ loading="lazy" decoding="async" src={v.imageUrl} alt={v.name} className="w-full h-full object-cover" />
                                  ) : (
                                    <ImageIcon className="w-3.5 h-3.5 text-[#a8a6a0] mx-auto" />
                                  )}
                                </button>
                                {/* 该规格的呈现方式：文字 / 图文 / 纯图（顾客端同步） */}
                                <div className="flex items-center gap-0.5 mt-1">
                                  {([
                                    ['text', '文'],
                                    ['both', '图文'],
                                    ['image', '图']
                                  ] as const).map(([m, label]) => {
                                    const autoMode = (editVariants.some((x) => x.imageUrl) ? 'both' : 'text') as string;
                                    const active = (v.displayMode ?? autoMode) === m;
                                    return (
                                      <button
                                        key={m}
                                        type="button"
                                        onClick={() => {
                                          const next = [...editVariants];
                                          next[i] = { ...next[i], displayMode: m };
                                          setEditVariants(next);
                                        }}
                                        aria-pressed={active}
                                        className={`px-1 py-0.5 border font-label-micro text-[9px] cursor-pointer ${
                                          active
                                            ? 'bg-[#1a1a17] text-white border-[#1a1a17]'
                                            : 'bg-white text-[#5a5854] border-[#d3d1cb] hover:bg-[#f4f4f2]'
                                        }`}
                                        title={`该规格在顾客端的呈现方式：${label}`}
                                      >
                                        {label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </td>"""

assert old_cell in s3, 'variant image cell not found'
s3 = s3.replace(old_cell, new_cell, 1)
io.open(p3, 'w', encoding='utf-8', newline='').write(s3)
print('OK  DishParameterRulesModal: 规格行加呈现方式开关')
