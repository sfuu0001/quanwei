# 同步广播缺口扫描

扫描时间：2026/11/9 18:46:35
写入点总数：**330** ｜ 已广播：**20** ｜ **缺失：262**

## 一、缺失广播的写入点（按业务域分组）

### dishes（19 处 / 7 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_truck_dishes` | src/App.tsx | 724 | handleRiderChange |
| `obsidian_truck_dishes` | src/App.tsx | 1437 | menuSignatureOf |
| `obsidian_truck_dishes` | src/components/merchant/material/SkewerProcessingModal.tsx | 366 | handleCreateAndLinkDish |
| `obsidian_truck_dishes` | src/components/merchant/MaterialView.tsx | 692 | handleConfirmProcessing |
| `obsidian_truck_dishes` | src/components/merchant/MaterialView.tsx | 738 | handleToggleOnSale |
| `obsidian_truck_dishes` | src/components/merchant/MerchantVersionTrackingView.tsx | 365 | handleSimulateDishPriceChange |
| `obsidian_dish_categories` | src/data/dishCategories.ts | 64 | saveCustom |
| `obsidian_truck_dishes` | src/utils/cloudbase.ts | 1321 | mergeInitial |
| `obsidian_truck_dishes` | src/utils/cloudbase.ts | 1344 | mergeInitial |
| `obsidian_truck_dishes` | src/utils/cloudbase.ts | 1352 | mergeInitial |
| `obsidian_truck_dishes` | src/utils/cloudbase.ts | 1362 | mergeInitial |
| `obsidian_dish_availability_overrides` | src/utils/dishAvailability.ts | 173 | mergeRemoteOverrides |
| `obsidian_dish_channel_overrides` | src/utils/dishAvailability.ts | 187 | mergeRemoteOverrides |
| `obsidian_dish_field_overrides` | src/utils/dishFieldOverrides.ts | 33 | setDishFieldOverride |
| `obsidian_dish_field_overrides` | src/utils/dishFieldOverrides.ts | 40 | clearDishFieldOverride |
| `obsidian_dish_ingredients_map_v1` | src/utils/ingredientTraceEngine.ts | 166 | saveDishIngredients |
| `obsidian_dish_trace_meta_map_v1` | src/utils/ingredientTraceEngine.ts | 206 | saveDishTraceabilityMeta |
| `obsidian_truck_dishes` | src/utils/realtimeMerge.ts | 70 | mergeRemoteDishes |
| `obsidian_truck_dishes` | src/utils/syncEngine.ts | 527 | beat |

### inventory（5 处 / 4 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_inventory_stock` | src/components/merchant/InventoryView.tsx | 45 | InventoryView |
| `obsidian_inventory_stock` | src/components/merchant/MerchantInventory.tsx | 45 | MerchantInventory |
| `obsidian_inventory_loss` | src/components/merchant/MerchantInventory.tsx | 50 | MerchantInventory |
| `obsidian_loss_records` | src/components/merchant/MerchantLossHub.tsx | 54 | MerchantLossHub |
| `obsidian_processing_loss_records` | src/components/merchant/ProcessingLossView.tsx | 35 | ProcessingLossView |

### kds（9 处 / 2 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_merchant_tickets` | src/components/merchant/MerchantSystemView.tsx | 741 | handleDataRestored |
| `obsidian_merchant_tickets` | src/components/merchant/MerchantSystemView.tsx | 1130 | handleDeleteOrder |
| `obsidian_merchant_tickets` | src/components/merchant/MerchantSystemView.tsx | 1143 | handleDeleteTicket |
| `obsidian_kds_version` | src/components/merchant/MerchantSystemView.tsx | 2586 | handleTogglePinTab |
| `obsidian_kds_version` | src/components/merchant/MerchantSystemView.tsx | 2597 | handleTogglePinTab |
| `obsidian_merchant_tickets` | src/utils/businessTransactionEngine.ts | 152 | (模块顶层) |
| `obsidian_merchant_tickets` | src/utils/businessTransactionEngine.ts | 441 | (模块顶层) |
| `obsidian_merchant_tickets` | src/utils/businessTransactionEngine.ts | 648 | (模块顶层) |
| `obsidian_merchant_tickets` | src/utils/realtimeMerge.ts | 46 | mergeRemoteTickets |

### marketing（6 处 / 4 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_merchant_coupons` | src/components/merchant/MerchantCouponsView.tsx | 223 | handleDataRestored |
| `obsidian_marketing_auto_new_user_coupon` | src/components/merchant/MerchantCouponsView.tsx | 798 | handleInsertHtmlTemplate |
| `obsidian_marketing_fission_share_coupon` | src/components/merchant/MerchantCouponsView.tsx | 824 | handleInsertHtmlTemplate |
| `obsidian_user_coupons` | src/utils/couponEngine.ts | 149 | saveUserCouponRecords |
| `obsidian_merchant_coupons` | src/utils/couponEngine.ts | 485 | claimCouponByCode |
| `obsidian_merchant_coupons` | src/utils/couponEngine.ts | 542 | markCouponUsed |

### materials（2 处 / 1 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_truck_materials` | src/components/merchant/MaterialView.tsx | 96 | saveMaterials |
| `obsidian_truck_materials` | src/components/merchant/MerchantVersionTrackingView.tsx | 389 | handleSimulateMaterialStockChange |

### members（1 处 / 1 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_member_notification_on` | src/components/ProfilePageView.tsx | 89 | toggleMemberNotification |

### orders（31 处 / 13 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_truck_orders` | src/App.tsx | 1413 | handleEmbedStorage |
| `obsidian_truck_orders` | src/App.tsx | 2015 | handleAdvanceOrderStatus |
| `obsidian_truck_orders` | src/App.tsx | 2279 | handleDeleteOrder |
| `obsidian_truck_orders` | src/App.tsx | 4806 | togglePreviewPanel |
| `obsidian_pipeline_order_notes` | src/components/chat/tc1xiaoxi/hostOrderAdapter.ts | 328 | saveOrderNote |
| `obsidian_analytics_seeded_orders_v1` | src/components/merchant/MerchantAnalytics.tsx | 212 | handleSeedOrdersForDate |
| `obsidian_merchant_held_orders` | src/components/merchant/MerchantSystemView.tsx | 747 | handleDataRestored |
| `obsidian_rider_active_orders` | src/components/rider/RiderSystemView.tsx | 360 | setActiveTab |
| `obsidian_rider_pool_orders` | src/components/rider/RiderSystemView.tsx | 364 | setActiveTab |
| `obsidian_printed_order_nos` | src/utils/autoPrintDispatcherEngine.ts | 52 | persistPrintedNos |
| `obsidian_customer_orders` | src/utils/businessTransactionEngine.ts | 135 | (模块顶层) |
| `obsidian_customer_orders` | src/utils/businessTransactionEngine.ts | 351 | (模块顶层) |
| `obsidian_customer_orders` | src/utils/businessTransactionEngine.ts | 433 | (模块顶层) |
| `ur_cascade_mesh_work_order_v4_9` | src/utils/cascadeMeshEngine.ts | 1350 | getAssociatedWorkOrder |
| `ur_cascade_mesh_work_order_v4_9` | src/utils/cascadeMeshEngine.ts | 1362 | updateWorkOrderStatus |
| `obsidian_truck_orders` | src/utils/cloudbase.ts | 697 | fetchOrdersFromCloudFunction |
| `obsidian_truck_orders` | src/utils/cloudbase.ts | 821 | fetchOrdersFromCloud |
| `obsidian_truck_orders` | src/utils/cloudbase.ts | 917 | createCloudOrder |
| `obsidian_truck_orders` | src/utils/cloudbase.ts | 995 | updateCloudOrderStatus |
| `obsidian_truck_orders` | src/utils/cloudbase.ts | 1542 | handleStorageChange |
| `obsidian_franchise_supply_orders` | src/utils/franchiseBomLeakageEngine.ts | 273 | (模块顶层) |
| `obsidian_franchise_supply_orders` | src/utils/franchiseBomLeakageEngine.ts | 284 | (模块顶层) |
| `obsidian_franchise_supply_orders` | src/utils/franchiseBomLeakageEngine.ts | 315 | (模块顶层) |
| `obsidian_analytics_order_overrides_v1` | src/utils/merchantBackupEngine.ts | 229 | (模块顶层) |
| `obsidian_analytics_deleted_order_ids_v1` | src/utils/merchantBackupEngine.ts | 232 | (模块顶层) |
| `obsidian_analytics_order_overrides_v1` | src/utils/merchantBackupEngine.ts | 312 | (模块顶层) |
| `obsidian_analytics_deleted_order_ids_v1` | src/utils/merchantBackupEngine.ts | 328 | (模块顶层) |
| `obsidian_real_pay_orders` | src/utils/realPaymentCloudEngine.ts | 194 | createRealPayOrder |
| `obsidian_real_pay_orders` | src/utils/realPaymentCloudEngine.ts | 265 | triggerPaymentCallback |
| `obsidian_truck_orders` | src/utils/realtimeMerge.ts | 28 | mergeRemoteOrders |
| `obsidian_truck_orders` | src/utils/syncEngine.ts | 521 | beat |

### other（152 处 / 109 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_deck_theme` | src/components/merchant/console/DeckThemeSwitcher.tsx | 35 | applyDeckTheme |
| `obsidian_truck_purchase_records` | src/components/merchant/MaterialView.tsx | 101 | savePurchaseRecords |
| `obsidian_audit_outbox` | src/components/merchant/MerchantAuditLog.tsx | 54 | handleSyncOutbox |
| `obsidian_payment_fallback_ledger` | src/components/merchant/MerchantPaymentChannels.tsx | 151 | persistLedger |
| `obsidian_merchant_payment_channels` | src/components/merchant/MerchantPaymentChannels.tsx | 323 | handleTestConnection |
| `obsidian_merchant_payment_channels` | src/components/merchant/MerchantPaymentChannels.tsx | 366 | handlePlaySoundboxTest |
| `obsidian_merchant_tables` | src/components/merchant/MerchantSystemView.tsx | 597 | handleStatusChanged |
| `obsidian_precision_console_version` | src/components/merchant/MerchantSystemView.tsx | 2813 | handleTogglePinTab |
| `obsidian_precision_console_version` | src/components/merchant/MerchantSystemView.tsx | 2824 | handleTogglePinTab |
| `(常量:STORAGES_KEY_SAFE)` | src/components/merchant/printClusterV2/bridge/useRealPrinters.ts | 45 | writeStations |
| `urban_radar_telemetry_docked` | src/components/merchant/printClusterV2/source/components/TelemetryDeck.tsx | 31 | toggleCollapse |
| `obsidian_sku_params` | src/components/merchant/SkuManagementView.tsx | 63 | SkuManagementView |
| `urban_radar_timeline_mode` | src/components/orders/gongdan/GongdanOrderPage.tsx | 176 | handleToggleTimelineMode |
| `urban_radar_drawer_mode` | src/components/orders/gongdan/GongdanOrderPage.tsx | 215 | handleSelectDrawerMode |
| `urban_radar_auto_open_drawer` | src/components/orders/gongdan/GongdanOrderPage.tsx | 216 | handleSelectDrawerMode |
| `URBAN_RADAR_AMAP_KEY` | src/components/platform/cockpit/AMapEngineView.tsx | 928 | handleSaveKeys |
| `URBAN_RADAR_AMAP_SEC` | src/components/platform/cockpit/AMapEngineView.tsx | 930 | handleSaveKeys |
| `obsidian_platform_fullscreen` | src/components/platform/PlatformSystemView.tsx | 134 | handleToggleFullscreen |
| `obsidian_platform_fullscreen` | src/components/platform/PlatformSystemView.tsx | 152 | handleFsChange |
| `obsidian_platform_fullscreen` | src/components/platform/PlatformSystemView.tsx | 158 | handleKeyDown |
| `rider_withdrawable_balance` | src/components/rider/RiderEarnings.tsx | 69 | handleWithdraw |
| `rider_withdraw_log` | src/components/rider/RiderEarnings.tsx | 72 | handleWithdraw |
| `obsidian_rider_active_tab` | src/components/rider/RiderSystemView.tsx | 306 | setActiveTab |
| `obsidian_rider_auto_accept` | src/components/rider/RiderSystemView.tsx | 352 | setActiveTab |
| `obsidian_rider_sidebar_collapsed` | src/components/rider/RiderSystemView.tsx | 356 | setActiveTab |
| `obsidian_rider_history` | src/components/rider/RiderSystemView.tsx | 368 | setActiveTab |
| `obsidian_rider_iot_state` | src/components/rider/RiderSystemView.tsx | 372 | setActiveTab |
| `obsidian_rider_quests` | src/components/rider/RiderSystemView.tsx | 376 | setActiveTab |
| `obsidian_rider_level_info` | src/components/rider/RiderSystemView.tsx | 380 | setActiveTab |
| `thermal_starred_components` | src/components/thermal-studio/components/LeftStudioNav.tsx | 70 | toggleStar |
| `thermal_studio_custom_suites` | src/components/thermal-studio/ThermalStudioApp.tsx | 66 | persistCustomSuites |
| `obsidian_cloud_device_registry` | src/utils/autoAuthEngine.ts | 102 | saveDeviceBinding |
| `urban_radar_sentinel_state_v1` | src/utils/automatedSentinelEngine.ts | 170 | (模块顶层) |
| `obsidian_scanner_config` | src/utils/barcodeScannerEngine.ts | 55 | saveScannerConfig |
| `obsidian_scanner_history` | src/utils/barcodeScannerEngine.ts | 74 | pushScanHistory |
| `obsidian_merchant_bluetooth_devices_v2` | src/utils/bluetoothAudioEngine.ts | 182 | checkMediaDevicesSupport |
| `obsidian_merchant_bluetooth_config_v2` | src/utils/bluetoothAudioEngine.ts | 192 | checkMediaDevicesSupport |
| `obsidian_merchant_tables` | src/utils/businessTransactionEngine.ts | 101 | (模块顶层) |
| `obsidian_merchant_tables` | src/utils/businessTransactionEngine.ts | 240 | (模块顶层) |
| `obsidian_waiting_queue` | src/utils/businessTransactionEngine.ts | 255 | (模块顶层) |
| … | 另有 112 处 | | |

### printer（13 处 / 11 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_autoprint_watcher_baseline_v1` | src/components/merchant/PrintChainControlModal.tsx | 259 | readBaselineNos |
| `obsidian_auto_print_policy` | src/utils/autoPrintDispatcherEngine.ts | 165 | saveAutoPrintPolicy |
| `obsidian_auto_print_logs` | src/utils/autoPrintDispatcherEngine.ts | 580 | recordPrintTaskLog |
| `obsidian_bt_printers_backup_v1` | src/utils/linkedPrinterStore.ts | 102 | getLinkedPrinters |
| `obsidian_linked_printers` | src/utils/linkedPrinterStore.ts | 107 | getLinkedPrinters |
| `obsidian_linked_printers` | src/utils/linkedPrinterStore.ts | 119 | saveLinkedPrinters |
| `obsidian_printer_stations` | src/utils/linkedPrinterStore.ts | 205 | dedupeLinkedPrinters |
| `obsidian_autoprint_leader_v1` | src/utils/merchantAutoPrintWatcher.ts | 86 | claimLeadership |
| `obsidian_autoprint_watcher_baseline_v1` | src/utils/merchantAutoPrintWatcher.ts | 129 | saveBaseline |
| `obsidian_autoprint_halt` | src/utils/merchantAutoPrintWatcher.ts | 429 | setAutoPrintHalt |
| `obsidian_print_channel` | src/utils/printChannelPreference.ts | 64 | setPrintChannelPref |
| `obsidian_detected_printers` | src/utils/printerAutoDetectEngine.ts | 551 | saveDetectedPrinters |
| `obsidian_print_scheme` | src/utils/printScheme.ts | 45 | savePrintScheme |

### shifts（2 处 / 2 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_shift_records` | src/components/merchant/MerchantShiftRefund.tsx | 58 | MerchantShiftRefund |
| `obsidian_shift_reservations` | src/components/merchant/MerchantShiftRefund.tsx | 148 | MerchantShiftRefund |

### staff（16 处 / 7 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_dev_auth_session` | src/context/DevSimulationContext.tsx | 116 | loginAdmin |
| `obsidian_dev_auth_session` | src/context/DevSimulationContext.tsx | 132 | logoutAdmin |
| `ur_cascade_mesh_permissions_v4_9` | src/utils/cascadeMeshEngine.ts | 1103 | getCascadePermissions |
| `ur_cascade_mesh_permissions_v4_9` | src/utils/cascadeMeshEngine.ts | 1106 | getCascadePermissions |
| `ur_cascade_mesh_permissions_v4_9` | src/utils/cascadeMeshEngine.ts | 1112 | saveCascadePermissions |
| `ur_cascade_mesh_permissions_v4_9` | src/utils/cascadeMeshEngine.ts | 1266 | resetBaselinePreset |
| `ur_hq_component_permissions_v1` | src/utils/headquartersFlowEngine.ts | 665 | getComponentPermissions |
| `ur_hq_component_permissions_v1` | src/utils/headquartersFlowEngine.ts | 670 | saveComponentPermissions |
| `ur_hq_staff_users_v1` | src/utils/headquartersFlowEngine.ts | 844 | getStaffUsers |
| `ur_hq_staff_users_v1` | src/utils/headquartersFlowEngine.ts | 849 | saveStaffUsers |
| `obsidian_platform_auth_session` | src/utils/platformAuthEngine.ts | 116 | loginPlatformOperator |
| `obsidian_platform_auth_session` | src/utils/platformAuthEngine.ts | 155 | logoutPlatform |
| `obsidian_merchant_auth` | src/utils/staffAndRiderAuthEngine.ts | 241 | loginMerchantWithPhone |
| `obsidian_merchant_auth` | src/utils/staffAndRiderAuthEngine.ts | 295 | logoutMerchant |
| `obsidian_rider_auth` | src/utils/staffAndRiderAuthEngine.ts | 345 | loginRiderWithPhone |
| `obsidian_rider_auth` | src/utils/staffAndRiderAuthEngine.ts | 399 | logoutRider |

### truck（6 处 / 3 个 key）
| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_truck_business_statuses` | src/utils/businessStatusEngine.ts | 342 | mergeRemoteBusinessStatus |
| `obsidian_business_status` | src/utils/businessStatusEngine.ts | 345 | mergeRemoteBusinessStatus |
| `obsidian_truck_business_statuses` | src/utils/businessStatusEngine.ts | 351 | mergeRemoteBusinessStatus |
| `obsidian_business_status` | src/utils/businessStatusEngine.ts | 353 | mergeRemoteBusinessStatus |
| `obsidian_truck_business_statuses` | src/utils/cloudbase.ts | 1854 | fetchBusinessStatusesFromCloud |
| `obsidian_truck_location_configs` | src/utils/realtimeMerge.ts | 130 | mergeRemoteTruckConfigs |

## 二、已接广播的写入点（对照）

| key | 文件 | 行 | 所在函数 |
|---|---|---|---|
| `obsidian_merchant_coupons` | src/components/merchant/MerchantCouponsView.tsx | 251 | saveCoupons |
| `obsidian_sold_out_map` | src/components/merchant/MerchantInventory.tsx | 82 | handleToggleSoldOut |
| `obsidian_payment_rules` | src/components/merchant/MerchantMarketingHub.tsx | 161 | savePaymentRules |
| `obsidian_members_crm` | src/components/merchant/MerchantMemberCRM.tsx | 89 | saveMembers |
| `obsidian_member_recharges` | src/components/merchant/MerchantMemberCRM.tsx | 96 | saveRecharges |
| `obsidian_merchant_payment_channels` | src/components/merchant/MerchantPaymentChannels.tsx | 270 | handleSaveSettings |
| `obsidian_payment_rules` | src/components/merchant/MerchantPaymentChannels.tsx | 278 | handleSavePaymentRules |
| `obsidian_staff_members` | src/components/merchant/MerchantStaffHub.tsx | 50 | saveStaffList |
| `obsidian_merchant_coupons` | src/components/merchant/TruckQuickConfigModal.tsx | 296 | handleAddCustomCoupon |
| `obsidian_truck_business_statuses` | src/utils/businessStatusEngine.ts | 214 | setTruckBusinessStatus |
| `obsidian_business_status` | src/utils/businessStatusEngine.ts | 218 | setTruckBusinessStatus |
| `obsidian_dish_availability_overrides` | src/utils/dishAvailability.ts | 49 | setAvailabilityOverride |
| `obsidian_dish_channel_overrides` | src/utils/dishAvailability.ts | 62 | setChannelOverride |
| `obsidian_dish_availability_overrides` | src/utils/dishAvailability.ts | 68 | setChannelOverride |
| `obsidian_dish_channel_overrides` | src/utils/dishAvailability.ts | 86 | setChannelOverridesBulk |
| `obsidian_dish_availability_overrides` | src/utils/dishAvailability.ts | 87 | setChannelOverridesBulk |
| `obsidian_payment_fallback_ledger` | src/utils/paymentSecurityEngine.ts | 319 | recordPaymentToFallbackLedger |
| `obsidian_unsettled_payments` | src/utils/paymentSecurityEngine.ts | 331 | recordPaymentToFallbackLedger |
| `obsidian_merchant_payment_channels` | src/utils/paymentSecurityEngine.ts | 344 | recordPaymentToFallbackLedger |
| `obsidian_truck_location_configs` | src/utils/truckLocationEngine.ts | 577 | saveAllTruckConfigs |

## 三、全部 storage key 清单

| key | 业务域 | 写入点数 | 是否已广播 |
|---|---|---|---|
| `(常量:STORAGES_KEY_SAFE)` | other | 1 | ✗ |
| `URBAN_RADAR_ACTIVE_BUILD_VERSION` | other | 2 | ✗ |
| `URBAN_RADAR_AMAP_KEY` | other | 1 | ✗ |
| `URBAN_RADAR_AMAP_SEC` | other | 1 | ✗ |
| `URBAN_RADAR_VERSION_PURGE_AUDIT` | other | 1 | ✗ |
| `obsidian_active_truck_id` | other | 5 | ✗ |
| `obsidian_activity_rules` | other | 1 | ✗ |
| `obsidian_amap_web_key` | other | 1 | ✗ |
| `obsidian_analytics_custom_adjustments_v1` | other | 2 | ✗ |
| `obsidian_analytics_deleted_order_ids_v1` | orders | 2 | ✗ |
| `obsidian_analytics_order_overrides_v1` | orders | 2 | ✗ |
| `obsidian_analytics_seeded_orders_v1` | orders | 1 | ✗ |
| `obsidian_anti_abuse` | other | 1 | ✗ |
| `obsidian_audit_outbox` | other | 1 | ✗ |
| `obsidian_auto_print_logs` | printer | 1 | ✗ |
| `obsidian_auto_print_policy` | printer | 1 | ✗ |
| `obsidian_auto_transfer_on_clean` | other | 1 | ✗ |
| `obsidian_autoprint_halt` | printer | 1 | ✗ |
| `obsidian_autoprint_leader_v1` | printer | 1 | ✗ |
| `obsidian_autoprint_watcher_baseline_v1` | printer | 2 | ✗ |
| `obsidian_bottom_nav_locked` | other | 1 | ✗ |
| `obsidian_bridge_styles` | other | 1 | ✗ |
| `obsidian_bt_printers_backup_v1` | printer | 1 | ✗ |
| `obsidian_business_status` | truck | 3 | ✓ |
| `obsidian_category_brand_popups_config_v1` | other | 1 | ✗ |
| `obsidian_cctv_audit` | other | 1 | ✗ |
| `obsidian_cctv_theme` | other | 1 | ✗ |
| `obsidian_cf_logs` | other | 2 | ✗ |
| `obsidian_cloud_device_registry` | other | 1 | ✗ |
| `obsidian_contingency_audits` | other | 1 | ✗ |
| `obsidian_current_bound_table` | other | 1 | ✗ |
| `obsidian_current_merchant_operator` | other | 1 | ✗ |
| `obsidian_customer_orders` | orders | 3 | ✗ |
| `obsidian_deck_theme` | other | 1 | ✗ |
| `obsidian_delivery_settings` | other | 1 | ✗ |
| `obsidian_detected_printers` | printer | 1 | ✗ |
| `obsidian_dev_auth_session` | staff | 2 | ✗ |
| `obsidian_device_id` | other | 1 | ✗ |
| `obsidian_dish_availability_overrides` | dishes | 4 | ✓ |
| `obsidian_dish_categories` | dishes | 1 | ✗ |
| `obsidian_dish_channel_overrides` | dishes | 3 | ✓ |
| `obsidian_dish_field_overrides` | dishes | 2 | ✗ |
| `obsidian_dish_ingredients_map_v1` | dishes | 1 | ✗ |
| `obsidian_dish_trace_meta_map_v1` | dishes | 1 | ✗ |
| `obsidian_dispatch_audit` | other | 1 | ✗ |
| `obsidian_franchise_deposit_records` | other | 1 | ✗ |
| `obsidian_franchise_dish_policies` | other | 1 | ✗ |
| `obsidian_franchise_mode_enabled` | other | 1 | ✗ |
| `obsidian_franchise_permits` | other | 2 | ✗ |
| `obsidian_franchise_price_audit_logs` | other | 1 | ✗ |
| `obsidian_franchise_procurements` | other | 1 | ✗ |
| `obsidian_franchise_profiles` | other | 1 | ✗ |
| `obsidian_franchise_settlement_bills` | other | 1 | ✗ |
| `obsidian_franchise_split_configs` | other | 1 | ✗ |
| `obsidian_franchise_splits` | other | 1 | ✗ |
| `obsidian_franchise_store_audits` | other | 1 | ✗ |
| `obsidian_franchise_supply_orders` | orders | 3 | ✗ |
| `obsidian_franchise_tenant_config` | other | 1 | ✗ |
| `obsidian_franchise_tenant_ctx` | other | 2 | ✗ |
| `obsidian_gear_guide_dismissed` | other | 1 | ✗ |
| `obsidian_global_commission_settings` | other | 1 | ✗ |
| `obsidian_governance_quarantine` | other | 1 | ✗ |
| `obsidian_governance_store_meta` | other | 1 | ✗ |
| `obsidian_image_library` | other | 2 | ✗ |
| `obsidian_inventory_loss` | inventory | 1 | ✗ |
| `obsidian_inventory_stock` | inventory | 2 | ✗ |
| `obsidian_joined_truck_groups` | other | 1 | ✗ |
| `obsidian_kds_auto_voice` | kds | 2 | ✗ |
| `obsidian_kds_version` | kds | 2 | ✗ |
| `obsidian_linked_printers` | printer | 2 | ✗ |
| `obsidian_loss_records` | inventory | 1 | ✗ |
| `obsidian_marketing_auto_new_user_coupon` | marketing | 1 | ✗ |
| `obsidian_marketing_fission_share_coupon` | marketing | 1 | ✗ |
| `obsidian_member_notification_on` | members | 1 | ✗ |
| `obsidian_member_recharges` | members | 1 | ✓ |
| `obsidian_members_crm` | members | 1 | ✓ |
| `obsidian_merchant_active_tab` | other | 3 | ✗ |
| `obsidian_merchant_audit_logs_v1` | other | 1 | ✗ |
| `obsidian_merchant_auth` | staff | 2 | ✗ |
| `obsidian_merchant_auto_accept` | other | 3 | ✗ |
| `obsidian_merchant_backup_snapshots_v1` | other | 1 | ✗ |
| `obsidian_merchant_bluetooth_config_v2` | other | 1 | ✗ |
| `obsidian_merchant_bluetooth_devices_v2` | other | 1 | ✗ |
| `obsidian_merchant_commission_configs` | other | 2 | ✗ |
| `obsidian_merchant_coupons` | marketing | 5 | ✓ |
| `obsidian_merchant_held_orders` | orders | 1 | ✗ |
| `obsidian_merchant_marketing_subtab` | marketing | 2 | ✗ |
| `obsidian_merchant_payment_channels` | other | 5 | ✓ |
| `obsidian_merchant_selected_truck` | other | 4 | ✗ |
| `obsidian_merchant_sidebar_collapsed` | other | 3 | ✗ |
| `obsidian_merchant_tables` | other | 7 | ✗ |
| `obsidian_merchant_tickets` | kds | 7 | ✗ |
| `obsidian_merchant_user_data` | other | 2 | ✗ |
| `obsidian_merchant_voice_broadcast` | other | 3 | ✗ |
| `obsidian_merchant_voice_config` | other | 1 | ✗ |
| `obsidian_merchant_voice_config_v2` | other | 3 | ✗ |
| `obsidian_orders_grid_cols` | orders | 1 | ✗ |
| `obsidian_orders_version` | orders | 2 | ✗ |
| `obsidian_orders_view_mode` | orders | 1 | ✗ |
| `obsidian_payment_fallback_ledger` | other | 3 | ✓ |
| `obsidian_payment_rules` | other | 2 | ✓ |
| `obsidian_pickup_verified_event` | other | 1 | ✗ |
| `obsidian_pipeline_order_notes` | orders | 1 | ✗ |
| `obsidian_platform_auth_session` | staff | 2 | ✗ |
| `obsidian_platform_fullscreen` | other | 3 | ✗ |
| `obsidian_precision_console_version` | other | 2 | ✗ |
| `obsidian_print_channel` | printer | 1 | ✗ |
| `obsidian_print_scheme` | printer | 1 | ✗ |
| `obsidian_printed_order_nos` | orders | 1 | ✗ |
| `obsidian_printer_stations` | printer | 1 | ✗ |
| `obsidian_processing_loss_records` | inventory | 1 | ✗ |
| `obsidian_quick_call_history` | other | 1 | ✗ |
| `obsidian_real_pay_orders` | orders | 2 | ✗ |
| `obsidian_receipt_active_template` | other | 1 | ✗ |
| `obsidian_receipt_custom_templates` | other | 1 | ✗ |
| `obsidian_recycle_bin_v1` | other | 1 | ✗ |
| `obsidian_rider_active_orders` | orders | 1 | ✗ |
| `obsidian_rider_active_tab` | other | 1 | ✗ |
| `obsidian_rider_auth` | staff | 2 | ✗ |
| `obsidian_rider_auto_accept` | other | 1 | ✗ |
| `obsidian_rider_history` | other | 1 | ✗ |
| `obsidian_rider_iot_state` | other | 1 | ✗ |
| `obsidian_rider_level_info` | other | 1 | ✗ |
| `obsidian_rider_pool_orders` | orders | 1 | ✗ |
| `obsidian_rider_quests` | other | 1 | ✗ |
| `obsidian_rider_settled_traces` | other | 1 | ✗ |
| `obsidian_rider_sidebar_collapsed` | other | 1 | ✗ |
| `obsidian_sandbox_context_v1` | other | 1 | ✗ |
| `obsidian_saved_delivery_addresses` | other | 1 | ✗ |
| `obsidian_scanner_config` | other | 1 | ✗ |
| `obsidian_scanner_history` | other | 1 | ✗ |
| `obsidian_security_audit_events` | other | 1 | ✗ |
| `obsidian_shift_records` | shifts | 1 | ✗ |
| `obsidian_shift_reservations` | shifts | 1 | ✗ |
| `obsidian_sku_params` | other | 1 | ✗ |
| `obsidian_sold_out_map` | other | 2 | ✓ |
| `obsidian_stacking_settings` | other | 1 | ✗ |
| `obsidian_staff_members` | members | 1 | ✓ |
| `obsidian_sync_outbox_queue` | other | 1 | ✗ |
| `obsidian_tcb_force_enabled` | other | 1 | ✗ |
| `obsidian_temp_manager_override` | other | 3 | ✗ |
| `obsidian_truck_business_statuses` | truck | 4 | ✓ |
| `obsidian_truck_dishes` | dishes | 12 | ✗ |
| `obsidian_truck_info` | other | 3 | ✗ |
| `obsidian_truck_location_configs` | truck | 2 | ✓ |
| `obsidian_truck_materials` | materials | 2 | ✗ |
| `obsidian_truck_orders` | orders | 11 | ✗ |
| `obsidian_truck_purchase_records` | other | 1 | ✗ |
| `obsidian_unsettled_payments` | other | 2 | ✓ |
| `obsidian_user_coupons` | marketing | 1 | ✗ |
| `obsidian_user_journey_sessions_v1` | other | 1 | ✗ |
| `obsidian_user_location_state` | other | 1 | ✗ |
| `obsidian_user_profile` | other | 10 | ✗ |
| `obsidian_user_role` | other | 1 | ✗ |
| `obsidian_version_pointers` | other | 3 | ✗ |
| `obsidian_waiting_queue` | other | 2 | ✗ |
| `obsidian_workspace_preferences` | other | 2 | ✗ |
| `obsidian_workspace_preferences_backup` | other | 2 | ✗ |
| `rider_withdraw_log` | other | 1 | ✗ |
| `rider_withdrawable_balance` | other | 1 | ✗ |
| `theme` | other | 2 | ✗ |
| `thermal_starred_components` | other | 1 | ✗ |
| `thermal_studio_custom_suites` | other | 1 | ✗ |
| `ur_cascade_active_identity_v4_9` | other | 1 | ✗ |
| `ur_cascade_mesh_audit_logs_v4_9` | other | 2 | ✗ |
| `ur_cascade_mesh_custom_entities_v4_9` | other | 2 | ✗ |
| `ur_cascade_mesh_permissions_v4_9` | staff | 4 | ✗ |
| `ur_cascade_mesh_work_order_v4_9` | orders | 2 | ✗ |
| `ur_cloud_pipeline_lifecycle_v1_0` | other | 2 | ✗ |
| `ur_cloud_pipeline_probe_events_v1_0` | other | 2 | ✗ |
| `ur_cloud_pipeline_tiers_v1_0` | other | 2 | ✗ |
| `ur_hq_active_impersonation_tier_v1` | other | 1 | ✗ |
| `ur_hq_component_exec_logs_v1` | other | 2 | ✗ |
| `ur_hq_component_permissions_v1` | staff | 2 | ✗ |
| `ur_hq_dual_approvals_v1` | other | 3 | ✗ |
| `ur_hq_live_effects_state_v1` | other | 2 | ✗ |
| `ur_hq_split_rules_v1` | other | 2 | ✗ |
| `ur_hq_staff_users_v1` | staff | 2 | ✗ |
| `ur_ui_zoom` | other | 1 | ✗ |
| `ur_unified_user_dossiers_v1_0` | other | 3 | ✗ |
| `urban_radar_active_assist_session` | other | 1 | ✗ |
| `urban_radar_auto_open_drawer` | other | 1 | ✗ |
| `urban_radar_client_telemetry` | other | 1 | ✗ |
| `urban_radar_drawer_mode` | other | 1 | ✗ |
| `urban_radar_feeds_view_mode` | other | 1 | ✗ |
| `urban_radar_sentinel_state_v1` | other | 1 | ✗ |
| `urban_radar_telemetry_docked` | other | 1 | ✗ |
| `urban_radar_timeline_mode` | other | 1 | ✗ |