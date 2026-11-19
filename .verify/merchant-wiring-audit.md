# 商家端 33 页签 · 功能接线审计台账

生成脚本：`scripts/merchant-wiring-audit.mjs`（静态取证 · 含本地 handler 函数体解析）

| 判定 | 含义 |
|---|---|
| 宿主回调 | 最终调到 MerchantSystemView 传入的 `on*`，写真实数据 |
| 持久化 | 自己写 localStorage / 云 API |
| 仅state | 只改组件内 useState，刷新即丢、不影响其它页面 |
| **仅toast** | 只弹提示无任何写入 = **假成功** |
| 空操作 | 处理函数既无写入也无提示 |

| # | 页签 | 组件 | 行数 | 交互 | 宿主回调 | 持久化 | 仅state | **仅toast** | 空操作 | 红旗 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 运营总控 `operations_deck` | MerchantOperationsDeck | 2015 | 85 | 0 | 31 | 0 | 0 | 11 | 27 | 6 |
| 2 | 供售打样 `precision_console` | MerchantPrecisionConsoleV2 | 1245 | 16 | 0 | 8 | 0 | **1** | 0 | 2 | 1 |
| 3 | 订单中心 `orders` | MerchantOperationsConsoleReplica | 245 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 4 | 后厨看板 `kds` | MerchantKDSV2 | 1492 | 31 | 7 | 1 | **7** | **4** | 1 | 9 | 11 |
| 5 | 台位矩阵 `tables` | MerchantTablesV2 | 2610 | 73 | 8 | 8 | 0 | **3** | 3 | 38 | 5 |
| 6 | 叫号取餐 `calling` | MerchantCallingPlaceholder | 57 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 7 | 打印新版 `printing_v2` | PrintClusterV2 | 81 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 8 | 实时漏斗 `master_control` | MerchantMasterControlCenter | 1201 | 24 | 1 | 2 | **2** | **6** | 0 | 6 | 8 |
| 9 | 挂账风控 `held` | MerchantHeldOrders | 194 | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| 10 | 退款审核 `contingency` | MerchantContingencyHub | 1464 | 34 | 8 | 2 | **1** | **1** | 0 | 14 | 7 |
| 11 | 调度中枢 `radar-console` | RadarConsoleApp | 947 | 5 | 0 | 1 | 0 | 0 | 1 | 1 | 5 |
| 12 | 数据容灾 `data_fallback` | MerchantDataFallbackCenter | 596 | 14 | 0 | 2 | **3** | 0 | 0 | 4 | 3 |
| 13 | 菜品沽清 `menu` | MerchantMenuChannel | 3459 | 104 | 6 | 1 | 0 | **1** | 0 | 19 | 7 |
| 14 | 原料库存 `materials` | MaterialView | 3328 | 119 | 0 | 12 | **17** | 0 | 0 | 38 | 17 |
| 15 | 工艺配方 `craft_standards` | CraftStandardView | 401 | 7 | 0 | 0 | 0 | 0 | 0 | 4 | 0 |
| 16 | 出肉核算 `processing_loss` | ProcessingLossView | 677 | 15 | 0 | 0 | 0 | **1** | 0 | 4 | 5 |
| 17 | 参数规范 `sku_params` | SkuManagementView | 1462 | 43 | 0 | 1 | **4** | **7** | 5 | 23 | 17 |
| 18 | 打烊盘点 `inventory_close` | InventoryView | 464 | 9 | 0 | 0 | 0 | **4** | 1 | 3 | 6 |
| 19 | 损耗监控 `loss` | MerchantLossHub | 888 | 25 | 0 | 0 | 0 | **2** | 0 | 2 | 2 |
| 20 | 营收分析 `analytics` | MerchantAnalytics | 1617 | 34 | 0 | 9 | 0 | **2** | 0 | 5 | 2 |
| 21 | 收款渠道 `payment_channels` | MerchantPaymentChannels | 2030 | 64 | 0 | 24 | 0 | **1** | 1 | 2 | 4 |
| 22 | 交班对账 `shifts` | MerchantShiftRefund | 1885 | 48 | 0 | 2 | **16** | **7** | 0 | 4 | 26 |
| 23 | 操作审计 `audit` | MerchantAuditLog | 472 | 6 | 0 | 1 | 0 | **1** | 0 | 2 | 1 |
| 24 | 营销活动 `marketing` | MerchantMarketingHub | 1301 | 44 | 0 | 26 | **2** | 0 | 0 | 3 | 11 |
| 25 | 会员储值 `members` | MerchantMemberCRM | 885 | 23 | 0 | 2 | 0 | **1** | 0 | 11 | 4 |
| 26 | 用户档案 `user_data_mgmt` | MerchantUserDataCenter | 1107 | 32 | 0 | 5 | **3** | 0 | 2 | 6 | 3 |
| 27 | 类目品牌 `category_brands` | MerchantCategoryBrandSettings | 711 | 31 | 0 | 20 | 0 | **2** | 0 | 0 | 3 |
| 28 | 停靠定位 `gps` | MerchantStallGPS | 984 | 26 | 1 | 6 | 0 | **6** | 1 | 5 | 7 |
| 29 | 员工权限 `staff` | MerchantStaffHub | 709 | 15 | 0 | 5 | 0 | **1** | 0 | 6 | 1 |
| 30 | 扫码枪 `scanner` | MerchantScannerConsole | 766 | 28 | 9 | 6 | 0 | **2** | 4 | 6 | 6 |
| 31 | 云同步 `cloud_sync` | MerchantCloudSyncView | 900 | 19 | 0 | 7 | **1** | **4** | 0 | 5 | 5 |
| 32 | 版本追踪 `version_tracking` | MerchantVersionTrackingView | 1444 | 36 | 0 | 6 | 0 | **3** | 0 | 10 | 3 |
| 33 | 安全防护 `sentinel` | AutomatedSentinelDashboard | 696 | 9 | 0 | 2 | 0 | **4** | 0 | 3 | 4 |

## 各页实际接到的宿主回调

- **后厨看板**：`onBatchFinishDish`、`onDeleteTicket`、`onFinishTicket`、`onToggleItemComplete`
- **台位矩阵**：`onCheckoutTable`、`onOpenTable`、`onReleaseTable`、`onTableCleanedRelease`、`onTransferTable`、`onVoidTableOrder`
- **实时漏斗**：`onDataRestored`
- **挂账风控**：`onConvertToTakeaway`、`onResumeCheckout`、`onSendReminder`、`onVoidOrder`
- **退款审核**：`onAdvanceOrderStatus`、`onAuditRefund`
- **菜品沽清**：`onAddNewDish`、`onBulkUpdateDishes`、`onUpdateDish`
- **停靠定位**：`onUpdateLocation`
- **扫码枪**：`onDishScanned`

## 红旗明细

### 运营总控 `operations_deck` — `src/components/merchant/MerchantOperationsDeck.tsx`（6 项）
- **硬编码金额** L1164：`<span style={{ fontFamily: '"Space Grotesk", sans-serif' }} className="text-[#`
- **硬编码金额** L1183：`<span style={{ fontFamily: '"Space Grotesk", sans-serif' }} className="text-xs`
- **硬编码金额** L1291：`<span className="font-mono font-bold text-[#15803d]">¥486.00</span>`
- **硬编码金额** L1740：`¥ 198.00 (已付款)`
- **硬编码金额** L1756：`<span className="font-mono font-bold text-[#111110]">x1 · ¥98.00</span>`
- **硬编码金额** L1766：`<span className="font-mono font-bold text-[#111110]">x2 · ¥56.00</span>`

### 供售打样 `precision_console` — `src/components/merchant/MerchantPrecisionConsoleV2.tsx`（1 项）
- **假成功（只提示不写入）** L1173：`onClick={clearLogs}`

### 后厨看板 `kds` — `src/components/merchant/MerchantKDSV2.tsx`（11 项）
- **假成功（只提示不写入）** L725：`onClick={() => toggleAllTimelines()}`
- **假成功（只提示不写入）** L1145：`onClick={() => handleManualCall(card)}`
- **假成功（只提示不写入）** L1156：`onClick={() => handleReprintKitchen(card)}`
- **假成功（只提示不写入）** L1280：`onClick={() => { triggerHaptic(); setBottomTab('stations'); setIsHardwareDrawer}`
- **业务动作只改本地state** L797：`onClick={() => { const fullCard = cards.find(c => c.id === td.cardId); if (full}`
- **业务动作只改本地state** L922：`onClick={() => setDeleteTargetTicket(card)}`
- **业务动作只改本地state** L1396：`onClick={() => setDeleteTargetTicket(null)}`
- **业务动作只改本地state** L1434：`onChange={(e) => setDeleteReason(e.target.value)}`
- **业务动作只改本地state** L1449：`onChange={(e) => setCustomDeleteReason(e.target.value)}`
- **业务动作只改本地state** L1460：`onChange={(e) => setAlsoDeleteOrder(e.target.checked)}`
- **业务动作只改本地state** L1470：`onClick={() => setDeleteTargetTicket(null)}`

### 台位矩阵 `tables` — `src/components/merchant/MerchantTablesV2.tsx`（5 项）
- **假成功（只提示不写入）** L736：`onClick={handleQuickOpenTable}`
- **假成功（只提示不写入）** L1043：`onClick={() => { cancelWaitingTable(w.id); showToast(`等位号 ${w.code} 已取消！`); }}`
- **假成功（只提示不写入）** L2344：`onClick={() => { const newItem = addWaitingTable({ guests: waitGuests, guestNam}`
- **空操作** L788：`onClick={() => { const defaultTbl = tables.find((t) => t.code === 'A2') || tabl}`
- **空操作** L1500：`onClick={() => { openCctvMonitor(tbl); }}`

### 实时漏斗 `master_control` — `src/components/merchant/MerchantMasterControlCenter.tsx`（8 项）
- **假成功（只提示不写入）** L439：`onClick={() => handleSimulateScenario('checkout_drop')}`
- **假成功（只提示不写入）** L448：`onClick={() => handleSimulateScenario('spec_confusion')}`
- **假成功（只提示不写入）** L457：`onClick={() => handleSimulateScenario('delivery_threshold')}`
- **假成功（只提示不写入）** L466：`onClick={() => handleSimulateScenario('cart_empty')}`
- **假成功（只提示不写入）** L475：`onClick={() => handleSimulateScenario('quick_success')}`
- **假成功（只提示不写入）** L484：`onClick={handleResetSessionData}`
- **业务动作只改本地state** L1118：`onClick={() => setConfirmRollbackId(null)}`
- **业务动作只改本地state** L1127：`onClick={() => setConfirmRollbackId(snap.id)}`

### 退款审核 `contingency` — `src/components/merchant/MerchantContingencyHub.tsx`（7 项）
- **假成功（只提示不写入）** L580：`onClick={handleToggleAllMeals}`
- **业务动作只改本地state** L833：`onChange={(e) => setRefundRejectReasons((prev) => ({ ...prev, [order.id]: e.targ}`
- **硬编码金额** L254：`statusText: '已协商转为餐车自提，已原路退回运费 ¥6.00',`
- **硬编码金额** L796：`'超出配送极限半径 (>5km)，已自动追加 +¥2.00 调度加急赏金重新广播周边骑手'}`
- **硬编码金额** L1024：`<span>线上预结清 · 自提包装费 ¥0.00</span>`
- **硬编码金额** L1062：`⚡ 加码转派 (+¥3.0)`
- **硬编码金额** L1316：`系统将自动退还配送费与包装费（¥6.00），餐品移入餐车恒温取餐格，并向顾客发送取餐码。`

### 调度中枢 `radar-console` — `src/components/radar-console/RadarConsoleApp.tsx`（5 项）
- **空操作** L922：`onConfirm={handleConfirmDrawerAction}`
- **硬编码金额** L405：`logMessage = `ARBITRATION_EXEC: TARGET ${targetOrder.id} SMS_APOLOGY_SENT + ¥1`
- **硬编码金额** L650：`statusText: '已协商转为餐车自提，已原路退回运费 ¥6.00',`
- **硬编码金额** L652：`auditLogs: auditLog('转为到车自提', '已扣减并退还配送费 ¥6.00，餐品移至保温取餐格'),`
- **硬编码金额** L654：`notify(`工单 ${order.id} 已转为【到车自提】，已退还配送费 ¥6.00！`);`

### 数据容灾 `data_fallback` — `src/components/merchant/MerchantDataFallbackCenter.tsx`（3 项）
- **业务动作只改本地state** L175：`onClick={() => setIsCreateSnapshotModalOpen(true)}`
- **业务动作只改本地state** L549：`onClick={() => setIsCreateSnapshotModalOpen(false)}`
- **业务动作只改本地state** L576：`onClick={() => setIsCreateSnapshotModalOpen(false)}`

### 菜品沽清 `menu` — `src/components/merchant/MerchantMenuChannel.tsx`（7 项）
- **假成功（只提示不写入）** L3008：`onClick={() => { if (drawerDish) { handlePrintLabel(drawerDish); } }}`
- **硬编码金额** L239：`const [cloneDishDeliveryDiscountTag, setCloneDishDeliveryDiscountTag] = useSta`
- **硬编码金额** L241：`const [cloneDishDineInDiscountTag, setCloneDishDineInDiscountTag] = useState('`
- **硬编码金额** L269：`const [batchDeliveryDiscountTag, setBatchDeliveryDiscountTag] = useState('外卖立减`
- **硬编码金额** L271：`const [batchDineInDiscountTag, setBatchDineInDiscountTag] = useState('堂食立减¥3')`
- **硬编码金额** L343：`const [newDishDeliveryDiscountTag, setNewDishDeliveryDiscountTag] = useState('`
- **硬编码金额** L345：`const [newDishDineInDiscountTag, setNewDishDineInDiscountTag] = useState('堂食立减`

### 原料库存 `materials` — `src/components/merchant/MaterialView.tsx`（17 项）
- **业务动作只改本地state** L1027：`onClick={handleOpenCreateModal}`
- **业务动作只改本地state** L1645：`onClick={() => handleOpenRestock(mat)}`
- **业务动作只改本地state** L2610：`onClick={() => setIsCreateModalOpen(false)}`
- **业务动作只改本地state** L2625：`onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}`
- **业务动作只改本地state** L2634：`onChange={(e) => setCreateForm({ ...createForm, sku: e.target.value })}`
- **业务动作只改本地state** L2645：`onChange={(e) => setCreateForm({ ...createForm, category: e.target.value as any }`
- **业务动作只改本地state** L2659：`onChange={(e) => setCreateForm({ ...createForm, unit: e.target.value })}`
- **业务动作只改本地state** L2669：`onChange={(e) => setCreateForm({ ...createForm, spec: e.target.value })}`
- **业务动作只改本地state** L2683：`onChange={(e) => setCreateForm({ ...createForm, currentStock: Number(e.target.va}`
- **业务动作只改本地state** L2693：`onChange={(e) => setCreateForm({ ...createForm, safetyStock: Number(e.target.val}`
- **业务动作只改本地state** L2703：`onChange={(e) => setCreateForm({ ...createForm, reorderSuggestion: Number(e.targ}`
- **业务动作只改本地state** L2717：`onChange={(e) => setCreateForm({ ...createForm, purchasePrice: Number(e.target.v}`
- **业务动作只改本地state** L2727：`onChange={(e) => setCreateForm({ ...createForm, supplier: e.target.value })}`
- **业务动作只改本地state** L2739：`onChange={(e) => setCreateForm({ ...createForm, storageLocation: e.target.value }`
- **业务动作只改本地state** L2747：`onChange={(e) => setCreateForm({ ...createForm, storageTempZone: e.target.value }`
- …另有 2 项

### 出肉核算 `processing_loss` — `src/components/merchant/ProcessingLossView.tsx`（5 项）
- **假成功（只提示不写入）** L664：`onClick={handleSaveAddRecord}`
- **硬编码金额** L545：`<option value="原切鲜羊后腿肉 (Lamb Leg)">原切鲜羊后腿肉 (标杆 74%, ¥76/kg)</option>`
- **硬编码金额** L546：`<option value="原切牛眼肉块 (Ribeye)">原切牛眼肉块 (标杆 76%, ¥110/kg)</option>`
- **硬编码金额** L547：`<option value="精选牛腩肉 (Brisket)">精选牛腩肉 (标杆 68%, ¥80/kg)</option>`
- **硬编码金额** L548：`<option value="乳山鲜活大生蚝 (Oysters)">乳山鲜活大生蚝 (标杆 94%, ¥28/kg)</option>`

### 参数规范 `sku_params` — `src/components/merchant/SkuManagementView.tsx`（17 项）
- **假成功（只提示不写入）** L450：`onChange={handleImportJson}`
- **假成功（只提示不写入）** L660：`onClick={() => handleBatchStatus('in_stock')}`
- **假成功（只提示不写入）** L668：`onClick={() => handleBatchStatus('pending_in')}`
- **假成功（只提示不写入）** L676：`onClick={() => handleBatchStatus('out_of_stock')}`
- **假成功（只提示不写入）** L688：`onClick={() => handleBatchPriceAdjust(5)}`
- **假成功（只提示不写入）** L697：`onClick={() => handleBatchPriceAdjust(-5)}`
- **假成功（只提示不写入）** L1447：`onSave={handleSaveEditSku}`
- **空操作** L467：`onClick={() => fileInputRef.current?.click()}`
- **空操作** L707：`onClick={() => window.print()}`
- **空操作** L852：`onClick={() => window.print()}`
- **空操作** L1425：`onConfirm={handleConfirmStockIn}`
- **空操作** L1436：`onConfirm={handleConfirmStockOut}`
- **业务动作只改本地state** L767：`onChange={() => toggleSelectSku(sku.id)}`
- **业务动作只改本地state** L893：`onChange={() => toggleSelectSku(sku.id)}`
- **业务动作只改本地state** L1044：`onChange={() => toggleSelectSku(sku.id)}`
- …另有 2 项

### 打烊盘点 `inventory_close` — `src/components/merchant/InventoryView.tsx`（6 项）
- **假成功（只提示不写入）** L150：`onClick={handleUnlockStocktake}`
- **假成功（只提示不写入）** L160：`onClick={handleLockStocktake}`
- **假成功（只提示不写入）** L282：`onChange={(e) => handleQtyChange(item.id, Number(e.target.value))}`
- **假成功（只提示不写入）** L348：`onClick={() => { exportToCsv('盘点实测草稿', buildStocktakeColumns(), items); showToa}`
- **空操作** L443：`onClick={() => window.print()}`
- **硬编码金额** L302：`<span className="text-[#b4b4b0]">¥0.00</span>`

### 损耗监控 `loss` — `src/components/merchant/MerchantLossHub.tsx`（2 项）
- **假成功（只提示不写入）** L289：`onSubmit={handleCreateProcessing}`
- **假成功（只提示不写入）** L412：`onSubmit={handleCreateLoss}`

### 营收分析 `analytics` — `src/components/merchant/MerchantAnalytics.tsx`（2 项）
- **假成功（只提示不写入）** L816：`onClick={handleExportOrdersCsv}`
- **假成功（只提示不写入）** L826：`onClick={handleResetAllCustomizations}`

### 收款渠道 `payment_channels` — `src/components/merchant/MerchantPaymentChannels.tsx`（4 项）
- **假成功（只提示不写入）** L1808：`onClick={async () => { setIsReconciling(true); try { const result = await recon}`
- **空操作** L1738：`onClick={() => { window.print(); }}`
- **硬编码金额** L1057：`value={paymentRules.find((r) => r.id === 'wechat')?.tag || '随机立减最高¥8'}`
- **硬编码金额** L1307：`value={paymentRules.find((r) => r.id === 'alipay')?.tag || '立减¥2.5 · 花呗分期'}`

### 交班对账 `shifts` — `src/components/merchant/MerchantShiftRefund.tsx`（26 项）
- **假成功（只提示不写入）** L515：`onClick={handleExportCsv}`
- **假成功（只提示不写入）** L563：`onSubmit={handleCloseShiftSubmit}`
- **假成功（只提示不写入）** L692：`onSubmit={handleCreateRefundSubmit}`
- **假成功（只提示不写入）** L814：`onSubmit={handleAddReservationSubmit}`
- **假成功（只提示不写入）** L1250：`onClick={() => { setReservations((prev) => prev.map((item) => item.id === res.i}`
- **假成功（只提示不写入）** L1330：`onClick={() => { setReservations((prev) => prev.map((item) => item.id === res.i}`
- **假成功（只提示不写入）** L1836：`onClick={() => { onAuditRefund?.(rejectModalOrder.id, false, rejectReasonInput)}`
- **业务动作只改本地state** L449：`onClick={() => setSubTab('refund')}`
- **业务动作只改本地state** L468：`onClick={() => setSubTab('customer_refund')}`
- **业务动作只改本地state** L537：`onClick={() => setIsCreatingRefund(!isCreatingRefund)}`
- **业务动作只改本地state** L711：`onChange={(e) => setRefundOrderNo(e.target.value)}`
- **业务动作只改本地state** L725：`onChange={(e) => setRefundAmount(e.target.value)}`
- **业务动作只改本地state** L735：`onChange={(e) => setRefundReasonCategory(e.target.value)}`
- **业务动作只改本地state** L751：`onChange={(e) => setRefundReasonNote(e.target.value)}`
- **业务动作只改本地state** L796：`onClick={() => setIsCreatingRefund(false)}`
- …另有 11 项

### 操作审计 `audit` — `src/components/merchant/MerchantAuditLog.tsx`（1 项）
- **假成功（只提示不写入）** L218：`onClick={() => { setIsOnline(!isOnline); showToast( !isOnline ? '已切换为在线模式！已联通腾讯}`

### 营销活动 `marketing` — `src/components/merchant/MerchantMarketingHub.tsx`（11 项）
- **业务动作只改本地state** L1208：`onChange={(e) => { const updated = [...newActTiers]; updated[idx].threshold = Nu}`
- **业务动作只改本地state** L1222：`onChange={(e) => { const updated = [...newActTiers]; updated[idx].cutAmount = Nu}`
- **硬编码金额** L669：`已开启：在完成所有营销减免后，顾客在支付阶段仍可享受银行或支付机构渠道立减（如-¥3.00）。`
- **硬编码金额** L770：`<option value="wechat">微信支付 (立减¥3)</option>`
- **硬编码金额** L771：`<option value="alipay">支付宝 (立减¥2.5)</option>`
- **硬编码金额** L981：`{ label: '¥20 基础起送', val: 20 },`
- **硬编码金额** L982：`{ label: '¥30 市区标准', val: 30 },`
- **硬编码金额** L983：`{ label: '¥35 推荐标准', val: 35 },`
- **硬编码金额** L984：`{ label: '¥48 双人起送', val: 48 },`
- **硬编码金额** L985：`{ label: '¥58 豪华专送', val: 58 },`
- **硬编码金额** L986：`{ label: '¥88 远距起送', val: 88 }`

### 会员储值 `members` — `src/components/merchant/MerchantMemberCRM.tsx`（4 项）
- **假成功（只提示不写入）** L255：`onClick={handleExportMembers}`
- **硬编码金额** L620：`<span className="text-[11px] text-[#787774]">门槛：累计消费满 ¥3,000</span>`
- **硬编码金额** L631：`<span className="text-[11px] text-[#787774]">门槛：累计消费满 ¥1,500</span>`
- **硬编码金额** L642：`<span className="text-[11px] text-[#787774]">门槛：累计消费满 ¥500</span>`

### 用户档案 `user_data_mgmt` — `src/components/merchant/MerchantUserDataCenter.tsx`（3 项）
- **业务动作只改本地state** L541：`onClick={() => setIsCreateOpen(true)}`
- **业务动作只改本地state** L926：`onClick={() => setIsCreateOpen(false)}`
- **业务动作只改本地state** L997：`onClick={() => setIsCreateOpen(false)}`

### 类目品牌 `category_brands` — `src/components/merchant/MerchantCategoryBrandSettings.tsx`（3 项）
- **假成功（只提示不写入）** L211：`onClick={() => { resetAllCategorySeenRecords(); showToast('已重置所有分类的顾客查看记录，刷新客户端}`
- **假成功（只提示不写入）** L392：`onClick={() => { resetSingleCategorySeenRecord(currentConfig.categoryId); showT}`
- **硬编码金额** L112：`couponText: `${newCatName.trim()}专区满¥30立减¥5`,`

### 停靠定位 `gps` — `src/components/merchant/MerchantStallGPS.tsx`（7 项）
- **假成功（只提示不写入）** L624：`onClick={handleUnlock}`
- **假成功（只提示不写入）** L721：`onKeyDown={(e) => e.key === 'Enter' && handleSearchSubmit()}`
- **假成功（只提示不写入）** L729：`onClick={handleSearchSubmit}`
- **假成功（只提示不写入）** L744：`onClick={() => handleSelectSuggestion(s)}`
- **假成功（只提示不写入）** L773：`onClick={handleResetOfficialPreset}`
- **假成功（只提示不写入）** L784：`onClick={handleFetchActualGps}`
- **空操作** L797：`onClick={() => handlePresetLoad(loc)}`

### 员工权限 `staff` — `src/components/merchant/MerchantStaffHub.tsx`（1 项）
- **假成功（只提示不写入）** L534：`onClick={() => { setAuditLogs(getSecurityAuditLogs()); showToast('安全审计日志已刷新'); }`

### 扫码枪 `scanner` — `src/components/merchant/MerchantScannerConsole.tsx`（6 项）
- **假成功（只提示不写入）** L167：`onClick={() => { setHistory(getScanHistory()); if (showToast) showToast('已刷新扫码流}`
- **假成功（只提示不写入）** L596：`onClick={() => { clearScanHistory(); setHistory([]); if (showToast) showToast('}`
- **空操作** L688：`onClick={() => playScannerBeep('beep_success')}`
- **空操作** L695：`onClick={() => playScannerBeep('beep_cart')}`
- **空操作** L702：`onClick={() => playScannerBeep('beep_member')}`
- **空操作** L709：`onClick={() => playScannerBeep('beep_error')}`

### 云同步 `cloud_sync` — `src/components/merchant/MerchantCloudSyncView.tsx`（5 项）
- **假成功（只提示不写入）** L311：`onClick={handlePingTest}`
- **假成功（只提示不写入）** L651：`onClick={() => { try { const parsed = JSON.parse(customPayload); setCustomPaylo}`
- **假成功（只提示不写入）** L674：`onClick={handleInvokeCloudFunction}`
- **假成功（只提示不写入）** L715：`onClick={() => { clearCloudFunctionLogs(); setCfLogs([]); showToast('已清空调用日志');}`
- **业务动作只改本地state** L614：`onChange={(e) => { const fn = e.target.value; setSelectedFunction(fn); if (fn ==}`

### 版本追踪 `version_tracking` — `src/components/merchant/MerchantVersionTrackingView.tsx`（3 项）
- **假成功（只提示不写入）** L465：`onClick={handleExportReport}`
- **假成功（只提示不写入）** L504：`onClick={() => handleSwitchOperator(op)}`
- **假成功（只提示不写入）** L1209：`onClick={() => handleRollbackField(inspectingPointer.pointerId, diff.field)}`

### 安全防护 `sentinel` — `src/components/common/AutomatedSentinelDashboard.tsx`（4 项）
- **假成功（只提示不写入）** L593：`onClick={() => { automatedSentinel.reportKitchenStatus(15, 35); showToast('已模拟注}`
- **假成功（只提示不写入）** L616：`onClick={() => { automatedSentinel.reportTruckGPS([121.485, 31.238]); showToast}`
- **假成功（只提示不写入）** L639：`onClick={() => { automatedSentinel.reportNetworkPulse('offline', 9999, 12); sho}`
- **假成功（只提示不写入）** L662：`onClick={() => { automatedSentinel.reportRefundEvent(260, '批量取消重试'); automatedS}`
