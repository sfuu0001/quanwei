const cloud = require('@cloudbase/node-sdk');
const app = cloud.init({ env: cloud.SYMBOL_CURRENT_ENV });
const db = app.database();

exports.main = async (event, context) => {
  const { action = 'list', status, userUid, limit = 50 } = event;
  const collection = db.collection('obsidian_truck_orders');

  try {
    let query = collection;
    const filter = {};
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (userUid) {
      filter.userUid = userUid;
    }

    const res = await query.where(filter).orderBy('createdTime', 'desc').limit(limit).get();

    return {
      code: 0,
      message: '查询成功',
      count: res.data ? res.data.length : 0,
      orders: res.data || []
    };
  } catch (err) {
    return { code: 500, message: err.message };
  }
};