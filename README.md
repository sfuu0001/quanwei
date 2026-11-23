# 极速配送追踪 - Urban Radar（组件化版本）

将「流动餐车 GPS 极速专送」实时订单追踪界面封装为**可复用的 React 组件**，支持通过 props 注入业务数据；不传数据时自动回退到内置示例数据，开箱即用。

## 快速开始

```bash
npm install
npm run dev        # 本地演示页（http://localhost:3000）
npm run build      # 生产构建
npm run lint       # TypeScript 类型检查
```

## 使用方式

### 1. 整页组件（推荐）

将整个配送追踪界面作为单个组件嵌入任意 React 页面：

```tsx
import { DeliveryTracking } from './src';              // 或默认导入
// import DeliveryTracking from './src';

function MyPage() {
  return <DeliveryTracking />;   // 全部使用内置示例数据
}
```

### 2. 注入真实业务数据

所有数据均可通过 props 覆盖，未提供的字段自动回退到示例数据：

```tsx
import DeliveryTracking from './src';
import type { CourierInfo } from './src';

const courier: CourierInfo = {
  name: 'Wang Wu',
  chineseName: '王五',
  tag: '钻石专送',
  rating: 4.99,
  completedOrders: 2300,
  sanitized: true,
  phone: '139-0000-0000',
  avatarText: 'WW',
};

function OrderTrackPage() {
  return (
    <DeliveryTracking
      courier={courier}
      orderData={{ orderId: 'DEL-2026', progressPercent: 40, currentSpeedKmh: 28 }}
      timelineSteps={mySteps}
      orderItems={myItems}
      totalAmount={88.5}
    />
  );
}
```

### 3. 按需使用子组件

库入口同时导出 8 个独立子组件，可自由组合：

```tsx
import { OrderHeader, MapRadarView, TimelineSteps, OrderSummaryDrawer } from './src';
```

| 组件 | 说明 |
| --- | --- |
| `OrderHeader` | 订单头部：订单号 / 状态 / ETA 深色卡片 |
| `MapRadarView` | 地图雷达视图：SVG 路线 + 骑手位置动画 + 配送模拟控制 |
| `CourierCard` | 骑手信息卡：评分 / 在线联系 / 电话联系（含聊天弹窗） |
| `CourierChatModal` | 骑手即时聊天弹窗：文本 / 图片 / 订单卡片消息 |
| `RouteLocationCard` | 出发地 → 目的地路线卡片 |
| `TimelineSteps` | 5 步流转时间线（下单 / 备餐 / 接单 / 配送 / 送达） |
| `OrderSummaryDrawer` | 餐品明细抽屉：清单 / 费用明细 / 复制 |
| `LogisticsDetailModal` | 物流流转日志弹窗：GPS 时间线 + 保障卡 |

## Props 一览

```ts
interface DeliveryTrackingProps {
  orderData?: Partial<OrderData>;          // 订单数据（进度 / 速度 / 剩余距离等）
  courier?: Partial<CourierInfo>;          // 骑手信息
  store?: Partial<StoreLocation>;          // 出发门店
  destination?: Partial<DestinationLocation>; // 收货地址
  timelineSteps?: TimelineStepItem[];      // 时间线节点（5 个）
  orderItems?: OrderItem[];                // 餐品明细
  logisticsLogs?: LogisticsLogItem[];      // 物流日志
  totalAmount?: number;                    // 实付金额，默认 145.00
  className?: string;                      // 附加容器样式
}
```

## 技术栈与前置条件

- **React 19**（`react` / `react-dom` 为 peer 依赖）
- **Vite 6** + **TypeScript**
- **Tailwind CSS 4**（`@tailwindcss/vite` 插件）—— 宿主项目需启用 Tailwind，组件内样式位于 `src/index.css`
- **lucide-react**（图标）

## 目录结构

```
src/
├── DeliveryTracking.tsx   # ★ 主组件：整页可复用配送追踪界面
├── App.tsx                # demo 页别名（= DeliveryTracking）
├── index.ts               # ★ 组件库统一导出入口
├── main.tsx               # demo 渲染入口
├── index.css              # Tailwind + 地图网格等全局样式
├── types.ts               # 全部 TypeScript 类型
├── data/mockData.ts       # 内置示例数据
└── components/            # 8 个可独立使用的子组件
```

## 与原项目的关系

本目录是 `Downloads/极速配送追踪---urban-radar` 的组件化副本，原项目未被改动。核心差异：

1. 新增 `src/DeliveryTracking.tsx` —— 原 `App.tsx` 的页面逻辑迁移至此并组件化；
2. 新增 `src/index.ts` —— 统一导出入口；
3. 新增 props 数据注入与默认回退机制；
4. 其余子组件、类型、mock 数据均保持原样。

---

## 📚 项目文档索引（2026-11-23 增补）

> 历史档案库：`C:\Users\Public\WBShared\流动餐车-UrbanRadar-3210基准版`（11-19 整理，只读）。
> 本周（11-22 ~ 11-23）产出的方案与审计已同步归档至其 `03-文档/方案/2026W47-运营周/`。

### 本周交付索引

| 文档 | 内容 | 状态 |
|---|---|---|
| `deliverables/ops-deck-audit/FUNCTION-AUDIT.md` | 运营大屏功能审计（34 项） | 方案 |
| `deliverables/ops-deck-audit/FUNCTION-AUDIT-II.md` | 深层审计：口径/场景/健康度（+28 项） | 方案 |
| `deliverables/ops-deck-audit/DEFECT-AUDIT.md` | 功能缺陷 22 条（逐条到行号） | P0 已修 |
| `deliverables/ops-deck-audit/UI-DEFECT-AUDIT.md` | UI 缺陷 21 条（对比度实测） | 已修 |
| `deliverables/ops-deck-audit/UI-DESIGN.md` | 大屏 UI 设计说明书（v2） | 已实施 |
| `deliverables/analytics-redesign/DETAILED-SPEC.md` | 营收/订单详细设计（三端=外卖/堂食/自提） | P0 已实施 |
| `deliverables/perf-audit/PERF-AUDIT.md` | 性能审计（带宽瓶颈诊断） | 方案 |
| `deliverables/realtime-hotfix/REALTIME-DESIGN.md` | 广播引擎诊断 + 三道兜底 | 已上线 |
| `deliverables/design-tokens/` | 设计令牌 + 视觉母版（design-master.css） | 可复用 |

### 引擎能力速查（新增）

- 实时广播：三通道 + 回执自证 + rev 持久化 + 云端对账兜底 + 网关 sinceRev 断线补发
  → 诊断：`getRealtimeDiag()`；对账事件：`obsidian_rt_reconcile`；诊断面板：运营总控 → 漏斗与容灾
- 订单环节时间戳：`acceptedAt/readyAt/pickedAt/deliveredAt`（漏斗与时效数据源）
- 沽清云端补推停车告警：`obsidian_dish_patch_parked` 事件（App 内 5 分钟节流 toast）
