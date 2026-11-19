# 金额字段清单 · AMOUNT FIELD INVENTORY

> 生成时间：2026-09-26
> 配套学习对象：React Bits **Counter**（[/components/counter](https://reactbits.dev/components/counter)，参考源码存于 `.study/react-bits-counter/`）
> 用途：为「金额展示接入滚动数字（odometer）」做字段定位与前置条件盘点。
> 统计口径：类型层逐字段核对行号；展示层按 `¥`/`￥` 字面量统计（数值为 grep 近似值，标「约」）。

---

## 〇、结论速览

| 层 | 规模 | 关键事实 |
| :--- | ---: | :--- |
| 类型定义层 | **134** 个（121 金额 + 13 费率） | 跨 `src/types.ts` + `src/types/` 9 个文件，**9 个业务域** |
| 持久化层 | **266** 个 `obsidian_*` 键，约 **50** 个承载金额 | 无独立金额表，金额散落在订单/桌台/会员/采购/加盟/支付各域 |
| 治理与权限层 | 1 条判定正则 + 2 组 RBAC 权限 | 价格类字段命中即 `sensitive`；`finance:view_profit` 控制成本/利润 |
| 展示层 | **1290** 处 `¥` / **191** 个文件 / **13 种**互不统一的写法 | ⚠️ 全站无统一金额格式化入口 |

### 四条最重要的事实

1. `src/utils/governanceRuleEngine.ts:202` 用 **`/price|amount|fee|价/i`** 判定「价格类字段」；同模块 10 分钟内改 3 次即判 `sensitive`（价格篡改）。**任何改动金额字段的代码都会被这条规则捕获。**
2. 全站**没有** `formatMoney` / `formatAmount` / `Intl.NumberFormat` 货币格式化（`src/components/**` 零命中）。唯一自定义 helper 是 `src/utils/beautifiedLayout.ts:82` 的 `` const money = (n) => `¥${(Number(n) || 0).toFixed(2)}` ``（打印排版专用，仅类内 5 处调用）。
3. `src/index.css:426-456` 已有**金额字体自动匹配**规则（类名/ID 含 amount/price → Space Grotesk + `tabular-nums`）—— 正是 odometer 需要的等宽数字前提，接入时挂 `data-amount="true"` 即可继承。
4. 金额字段受**版本指针 + 反篡改治理**监护（`src/types/versionTracking.ts:69` 的 JSON Pointer 示例就是 `/price`）——**只改展示层，不要动计算与写回路径**。

---

## 一、Counter 组件设计结构（学习成果）

### 1.1 一句话定位
逐位**滚轮里程表**：把数字拆成「位」，每位是一条 0-9 竖直滚轮，由独立 spring 驱动；不是字符串拼接，也不是整体数字补间。

### 1.2 三层结构

```
Counter   ← 位值数组 places → 决定渲染几个 Digit + 小数点
└ Digit   ← 每位一个 useSpring；渲染 10 个数字（absolute 叠放）
  └ Number ← 把 spring 的连续值映射为 y 位移（offset * height）
```

### 1.3 六个关键机制

| # | 机制 | 实现要点 |
| :--: | :--- | :--- |
| 1 | **位值驱动** | `places: (number \| '.')[]`，如 `[100,10,1,'.',0.1]`；省略时从 `value.toString()` 反推指数（识别小数点位置，整数/小数分支不同） |
| 2 | **每位数独立 spring** | `Digit` 内 `useSpring(floor(value/place))`，`Number` 再 `% 10` 取当前数字 → 各位独立收敛，天然错落 |
| 3 | **短路径滚动** | `offset = (10 + target - current) % 10`，`offset > 5` 时 `-10*height` → **9→0 只滚 1 格，绝不倒转 9 格** |
| 4 | **浮点保护** | `normalizeNearInteger()`：容差 `1e-9 * max(1,|x|)`；实测 `0.1+0.2 → 0.3` ✓（否则 `floor` 会掉一位） |
| 5 | **等宽数字** | `width: 1ch` + `fontVariantNumeric: 'tabular-nums'`（比例数字会让滚轮抖动） |
| 6 | **渐变遮罩** | 上下两条 linear-gradient 盖住滚轮边缘柔化裁切；`gradientFrom` 必须设为所在面底色 |

### 1.4 参数与常量

| 项 | 默认 | 说明 |
| :--- | :--- | :--- |
| `value` | 必填 | 纯数字，不含货币符号 |
| `fontSize` / `padding` | 100 / 0 | 数字盒高 = `fontSize + padding` |
| `places` | 自动推导 | 位数阵列，`'.'` 表示小数点 |
| `gap` / `borderRadius` / `horizontalPadding` | 8 / 4 / 8 | 布局 |
| `textColor` / `fontWeight` | inherit | 继承 |
| `gradientHeight` / `gradientFrom` / `gradientTo` | 16 / black / transparent | 遮罩 |
| `containerStyle` / `counterStyle` / `digitStyle` / `topGradientStyle` / `bottomGradientStyle` | {} | 五个样式逃生舱 |
| 依赖 | `motion` | 本项目已有 `motion@13.4.4`，**无需新增依赖** |

---

## 二、金额场景下 Counter 的实测硬伤

用源码同款算法本机实跑（复刻 `getValueRoundedToPlace` + `% 10` 位移）：

| # | 输入 / 场景 | 实测输出 | 对金额的含义 |
| :--: | :--- | :--- | :--- |
| 1 | `1234`，`places` 只给到百位 | **`234`** | **静默丢位**！位数不足即错误金额，必须按业务最大值固定位阵列 |
| 2 | `19.99`，只给到 `0.1` 位 | `19.9` | **截断而非四舍五入**，调用方须先 `round` 到分 |
| 3 | `-19`（退款/负数） | 原始 `-2-9`（乱码） | **负数直接崩**；须取绝对值 + 单独渲染符号 |
| 4 | `1.005`，给到 `0.01` 位 | `1.00` | `floor` 语义，分位不进位 |
| 5 | `19.9` 省略 `places` | 只有 1 位小数 | 自动推导**缺分位**，金额必须显式固定两位 |
| 6 | `999.995` | `999.99` | 同 #2/#4 |
| 7 | 千分位 / `¥` 符号 | 不支持 | 组件是「纯数字位」，符号与分隔符须外层包 |
| ✓ | `0.1 + 0.2` | `0.3` | 浮点保护**有效** |
| ✓ | `9 → 0` 换位 | 位移 `-1` 格 | 短路径滚动**正确** |

### 结论：金额必须外包一层 `MoneyCounter`
```
[±] 正负号（外层静态/动效节点，value 传绝对值）
¥   货币符号（外层）
整数部分  ← Counter，places 按业务最大金额固定（如 [100000,…,1]）
千分位    ← 静态 span，按整数位数插入
'.' + 分位 ← Counter（可并入同一 places）
data-amount="true" → 继承 index.css 的 Space Grotesk + tabular-nums
```

---

## 三、金额字段总表（类型定义层 · 134 个）

> **金额 121 个 + 费率 13 个**，已逐行核对行号。

### 3.1 菜品与菜单（11）

| 接口 | 字段 | 类型 | 位置 | 语义 |
| :--- | :--- | :--- | :--- | :--- |
| DishOptionChoice | extraPrice | number | `src/types.ts:40` | 选项加价金额 |
| DishVariant | price | number | `src/types.ts:68` | 变体独立售价 |
| DishVariant | originalPrice | number | `src/types.ts:69` | 变体划线原价 |
| DishItem | price | number | `src/types.ts:121` | 菜品售价 |
| DishItem | originalPrice | number | `src/types.ts:122` | 菜品划线原价 |
| DishItem | prevPrice | number | `src/types.ts:123` | 改价前旧售价 |
| DishItem | deliveryDiscount | number | `src/types.ts:124` | 外卖立减金额 |
| DishItem | dineInDiscount | number | `src/types.ts:125` | 堂食立减金额 |
| CartItem | calculatedPrice | number | `src/types.ts:223` | 购物车行小计 |
| CraftStandardItem | pricePerSkewer | number | `src/types.ts:942` | 单串标准售价 |
| CraftStandardItem | estimatedProfit | number | `src/types.ts:971` | 单串估算利润 |

### 3.2 订单与交班（17）

| 接口 | 字段 | 类型 | 位置 | 语义 |
| :--- | :--- | :--- | :--- | :--- |
| OrderItemRecord | price | number | `src/types.ts:236` | 下单单价 |
| OrderItemRecord | variantPrice | number | `src/types.ts:239` | 变体成交单价 |
| OrderItemRecord | compensationAmount | number | `src/types.ts:252` | 补偿退款金额 |
| **Order** | **totalAmount** | number | `src/types.ts:329` | **订单总额** |
| Order | merchantNetPayout | number | `src/types.ts:331` | 商家结算实收净额 |
| Order | riderDeliveryFee | number | `src/types.ts:332` | 骑手运费提成 |
| Order | platformCommission | number | `src/types.ts:333` | 平台抽成 |
| Order | deliveryBounty | number | `src/types.ts:375` | 加码配送悬赏金 |
| RiderRejectionRecord | bountyBump | number | `src/types.ts:298` | 拒单悬赏加码额（全库仅定义、无引用） |
| RefundRecord | amount | number | `src/types.ts:1012` | 退款金额 |
| RefundRecord | items[].price | number | `src/types.ts:1019` | 退款商品单价 |
| ShiftRecord | grossSales | number | `src/types.ts:995` | 交班总营业额 |
| ShiftRecord | wechatSales | number | `src/types.ts:996` | 微信收款额 |
| ShiftRecord | alipaySales | number | `src/types.ts:997` | 支付宝收款额 |
| ShiftRecord | cashSales | number | `src/types.ts:998` | 现金应收额 |
| ShiftRecord | actualCash | number | `src/types.ts:999` | 钱箱实盘现金 |
| ShiftRecord | cashDiff | number | `src/types.ts:1000` | 现金长短款差额 |

### 3.3 配送与骑手（18）

| 接口 | 字段 | 类型 | 位置 | 语义 |
| :--- | :--- | :--- | :--- | :--- |
| PoolDeliveryOrder | estimatedEarnings | number | `src/types.ts:598` | 预计骑手收入 |
| PoolDeliveryOrder | baseFee | number | `src/types.ts:599` | 基础配送费 |
| PoolDeliveryOrder | distanceFee | number | `src/types.ts:600` | 距离补贴费 |
| PoolDeliveryOrder | truckSubsidy | number | `src/types.ts:601` | 餐车补贴金 |
| PoolDeliveryOrder | tipFee | number | `src/types.ts:602` | 顾客小费 |
| ActiveDeliveryOrder | items[].price | number | `src/types.ts:631` | 配送商品单价 |
| ActiveDeliveryOrder | totalPrice | number | `src/types.ts:634` | 配送单总额 |
| ActiveDeliveryOrder | courierEarnings | number | `src/types.ts:635` | 骑手本单收益 |
| HeldOrder | totalAmount | number | `src/types.ts:571` | 挂单金额 |
| HeldOrder | items[].price | number | `src/types.ts:576` | 挂单菜品单价 |
| HistoricalDelivery | earnings | number | `src/types/rider.ts:81` | 历史单收益 |
| TrackingDishItem | price | number | `src/types/tracking.ts:22` | 追踪菜品单价 |
| OrderTrackingData | packageFee | number | `src/types/tracking.ts:56` | 打包费 |
| OrderTrackingData | deliveryFee | number | `src/types/tracking.ts:57` | 配送费 |
| OrderTrackingData | discountFee | number | `src/types/tracking.ts:58` | 优惠减免额 |
| OrderTrackingData | totalAmount | number | `src/types/tracking.ts:59` | 追踪单总额 |
| DeliverySettings | minDeliveryAmount | number | `src/types.ts:1062` | 起送门槛金额 |
| DeliverySettings | freeDeliveryThreshold / deliveryFee | number | `src/types.ts:1064,1065` | 免配送门槛 / 标准配送费 |

### 3.4 堂食与桌台（10）

| 接口 | 字段 | 类型 | 位置 | 语义 |
| :--- | :--- | :--- | :--- | :--- |
| WaitingTableItem | totalAmount | number | `src/types.ts:422` | 等位预点总额 |
| TableDishItem | price | number | `src/types.ts:451` | 堂食菜价 |
| TableDishItem | compensationAmount | number | `src/types.ts:464` | 补偿退款金额 |
| TableItem | totalAmount | number | `src/types.ts:491` | 桌台消费总额 |
| ParticipantCartItem | price | number | `src/types/tableSession.ts:63` | 成员选购单价 |
| ParticipantCartSummary | totalAmount | number | `src/types/tableSession.ts:68` | 成员购物车金额 |
| DiningParticipant | spendAttribution | number | `src/types/tableSession.ts:95` | 成员累计贡献消费额 |
| ReservationItem | depositAmount | number | `src/types.ts:1031` | 预订订金金额 |

### 3.5 会员储值与钱包（9）

| 接口 | 字段 | 类型 | 位置 | 语义 |
| :--- | :--- | :--- | :--- | :--- |
| MemberRecord | balance | number | `src/types.ts:1197` | 储值卡余额 |
| MemberRecord | totalSpent | number | `src/types.ts:1199` | 累计消费额 |
| MemberRechargeRecord | rechargeAmount | number | `src/types.ts:1213` | 充值本金 |
| MemberRechargeRecord | bonusAmount | number | `src/types.ts:1214` | 赠送金额 |
| MemberRechargeRecord | totalReceived | number | `src/types.ts:1215` | 实际到账金额 |
| UserWalletTransaction | amount | number | `src/types/user.ts:29` | 钱包流水金额 |
| UserWalletTransaction | balanceAfter | number | `src/types/user.ts:30` | 交易后余额 |
| UserProfile | balance | number | `src/types/user.ts:98` | 用户钱包余额 |

### 3.6 采购 / 库存 / 损耗 / 成本（16）

| 接口 | 字段 | 类型 | 位置 | 语义 |
| :--- | :--- | :--- | :--- | :--- |
| MaterialItem | purchasePrice | number | `src/types.ts:681` | 原料采购单价 |
| MaterialItem | pricePerKg | number | `src/types.ts:721` | 每公斤采购价 |
| SkewerProductionLog | costPerSkewer | number | `src/types.ts:754` | 单串制作成本 |
| PurchaseRecord | unitPrice / totalAmount / pricePerKg | number | `src/types.ts:772,773,790` | 采购单价 / 总额 / 公斤价 |
| SkuParamItem | purchasePrice | number | `src/types.ts:816` | 采购单价 |
| SkuParamItem | stockValue | number | `src/types.ts:824` | 在库理论资产价值 |
| CostCompositionItem | unitPrice / subtotal | number | `src/types.ts:844,845` | 成本项单价 / 小计 |
| CraftHistoryLink | amount | number | `src/types.ts:852` | 采购/损耗金额 |
| ProcessingLossRecord | unitPrice / lossAmount | number | `src/types.ts:868,869` | 原料单价(元/kg) / 损耗金额 |
| LossTrackingRecord | estimatedCost | number | `src/types.ts:883` | 估算损耗成本 |
| StocktakeItem | unitCost / varianceCost | number | `src/types.ts:900,901` | 盘点单位成本 / 盘亏差异金额 |

### 3.7 加盟分账与保证金（27 + 5 费率）

| 接口 | 字段 | 类型 | 位置 | 语义 |
| :--- | :--- | :--- | :--- | :--- |
| FranchiseeProfile | depositBalance / depositRequired | number | `src/types/franchise.ts:19,20` | 保证金余额 / 应缴门槛 |
| FranchiseeProfile | monthlyGmvQuota | number | `src/types/franchise.ts:24` | 月度对赌保底考核 GMV |
| FranchiseDishPolicy | hqBasePrice / allowedMinPrice / allowedMaxPrice | number | `src/types/franchise.ts:33-35` | 总部定价 / 下浮底价 / 上浮红线 |
| FranchisePriceAuditLog | beforePrice / afterPrice | number | `src/types/franchise.ts:61,62` | 调价前 / 调价后 |
| BomIngredient | costPerUnit | number | `src/types/franchise.ts:79` | 总部供货单价 |
| DishBomRecipe | theoreticalCost | number | `src/types/franchise.ts:87` | 理论原料成本 |
| AntiLeakageAudit | estimatedLossOrLeakage | number | `src/types/franchise.ts:105` | 预估飞单货值/漏报营业额 |
| SupplyOrderItem | unitPrice / subtotal | number | `src/types/franchise.ts:116,117` | 供货单价 / 行小计 |
| FranchiseSupplyOrder | totalAmount | number | `src/types/franchise.ts:127` | 供货单总额 |
| TemporaryDispatchPermit | estimatedRevenue | number | `src/types/franchise.ts:182` | 预估场次营收 |
| TransactionSplitDetail | orderAmount | number | `src/types/franchise.ts:207` | 实付订单金额（GMV） |
| TransactionSplitDetail | platformTechFee | number | `src/types/franchise.ts:208` | 平台技术通道费 |
| TransactionSplitDetail | hqRoyaltyFee | number | `src/types/franchise.ts:209` | 总部品牌权益金 |
| TransactionSplitDetail | marketingFundFee | number | `src/types/franchise.ts:210` | 营销基金摊费 |
| TransactionSplitDetail | franchiseeSettlementAmount | number | `src/types/franchise.ts:211` | 加盟商应结净额 |
| TransactionSplitDetail | clawbackAmount | number | `src/types/franchise.ts:216` | 退款追回冲账额 |
| FranchiseeSettlementBill | totalGrossRevenue | number | `src/types/franchise.ts:227` | 账单总营收 |
| FranchiseeSettlementBill | totalHqRoyalty | number | `src/types/franchise.ts:228` | 权益金合计 |
| FranchiseeSettlementBill | totalMarketingFund | number | `src/types/franchise.ts:229` | 营销基金合计 |
| FranchiseeSettlementBill | totalTechFee | number | `src/types/franchise.ts:230` | 通道费合计 |
| FranchiseeSettlementBill | totalNetPayout | number | `src/types/franchise.ts:231` | 加盟商净划付额 |
| StoreInspectionCard | penaltyAmount | number | `src/types/franchise.ts:281` | 保证金扣罚金额 |
| DepositTransactionRecord | amount / balanceAfter | number | `src/types/franchise.ts:293,294` | 保证金变动 / 变动后余额 |

> 注：`TransactionSplitDetail.platformTechFee / hqRoyaltyFee / marketingFundFee` 注释写「(如 0.6%)」，但**实际是金额**（= orderAmount × 费率，见 `src/utils/franchiseSplitPayEngine.ts:222-231`），故归入 MONEY。

### 3.8 优惠券（5）

| 接口 | 字段 | 类型 | 位置 | 语义 |
| :--- | :--- | :--- | :--- | :--- |
| CouponItem | discountValue | number | `src/types/coupon.ts:14` | 减免金额（`discount_percent` 型时为折扣率） |
| CouponItem | minSpend | number | `src/types/coupon.ts:15` | 最低消费门槛 |
| CouponItem | maxDiscountCap | number | `src/types/coupon.ts:16` | 折扣券封顶额 |
| CouponItem | maxUniversalBurnLimit | number | `src/types/coupon.ts:24` | 通用券单车日核销限额（元） |
| CouponItem | shareBonusCut | number | `src/types/coupon.ts:47` | 裂变分享券面额 |

### 3.9 支付 / 授信 / 员工（10）

| 接口 | 字段 | 类型 | 位置 | 语义 |
| :--- | :--- | :--- | :--- | :--- |
| EnterpriseBillingConfig | creditMonthlyLimit | number | `src/types/payment.ts:60` | 企业月度总授信额度 |
| EnterpriseBillingConfig | creditUsedThisMonth | number | `src/types/payment.ts:61` | 当月已签单消费 |
| PaymentVoucher | paidAmount | number | `src/types/payment.ts:229` | 实付金额 |
| PaymentVoucher | originalAmount | number | `src/types/payment.ts:230` | 原价合计金额 |
| PaymentVoucher | discountAmount | number | `src/types/payment.ts:231` | 优惠立减总额 |
| PaymentVoucher | itemsSnapshot[].price | number | `src/types/payment.ts:244` | 存证商品单价 |
| StaffMember | monthlySales | number | `src/types.ts:1248` | 员工月销售额 |
| StaffMember | monthlyCommission | number | `src/types.ts:1249` | 员工月提成额 |

### 3.10 费率 / 比例字段（13 · 非金额，勿当金额渲染）

| 接口 | 字段 | 位置 | 语义 |
| :--- | :--- | :--- | :--- |
| MemberRecord | discountRate | `src/types.ts:1196` | 会员折扣率（0.95 = 95 折） |
| ProcessingLossRecord | lossRate | `src/types.ts:865` | 加工损耗率 |
| CouponItem | discountValue | `src/types/coupon.ts:14` | `discount_percent` 型时是折扣率（0.88 = 8.8 折） |
| WechatPayConfig / AlipayConfig / UnionPayConfig / DcepConfig | feeRate | `src/types/payment.ts:16,30,42,52` | 各渠道结算费率 % |
| PaymentValidationResult.channelSpecs | feeRate | `src/types/payment.ts:207` | 渠道费率快照 |
| MerchantPaymentSettings | feeRate ×4 | `src/types/payment.ts:116,129,140,149` | 各通道费率 |
| FranchiseeProfile | royaltyRatePercent | `src/types/franchise.ts:21` | 品牌权益金比例（默认 5.0%） |
| FranchiseDishPolicy | recommendedMarginRate | `src/types/franchise.ts:39` | 建议毛利率（0.65 = 65%） |
| FranchiseSplitConfig | royaltyRatePercent / marketingRatePercent / techFeeRatePercent | `src/types/franchise.ts:239-241` | 分账三费率 |

### 3.11 版本追踪中的金额（间接）

| 项 | 位置 | 说明 |
| :--- | :--- | :--- |
| `'discount_override'` 指针类型 | `src/types/versionTracking.ts:40` | 折扣覆写会生成版本指针，可回滚 |
| JSON Pointer 示例 `/price`、`/variants/0/price` | `src/types/versionTracking.ts:69` | **金额字段是版本指针的寻址目标** |

### 3.12 误命中（非金额，勿动画化）

| 字段 | 位置 | 为什么不是金额 |
| :--- | :--- | :--- |
| DeliverySettings.requirePostDiscountAmount / excludeDiscountsFromMinSpend | `src/types.ts:1063,1066` | boolean 规则开关 |
| ReceiptTemplateConfig.showPrice | `src/types.ts:1158` | boolean 是否打印价格 |
| DishItem.deliveryDiscountTag / dineInDiscountTag | `src/types.ts:126,127` | string 文案标签 |
| KdsTicketItem.totalDurationSeconds / KdsTicket.totalCookSeconds | `src/types.ts:540,557` | 时长秒数 |
| TruckInfo.totalOrdersToday | `src/types.ts:659` | 订单单量 |
| SkewerProductionLog.usedAmountKg | `src/types.ts:751` | 重量 kg |
| MemberPointsRecord.balanceAfter | `src/types.ts:1228` | **积分**余额 |
| FilterOptions.priceRange | `src/types/filter.ts:25` | 价格区间枚举字符串 |
| CouponItem.totalQuantity / allowStackWithVIP | `src/types/coupon.ts:58,65` | 发券张数 / 布尔开关 |
| RiderLevelInfo.totalOrdersDelivered | `src/types/rider.ts:65` | 累计配送单量 |
| FranchiseeSettlementBill.totalOrdersCount | `src/types/franchise.ts:226` | 账单订单笔数 |

---

## 四、持久化层：金额的落点（266 个 `obsidian_*` 键中约 50 个承载金额）

### 4.1 云端集合（CloudBase）

| 集合名 | 承载的金额字段 | 定义/引用位置 |
| :--- | :--- | :--- |
| `obsidian_truck_orders` | totalAmount、merchantNetPayout、riderDeliveryFee、platformCommission、items[].price | `src/utils/cloudbase.ts:50,782,850` |
| `obsidian_truck_users` | balance、walletTransactions[].amount | `src/utils/cloudbase.ts:49,510,518` |
| `shaokao-sku` | price、originalPrice、prevPrice、deliveryDiscount、dineInDiscount | `src/utils/cloudbase.ts:52,1142,1211` |
| `obsidian_truck_coupons` | discountValue、minSpend | `src/utils/cloudbase.ts:55,2200` |
| `obsidian_members` | balance、totalSpent、discountRate | `src/utils/cloudbase.ts:56,2124` |
| `obsidian_recharges` | rechargeAmount、bonusAmount、totalReceived | `src/utils/cloudbase.ts:57,2131` |
| `obsidian_truck_locations` | minDeliveryAmount、baseDeliveryFee、coupons[].amount | `src/utils/cloudbase.ts:54,1467,1498` |
| `obsidian_tables` | totalAmount、dishes[].price | `src/utils/cloudbase.ts:66,2166` |
| `obsidian_table_sessions` | cartSummary.totalAmount、spendAttribution、items[].price | `src/utils/cloudbase.ts:75` · `src/utils/tableSessionCloud.ts:63` |
| `obsidian_settled_deliveries` | 运费/结算明细（traceRecord） | `src/utils/cloudbase.ts:67,3060,3420` |
| `obsidian_payment_channels` | feeRate、creditMonthlyLimit、creditUsedThisMonth | `src/utils/cloudbase.ts:72,2268` |
| `obsidian_merchant_commission_configs` | fixedServiceFee、depositAmount、minWithdrawAmount、抽成比例 | `src/utils/cloudbase.ts:86,2309` |
| `obsidian_loss_records` / `obsidian_stocktake` / `obsidian_shift_records` | unitPrice·lossAmount / unitCost·varianceCost / amount | `src/utils/cloudbase.ts:63,64,65`（2180/2187/2194） |
| `obsidian_merchant_materials` / `obsidian_merchant_purchases` | purchasePrice·unitPrice / unitPrice·totalAmount | `src/utils/cloudbase.ts:68,69`（2240/2247） |
| `obsidian_craft_standards` | pricePerSkewer | `src/utils/cloudbase.ts:62,2173` |
| `obsidian_order_chats` | exceptionWorkflow.refundAmount、originalDish.price、replacementDish.diffPrice | `src/utils/cloudbase.ts:51,962` · `src/utils/chatHub.ts:81,1526` |
| `obsidian_version_pointers` / `obsidian_version_milestones` | beforeSnapshot / afterSnapshot（内含金额） | `src/utils/cloudbase.ts:70,2254,2261` |

排除项（逐字段核查无金额）：`obsidian_queue_tickets` · `obsidian_workspace_preferences` · `obsidian_contingency_audits` · `obsidian_franchise_tenants`。

### 4.2 本地存储键（金额的真正落点）

| 存储键 | 承载的金额字段 | 位置 |
| :--- | :--- | :--- |
| `obsidian_truck_orders` | totalAmount、merchantNetPayout、riderDeliveryFee、platformCommission | `src/utils/cloudbase.ts:764,1358` |
| `obsidian_user_profile` | balance、walletTransactions[].amount | `src/utils/cloudbase.ts:485` · `src/utils/clientSecurityBoundary.ts:177` |
| `obsidian_truck_dishes` | price、originalPrice、prevPrice、deliveryDiscount、dineInDiscount | `src/utils/cloudbase.ts:1138` |
| `obsidian_dish_field_overrides` | `Partial<DishItem>`（含 price） | `src/utils/dishFieldOverrides.ts:18,33` |
| `obsidian_merchant_coupons` / `obsidian_user_coupons` | discountValue、minSpend | `src/utils/couponEngine.ts:19,20,305` |
| `obsidian_members_crm` / `obsidian_member_recharges` | balance·totalSpent·discountRate / rechargeAmount·bonusAmount | `src/components/merchant/MerchantMemberCRM.tsx:78,83` |
| `obsidian_merchant_tables` / `obsidian_table_sessions` | totalAmount、dishes[].price / cartSummary.totalAmount | `src/utils/tableStorage.ts:110` · `src/utils/tableSessionEngine.ts:46,234` |
| `obsidian_payment_fallback_ledger` / `obsidian_unsettled_payments` | paidAmount、originalAmount、discountAmount | `src/utils/paymentSecurityEngine.ts:14,15,318,330` |
| `obsidian_real_pay_orders` | amount、refundAmount、totalAmount | `src/utils/realPaymentCloudEngine.ts:19,75,194` |
| `obsidian_merchant_payment_channels` / `obsidian_payment_channels` | feeRate、creditMonthlyLimit、creditUsedThisMonth | `src/utils/paymentSecurityEngine.ts:343` · `src/utils/cloudbase.ts:2268` |
| `obsidian_payment_rules` / `obsidian_stacking_settings` / `obsidian_activity_rules` | cutAmount、minPayAmount | `src/utils/promotionEngine.ts:19,72,234,245` |
| `obsidian_global_commission_settings` / `obsidian_merchant_commission_configs` | defaultFixedServiceFee、fixedServiceFee、depositAmount、minWithdrawAmount | `src/utils/commissionEngine.ts:25,51,52,197,242` |
| `obsidian_franchise_splits` / `_settlement_bills` / `_split_configs` | orderAmount、platformTechFee、hqRoyaltyFee、marketingFundFee、franchiseeSettlementAmount、clawbackAmount | `src/utils/franchiseSplitPayEngine.ts:12,181` |
| `obsidian_franchise_deposit_records` / `_price_audit_logs` / `_supply_orders` | penaltyAmount·amount / targetPrice·oldPrice / subtotal·totalAmount | `src/utils/franchiseStoreAuditEngine.ts:14,319` · `src/utils/franchiseTenantEngine.ts:12,322,415` · `src/utils/franchiseBomLeakageEngine.ts:273,316` |
| `obsidian_delivery_settings` / `obsidian_truck_location_configs` | minDeliveryAmount、deliveryFee / baseDeliveryFee | `src/utils/deliverySettings.ts:5,24,48` · `src/utils/truckLocationEngine.ts:41,483,576` |
| `rider_withdrawable_balance` / `rider_withdraw_log` / `obsidian_rider_history` | 可提现余额、amount、earnings | `src/components/rider/RiderEarnings.tsx:69,72` |
| `obsidian_order_chat_<orderNo>` | refundAmount、originalDish.price、replacementDish.diffPrice | `src/utils/chatHub.ts:187,481,1526` |
| `obsidian_sync_outbox_queue` | MutationAction.payload（createOrder 含 totalAmount） | `src/utils/syncEngine.ts:90,146,379` |
| `obsidian_analytics_custom_adjustments_v1` | amount（正=营收 / 负=折让） | `src/utils/merchantBackupEngine.ts:47,280,296` |

### 4.3 云函数（金额传输通道）

| 函数 | 金额字段 | 位置 |
| :--- | :--- | :--- |
| `userProfile` | balance、points（模板白名单锁定） | `src/utils/cloudbase.ts:417,492,2725,2743` |
| `orders` / `createOrder` / `updateOrder` | totalAmount、items[].price、merchantNetPayout、refundStatus | `src/utils/cloudbase.ts:565,771,838,2776,2824` |
| `cancelOrder` | refundReason、refundStatus | `src/utils/cloudbase.ts:905` |
| `chatMessages` | exceptionWorkflow.refundAmount、diffPrice | `src/utils/cloudbase.ts:945,1058` |
| `riderSettlementTrace` | 运费与结算明细 | `src/utils/cloudbase.ts:3060,3420` |
| `autoAuth` | balance: 88.0、points: 1000（迎新建档） | `src/utils/cloudbase.ts:2649,2650,2675` |
| `syncUserData` | 用户 balance + 订单 totalAmount | `src/utils/cloudbase.ts:2843,2864,2882` |
| `pay_create_order` / `pay_query_order` / `pay_refund` | amount / amount / refundAmount | `src/utils/realPaymentCloudEngine.ts:141,208,307` |
| `tableLink` | cartSummary.totalAmount、spendAttribution | `src/utils/tableSessionCloud.ts:78,99` |

### 4.4 脚本 / 校验层

| 文件 | 金额字段 | 位置 |
| :--- | :--- | :--- |
| `src/utils/tcbExportHelper.ts` | SQL DDL：price/original_price/prev_price/delivery_discount/dinein_discount（`DECIMAL(10,2)`）+ NDJSON dump | `src/utils/tcbExportHelper.ts:22,48,88,110` |
| `scripts/verify-governance.ts` | price、minDeliveryAmount、deliveryFee、指针 `/price` | `scripts/verify-governance.ts:92,568,602` |
| `scripts/verify-table-session.ts` | price、补丁路径 `/price` | `scripts/verify-table-session.ts:138,155,168` |
| `.verify/harness.tsx` · `e2e-print.ts` · `beautified-preview.ts` 等夹具 | price、totalAmount | `.verify/harness.tsx:29,32` 等 |
| `infra/tcb-rules/rules.json` | （无金额字段，仅集合读写规则） | `infra/tcb-rules/rules.json:7` |

---

## 五、金额计算层与舍入精度

### 5.1 ⚠️ 权威实付路径是硬编码，不在引擎里

| 事实 | 位置 | 说明 |
| :--- | :--- | :--- |
| **配送费写死** | `src/App.tsx:2610` | `deliveryFee0 = deliveryMode==='delivery' ? (totalCartPrice>=80 ? 0 : 5) : 0` —— 门槛 80 / 运费 5 **硬编码**，**未走 `deliverySettings`** |
| **优惠额来源** | `src/App.tsx:2611-2625` | `resolveCouponByCode(...).eligibility.maxDiscount`；VIP 回落硬编码 5 |
| **实付无舍入** | `src/App.tsx:2627` | `finalAmount = Math.max(0, totalCartPrice + deliveryFee - discount)` → 直接写 `order.totalAmount`（`src/App.tsx:2667`），**浮点误差随单入库** |
| **影子结算引擎** | `src/utils/promotionEngine.ts:254` | `calculateOrderDiscounts` **不参与真实下单**，仅被 `MerchantMarketingHub.tsx:249`（模拟器）与 `QrAndScannerDiagnosticView.tsx:286`（诊断）调用；其 65% 比例截断、最低实付 1 元等规则**只存在于该引擎** |

> 含义：**同一笔钱有 3 套并行算法**（App.tsx 实付 / promotionEngine 优惠预览 / commissionEngine 抽佣），展示侧极易与实收不一致。

### 5.2 计算单元清单（节选关键）

| 计算单元 | 读取 | 产生/写入 | 语义 | 核心位置 |
| :--- | :--- | :--- | :--- | :--- |
| `src/App.tsx`（结算写单） | totalCartPrice、eligibility.maxDiscount、isVIPActive | discount、deliveryFee、finalAmount→order.totalAmount | 结算实付落地 | `src/App.tsx:2610,2627` |
| `src/App.tsx`（购物车单价） | dish.price、variant.price、qty | calculatedPrice、totalCartPrice、items[].price | 规格单价与车额汇总 | `src/App.tsx:2071,2311,2363` |
| `src/utils/promotionEngine.ts` | subtotal、threshold、cutAmount、discountRate、everyStep/Cut/MaxCap、minSpend、maxDiscountRatio | activityDiscount、couponDiscount、vipDiscount、totalDiscount、cappedDiscount、grandTotal | 综合优惠与实付计算（预览） | `src/utils/promotionEngine.ts:254` |
| `src/utils/couponEngine.ts` | subtotal、deliveryFee、minSpend、discountValue、maxDiscountCap、scopeType | maxDiscount（CouponEligibility） | 券可用性与抵扣额 | `src/utils/couponEngine.ts:85,186` |
| `src/utils/deliverySettings.ts` | subtotal、totalDiscount、minDeliveryAmount、freeDeliveryThreshold、deliveryFee | actualAmount、amountNeeded、effectiveDeliveryFee、grandTotal | 起送门槛与配送费 | `src/utils/deliverySettings.ts:72` |
| `src/utils/commissionEngine.ts` | order.totalAmount、deliveryBounty、channelType、platformRatePercent、fixedServiceFee、riderDeliverySharePercent | platformCommission、riderDeliveryFee、merchantNetPayout、totalGmv、totalPlatformCommission | 平台佣金三分账 | `src/utils/commissionEngine.ts:278,322` |
| `src/utils/franchiseSplitPayEngine.ts` | order.totalAmount、royaltyRatePercent、marketingRatePercent、techFeeRatePercent、refundAmount | platformTechFee、hqRoyaltyFee、marketingFundFee、franchiseeSettlementAmount、clawbackAmount | 加盟分账清算 | `src/utils/franchiseSplitPayEngine.ts:212,239,333,416` |
| `src/utils/paymentSecurityEngine.ts` | payAmount、subtotal、discountAmount、creditMonthlyLimit、feeRate | expectedPayAmount、remainingCredit、paidAmount | 支付金额校验与存证 | `src/utils/paymentSecurityEngine.ts:42,201,296,393` |
| `src/utils/clientSecurityBoundary.ts` | balance、price、costPrice、discount、commissionRate、deliveryFee（黑名单） | balance（**权威值强制覆盖**） | 余额价格防篡改锁定 | `src/utils/clientSecurityBoundary.ts:118` |
| `src/utils/userDataRegistry.ts` | user.balance、delta、newBalance | balance、walletHistory[].amount、balanceAfter | 钱包余额增减与流水 | `src/utils/userDataRegistry.ts:537,568` |
| `src/utils/franchiseStoreAuditEngine.ts` | penaltyAmount、depositBalance、depositRequired | depositBalance、amount、balanceAfter、totalPenalties | 保证金扣罚与补缴 | `src/utils/franchiseStoreAuditEngine.ts:387,434,528` |
| `src/utils/franchiseBomLeakageEngine.ts` | costPerUnit、unitPrice、subtotal、totalAmount、procuredQty | theoreticalNeeded、variance、estimatedLossOrLeakage | 食安损耗金额估算 | `src/utils/franchiseBomLeakageEngine.ts:325,367` |
| `src/utils/franchiseTenantEngine.ts` | oldPrice、targetPrice、hqBasePrice、allowedMin/MaxPrice | beforePrice、afterPrice | 总部定价红线校验 | `src/utils/franchiseTenantEngine.ts:319` |
| `src/utils/governanceRuleEngine.ts` | numericFieldValues[].field/after、history 折扣与价格 | p95、magnitude、ratio | 折扣与改价风控 | `src/utils/governanceRuleEngine.ts:164,201` |
| `src/utils/versionPointerEngine.ts` | totalAmount、discount、price、deliveryFee | before/afterSnapshot、回滚后金额 | 金额变更快照回滚 | `src/utils/versionPointerEngine.ts:1125` |
| `src/utils/tableStorage.ts` / `businessTransactionEngine.ts` / `tableSessionEngine.ts` | totalAmount、price、quantity | 桌台/等位/会话 totalAmount | 桌台金额写入与归零 | `tableStorage.ts:209,272` · `businessTransactionEngine.ts:86,218` · `tableSessionEngine.ts:1359` |
| `src/utils/beautifiedLayout.ts` / `escpos.ts` | order.totalAmount、it.price、quantity | 小票金额文本/字节流 | 小票金额排版打印 | `beautifiedLayout.ts:209,157,362` · `escpos.ts:130,320,421` |
| `src/utils/orderFlowEngine.ts` / `dishFieldOverrides.ts` / `merchantEventBus.ts` | — | — | **不涉及金额**（仅计数/透传/类型声明） | — |

### 5.3 舍入与精度不一致（做数字动画必须先统一）

| 位置 | 做法 | 风险 |
| :--- | :--- | :--- |
| `src/utils/beautifiedLayout.ts:82` | `` ¥${(Number(n)\|\|0).toFixed(2)} `` | 本层**唯一**集中式格式化 `money()`，NaN 兜底 0 |
| `src/App.tsx:2627` | **完全不舍入** | 实付浮点误差直接落库 |
| `src/utils/escpos.ts:243,373,468` | `toFixed(1)` | 小票单行金额只 1 位小数，与全文 2 位不一致 |
| `src/utils/voiceAlertEngine.ts:1215,1228` | `toFixed(1)` | 语音播报 1 位，与 UI 2 位不一致 |
| `src/utils/realPaymentCloudEngine.ts:360` | `Math.round(amount*100)` | **全项目唯一**元→分转换 |
| `src/utils/franchiseSplitPayEngine.ts:222-225,386-390,435-441` | `Math.round(x*100)/100` | 加盟分账手工进分 |
| `src/utils/paymentSecurityEngine.ts:102` | `Math.abs(expected-pay) > 0.05` | 金额篡改容差 5 分（浮点比较基准） |
| `src/utils/userDataRegistry.ts:545,551,574,584` | `Number(x.toFixed(2))`；`:579` 以 0.001 元判等 | 余额流水精度 |
| `src/utils/commissionEngine.ts:290,295,299` | `Number(x.toFixed(2))`（含 0.1~30% 双向夹取） | 抽佣/提成/净额到分 |
| `src/utils/promotionEngine.ts:331,391,458,517,532,545,552` | `parseFloat(x.toFixed(2))` | 优惠链两位 |
| `src/utils/tableStorage.ts:272` | 魔法兜底 `totalAmount \|\| 128`；`:189/431/456` 单价 `\|\| 28` | 缺省值污染 |
| `src/utils/tcbExportHelper.ts:88-92` | `DECIMAL(10,2)` | 落库精度两位（元） |
| `src/utils/truckLocationEngine.ts:731,868,883,884,959,964` · `franchiseGeofenceEngine.ts:176,237` | `toFixed(2)` | **非金额**（距离/面积/公里），勿误当金额源 |

---

## 六、治理与权限层（金额字段的特殊待遇）

| 机制 | 位置 | 内容 |
| :--- | :--- | :--- |
| **价格类字段判定正则** | `src/utils/governanceRuleEngine.ts:202` | `/price\|amount\|fee\|价/i` 且 `before > 0` → 计入 `priceFields` |
| 单次剧烈变价告警 | `src/utils/governanceRuleEngine.ts:203` | 变价幅度 `> 50%` 命中 |
| 高频改价告警 | `src/utils/governanceRuleEngine.ts:215,236` | 同操作员 10 分钟内改价 ≥3 次 → `sensitive`（价格篡改） |
| 折扣率异常 | `PENETRATION-GRADE-DATA-GOVERNANCE-SPEC.md:289` | `R-DISCOUNT-ABNORMAL`：单笔折扣率 > 门店近 30 天 P95 → `high_risk` |
| 购物车金额背离 | `TABLE-QR-LINK-ORDERING-SYSTEM-SPEC.md:406` | `R-CART-DIVERGENCE`：成员金额与服务端不一致 >5 分钟 → `sensitive` |
| 利润/成本可见性 | `src/utils/rbacEngine.ts:59,219,237,340` | `finance:view_profit`（manager 级）：纯利润、物料成本、毛利率 |
| 金额字段掩码 | `MEMBER-PARAM-CONSOLE-DESIGN-CONSTRAINTS.md:317` | 收银员进 `user_data_mgmt` 时**金额类字段必须掩码或只读** |
| 加盟改价审计 | `src/types/franchise.ts:53-62` | `FranchisePriceAuditLog.beforePrice/afterPrice` |

---

## 七、展示层现状（1290 处 `¥`）

| 端 | `¥` 出现次数 | 涉及文件 |
| :--- | ---: | ---: |
| 商家端 | 618 | 76 |
| 公共/其它 | 544 | 91 |
| 平台端 | 80 | 11 |
| 骑手端 | 48 | 13 |
| **合计** | **1290** | **191** |

### 7.1 格式化写法分布 —— 13 种互不统一

| # | 写法 | 代表位置 | 使用点(约) | 说明 |
| :--: | :--- | :--- | :--- | :--- |
| 1 | `¥{x.toFixed(2)}` | `src/components/CheckoutPageView.tsx:1132` | 322 处 / 94 文件 | **绝对主流**，两小数内联插值 |
| 2 | `¥{x}` 裸插值 | `src/components/merchant/MerchantMarketingHub.tsx:442` | 89 处 / 42 文件 | 无小数位，精度全靠上游数据 |
| 3 | `` `¥${x.toFixed(2)}` `` 模板串 | `src/App.tsx:2735` | 88 处 / 34 文件 | toast / 审计日志 / 复制文本，**非 JSX 渲染** |
| 4 | `¥{x.toFixed(1)}` | `src/components/rider/RiderOrderPool.tsx:232` | 61 处 / 28 文件 | 一位小数（运力/损耗类） |
| 5 | `+¥{x}` 正号变体 | `src/components/rider/RiderEarnings.tsx:378` | 47 处 / 24 文件 | 收益/补贴增量 |
| 6 | `¥<span>{x.toFixed(2)}</span>` **符号与数字分离两节点** | `src/components/cart/CartPriceBreakdownCard.tsx:69` | 45 处 / 23 文件 | 动画改造需同时覆盖两个节点 |
| 7 | `-¥{x}` 负号变体 | `src/components/CartDrawer.tsx:739` | 34 处 / 20 文件 | 优惠/退款负数 |
| 8 | `¥{x.toFixed(0)}` | `src/components/platform/PlatformSystemView.tsx:1011` | 22 处 / 15 文件 | 整数化 KPI 汇总 |
| 9 | `` `¥${x.toFixed(1)}` `` 模板串 | `src/components/merchant/MerchantShiftRefund.tsx:101` | 21 处 / 6 文件 | 对账/交班摘要文案 |
| 10 | `¥{x.toLocaleString()}` 千分位 | `src/components/merchant/franchise/FranchiseAuditTab.tsx:822` | 13 处 / 10 文件 | **唯一**带千分位的分支（大额保证金/GMV） |
| 11 | `` `¥${x.toFixed(0)}` `` 模板串 | `src/components/FilterBar.tsx:438` | 5 处 / 3 文件 | 筛选条立减角标 |
| 12 | 硬编码字面量 `'¥198.50'` / `'¥63.0'` | `src/components/TruckPullUpMenu.tsx:119` | 大量 | 演示假数据，接入时须区分真/假金额 |
| 13 | `${amount} 元` 中文后缀 | `src/components/chat/DynamicFeedsPageView.tsx:321` | 极少 | `元` 约 117 命中，绝大多数是 `元/kg`、`元/串` 单位标签 |

三种 DOM 结构决定改造量：(a) **单节点** `¥{x.toFixed(2)}` 约 322 处，可直接换组件；(b) **双节点** `¥<span>{x}</span>` 约 45 处，须重组；(c) **模板串文案** 约 110 处（toast/日志/打印），**不应动画化**。另有约 89 处裸插值无小数位，统一格式化会**改变现有显示精度**（行为变更，需确认）。

### 7.2 字体与数字令牌（已就绪，直接复用）

| 规则 | 位置 | 作用 |
| :--- | :--- | :--- |
| `.amount-text` / `.font-amount` / `.font-price` / `.price-text` / `.price-tag` / `.price-value` / `.currency-amount` / `.font-price-grotesk` / `[data-amount="true"]` | `src/index.css:426-437` | → Space Grotesk + **tabular-nums** |
| `[id*="Amount"\|"Price"\|"Subtotal"\|"DeliveryFee"\|"Discount"\|"Balance"\|"Revenue"]` | `src/index.css:440-456` | ID 含金额语义即自动继承同款字体 |
| `--font-amount` / `--font-price` | `src/index.css:420-421` | Space Grotesk 变量 |
| `font-amount` 使用量 / `tabular-nums` 使用量 | 约 70 处 / 16 文件 · 约 326 处 / 57 文件 | 等宽数字基础已大面积铺设 |

> ⚠️ **规约冲突**：`MEMBER-PARAM-CONSOLE-DESIGN-CONSTRAINTS.md:215,220` 要求「关键数值（金额/库存/积分）`text-code-num` = **JetBrains Mono 14px**，所有金额一律等宽字体」——与 `AGENTS.md` §4「零等宽铁律」及 `src/index.css:1659` 对 `font-mono` 的全局覆写**直接矛盾**。该文档属旧规约，运行时已被全局覆写；金额展示应以后者（零等宽）+ 金额专用 Space Grotesk 为准。

---

## 八、接入滚动数字的前置条件（建议顺序）

1. **先建 `formatMoney(n)` 统一入口**（`¥` + 千分位 + 固定两位 + 负数规则），逐步收敛 13 种写法；否则滚动数字只会把 13 种写法固化成 13 种动效。可先从 `src/utils/beautifiedLayout.ts:82` 那个 `money()` 提炼。
2. **`MoneyCounter` 包装组件**：`¥` 外层 + 整数位 `places`（按业务最大值固定，防硬伤 #1）+ `.` + 分位 + `data-amount="true"`。
3. **统一取整策略**：Counter 是 `floor` 语义，传入前须 `Math.round(x * 100) / 100`（硬伤 #2/#4）。
4. **负数/退款**：传 `Math.abs(value)`，符号单独渲染（硬伤 #3）。
5. **不做动画化的地方**：约 110 处模板串文案（toast/日志/打印）与硬编码假数据。
6. **优先接入面**（价值排序）：

| 优先 | 位置 | 端 | 金额字段 | 适合原因 |
| :--: | :--- | :--- | :--- | :--- |
| 1 | `src/components/CheckoutPageView.tsx:987` | 食客端 | finalAmount | `text-3xl font-black tabular-nums` 已是付款主视觉焦点，零抖动 |
| 2 | `src/components/cart/CartBottomCheckoutBar.tsx:32` | 食客端 | grandTotal | 吸底结算栏，购物车增删即重算 → 滚动制造即时反馈 |
| 3 | `src/components/rider/RiderEarnings.tsx:242` | 骑手端 | totalSettledEarnings / withdrawableBalance | 收益驱动，滚动冲击力最强 |
| 4 | `src/components/merchant/MerchantAnalytics.tsx:950` | 商家端 | totalSales (GMV) | Dashboard KPI 首卡，进页定值 |
| 5 | `src/components/merchant/franchise/FranchiseSplitTab.tsx:275` | 商家端 | totalGMV / totalNetSettlement / totalHqRoyalty | D+1 对账五大汇总数字成组出现 |
| 6 | `src/components/merchant/MerchantShiftRefund.tsx:105` | 商家端 | totalSales / diff | 交班钱箱对账，班次切换数值跳变 |
| 7 | `src/components/platform/DigitalTwinCommandCockpit.tsx:1679` | 平台端 | s.revenue | 数字孪生大屏实时营收，配合轮询需插值过渡 |
| 8 | `src/components/common/ThermalReceiptTicket.tsx:159` | 商家端 | totalAmount | 小票预览与打印同源，唯一可动画的小票位 |

7. ⚠️ **治理红线**：金额字段受 `governanceRuleEngine` 价格类规则监护，**只改展示层，不要顺手改动金额计算或写回路径**，否则触发 `sensitive` 价格篡改审计。