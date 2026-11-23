# 设计令牌说明书 · v1

> 适用场景：给「菜品沽清 / 打烊盘点 / 物料与 SKU」这一族界面**新增或仿制组件**时，照着本文取色、取字号、取圆角，保证新组件放进去不像外来的。
>
> 配套文件：
> - `tokens.css` —— 令牌本体 + 可直接复制的组件最小样式
> - `tokens.ts` —— 同一套值的 TS 版（Canvas / 图表 / 内联样式用）
> - `preview.html` —— 色板与组件样例，浏览器打开就能对照

---

## 一、先看结论：这套视觉的识别点是什么

仿制最容易做错的地方，是把「颜色对了」当成「像了」。这套界面真正决定识别度的是下面五条，按重要性排序：

| # | 特征 | 具体值 | 为什么关键 |
|---|---|---|---|
| 1 | **1px 硬描边 + 无阴影** | `#d3d1cb`，`border-radius: 4px` | 移除阴影后，层次全靠线条；加回阴影立刻变成"另一个系统" |
| 2 | **字号极小、行高紧** | 正文 10–11px，行高 1.35 | 这是"工业面板"气质来源；一旦放大到 14px 就变成普通后台 |
| 3 | **标题大写 + 字距** | 9.5–10px，`text-transform: uppercase`，`letter-spacing: .06em` | 区块标题的唯一形态，不用加粗也不用背景色 |
| 4 | **数字等宽** | `font-variant-numeric: tabular-nums` | 表格与指标列必须对齐；**禁止 `font-mono`**（会变成代码风） |
| 5 | **主操作用墨黑，不用品牌绿** | 按钮底 `#1a1a17` | 绿色只做"正向状态"，不做按钮底色；这是最常被搞反的一条 |

---

## 二、令牌来源（实测，不是设计稿推导）

从两个页面的源码统计得到，括号内是出现次数——次数高说明它是这一族的真实主色。

### 2.1 菜品沽清（`MerchantMenuChannel.tsx`，3667 行，硬编码色值）

| 用途 | 色值 | 次数 |
|---|---|---|
| 卡片描边 | `#d3d1cb` | **64** |
| 页面画布 | `#f7f7f5` | 21 |
| 一级文字 | `#37352f` | 12 |
| 二级文字 | `#5a5854` | 11 |
| 近黑（主按钮底 / 强描边） | `#1a1a17` | 10 文字 / 7 描边 / 6 底色 |
| 分隔线 | `#e6e6e4` | 9 |
| 三级文字 | `#787774` | 4 |
| 危险 | `#ba1a1a` | 3 |
| 品牌绿 | `#2b593f`（hover `#204430`） | 2 |

圆角：`3px`（20 处，主力）、`4px`（3 处）。
字号：`10px`（26）、`11px`（25）、`9px`（6）、`10.5px`（6）、`9.5px`（5）。
间距：`py-1.5`（20）、`px-2`（17）、`py-0.5`（13）、`px-1.5`（12）。

### 2.2 打烊盘点（`InventoryView.tsx`，675 行，走 `@theme` 语义类）

| 语义类 | 次数 | `@theme` 实际值 |
|---|---|---|
| `rounded-console` | 24 | `4px` |
| `text-text-muted` | 23 | `#888888` |
| `border-border-main` | 22 | `#E5E5E5` |
| `text-text-prominent` | 20 | `#000000` |
| `text-text-secondary` | 12 | `#303030` |
| `bg-card-bg` | 12 | `#FFFFFF` |

---

## 三、必须先处理的一个冲突

这两页的"同一角色"其实用了两套值：

| 角色 | 沽清实测 | 盘点 `@theme` | 差异 |
|---|---|---|---|
| 卡片描边 | `#d3d1cb`（偏暖） | `#E5E5E5`（纯灰） | 肉眼可见，并排会显得脏 |
| 一级文字 | `#37352f`（暖黑） | `#000000`（纯黑） | 沽清更柔和 |
| 页面画布 | `#f7f7f5` | `#F4F4F2` | 轻微 |

**裁决建议：统一到沽清这一套（暖中性）**，理由：

1. 沽清是这套视觉的"母版"（描边色出现 64 次，是全项目最高频的线条色）
2. 纯黑 `#000` 大面积用会在 LCD 上显得过硬，暖黑 `#37352f` 长时间盯盘更舒服
3. 盘点页有 24 处 `rounded-console`，只要改 `@theme` 里的颜色变量，圆角不用动

**落地方式**（二选一，别两种混用）：

- **A 渐进（推荐）**：在 `src/index.css` 的 `@theme` 里把 `--color-border-main / --color-text-prominent / --color-text-secondary / --color-page-bg` 改成上表沽清值，盘点页零改动、自动变暖。
- **B 并存**：保留 `@theme`，新组件统一用 `--ds-*`；在页面根节点加 `class="ds-compat"`（`tokens.css` 里已写好映射），让两套命名指向同一批值。

> 只要不做这一步，新组件无论怎么写都会"半套暖半套冷"。

---

## 四、令牌清单

业务代码**只用 L2 语义层**，`--p-*` 原始值只在 `tokens.css` 出现。

### 4.1 颜色

| 语义令牌 | 值 | 用在哪 | 不要用在哪 |
|---|---|---|---|
| `--ds-canvas` | `#f7f7f5` | 页面底、次级区块底 | 卡片底 |
| `--ds-surface` | `#ffffff` | 卡片、弹层、输入框 | 页面底 |
| `--ds-surface-sub` | `#fbfbfa` | 卡片标题栏、表头 | 正文区 |
| `--ds-line-strong` | `#d3d1cb` | 卡片外框、输入框描边 | 表格行线（太重） |
| `--ds-line` | `#e6e6e4` | 区块之间分隔 | 卡片外框（太浅） |
| `--ds-line-soft` | `#efefed` | 表格行线、列表分隔 | 任何外框 |
| `--ds-ink-strong` | `#37352f` | 标题、关键数值 | 大段正文 |
| `--ds-ink-invert` | `#1a1a17` | 主按钮底、深色标签 | 文字色（比 strong 更黑，慎用） |
| `--ds-ink-body` | `#5a5854` | 正文、表格内容 | 标题 |
| `--ds-ink-muted` | `#787774` | 标签、单位、辅助说明 | 主要信息 |
| `--ds-brand` | `#2b593f` | 正向数值、确认态 | **按钮底色** |
| `--ds-danger` | `#ba1a1a` | 超时、退款、删除 | 装饰 |
| `--ds-warn` | `#c26d00` | 待处理、预警 | 错误（用 danger） |
| `--ds-info` | `#1c5598` | 外卖渠道、信息提示 | 品牌正向 |

### 4.2 圆角（只有三档）

| 令牌 | 值 | 用于 |
|---|---|---|
| `--ds-radius-chip` | 2px | 徽标、小标签、输入框 |
| `--ds-radius-control` | 3px | 按钮、筛选 chip、下拉 |
| `--ds-radius-card` | 4px | 卡片、弹层、区块容器 |

> 沽清页 3px 用了 20 次、4px 只有 3 次——**不要把按钮做成 4px，也不要把卡片做成 3px**。

### 4.3 字号与行高

| 令牌 | 值 | 用于 |
|---|---|---|
| `--ds-text-2xs` | 9px | 序号、角标 |
| `--ds-text-xs` | 10px | 表格正文、标签（主力） |
| `--ds-text-sm` | 11px | 正文、按钮（主力） |
| `--ds-text-md` | 12px | 需要强调的正文 |
| `--ds-text-lg` | 14px | 卡片大标题（少用） |
| `--ds-text-kpi` | 32px | 单个大数字（盘点页口径） |
| `--ds-text-display` | 40px | 大屏巨指标，建议 `clamp(28px, 2.3vw, 40px)` |

行高：标签/表格 `1.35`，正文 `1.5`。
字重：`400 / 500 / 600`，**禁 700**（沽清页 bold 仅 3 处，属于历史遗留）。

### 4.4 间距（4px 基准）

`4 / 8 / 12 / 16 / 24 / 32`。常用组合：
- 卡片内边距 `12`
- 卡片之间 `12`
- 页面内边距 `16`
- 表格行高 `36`，行内左右 `12`

---

## 五、组件配方（照抄即可）

> 以下类名都在 `tokens.css` 里，可直接 `<link>` 或拷进组件。

### 5.1 卡片

```html
<section class="ds-card">
  <header class="ds-card-head">
    <span class="ds-label-caps">今日沽清</span>
    <span class="ds-label ds-num">12 项</span>
  </header>
  <div style="padding:12px">…</div>
</section>
```

规则：
- 外框 `1px solid var(--ds-line-strong)`，圆角 `4px`，**无阴影**
- 标题栏高 32px，底色比正文浅一阶（`surface-sub`），下边 1px `line`
- 标题**不做背景色块、不加粗**

反例：给卡片加 `box-shadow`、标题用 13px 加粗黑字、外框用 `#e6e6e4`（太浅，卡片会"消失"）。

### 5.2 状态胶囊（最常用）

```html
<span class="ds-chip ds-chip--brand">在售 42</span>
<span class="ds-chip ds-chip--danger">缺货 3</span>
<span class="ds-chip ds-chip--warn">待补货 5</span>
<span class="ds-chip">已下架 7</span>
```

规则：高 20px、圆角 2px、1px 描边、字号 10px、`white-space: nowrap`。
底色永远用 `*-soft`，不要用饱和色填充（会把整行压暗）。

### 5.3 按钮

| 类型 | 类 | 用于 |
|---|---|---|
| 主操作 | `ds-btn ds-btn--primary` | 保存、提交、确认沽清 |
| 品牌确认 | `ds-btn ds-btn--brand` | 极少用：解除沽清、恢复售卖 |
| 次操作 | `ds-btn` | 取消、筛选、批量选择 |

规则：高 28px、圆角 3px、字号 11px、字重 500。
**危险操作不要做成红色按钮**——沽清的惯例是墨色按钮 + `danger` 文字，避免整屏红色噪点。

### 5.4 表格 / 列表行

```html
<div class="ds-row ds-row--head" style="grid-template-columns:1fr 80px 96px">
  <span>菜品</span><span>状态</span><span>操作</span>
</div>
<div class="ds-row" style="grid-template-columns:1fr 80px 96px">
  <span style="color:var(--ds-ink-strong)">红烧牛肉面</span>
  <span class="ds-chip ds-chip--brand">在售</span>
  <span><button class="ds-btn">沽清</button></span>
</div>
```

规则：
- 表头：`9.5px` 大写 + 0.06em 字距 + `ink-muted`，底色 `surface-sub`
- 行线只用 `line-soft`（`#efefed`），**不要用 `line-strong`**
- 行高 36px；`hover` 底色 `canvas`
- 最后一列（操作）右对齐，按钮与文字基线对齐

### 5.5 数字与单位

```html
<span class="ds-num" style="font-size:32px;font-weight:600;color:var(--ds-ink-strong)">1,284</span>
<span style="font-size:11px;color:var(--ds-ink-muted)">份</span>
```

规则：
- 数字必带 `ds-num`（`tabular-nums`）
- 单位比数字小 2–3 档，颜色降一级
- 金额的 `¥` 用 0.75 倍字号 + `ink-muted`，整数 600 字重
- **禁止 `font-mono`**（会破坏"面板"气质）

### 5.6 空态

```html
<div style="text-align:center;padding:24px 12px">
  <div class="ds-label-caps" style="margin-bottom:6px">暂无数据</div>
  <div style="font-size:10.5px;color:var(--ds-ink-muted)">今日没有新增沽清记录</div>
</div>
```

规则：图标（可选）+ 10px 大写标题 + 10.5px 说明；**保持容器高度不塌陷**；
不要用大插画、不要用 spinner（加载态用骨架块）。

### 5.7 筛选 chip 组

```html
<div style="display:flex;gap:6px">
  <button class="ds-btn" style="border-color:var(--ds-ink-invert);color:var(--ds-ink-invert)">全部</button>
  <button class="ds-btn">缺货</button>
  <button class="ds-btn">已下架</button>
</div>
```

选中态：描边转墨色 + 文字转墨色，**不填充背景**（填充会让一排按钮变砖块）。

### 5.8 进度 / 占比条

```html
<div style="height:3px;background:var(--ds-line-soft);border-radius:2px">
  <div style="width:62%;height:100%;background:var(--ds-brand);border-radius:2px"></div>
</div>
```

规则：高 3px（大屏可到 4px），轨道 `line-soft`，填充 `brand`；危险态换 `danger`。

---

## 六、硬规则（违反即视为不合规）

1. **组件里不出现十六进制色值**。要么用 `--ds-*`，要么用 Tailwind 语义类。
2. **只用三档圆角**：2 / 3 / 4。
3. **字体只用 400 / 500 / 600**。
4. **数字禁 `font-mono`**，统一 `tabular-nums`。
5. **无阴影**。层次靠 1px 线 + 面差。
6. **正文不小于 10px**（9px 只用于序号/角标）。
7. **主按钮用墨黑**，绿色只表达"正向状态"。
8. **状态色必须走 soft 底 + 描边 + 深字**，不许饱和填充。
9. **表格行线用 `line-soft`**，卡片外框才用 `line-strong`。
10. **不用彩色渐变**（除大屏品牌线可极低对比）。

---

## 七、迁移映射表（把现有硬编码换掉）

| 现有写法 | 换成 | 备注 |
|---|---|---|
| `border-[#d3d1cb]` | `border-[var(--ds-line-strong)]` | 最高频，先换这条收益最大 |
| `bg-[#f7f7f5]` | `bg-[var(--ds-canvas)]` | |
| `text-[#37352f]` | `text-[var(--ds-ink-strong)]` | |
| `text-[#5a5854]` | `text-[var(--ds-ink-body)]` | |
| `text-[#787774]` | `text-[var(--ds-ink-muted)]` | |
| `border-[#e6e6e4]` | `border-[var(--ds-line)]` | |
| `bg-[#1a1a17]` / `text-[#1a1a17]` | `var(--ds-ink-invert)` | 主按钮 |
| `text-[#ba1a1a]` / `border-[#ba1a1a]` | `var(--ds-danger)` | |
| `bg-[#2b593f]` | `var(--ds-brand)` | 正向底 |
| `rounded-[2px]` | `rounded-[var(--ds-radius-chip)]` | |
| `rounded-[3px]` | `rounded-[var(--ds-radius-control)]` | |
| `rounded-console` | `rounded-[var(--ds-radius-card)]` | 值相同，统一命名 |

批量替换建议按上表顺序做，每换一类跑一次截图对比，避免一次性改完无法定位回归。

---

## 八、怎么接进项目

### 方式 A：只引 CSS（最快）

```ts
// 在页面组件或全局入口
import '../../deliverables/design-tokens/tokens.css';
```

然后在 JSX 里用 `ds-card` / `ds-chip` 等类，或 `style={{ color: 'var(--ds-ink-strong)' }}`。

### 方式 B：接进 `@theme`（长期）

把 `tokens.css` 里 L2 的值写进 `src/index.css` 的 `@theme`，Tailwind 会自动生成 `bg-*` / `text-*` / `border-*` 工具类：

```css
@theme {
  --color-page-bg: #f7f7f5;
  --color-card-bg: #ffffff;
  --color-border-main: #d3d1cb;
  --color-text-prominent: #37352f;
  --color-text-secondary: #5a5854;
  --color-text-muted: #787774;
  --radius-console: 4px;
}
```

之后写 `bg-card-bg` / `border-border-main` 即可，与盘点页现有写法完全兼容。

### 方式 C：Canvas / 图表

```ts
import { tokens, cssVar } from './tokens';
ctx.strokeStyle = tokens.color.brand;
ctx.fillStyle = cssVar('--ds-ink-muted', '#787774');
```

---

## 九、验收清单

新组件提交前逐条勾：

- [ ] 全文搜索无 `#[0-9a-f]{6}`（除令牌文件本身）
- [ ] 圆角只有 2 / 3 / 4
- [ ] 字重只有 400 / 500 / 600
- [ ] 数字带 `tabular-nums`，无 `font-mono`
- [ ] 卡片无 `box-shadow`
- [ ] 卡片外框用 `line-strong`，表格行线用 `line-soft`
- [ ] 状态色是 soft 底 + 描边 + 深字
- [ ] 主按钮是墨黑底，不是绿底
- [ ] 正文字号 ≥10px
- [ ] 与沽清页并排截图，线条色、圆角、字号看不出差异
- [ ] 1280 / 1600 两档宽度下无横向滚动条

---

## 十、常见误区

| 误区 | 后果 | 正确做法 |
|---|---|---|
| "颜色调对就行" | 字号一大就成普通后台 | 先对字号（10/11）+ 行高（1.35） |
| 卡片加阴影增强层次 | 与全家桶风格割裂 | 靠 1px 线 + 面差 |
| 用绿色当主按钮 | 满屏绿，状态色失效 | 墨黑按钮，绿只做状态 |
| 表格行线用 `#d3d1cb` | 表格像网格纸，很吵 | 行线用 `#efefed` |
| 数字用 `font-mono` | 变代码风，中英混排错位 | `tabular-nums` |
| 空态放大插画 | 与工业面板气质冲突 | 小图标 + 两行字 |
| 圆角随手 6px / 8px | 圆润感破坏硬朗线条 | 三档以内 |

---

*本文所有数值均由源码统计得出（`MerchantMenuChannel.tsx` / `InventoryView.tsx` / `src/index.css @theme`），非主观推导。*
