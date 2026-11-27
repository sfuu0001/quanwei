import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Order, OrderType } from '../../types';
import { sound } from '../../utils/audio';

interface NewOrderModalProps {
  onClose: () => void;
  onAddOrder: (newOrder: Order) => void;
}

export const NewOrderModal: React.FC<NewOrderModalProps> = ({ onClose, onAddOrder }) => {
  const [type, setType] = useState<OrderType>('dine-in');
  const [tableName, setTableName] = useState('A3号桌 (2人)');
  const [riderName, setRiderName] = useState('王志强');
  const [address, setAddress] = useState('静安大悦城南座 902室');

  const handleCreate = () => {
    sound.playNewOrderBell();
    const now = new Date();
    const timeStr = now.toTimeString().split(' ')[0];
    const randNum = Math.floor(1000 + Math.random() * 9000);

    let newOrder: Order;
    if (type === 'dine-in') {
      newOrder = {
        id: `UR-DIN-${randNum}`,
        type: 'dine-in',
        channelLabel: '堂食外摆',
        status: 'kitchen',
        statusText: '后厨现制中',
        createdAt: timeStr,
        totalAmount: 218.0,
        netAmount: 218.0,
        paymentMethod: '在线微信支付 · 已结算',
        tableInfo: {
          table: tableName,
          people: 2,
          server: '阿豪 (No.02)',
          canRefund: true,
        },
        items: [
          {
            id: `item-${Date.now()}-1`,
            name: '果木烟熏黑豚炙烤五花',
            spec: '[孜然椒盐味, 现烤]',
            quantity: 1,
            struck: false,
            station: 'grill',
          },
          {
            id: `item-${Date.now()}-2`,
            name: '黑曜极夜冷萃冰咖',
            spec: '[少冰, 无糖]',
            quantity: 2,
            struck: false,
            station: 'bar',
          },
        ],
      };
    } else if (type === 'pickup') {
      const code = Math.floor(1000 + Math.random() * 9000);
      newOrder = {
        id: `UR-PK-${randNum}`,
        type: 'pickup',
        channelLabel: '到车自提',
        status: 'kitchen',
        statusText: '后厨现制中',
        createdAt: timeStr,
        totalAmount: 128.0,
        netAmount: 128.0,
        paymentMethod: '智能车位感知已连通',
        pickupInfo: {
          lockerName: '05号智能恒温柜',
          pickupCode: `#PK-${code}`,
          tempHumid: '温区: 55°C保温恒湿',
          baySensor: '01号流动餐车站格',
        },
        items: [
          {
            id: `item-${Date.now()}-1`,
            name: '黑松露炭烤和牛汉堡',
            spec: '[七分熟, 招牌黑椒汁]',
            quantity: 1,
            struck: false,
            station: 'grill',
          },
          {
            id: `item-${Date.now()}-2`,
            name: '冷萃黑金茉莉提拉米苏',
            spec: '[微甜]',
            quantity: 1,
            struck: false,
            station: 'dessert',
          },
        ],
      };
    } else {
      newOrder = {
        id: `UR-${randNum}`,
        type: 'delivery',
        channelLabel: '专送·GPS',
        status: 'kitchen',
        statusText: '后厨现制中',
        createdAt: timeStr,
        totalAmount: 176.0,
        netAmount: 176.0,
        paymentMethod: '顺丰专送 · 骑手正接单',
        deliveryInfo: {
          riderName: riderName,
          riderPhone: '139****7766',
          lockerBay: '格位: 07号保温格',
          address: address,
          eta: '约14m',
          riderFee: 12.0,
          commission: 14.0,
        },
        items: [
          {
            id: `item-${Date.now()}-1`,
            name: '碳烤和牛小汉堡双重奏',
            spec: '[五分熟, 标配蛋黄酱]',
            quantity: 2,
            struck: false,
            station: 'grill',
          },
          {
            id: `item-${Date.now()}-2`,
            name: '暗夜虚空冷萃浓缩咖啡',
            spec: '[标准冰·无糖]',
            quantity: 1,
            struck: false,
            station: 'bar',
          },
        ],
      };
    }

    onAddOrder(newOrder);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 16 }}
        transition={{ type: 'spring', damping: 26, stiffness: 380 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-white max-w-sm w-full rounded-[4px] shadow-2xl border border-[#d3d1cb] overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#FAF9F7] border-b border-[#d3d1cb]">
          <div className="flex items-center gap-1.5 font-bold text-[#111827] text-[13px]">
            <span className="material-symbols-outlined text-[18px] text-[#35404e]">add_task</span>
            <span>模拟实时进单 / 手动插单</span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-[3px] text-[#8a9096] hover:text-[#5A5854] hover:bg-[#F6F6F4] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-4 space-y-3 text-[12px] text-[#5A5854]">
          <div>
            <label className="block text-[12px] font-semibold text-[#71767B] mb-1">选择就餐/配送渠道</label>
            <div className="grid grid-cols-3 gap-1.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setType('dine-in')}
                className={`py-1.5 rounded-[4px] text-center text-[12px] font-medium border transition-colors cursor-pointer ${
                  type === 'dine-in'
                    ? 'border-[#35404e] bg-[#35404e] text-white font-bold shadow-2xs'
                    : 'border-[#d3d1cb] bg-[#FAF9F7] text-[#5A5854] hover:bg-white'
                }`}
              >
                堂食外摆
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setType('pickup')}
                className={`py-1.5 rounded-[4px] text-center text-[12px] font-medium border transition-colors cursor-pointer ${
                  type === 'pickup'
                    ? 'border-[#35404e] bg-[#35404e] text-white font-bold shadow-2xs'
                    : 'border-[#d3d1cb] bg-[#FAF9F7] text-[#5A5854] hover:bg-white'
                }`}
              >
                到车自提
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setType('delivery')}
                className={`py-1.5 rounded-[4px] text-center text-[12px] font-medium border transition-colors cursor-pointer ${
                  type === 'delivery'
                    ? 'border-[#35404e] bg-[#35404e] text-white font-bold shadow-2xs'
                    : 'border-[#d3d1cb] bg-[#FAF9F7] text-[#5A5854] hover:bg-white'
                }`}
              >
                外卖专送
              </motion.button>
            </div>
          </div>

          {type === 'dine-in' && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <label className="block text-[12px] font-semibold text-[#71767B] mb-1">桌号与人数</label>
              <input
                type="text"
                value={tableName}
                onChange={(e) => setTableName(e.target.value)}
                className="w-full px-3 py-1.5 bg-[#FAF9F7] border border-[#d3d1cb] rounded-[4px] tabular-nums text-[13px] text-[#111827] focus:outline-hidden focus:border-[#35404e]"
              />
            </motion.div>
          )}

          {type === 'delivery' && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-2"
            >
              <div>
                <label className="block text-[12px] font-semibold text-[#71767B] mb-1">履约骑手</label>
                <input
                  type="text"
                  value={riderName}
                  onChange={(e) => setRiderName(e.target.value)}
                  className="w-full px-3 py-1.5 bg-[#FAF9F7] border border-[#d3d1cb] rounded-[4px] tabular-nums text-[13px] text-[#111827] focus:outline-hidden focus:border-[#35404e]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#71767B] mb-1">送达地址</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-1.5 bg-[#FAF9F7] border border-[#d3d1cb] rounded-[4px] text-[12px] text-[#111827] focus:outline-hidden focus:border-[#35404e]"
                />
              </div>
            </motion.div>
          )}

          <div className="p-2.5 bg-[#FAF9F7] rounded-[4px] border border-[#d3d1cb] text-[11px] text-[#8A9096]">
            提示: 提交后将自动触发厨房接单、热敏打印协议及流水声效，并实时计入今日营收。
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 p-3 bg-[#FAF9F7] border-t border-[#d3d1cb]">
          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-[4px] bg-white border border-[#d3d1cb] text-[#5A5854] text-[12px] font-medium hover:bg-[#FCFCFB] transition-colors cursor-pointer"
          >
            取消
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={handleCreate}
            className="flex items-center gap-1 px-4 py-1.5 rounded-[4px] bg-[#35404e] text-white text-[12px] font-bold hover:bg-[#005580] shadow-2xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">notifications</span>
            <span>触发进单</span>
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};
