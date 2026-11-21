# 台位矩阵 · 桌面端 / 移动端源码切片

商户操作台「台位矩阵」（`tables` 页签）两套界面的完整依赖闭包。

来源工程：UrbanRadar 流动餐车 · 构建 `v2.9.5ecf81ca`（侧边栏改版后）　日期：2026-11-22

---

## 两个入口

| 端 | 组件 | 行数 | 原工程路径 |
|---|---|---|---|
| **桌面端** | `MerchantTablesV2` | 2609 | `src/components/merchant/MerchantTablesV2.tsx` |
| **移动端** | `TableMatrixView` | 1523 | `src/components/merchant/console/mobile/node04-rtk/components/views/TableMatrixView.tsx` |

两端是**两套独立实现**，不是同一个组件的响应式分支——桌面端没有任何 `md:hidden` / `hidden md:block` 断点。
桌面端由 `MerchantSystemView` 在 `activeTab === 'tables'` 时渲染（原文件 2492 行）；
移动端属于 NODE-04·RTK 手机端中枢的一套独立视图。

## 包结构

目录结构与主工程 `src/` **完全一致**，所以相对导入路径原样可用：

```
src/
├─ components/
│   ├─ merchant/
│   │   ├─ MerchantTablesV2.tsx            ← 桌面端入口（2609 行）
│   │   ├─ TableDishProgressView.tsx       菜品进度视图
│   │   ├─ TableBatchPrintModal.tsx        批量打印弹窗
│   │   ├─ AccountAuditDrawer.tsx          账户审计抽屉
│   │   ├─ table/                          桌面端协同组件
│   │   │   ├─ TableCardSynergyMonitor.tsx
│   │   │   ├─ TableCardSynergyDrawer.tsx
│   │   │   ├─ TableCardSynergyFooterAction.tsx
│   │   │   ├─ TableSynergyHeaderPill.tsx
│   │   │   ├─ useTableSynergyBadge.ts
│   │   │   └─ cctv/                       全景监控 / 回放 / 遥测
│   │   └─ console/mobile/node04-rtk/
│   │       ├─ components/views/TableMatrixView.tsx   ← 移动端入口（1523 行）
│   │       ├─ components/modals/          CctvModal / QuickSeatModal / RegisterQueueModal
│   │       ├─ components/ui/              AnimatedButton / DynamicCctvIcon / CashRegisterTicker / TableDonutChart
│   │       ├─ components/AnimatedList.tsx
│   │       ├─ types/index.ts
│   │       └─ utils/audio.ts
│   └─ ui/ToastContext.tsx
├─ utils/    28 个（桌台会话、CCTV 审计、打印/扫码/语音、版本指针等）
├─ types/    4 个（tableSession / payment / user / versionTracking）+ src/types.ts
└─ data/     posMockData.ts
```

共 **62 个文件 / 1.4MB**，是这两个入口的完整静态依赖闭包（递归到第 3 层）。

## 仍缺的外部依赖

闭包只覆盖 `src/` 内部相对导入。以下还需要从主工程带入：

| 类别 | 内容 |
|---|---|
| npm | `react`、`lucide-react`、`motion/react`、`qrcode`（环形图是自绘 SVG，未用图表库） |
| 图片资源 | `src/assets/images/**`（菜品图） |
| 其他组件 | `src/components/common/**`（弹窗基座、扫码框等） |
| 全局样式 | `src/index.css`（Tailwind 4 + M3 排版档 + 主题令牌） |

## 两端的实现差异（看代码时注意）

| 维度 | 桌面端 `MerchantTablesV2` | 移动端 `TableMatrixView` |
|---|---|---|
| 布局 | 多列网格 + 侧栏协同面板 | 单列卡片流 + 底部抽屉 |
| 状态来源 | props 传入 `tables` / `orders` / `menuItems` 等 13 个入参（含回调） | 内部 hook + `posMockData` 兜底 |
| 特色 | 桌卡协同徽标、全景监控、批量打印、菜品进度 | 快速开台、排队登记、CCTV 弹窗、环形图 |
| 数据依赖 | `tableSessionEngine` / `tableStorage` / `workspacePreferences` | `posMockData` / `audio` / 本地 types |

## 用法

```bash
# 回填到主工程（结构一致，直接覆盖即可对照）
cp -r src/* <主工程>/src/
```

- **只想读界面**：桌面端看 `MerchantTablesV2.tsx`，移动端看 `TableMatrixView.tsx`，其余是按需展开的子组件
- **想独立运行**：补齐上表的外部依赖，再把 `MerchantSystemView` 里传入的 props 换成 mock
- **想改样式**：改完请落回主工程，不要维护两份

## 注意

- 桌面端引用的 `AccountAuditDrawer` 同时被顶栏复用，改动会影响顶栏
- 移动端 `TableMatrixView` 的 `EmbeddedQueueWorkspace` 是排队工作区，与「台位矩阵」主线耦合较松，可单独拆
- 包内不含 `*.bak` / `*.dormant.*` 等历史文件
