const cloud = require('@cloudbase/node-sdk');
const app = cloud.init({ env: cloud.SYMBOL_CURRENT_ENV });
const db = app.database();
const _ = db.command;

exports.main = async (event, context) => {
  const { action = 'auto_login', hardwareHash, deviceFingerprint, deviceDetails = {}, profile } = event;
  const collection = db.collection('obsidian_truck_users');

  try {
    // 1. 硬件特征码精确比对 (跨浏览器与抗缓存清除)
    if (hardwareHash) {
      const hwRes = await collection.where({ hardwareHash }).get();
      if (hwRes.data && hwRes.data.length > 0) {
        const user = hwRes.data[0];
        await collection.doc(user._id).update({
          lastLoginAt: new Date().toISOString(),
          lastLoginIp: context.CLIENTIP || '',
          deviceDetails
        });
        return {
          code: 0,
          message: '硬件特征码精确匹配成功，已自动免密登录',
          matched: true,
          matchScore: 99.8,
          isNewUser: false,
          user
        };
      }
    }

    // 2. 设备复合指纹比对
    if (deviceFingerprint) {
      const devRes = await collection.where({ deviceFingerprint }).get();
      if (devRes.data && devRes.data.length > 0) {
        const user = devRes.data[0];
        return {
          code: 0,
          message: '设备复合指纹匹配成功',
          matched: true,
          matchScore: 99.0,
          isNewUser: false,
          user
        };
      }
    }

    // 3. 多维硬件参数 (GPU渲染器+物理分辨率+CPU核心数+时区) 高置信度模糊匹配
    if (deviceDetails.gpuRenderer && deviceDetails.physicalResolution) {
      const fuzzyRes = await collection.where({
        'deviceDetails.gpuRenderer': deviceDetails.gpuRenderer,
        'deviceDetails.physicalResolution': deviceDetails.physicalResolution,
        'deviceDetails.timezone': deviceDetails.timezone || 'Asia/Shanghai'
      }).limit(1).get();

      if (fuzzyRes.data && fuzzyRes.data.length > 0) {
        const user = fuzzyRes.data[0];
        return {
          code: 0,
          message: '硬件多维参数匹配成功',
          matched: true,
          matchScore: 92.5,
          isNewUser: false,
          user
        };
      }
    }

    // 4. 未匹配到任何用户 -> 自动创建全新专属账户 (无需密码)
    const shortCode = (hardwareHash || '').replace('HW-', '').slice(0, 6) || Math.random().toString(36).slice(2, 8).toUpperCase();
    const newUid = 'tcb_u_' + shortCode.toLowerCase();
    const randomPhone = '138-' + Math.floor(1000 + Math.random() * 9000) + '-' + Math.floor(1000 + Math.random() * 9000);

    const newUser = {
      uid: newUid,
      nickname: '黑曜石先锋食客 #' + shortCode,
      phone: randomPhone,
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&auto=format&fit=crop&q=80',
      bio: '通过硬件指纹智能免密自动创建的全新常驻食客',
      gender: 'secret',
      birthday: '2000-01-01',
      membershipTier: 'vip_black_elite',
      isVIPActive: true,
      points: 1000,
      balance: 88.0,
      addresses: [{
        id: 'addr-' + Date.now(),
        name: '食客 #' + shortCode,
        phone: randomPhone,
        tag: '公司',
        address: '静安大悦城北座 1F 中庭',
        detail: '黑曜石餐车站前自提',
        isDefault: true
      }],
      preferences: {
        spiciness: 'mild',
        cutlery: 'eco',
        autoApplyCoupons: true,
        radarTracking: true,
        smsNotification: true
      },
      hardwareHash: hardwareHash || 'HW-UNKNOWN',
      deviceFingerprint: deviceFingerprint || 'DEV-UNKNOWN',
      deviceDetails,
      authProvider: 'cloudbase_auth',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const addRes = await collection.add(newUser);
    return {
      code: 0,
      message: '新设备首次访问，已自动分配专属 UID 并建档入库',
      matched: true,
      matchScore: 100.0,
      isNewUser: true,
      user: { ...newUser, _id: addRes.id }
    };
  } catch (err) {
    return { code: 500, message: err.message, stack: err.stack };
  }
};