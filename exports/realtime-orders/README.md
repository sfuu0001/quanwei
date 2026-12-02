# 实时订单页（工单界面）源码抽取包

> 抽取自 wb-p0-ws（Urban Radar 顾客端 `activeNavTab === 'orders'` 视图）· 2026-12-02
> 用途：独立留存 / 移植参考 / 换皮再实现。

## 文件清单（9 文件 · 5166 行）

```
src/
├─ components/
│  ├─ OrdersPageView.tsx                     # 壳层（345 行）：挂载点 + 退款弹窗 + 子页路由
│  └─ orders/gongdan/
│     ├─ GongdanOrderPage.tsx                # 核心页（1690 行）：三 Tab/筛选/联想/抽屉/时间线
│     ├─ RealTimeOrderCard.tsx               # 工单卡（1557 行）：折叠/展开双态/流光/环形进度
│     ├─ CarouselStepsScroller.tsx           # 时间线轮播形态（468 行）
│     ├─ HorizontalStepsScroller.tsx         # 时间线横向形态（429 行）
│     ├─ StateMachineDynamicIcon.tsx         # 状态机动态图标（242 行）
│     ├─ AnimatedNumber.tsx                  # 金额翻滚（35 行）
│     └─ RollingAmount.tsx                   # 金额滚动（64 行）
└─ utils/
   └─ orderFlowEngine.ts                     # 15 态状态机（336 行）
```

## 外部依赖（接入方需提供）

| 依赖 | 说明 |
| --- | --- |
| `orders: Order[]` + `onOrdersUpdated` | 工单数据与更新回调（云端 truck_orders + 实时监听合并） |
| `pullTruckOrders` / `mergeTruckOrderLists` / `getOrderScopeTruckIds` | 云端拉取/按 orderNo 合并/车域过滤 |
| `onApplyRefund(order, reason, feedback)` | 退款申请 |
| `onOpenRadar(orderId)` / `onGoToMenu` / `userProfile` | 跳转跟踪页/返回/用户档案 |
| 样式 | 依赖主工程 index.css（含 Tailwind 工具类与 `.ds-*` 组件样式段） |
| 类型 | `src/types.ts` 的 `Order` 等 |

## 核心设计

- **15 态状态机**：pending(0) → cooking(1) → ready(2) → rider_heading(3) → waiting_pickup(4) → picked_up(5) → delivering(6) → completed(7)；exception 分支 7 态（cancel_requested/merchant_rejected/rider_rejected/reassigning_rider/refund_pending/refunded/cancelled）；
- **每态统一配置**：label/shortLabel/badgeText/stepIndex(stageGroup)/badgeClass/dotColor/isException——时间线/胶囊/图标/筛选全站消费；
- **交互要点**：三 Tab（进行中/近期已送/历史）· UID 过滤 + 联想搜索（键盘导航）· 出餐进度抽屉三模式 · 刷新真拉云端（2026-11-18 修复假刷新）· 工单会话（UnifiedOmniChatModal lazy）。

## 移植注意

1. 本包不含 `UnifiedOmniChatModal`（主工程 lazy 组件，需另行提供）；
2. `getOrderScopeTruckIds` 等数据函数在主工程 `App.tsx` / `utils/` 内，抽取包未含——接入需自行实现或从主工程拷贝；
3. 状态机 config 的 badgeClass/dotColor 为 Tailwind 类名，需目标工程含对应主题 token。
