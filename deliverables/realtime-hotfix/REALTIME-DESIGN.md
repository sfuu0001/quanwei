# 实时广播引擎 · 诊断报告与兜底方案

日期：2026-11-23　范围：`src/utils/realtimeSync.ts` + `realtimeMerge.ts` + `App.tsx` 订阅层 + 线上网关
结论：**广播引擎本身是健全的，失效根因是"通道级故障没有任何兜底"**——WS 半开/断连/丢包期间，跨设备事件静默丢失，唯一出路是手动刷新（从云端拉）。本次按"无遗漏"原则补齐三道保险并上线。

---

## 一、诊断过程（每步都有实证）

| 步骤 | 检查项 | 结果 |
|---|---|---|
| 1 | 引擎架构 | ✅ 三通道并行：同页 CustomEvent / 同浏览器 BroadcastChannel / 跨设备 WS，16ms 合并、签名防回环 |
| 2 | WS 网关存活 | ✅ `ws-gateway.service` active，监听 3200 |
| 3 | 网关协议 | ✅ 线上 `/opt/foodtruck/ws-gateway.js` 已支持 `publishTopic → kind:topic` 转发（v2 本地副本不支持，说明线上已升级过） |
| 4 | **12 域端到端自检**（`.verify/rt-suite.mjs`，走线上真实 WS） | ✅ **12/12 通过**，最快 35ms |
| 5 | **沽清增量专项**（发 `{availability}` → 覆盖层落地） | ✅ 通过（实测 `obsidian_dish_availability_overrides` / `channel_overrides` 均写入） |
| 6 | 订阅矩阵 | ⚠️ 发现缺口：`GENERIC_RULES` 无 `dishes` 域 → 第三方 `useDomainReload(['dishes'])` 收到广播后 storage 不落地 |
| 7 | 兜底 | ❌ **确认缺失**：WS 断连/丢包期间无任何补偿机制；发布方也不知道"广播有没有出去" |

**所以你看到的"热更新失效、每次要手动刷新"**：不是引擎坏了，而是**跨设备 WS 通道出现半开/断连/丢包时，事件静默丢失，且没有任何机制发现与补偿**。同浏览器两个标签页大概率一直是好的（走 BroadcastChannel），跨设备（手机↔电脑）才中招。

---

## 二、已实施的兜底（四项，均已上线）

### 1. 发布回执自证（知道"广播有没有出去"）

`publishDomainChange` 后 2.5s 内没收到网关回发同 rev → 计入 `missedEchoCount` 并 console.warn。

```ts
getRealtimeDiag()
// → { wsReady, lastPublishAt, lastPublishDomain, lastEchoAt, missedEchoCount, remoteDispatchCount }
```

以前"失效"是静默的；现在任何一次广播没出去，都有记录。

### 2. rev 持久化（为补发预留）

各域最近远端 rev 落 `localStorage(obsidian_rt_rev_v1)`。网关将来支持 `sinceRev` 补发时，重连即补拉；现在至少能判断"我落后了几个版本"。

### 3. 云端对账兜底（App 层，终态保险）

```
触发：30s 定时 + 回页(visibilitychange) + 网络恢复(online)
条件：WS 未连接 ｜｜ 最近一次广播丢了回执
动作：pullDishes() → applyAvailabilityOverrides → setDishes
节流：15s；仅前台可见时执行
```

三通道全失效时，**最多滞后一个对账周期（≤30s）**，不再需要人工刷新。

### 4. GENERIC_RULES 补 `dishes` 域

第三方组件 `useDomainReload(['dishes'])` 现在能把 `{availability}/{channel}/{dishes}` 三种 payload 正确落 storage。此前这个域缺失，属于覆盖矩阵的洞。

### 5. UI：实时状态点

运营大屏指挥条新增状态点（3s 轮询诊断）：**绿 = 已连接且有回执；红 = 通道异常，正在云端对账兜底**。异常不再不可见。

---

## 三、无遗漏覆盖矩阵（发布 → 落地 → 刷新，三段全通才算覆盖）

| 域 | 发布点 | App 分支处理 | GENERIC_RULES | 组件 reload |
|---|---|---|---|---|
| dishes（沽清/上架） | App effect + dishAvailability（增量 PATCH） | ✅ mergeRemoteOverrides + 重套覆盖层 | ✅（本次补） | ✅ |
| dishes（主数据） | 菜单页改价/改名 | ✅ mergeRemoteDishes + 覆盖层 | ✅ | ✅ |
| menu | 菜单页 | ✅ | —（走 dishes 分支） | ✅ |
| orders | 状态机 | ✅ mergeRemoteOrders | — | ✅ |
| tables | 桌台 | ✅ realtimeTick | — | ✅ |
| members/marketing/inventory/shifts/payment/printer/sku | 各后台页 | ✅ applyGenericDomainPayload | ✅ 12 域自检全绿 | ✅ |
| truck | 位置/营业状态 | ✅ mergeRemoteBusinessStatus + 事件派发 | — | ✅ |
| cart | 购物车 | ✅ 按 cartItemId 合并 | — | ✅ |
| kds | 后厨工单 | ✅ mergeRemoteTickets | — | ✅ |

---

## 四、验收用例（已跑 + 需人工复核的）

已自动验证：
- ✅ 12 域 WS 端到端（35ms–1.4s）
- ✅ 沽清增量 → 覆盖层落地
- ✅ 发布后 12/12 复跑（含新兜底代码）

需要你在真机上复核的场景：
1. 手机商家端下架一道菜 → 电脑前台顾客端 ≤1s 变灰（WS 正常时）
2. **电脑断网 30s 后恢复** → 自动对账，菜品状态与手机一致（不再手动刷新）
3. 手机息屏 5 分钟再打开 → 回页补拉，状态正确
4. 批量"一键全沽清"（127 条）→ 其它端一次刷新内生效（16ms 合并）
5. 大屏指挥条实时点：正常绿；拔网线后 30s 内变红，恢复网络变绿

---

## 五、后续可选增强（当前未做）

| 项 | 收益 | 依赖 |
|---|---|---|
| 网关 `sinceRev` 补发 | 断连期间的事件逐条补齐（而非全量对账） | 改 ws-gateway：per-topic 保留最近 50 条 |
| 沽清 PATCH 失败重试告警 | 云端写失败时提示商家"没保存成功" | dishAvailability 已有 pending 队列，加 UI 提示即可 |
| 实时诊断页 | 把 getRealtimeDiag 暴露到设置页，运维自查 | 无 |

---

*所有结论基于：源码逐行核对、线上 WS 实测（12 域自检脚本 `.verify/rt-suite.mjs`）、沽清增量专项探针（本会话新增）。*
