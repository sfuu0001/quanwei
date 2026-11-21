# 商家端（商户操作台）界面源码包

导出时间：2026-11-21　　来源工程：`C:/Users/Public/wb-p0-ws`　　线上构建：`v2.9.0d0fdb27`

---

## 一、这个包里有什么

| 内容 | 路径 | 说明 |
|---|---|---|
| 商户操作台全部界面 | `merchant/` | 238 个文件（tsx/ts/css），约 14.5 万行、7.1MB |
| 员工登录门 | `auth/AuthGateView.tsx` | 商户/骑手共用，门禁顶部有「商户 / 骑手 / 平台」切换 |
| 角色切换浮层 | `shared/RoleSwitcherDropdown.tsx` | 端别切换控件（当前客食端已不挂） |
| 文件清单 | `INVENTORY.csv` | 每个文件的行数/体积，按行数降序 |

已剔除：`MaterialView.tsx.bak-pre-master`（历史备份）、`printClusterV2/source/index.dormant.css`（休眠样式）。

## 二、这个包里**没有**什么

这是「界面层」的切片，**不能独立编译**。缺的是共享层：

| 缺的目录 | 被引用次数 | 是什么 |
|---|---|---|
| `src/utils/**` | 331 | 业务引擎（打印桥、实时同步、桌台会话、订单流水、语音播报…） |
| `src/types` | 54 | 全部领域类型定义（`Order`、`DishItem`、`MerchantSession`…） |
| `src/data/**` | 26 | 菜品/会员/优惠券等数据与 mock |
| `src/assets/images/**` | 22 | 菜品图（webp） |
| `src/components/common/**` | 21 | 通用组件（弹窗、扫码框、图片上传等） |
| `src/components/{chat,ui,context}/**` | 10 | 会话、基础 UI、上下文 |
| `src/index.css` | — | 全局样式（商户端部分组件样式在此，不在 `merchant/` 内） |

外部 npm 包：`react`、`lucide-react`、`motion/react`（原 `framer-motion`）、`tailwindcss`、`react-dom`。

## 三、目录地图

```
merchant/
├─ MerchantSystemView.tsx      入口组件（2998 行），页签调度与 props 契约
├─ MerchantMenuChannel.tsx     菜单与渠道（3668 行，最大文件）
├─ MaterialView.tsx            素材中心
├─ DishParameterRulesModal.tsx 菜品参数规则
├─ MerchantTablesV2.tsx        桌台
├─ MerchantCouponsView.tsx     优惠券
├─ MerchantContingencyHub.tsx  应急调度
├─ console/        59  移动端运营台（node04-rtk 等）
├─ printClusterV2/ 43  打印集群 V2（桥接/桌面控制台/配对）
├─ table/          14  桌台相关子组件
├─ menu-console/    6  菜单控制台
├─ printer/         6  小票渲染
├─ sku/             6  SKU 管理
├─ coupon/          5  优惠券子模块
├─ franchise/       5  加盟/HQ
├─ material/        5  素材
├─ user-data/       5  用户数据
├─ uiverse/         1  动效组件
└─ 其余顶层文件     82  各业务视图
```

## 四、入口与数据流

`MerchantSystemView` 是唯一对外入口，靠 props 接收全部数据与动作（不含任何数据获取逻辑）：

```ts
dishes / orders / truck          // 数据（由 App 持有）
onAdvanceOrderStatus             // 订单状态流转
onSyncOrderItems / onRejectOrder / onDeleteOrder
onAuditRefund / onToggleNonRefundable
onUpdateTruckLocation / onUpdateDishes
merchantSession / onLogoutMerchant / onSwitchRole
initialTab / activeTabControlled / onTabChange   // 页签受控
isRoleActive                     // Keep-Alive 保活时是否高亮激活
```

页签枚举 `MerchantTab`：`printing_v2` / `operations_deck` / `precision_console` /
`data_fallback` / `tables` / `orders` / `contingency` / `kds` / `held` / `scanner` /
`payment_channels`。

宿主侧接法（`src/App.tsx`）：

```tsx
{mountedRoles.merchant && (
  <div id="role-container-merchant" style={{display: currentRole==='merchant'?'block':'none'}}>
    <Suspense fallback={RoleViewFallback}>
      <MerchantSystemView dishes={dishes} orders={orders} truck={truck} ... />
    </Suspense>
  </div>
)}
```

## 五、建议阅读顺序

1. `MerchantSystemView.tsx` —— 先看页签调度与 props 契约（131KB，可只看 export 与 tab switch 部分）
2. `MerchantMenuChannel.tsx` / `MerchantTablesV2.tsx` —— 两条主业务线
3. `console/mobile/node04-rtk/` —— 移动端运营台（工单/接单流水）
4. `printClusterV2/` —— 打印链路（桥接 → 对接机 → 档口集群）
5. `auth/AuthGateView.tsx` —— 员工登录门（含三端切换）

## 六、怎么跑起来

- 想看**能运行的完整效果**：直接回主工程 `C:/Users/Public/wb-p0-ws`，`npm run dev`，访问
  `http://localhost:3000/merchant`（或用线上 `https://urbradar.com/merchant`）
- 只想**改界面**：把 `merchant/` 覆盖回 `src/components/merchant/`，依赖沿用主工程即可
- 想**独立成项目**：需要把上表「缺的目录」一并带入，或自行补一层 mock 数据 + 类型声明

## 七、注意

`INVENTORY.csv` 里行数最大的文件是 `MerchantMenuChannel.tsx`（3668 行）、
`MaterialView.tsx`（3559 行），这两个是历史演进的重灾区，拆分前建议先补测试。
