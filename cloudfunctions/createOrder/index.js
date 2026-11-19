const cloud = require('@cloudbase/node-sdk');
const app = cloud.init({ env: cloud.SYMBOL_CURRENT_ENV });
const db = app.database();

exports.main = async (event, context) => {
  const { order, userUid } = event;
  if (!order || !order.orderNo) {
    return { code: 400, message: '订单数据缺失' };
  }

  try {
    const ordersCol = db.collection('obsidian_truck_orders');
    const result = await ordersCol.add({
      ...order,
      userUid: userUid || 'guest_user',
      serverReceivedAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    });

    return {
      code: 0,
      message: '订单已成功同步至流动餐车后厨工作台',
      orderId: result.id,
      orderNo: order.orderNo
    };
  } catch (err) {
    return { code: 500, message: err.message };
  }
};