const cloud = require('@cloudbase/node-sdk');
const app = cloud.init({ env: cloud.SYMBOL_CURRENT_ENV });
const db = app.database();

/** 全量业务集合（2026-10-06 数据迁移备份）。obsidian_reactive_events 为传输信封死数据，刻意排除。 */
const COLLECTIONS = [
  'obsidian_truck_users',
  'obsidian_truck_orders',
  'obsidian_order_chats',
  'shaokao-sku',
  'obsidian_truck_info',
  'obsidian_truck_locations',
  'obsidian_truck_coupons',
  'obsidian_members',
  'obsidian_recharges',
  'obsidian_staff',
  'obsidian_print_stations',
  'obsidian_print_templates',
  'obsidian_linked_printers',
  'obsidian_queue_tickets',
  'obsidian_craft_standards',
  'obsidian_loss_records',
  'obsidian_stocktake',
  'obsidian_shift_records',
  'obsidian_tables',
  'obsidian_settled_deliveries',
  'obsidian_merchant_materials',
  'obsidian_merchant_purchases',
  'obsidian_version_pointers',
  'obsidian_version_milestones',
  'obsidian_payment_channels',
  'obsidian_contingency_audits',
  'obsidian_table_sessions',
  'obsidian_table_link_requests',
  'obsidian_truck_expand_config',
  'obsidian_truck_business_statuses',
  'obsidian_franchise_tenants',
  'obsidian_merchant_commission_configs',
  'obsidian_dish_channel_overrides',
  'obsidian_workspace_preferences'
];

/**
 * 一次性数据导出函数（2026-10-06 账号欠费迁移备份用）。
 * action=counts  → 各集合文档数
 * action=dump    → { collection, skip, limit } 分页拉取文档（含 _id）
 */
exports.main = async (event) => {
  const action = event && event.action;

  if (action === 'counts') {
    const out = {};
    for (const name of COLLECTIONS) {
      try {
        const r = await db.collection(name).count();
        out[name] = (r && r.total) || 0;
      } catch (e) {
        out[name] = 'ERR: ' + String((e && e.message) || e).slice(0, 60);
      }
    }
    return { code: 0, counts: out };
  }

  if (action === 'dump') {
    const collection = event.collection;
    if (!collection || COLLECTIONS.indexOf(collection) === -1) {
      return { code: 400, message: 'unknown collection' };
    }
    const skip = Math.max(0, Number(event.skip) || 0);
    const limit = Math.min(500, Math.max(1, Number(event.limit) || 300));
    const res = await db.collection(collection).skip(skip).limit(limit).get();
    return { code: 0, collection, skip, count: (res.data || []).length, docs: res.data || [] };
  }

  return { code: 400, message: 'unknown action' };
};
