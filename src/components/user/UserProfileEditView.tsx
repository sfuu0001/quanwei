import React, { useState, useMemo } from 'react';
import { sendSmsCode, verifySmsCode } from '../../utils/smsService';
import {
  ArrowLeft,
  RefreshCw,
  Check,
  Sliders,
  MapPin,
  Fingerprint,
  Wallet,
  Edit2,
  Trash2,
  Plus,
  ShieldCheck,
  Sparkles,
  AlertCircle,
  Radio,
  KeyRound,
  Copy,
  CheckCircle2,
  Leaf,
  BellOff,
  CreditCard,
  User,
  Calendar,
  Flame,
  Tag,
  Lock,
  Search,
  Navigation,
  Compass,
  Crosshair,
  X
} from 'lucide-react';
import { UserProfile, UserAddress, UserPreferences } from '../../types';
import { syncUserProfileToCloud } from '../../utils/cloudbase';
import { wbDb } from '../../utils/wbCloud';
import { useToast } from '../ui/ToastContext';
import { saveAddresses, DeliveryAddressItem } from '../../utils/truckLocationEngine';

export interface UserProfileEditViewProps {
  userProfile: UserProfile;
  onProfileUpdated: (updated: UserProfile) => void;
  onBack?: () => void;
  initialTab?: 'profile' | 'addresses' | 'preferences' | 'wallet' | 'security' | 'finance';
  onOpenCloudMonitor?: () => void;
  onOpenCloudCode?: () => void;
}

type TabType = 'tab-profile' | 'tab-preference' | 'tab-address' | 'tab-security' | 'tab-finance';

// High-frequency landmark presets in Shanghai
const PRESET_DISTRICT_ADDRESSES: {
  tag: '公司' | '家' | '学校' | '其他';
  address: string;
  detail: string;
  houseNumber: string;
  remarks: string;
  lat: number;
  lng: number;
}[] = [
  {
    tag: '公司',
    address: '静安大悦城南座办公楼',
    detail: '西藏北路166号南座801室',
    houseNumber: '801室',
    remarks: '放置前台或门口智能蜂巢柜',
    lat: 31.2435,
    lng: 121.469
  },
  {
    tag: '家',
    address: '静安国际中心公寓区',
    detail: '汉中路光复路口1号楼',
    houseNumber: '1202室',
    remarks: '到达后电话联系，请轻声叩门',
    lat: 31.241,
    lng: 121.462
  },
  {
    tag: '学校',
    address: '同济大学四平路校区',
    detail: '四平路1239号学苑综合楼',
    houseNumber: '学苑餐厅西门外送专席',
    remarks: '下课高峰期请放外卖自提保温柜',
    lat: 31.2828,
    lng: 121.5011
  },
  {
    tag: '公司',
    address: '张江高科微电子港',
    detail: '碧波路888号畅星大厦6号楼',
    houseNumber: '6号楼1楼大厅',
    remarks: '放公司前台专属餐盒保洁区',
    lat: 31.201,
    lng: 121.587
  },
  {
    tag: '其他',
    address: '汉中路地铁站枢纽',
    detail: '12号线/13号线6号出入口地面广场',
    houseNumber: '地面公共绿地南侧长椅',
    remarks: '临时驻点就餐，当面交接',
    lat: 31.2405,
    lng: 121.459
  }
];

export const UserProfileEditView: React.FC<UserProfileEditViewProps> = ({
  userProfile,
  onProfileUpdated,
  onBack,
  initialTab = 'profile',
  onOpenCloudMonitor
}) => {
  const toast = useToast();

  // Map incoming initialTab to local TabType
  const resolvedInitialTab: TabType = useMemo(() => {
    switch (initialTab) {
      case 'addresses':
        return 'tab-address';
      case 'preferences':
        return 'tab-preference';
      case 'security':
        return 'tab-security';
      case 'wallet':
      case 'finance':
        return 'tab-finance';
      case 'profile':
      default:
        return 'tab-profile';
    }
  }, [initialTab]);

  const [activeTab, setActiveTab] = useState<TabType>(resolvedInitialTab);

  // Form State
  const [nickname, setNickname] = useState(userProfile.nickname || '张伟 (店长)');
  const [phone, setPhone] = useState(userProfile.phone || '');
  // 手机号绑定流程（真实短信验证，2026-11-18）
  const [isBindOpen, setIsBindOpen] = useState(false);
  const [bindPhone, setBindPhone] = useState('');
  const [bindCode, setBindCode] = useState('');
  const [bindCountdown, setBindCountdown] = useState(0);
  const [isSendingBind, setIsSendingBind] = useState(false);
  const [isBinding, setIsBinding] = useState(false);
  // 解绑：二次确认 + 执行中标志；旧号验证：更换前必须先通过旧号短信校验
  const [unbindConfirming, setUnbindConfirming] = useState(false);
  const [isUnbinding, setIsUnbinding] = useState(false);
  const [oldPhoneVerified, setOldPhoneVerified] = useState(false);
  const [oldPhoneCode, setOldPhoneCode] = useState('');
  const [oldPhoneCountdown, setOldPhoneCountdown] = useState(0);
  const [isSendingOldCode, setIsSendingOldCode] = useState(false);
  const [isVerifyingOld, setIsVerifyingOld] = useState(false);
  const [avatar, setAvatar] = useState(userProfile.avatar || '🧑‍💻');
  const [bio, setBio] = useState(userProfile.bio || '店长 / 运营总管 · 设备硬件指纹绑定中');
  const [gender, setGender] = useState<'secret' | 'male' | 'female'>(userProfile.gender || 'secret');
  const [birthday, setBirthday] = useState(userProfile.birthday || '1990/01/01');

  // Preferences State
  const [spiciness, setSpiciness] = useState<'none' | 'mild' | 'medium' | 'hot'>(
    userProfile.preferences?.spiciness || 'mild'
  );
  const [ecoMode, setEcoMode] = useState<boolean>(
    userProfile.preferences?.cutlery === 'eco' || userProfile.preferences?.cutlery === 'not_needed'
  );
  const [silentCall, setSilentCall] = useState<boolean>(
    !userProfile.preferences?.radarTracking || false
  );
  const [autoCoupons, setAutoCoupons] = useState<boolean>(
    userProfile.preferences?.autoApplyCoupons !== false
  );
  const [dietaryNotes, setDietaryNotes] = useState<string>(
    userProfile.preferences?.dietaryNote || '无特殊过敏原'
  );

  // Addresses State
  const [addresses, setAddresses] = useState<UserAddress[]>(() => {
    if (userProfile.addresses && userProfile.addresses.length > 0) {
      return userProfile.addresses;
    }
    return [
      {
        id: 'addr-default-1',
        name: userProfile.nickname || '张伟',
        phone: userProfile.phone || '13800138000',
        tag: '公司',
        address: '静安大悦城南座办公楼',
        detail: '西藏北路166号南座801室',
        houseNumber: '801室',
        remarks: '放置前台或门口蜂巢柜',
        isDefault: true,
        latitude: 31.2435,
        longitude: 121.469,
        createdAt: '2024-01-15 09:20:11'
      },
      {
        id: 'addr-sub-2',
        name: userProfile.nickname || '张伟',
        phone: userProfile.phone || '13800138000',
        tag: '家',
        address: '静安国际中心公寓区',
        detail: '汉中路光复路口1号楼',
        houseNumber: '1202室',
        remarks: '到达后电话联系，请轻声叩门',
        isDefault: false,
        latitude: 31.241,
        longitude: 121.462,
        createdAt: '2024-02-18 14:15:30'
      }
    ];
  });

  // Address Search & Tag Filter
  const [addressSearchQuery, setAddressSearchQuery] = useState('');
  const [addressTagFilter, setAddressTagFilter] = useState<'all' | '公司' | '家' | '学校' | '其他'>('all');

  // Inline Address Add/Edit State
  const [isAddingAddress, setIsAddingAddress] = useState(false);
  const [editingAddress, setEditingAddress] = useState<UserAddress | null>(null);
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrTag, setAddrTag] = useState<'公司' | '家' | '学校' | '其他'>('公司');
  const [addrLocation, setAddrLocation] = useState('');
  const [addrHouseNumber, setAddrHouseNumber] = useState('');
  const [addrDetail, setAddrDetail] = useState('');
  const [addrRemarks, setAddrRemarks] = useState('');
  const [addrLat, setAddrLat] = useState<number | undefined>(undefined);
  const [addrLng, setAddrLng] = useState<number | undefined>(undefined);

  // Security Token & Sync States
  const [hwToken, setHwToken] = useState('fp_sec_99a8x00138000#pos');
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState('刚刚已同步');
  const [balance] = useState(userProfile.balance ?? 158.5);
  const [points] = useState(userProfile.points ?? 1280);
  const [financeFilter, setFinanceFilter] = useState<'all' | 'recharge' | 'expense' | 'points'>('all');

  // Sync to truckLocationEngine whenever address changes
  const syncToTruckEngine = (list: UserAddress[]) => {
    try {
      const converted: DeliveryAddressItem[] = list.map((a, idx) => ({
        id: a.id || `addr-${idx}`,
        title: a.address,
        detail: a.houseNumber ? `${a.detail} ${a.houseNumber}`.trim() : a.detail,
        houseNumber: a.houseNumber || '',
        receiverName: a.name,
        receiverPhone: a.phone,
        tag: a.tag,
        remarks: a.remarks || '',
        isDefault: !!a.isDefault,
        latitude: a.latitude || 31.2435,
        longitude: a.longitude || 121.469,
        createdAt: a.createdAt || new Date().toLocaleString()
      }));
      saveAddresses(converted);
    } catch (err) {
      console.error('Failed to sync addresses to truckLocationEngine', err);
    }
  };

  // 绑定验证码倒计时
  React.useEffect(() => {
    if (bindCountdown <= 0) return;
    const t = setTimeout(() => setBindCountdown((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [bindCountdown]);

  // 旧号验证验证码倒计时
  React.useEffect(() => {
    if (oldPhoneCountdown <= 0) return;
    const t = setTimeout(() => setOldPhoneCountdown((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [oldPhoneCountdown]);

  // 手机号绑定：发码 + 校验（服务端 /api/sms，验证通过后写入 profiles.phone）
  const handleSendBindCode = async () => {
    const clean = bindPhone.replace(/\D/g, '');
    if (clean.length !== 11) {
      toast.error('手机号格式不正确', '请输入 11 位手机号码');
      return;
    }
    // 更换场景：旧号未验证前，连新号验证码都不发
    if (phone && !oldPhoneVerified) {
      toast.warning('请先验证旧手机号', '通过旧号短信校验后才能获取新号验证码');
      return;
    }
    setIsSendingBind(true);
    const res = await sendSmsCode(clean, 'bind');
    setIsSendingBind(false);
    if (!res.ok) {
      toast.error('验证码发送失败', res.message || '请稍后重试');
      return;
    }
    setBindCountdown(res.retryAfter && res.retryAfter > 60 ? res.retryAfter : 60);
    if (res.mock && res.devCode) {
      setBindCode(res.devCode);
      toast.info(`【演示通道】验证码 ${res.devCode}`, '服务器未配置阿里云短信；配置后即发真实短信');
    } else {
      toast.success('验证码已发送', `请查收 ${clean.slice(0, 3)}****${clean.slice(-4)} 的短信`);
    }
  };

  const handleConfirmBind = async () => {
    const clean = bindPhone.replace(/\D/g, '');
    if (clean.length !== 11) {
      toast.error('手机号格式不正确', '请输入 11 位手机号码');
      return;
    }
    if (!/^\d{6}$/.test(bindCode.trim())) {
      toast.error('验证码格式不正确', '请输入 6 位数字验证码');
      return;
    }
    // 更换场景：必须先通过旧号验证，防止绕过界面直接绑新号
    if (phone && !oldPhoneVerified) {
      toast.warning('请先验证旧手机号', '通过旧号短信校验后才能更换新号');
      return;
    }
    setIsBinding(true);
    const res = await verifySmsCode(clean, bindCode.trim(), 'bind', userProfile.uid);
    setIsBinding(false);
    if (!res.ok) {
      toast.error('绑定失败', res.message || '验证码校验未通过');
      return;
    }
    // 冲突：服务端 ok:true 但 bound:false（唯一索引 409）——绝不能当成功
    if (res.bound === false) {
      toast.error('该手机号已被其他账号绑定', '请更换号码或先解绑原账号');
      return;
    }
    // 只有服务端明确确认写入（bound===true，mock 通道同样返回 true）才算成功；
    // 字段缺失一律按失败处理，杜绝「绑定失败但提示成功」
    if (res.bound !== true) {
      toast.error('绑定失败', '服务端未确认手机号写入档案，请重试');
      return;
    }
    setPhone(clean);
    setIsBindOpen(false);
    setBindCode('');
    onProfileUpdated({ ...userProfile, phone: clean, cloudSyncedAt: new Date().toISOString() });
    toast.success('手机号已绑定', `账号已与 ${clean.slice(0, 3)}****${clean.slice(-4)} 绑定（已写入云端档案）`);
  };

  // 打开绑定面板：重置全部流程状态（更换须先验证旧号，首次绑定免验证）
  const openBindPanel = () => {
    setBindPhone('');
    setBindCode('');
    setBindCountdown(0);
    setOldPhoneCode('');
    setOldPhoneCountdown(0);
    setOldPhoneVerified(!phone); // 未绑定时无需旧号验证
    setUnbindConfirming(false);
    setIsBindOpen(true);
  };

  // 关闭绑定面板：清空流程状态
  const closeBindPanel = () => {
    setIsBindOpen(false);
    setBindPhone('');
    setBindCode('');
    setBindCountdown(0);
    setOldPhoneCode('');
    setOldPhoneCountdown(0);
    setOldPhoneVerified(false);
    setUnbindConfirming(false);
  };

  // 旧号验证：向当前绑定手机号发码（purpose=login，不写 profiles）
  const handleSendOldCode = async () => {
    const clean = (phone || '').replace(/\D/g, '');
    if (clean.length !== 11) {
      toast.error('当前档案手机号无效', '无法发送旧号验证码');
      return;
    }
    setIsSendingOldCode(true);
    const res = await sendSmsCode(clean, 'login');
    setIsSendingOldCode(false);
    if (!res.ok) {
      toast.error('验证码发送失败', res.message || '请稍后重试');
      return;
    }
    setOldPhoneCountdown(res.retryAfter && res.retryAfter > 60 ? res.retryAfter : 60);
    if (res.mock && res.devCode) {
      setOldPhoneCode(res.devCode);
      toast.info(`【演示通道】验证码 ${res.devCode}`, '服务器未配置阿里云短信；配置后即发真实短信');
    } else {
      toast.success('验证码已发送', `请查收旧号 ${clean.slice(0, 3)}****${clean.slice(-4)} 的短信`);
    }
  };

  // 旧号验证：校验旧号验证码（purpose=login，避免把动作写进 profiles）
  const handleVerifyOldPhone = async () => {
    const clean = (phone || '').replace(/\D/g, '');
    if (clean.length !== 11) {
      toast.error('当前档案手机号无效', '无法验证旧号');
      return;
    }
    if (!/^\d{6}$/.test(oldPhoneCode.trim())) {
      toast.error('验证码格式不正确', '请输入 6 位数字验证码');
      return;
    }
    setIsVerifyingOld(true);
    const res = await verifySmsCode(clean, oldPhoneCode.trim(), 'login');
    setIsVerifyingOld(false);
    if (!res.ok) {
      toast.error('旧号验证失败', res.message || '验证码校验未通过');
      return;
    }
    setOldPhoneVerified(true);
    toast.success('旧号验证通过', '现在可以设置新手机号');
  };

  // 解绑手机号：二次确认后直接清空服务端 profiles.phone（解绑不需要验证码）
  const handleUnbindPhone = async () => {
    if (!userProfile.uid) {
      toast.warning('当前为本地档案，暂不支持解绑');
      return;
    }
    if (!unbindConfirming) {
      setUnbindConfirming(true);
      return;
    }
    setIsUnbinding(true);
    try {
      const { error } = await wbDb
        .from('profiles')
        .update({ phone: null, updated_at: new Date().toISOString() })
        .eq('uid', userProfile.uid);
      if (error) throw error;
      setPhone('');
      closeBindPanel();
      onProfileUpdated({ ...userProfile, phone: '' });
      toast.success('已解绑手机号');
    } catch (err) {
      toast.error('解绑失败', (err as Error)?.message || '请稍后重试');
    } finally {
      setIsUnbinding(false);
    }
  };

  // Cloud Sync Function
  const handleSaveAndSync = async () => {
    setIsSyncing(true);

    const updatedPref: UserPreferences = {
      spiciness,
      cutlery: ecoMode ? 'eco' : 'needed',
      autoApplyCoupons: autoCoupons,
      radarTracking: !silentCall,
      smsNotification: silentCall,
      dietaryNote: dietaryNotes
    };

    const updatedProfile: UserProfile = {
      ...userProfile,
      nickname: nickname.trim() || '张伟 (店长)',
      phone: phone || userProfile.phone,
      avatar,
      bio: bio.trim(),
      gender,
      birthday,
      balance,
      points,
      addresses,
      preferences: updatedPref,
      cloudSyncedAt: new Date().toISOString()
    };

    try {
      const res = await syncUserProfileToCloud(updatedProfile);
      onProfileUpdated(res.profile);
      syncToTruckEngine(addresses);
      setLastSyncTime(new Date().toLocaleTimeString());
      toast.success('配置同步完成', '会员资料与参数设置已成功下发并同步至 POS 终端与云端');
    } catch {
      setLastSyncTime(new Date().toLocaleTimeString());
      toast.info('本地更新成功', '参数已成功持久化更新并在离线缓存中生效');
      onProfileUpdated(updatedProfile);
      syncToTruckEngine(addresses);
    } finally {
      setIsSyncing(false);
    }
  };

  // Reissue Key Handler
  const handleReissueKey = () => {
    const newToken = 'fp_sec_' + Math.random().toString(36).substring(2, 8) + '#pos';
    setHwToken(newToken);
    toast.success('安全凭据重签成功', `硬件指纹密钥已更新为：${newToken}`);
  };

  // Save Address from Inline Form
  const handleSaveAddress = () => {
    if (!addrLocation.trim()) {
      toast.warning('请输入地址', '小区/写字楼或地址位置不能为空');
      return;
    }

    if (editingAddress) {
      const updated = addresses.map((a) =>
        a.id === editingAddress.id
          ? {
              ...a,
              name: addrName.trim() || nickname,
              phone: addrPhone.trim() || phone,
              tag: addrTag,
              address: addrLocation.trim(),
              houseNumber: addrHouseNumber.trim(),
              detail: addrDetail.trim() || addrLocation.trim(),
              remarks: addrRemarks.trim(),
              latitude: addrLat || a.latitude || 31.2435,
              longitude: addrLng || a.longitude || 121.469
            }
          : a
      );
      setAddresses(updated);
      syncToTruckEngine(updated);
      toast.success('地址更新成功', '常用收货地址已完成保存');
    } else {
      const newAddr: UserAddress = {
        id: `addr-${Date.now()}`,
        name: addrName.trim() || nickname,
        phone: addrPhone.trim() || phone,
        tag: addrTag,
        address: addrLocation.trim(),
        houseNumber: addrHouseNumber.trim(),
        detail: addrDetail.trim() || addrLocation.trim(),
        remarks: addrRemarks.trim(),
        isDefault: addresses.length === 0,
        latitude: addrLat || 31.2435,
        longitude: addrLng || 121.469,
        createdAt: new Date().toLocaleString()
      };
      const updated = [newAddr, ...addresses];
      setAddresses(updated);
      syncToTruckEngine(updated);
      toast.success('新增地址成功', '已成功添加至常用收货地址簿');
    }

    // Reset inline form
    setIsAddingAddress(false);
    setEditingAddress(null);
    setAddrName('');
    setAddrPhone('');
    setAddrLocation('');
    setAddrHouseNumber('');
    setAddrDetail('');
    setAddrRemarks('');
    setAddrLat(undefined);
    setAddrLng(undefined);
  };

  // Delete Address
  const handleDeleteAddress = (id: string) => {
    const nextList = addresses.filter((a) => a.id !== id);
    if (nextList.length > 0 && !nextList.some((a) => a.isDefault)) {
      nextList[0].isDefault = true;
    }
    setAddresses(nextList);
    syncToTruckEngine(nextList);
    toast.info('地址已移除', '该收货地址已从常用列表中删除');
  };

  // Set Default Address
  const handleSetDefaultAddress = (id: string) => {
    const nextList = addresses.map((a) => ({
      ...a,
      isDefault: a.id === id
    }));
    setAddresses(nextList);
    syncToTruckEngine(nextList);
    toast.success('默认地址已切换', '下次点单将优先选中此送达地址');
  };

  // Simulate GPS Geolocation Auto-Detection（演示数据：随机生成示例坐标，非本机真实 GPS 定位）
  const handleSimulateGpsAutofill = () => {
    const mockLat = 31.2435 + (Math.random() - 0.5) * 0.008;
    const mockLng = 121.469 + (Math.random() - 0.5) * 0.008;
    setAddrLat(Number(mockLat.toFixed(5)));
    setAddrLng(Number(mockLng.toFixed(5)));
    setAddrLocation('示例地址 · 演示数据');
    setAddrDetail('静安区西藏北路166号北座');
    setAddrHouseNumber('3楼天台极速交接站');
    toast.info('演示模式', `演示模式：已填入示例坐标，非本机真实定位（示例：${mockLat.toFixed(4)}°N, ${mockLng.toFixed(4)}°E）`);
  };

  // Radar Distance Check Simulation
  const handleSimulateRadarCheck = (addr: UserAddress) => {
    const distMeters = Math.floor(450 + Math.random() * 600);
    const etaMinutes = Math.max(3, Math.ceil(distMeters / 180));
    toast.info(
      '雷达测距计算就绪',
      `距离当前餐车约 ${distMeters} 米 · 车载 GPS 直线预估送达 ${etaMinutes} 分钟`
    );
  };

  // Copy Address Payload
  const handleCopyAddressInfo = (addr: UserAddress) => {
    const payload = `【收货人】${addr.name} (${addr.phone})\n【送达地址】${addr.address} ${addr.detail} ${addr.houseNumber || ''}\n【备注】${addr.remarks || '无'}`;
    navigator.clipboard.writeText(payload);
    toast.success('地址信息已复制', '收件人姓名、电话与完整地址已复制至剪贴板');
  };

  // Load Preset Landmark
  const handleApplyPreset = (preset: typeof PRESET_DISTRICT_ADDRESSES[0]) => {
    setAddrName(nickname);
    setAddrPhone(phone);
    setAddrTag(preset.tag);
    setAddrLocation(preset.address);
    setAddrDetail(preset.detail);
    setAddrHouseNumber(preset.houseNumber);
    setAddrRemarks(preset.remarks);
    setAddrLat(preset.lat);
    setAddrLng(preset.lng);
    setIsAddingAddress(true);
    setEditingAddress(null);
    toast.info('已导入商圈预设', `已自动载入 ${preset.address}，点击「保存」即可入库`);
  };

  // Reset to initial settings
  const handleResetToInitial = () => {
    if (window.confirm('是否确认将全部参数重置回初始设定？')) {
      setNickname('张伟 (店长)');
      setBirthday('1990/01/01');
      setBio('店长 / 运营总管 · 设备硬件指纹绑定中');
      setGender('secret');
      setSpiciness('mild');
      setEcoMode(true);
      setSilentCall(false);
      setAutoCoupons(true);
      setDietaryNotes('无特殊过敏原');
      toast.info('参数已重置', '全部表单已恢复至默认初始参数');
    }
  };

  // Quick Dietary Tag Pills
  const dietaryPresets = [
    '免香菜',
    '不要葱蒜',
    '少油少盐',
    '不要生洋葱',
    '花生过敏',
    '海鲜慎选',
    '分装打包',
    '需备温水'
  ];

  const handleToggleDietaryTag = (tag: string) => {
    if (dietaryNotes.includes(tag)) {
      const next = dietaryNotes
        .split('，')
        .map((s) => s.trim())
        .filter((s) => s && s !== tag)
        .join('，');
      setDietaryNotes(next || '无特殊过敏原');
    } else {
      if (dietaryNotes === '无特殊过敏原' || !dietaryNotes.trim()) {
        setDietaryNotes(tag);
      } else {
        setDietaryNotes(`${dietaryNotes}，${tag}`);
      }
    }
  };

  // Filtered Addresses for Compact Grid
  const filteredAddresses = useMemo(() => {
    return addresses.filter((a) => {
      // Tag filter
      if (addressTagFilter !== 'all' && a.tag !== addressTagFilter) {
        return false;
      }
      // Search query filter
      if (addressSearchQuery.trim()) {
        const query = addressSearchQuery.trim().toLowerCase();
        const fullStr = `${a.name} ${a.phone} ${a.address} ${a.detail} ${a.houseNumber || ''} ${a.remarks || ''}`.toLowerCase();
        return fullStr.includes(query);
      }
      return true;
    });
  }, [addresses, addressTagFilter, addressSearchQuery]);

  // Preset avatar emoji options
  const avatarPresets = ['🧑‍💻', '👨‍💼', '🧔‍♂️', '👩‍🍳', '🧑‍🎨', '😎', '⚡', '☕'];

  // Tab definitions
  const tabsList = [
    {
      id: 'tab-profile' as const,
      label: '基本资料',
      enLabel: 'PROFILE',
      icon: User,
      badge: '档案完善',
      badgeColor: 'bg-success-soft text-success border border-success/30'
    },
    {
      id: 'tab-preference' as const,
      label: '就餐偏好',
      enLabel: 'PREFERENCE',
      icon: Sliders,
      badge: '厨房联动',
      badgeColor: 'bg-warning-soft text-warning border border-warning/30'
    },
    {
      id: 'tab-address' as const,
      label: '常用地址',
      enLabel: 'ADDRESS',
      icon: MapPin,
      badge: `${addresses.length}处·网格`,
      badgeColor: 'bg-canvas-gray text-ink border border-hairline'
    },
    {
      id: 'tab-security' as const,
      label: '安全凭据',
      enLabel: 'SECURITY',
      icon: ShieldCheck,
      badge: '99.8%',
      badgeColor: 'bg-canvas-gray text-ink-secondary border border-hairline'
    },
    {
      id: 'tab-finance' as const,
      label: '财务对账',
      enLabel: 'FINANCE',
      icon: Wallet,
      badge: '实时流水',
      badgeColor: 'bg-canvas-gray text-ink-secondary border border-hairline'
    }
  ];

  // Simulated recent financial transactions
  const financialRecords = [
    {
      id: 'tx-101',
      title: '微信在线储值充值',
      sub: '充值成功 · 自动获得 50 赠送积分',
      time: '今日 14:20',
      amount: '+¥100.00',
      type: 'recharge',
      status: '已到账'
    },
    {
      id: 'tx-102',
      title: '黑曜石餐车外送订单支付',
      sub: '静安大悦城站台 · 外送单号 #8821',
      time: '昨日 18:45',
      amount: '-¥38.50',
      type: 'expense',
      status: '交易完成'
    },
    {
      id: 'tx-103',
      title: '每日低碳点单奖励积分',
      sub: '践行无一次性餐具环保就餐',
      time: '昨日 18:45',
      amount: '+15 积分',
      type: 'points',
      status: '已核发'
    },
    {
      id: 'tx-104',
      title: '黑金会员日专享立减金冲抵',
      sub: '系统自动满减券优惠核销',
      time: '09-10 12:30',
      amount: '-¥10.00',
      type: 'expense',
      status: '卡券冲抵'
    }
  ];

  const filteredFinancialRecords = financialRecords.filter((rec) => {
    if (financeFilter === 'all') return true;
    return rec.type === financeFilter;
  });

  return (
    <div className="w-full min-h-screen bg-[#f6f6f4] text-[#1a1a17] pb-28 select-none font-sans">
      <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 flex flex-col gap-4">

        {/* ===== Header：毛玻璃白卡（母版 ProfilePageView page-header） ===== */}
        <header className="bg-white/72 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.07] shadow-[0_12px_32px_-16px_rgba(17,24,39,0.3),inset_0_1px_0_rgba(255,255,255,0.85)] px-3 py-2.5 flex items-center justify-between gap-2" data-purpose="page-header">
          <div className="flex items-center gap-2 min-w-0">
            {onBack && (
              <button
                onClick={onBack}
                type="button"
                id="back-to-member-center-btn"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white/72 backdrop-blur-md ring-1 ring-black/[0.07] rounded-lg text-xs font-bold text-brand-dark shadow-[0_1px_2px_rgba(17,24,39,0.05),inset_0_1px_0_rgba(255,255,255,0.8)] hover:bg-white/90 active:scale-95 transition cursor-pointer flex-shrink-0 group"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-neutral-800 transition-transform group-hover:-translate-x-0.5" />
                <span className="hidden sm:inline">返回中心</span>
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-xs sm:text-sm font-extrabold text-neutral-900 tracking-tight truncate">
                会员资料与参数控制台
              </h1>
              <span className="text-[10px] text-neutral-400 tabular-nums hidden sm:block">上次同步：{lastSyncTime}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {onOpenCloudMonitor && (
              <button
                type="button"
                onClick={onOpenCloudMonitor}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white/72 backdrop-blur-md ring-1 ring-black/[0.07] rounded-lg text-xs font-bold text-neutral-700 shadow-[0_1px_2px_rgba(17,24,39,0.05)] hover:bg-white/90 active:scale-95 transition cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5 text-brand-emerald animate-pulse" />
                <span>云监控</span>
              </button>
            )}
            <button
              onClick={handleSaveAndSync}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white text-xs font-bold rounded-lg shadow-xs transition cursor-pointer disabled:opacity-70"
              id="top-sync-btn"
              type="button"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? '同步中...' : '保存并下发'}</span>
            </button>
          </div>
        </header>

        {/* ===== 会员概要 + VIP 黑卡（母版 user-profile-summary + obsidian-vip-card） ===== */}
        <section className="bg-white/72 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.07] shadow-[0_12px_32px_-16px_rgba(17,24,39,0.3),inset_0_1px_0_rgba(255,255,255,0.85)] p-3.5" data-purpose="user-profile-summary">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative flex-shrink-0">
                <div className="w-12 h-12 rounded-full overflow-hidden border border-neutral-200 bg-neutral-100 flex items-center justify-center text-2xl">
                  {avatar}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-brand-emerald rounded-full flex items-center justify-center text-white ring-2 ring-white">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              </div>
              <div className="flex flex-col leading-tight min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold text-neutral-900 tracking-tight truncate">{nickname || '张伟 (店长)'}</span>
                  <span className="text-[10px] whitespace-nowrap shrink-0 bg-black/[0.05] text-neutral-500 font-medium px-1.5 py-0.2 rounded ring-1 ring-black/[0.05]">
                    {gender === 'male' ? '先生' : gender === 'female' ? '女士' : '保密'}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-neutral-500 mt-1 min-w-0">
                  <span className="font-medium tabular-nums">{phone || '未绑定手机号'}</span>
                  <span className="text-neutral-300 shrink-0">·</span>
                  <span className="truncate">{bio}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 pl-2 flex-shrink-0">
              <div className="text-right">
                <div className="text-sm font-extrabold text-neutral-900 leading-none tabular-nums">¥{balance.toFixed(2)}</div>
                <div className="text-[10px] text-neutral-400 mt-0.5">账户余额</div>
              </div>
              <div className="text-right hidden sm:block">
                <div className="text-sm font-extrabold text-brand-emerald leading-none tabular-nums">{points}</div>
                <div className="text-[10px] text-neutral-400 mt-0.5">尊享积分</div>
              </div>
            </div>
          </div>
        </section>

        {/* ===== 横向胶囊导航（母版分段控制器 §5.4，替代原左侧竖排工控导航） ===== */}
        <nav className="bg-white/72 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.07] shadow-[0_12px_32px_-16px_rgba(17,24,39,0.3)] p-2 flex items-center gap-1.5 overflow-x-auto scrollbar-none" data-purpose="tab-navigator">
          {tabsList.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-tab={t.id}
                id={`tab-nav-${t.id}`}
                onClick={() => setActiveTab(t.id)}
                className={`w-auto shrink-0 h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                  isActive
                    ? 'bg-white text-emerald-700 border border-emerald-600 ring-1.5 ring-emerald-600/15 shadow-xs font-bold'
                    : 'bg-white text-neutral-600 border border-neutral-200/90 hover:bg-neutral-50 hover:text-neutral-900'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-emerald-700' : 'text-neutral-400'}`} />
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* ===== 内容工作区（单列白卡，母版卡片流） ===== */}
        <section className="flex flex-col gap-4">

          {/* TAB 1: 基本资料与身份 */}
          {activeTab === 'tab-profile' && (
            <div className="tab-panel animate-in fade-in duration-normal space-y-4" id="tab-panel-profile">
              <div className="bg-white/72 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.07] shadow-[0_12px_32px_-16px_rgba(17,24,39,0.3),inset_0_1px_0_rgba(255,255,255,0.85)] p-4 sm:p-5 space-y-5">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-neutral-200/80">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-brand-emerald" />
                      基本资料与数字身份
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">实时广播</span>
                    </h3>
                    <p className="text-[11px] text-neutral-500 mt-1">用于餐车站台身份识别、外送配送呼叫与电子小票出票人称呼。</p>
                  </div>
                </div>

                {/* 头像选择 */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <label className="text-xs font-bold text-neutral-800 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      数字头像设定
                    </label>
                    <span className="text-[11px] text-neutral-400">点击图标一键切换</span>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5" id="avatar-container">
                    {avatarPresets.map((icon, idx) => {
                      const isSelected = avatar === icon;
                      return (
                        <button
                          key={icon}
                          type="button"
                          data-avatar-id={idx + 1}
                          onClick={() => setAvatar(icon)}
                          className={`group relative h-12 flex items-center justify-center transition rounded-lg cursor-pointer ${
                            isSelected
                              ? 'border border-emerald-600 ring-1.5 ring-emerald-600/15 bg-emerald-50/60 shadow-xs scale-102'
                              : 'border border-neutral-200 bg-white hover:border-neutral-300 hover:bg-neutral-50'
                          }`}
                        >
                          <span className="text-2xl group-hover:scale-110 transition-transform">{icon}</span>
                          {isSelected && (
                            <span className="absolute -top-1 -right-1 bg-emerald-600 text-white w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold shadow-xs">✓</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 表单字段 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 mb-1.5" htmlFor="nickname">食客公开昵称 / 操作员名称</label>
                    <div className="relative">
                      <input id="nickname" type="text" value={nickname} maxLength={20} onChange={(e) => setNickname(e.target.value)} placeholder="输入您的称呼"
                        className="w-full h-8 px-2.5 pr-12 rounded-lg border border-neutral-200 bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/20 text-xs text-neutral-900 outline-none transition tabular-nums" />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400 tabular-nums">{nickname.length}/20</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[11px] font-bold text-neutral-700" htmlFor="phone">绑定手机号 (核心账户凭证)</label>
                      {phone ? (
                        <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1"><ShieldCheck className="w-3 h-3" />已验证</span>
                      ) : (
                        <span className="text-[10px] font-bold text-amber-600 flex items-center gap-1"><AlertCircle className="w-3 h-3" />未绑定</span>
                      )}
                    </div>

                    {!isBindOpen ? (
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1 min-w-0">
                            <input id="phone" type="text" value={phone ? (phone.slice(0, 3) + '****' + phone.slice(-4)) : '尚未绑定手机号'} readOnly
                              className="w-full h-8 px-2.5 pr-8 rounded-lg border border-neutral-200 bg-neutral-50 text-xs text-neutral-500 outline-none cursor-not-allowed tabular-nums" />
                            <Lock className="w-3.5 h-3.5 text-neutral-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                          </div>
                          <button type="button" onClick={openBindPanel}
                            className="shrink-0 h-8 px-3 rounded-lg bg-white text-emerald-700 border border-emerald-600 text-[11px] font-bold hover:bg-emerald-50 transition cursor-pointer">
                            {phone ? '更换' : '去绑定'}
                          </button>
                        </div>
                        {phone && (
                          <div className="flex items-center justify-between mt-1.5">
                            <button type="button" disabled={!userProfile.uid || isUnbinding} onClick={handleUnbindPhone}
                              title={!userProfile.uid ? '当前为本地档案，暂不支持解绑' : undefined}
                              className={`text-[10px] underline underline-offset-2 disabled:opacity-40 disabled:cursor-not-allowed ${unbindConfirming ? 'font-bold text-amber-600' : 'text-neutral-400 hover:text-amber-600'}`}>
                              {isUnbinding ? '解绑中...' : unbindConfirming ? '确认解绑' : '解绑手机号'}
                            </button>
                            {!userProfile.uid && <span className="text-[10px] text-amber-600">当前为本地档案，暂不支持解绑</span>}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-neutral-200 p-3 space-y-2.5 bg-neutral-50/50">
                        {phone && (
                          <div className="border-b border-neutral-200 pb-2.5 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-neutral-800">第一步 · 验证旧号 {phone.slice(0, 3)}****{phone.slice(-4)}</span>
                              {oldPhoneVerified && <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />已验证</span>}
                            </div>
                            {!oldPhoneVerified && (
                              <>
                                <button type="button" disabled={oldPhoneCountdown > 0 || isSendingOldCode} onClick={handleSendOldCode}
                                  className="h-8 px-3 rounded-lg bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-40 disabled:cursor-not-allowed transition">
                                  {isSendingOldCode ? '发送中...' : oldPhoneCountdown > 0 ? (oldPhoneCountdown + 's') : '获取旧号验证码'}
                                </button>
                                <div className="flex items-center gap-2">
                                  <input type="text" inputMode="numeric" maxLength={6} value={oldPhoneCode} onChange={(e) => setOldPhoneCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="旧号 6 位验证码"
                                    className="flex-1 h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs tabular-nums tracking-widest outline-none focus:border-emerald-600" />
                                  <button type="button" disabled={isVerifyingOld} onClick={handleVerifyOldPhone}
                                    className="shrink-0 h-8 px-3 rounded-lg bg-white text-emerald-700 border border-emerald-600 text-[11px] font-bold hover:bg-emerald-50 disabled:opacity-40 transition">
                                    {isVerifyingOld ? '校验中...' : '验证旧号'}
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        )}
                        <div className={`space-y-2 ${phone && !oldPhoneVerified ? 'opacity-40 pointer-events-none' : ''}`}>
                          <div className="flex items-center gap-2">
                            <input type="tel" inputMode="numeric" maxLength={11} value={bindPhone} onChange={(e) => setBindPhone(e.target.value.replace(/\D/g, '').slice(0, 11))} placeholder="输入 11 位新手机号"
                              className="flex-1 h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs tabular-nums outline-none focus:border-emerald-600" />
                            <button type="button" disabled={bindCountdown > 0 || isSendingBind} onClick={handleSendBindCode}
                              className="shrink-0 h-8 px-3 rounded-lg bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-40 disabled:cursor-not-allowed transition">
                              {isSendingBind ? '发送中...' : bindCountdown > 0 ? (bindCountdown + 's') : '获取验证码'}
                            </button>
                          </div>
                          <div className="flex items-center gap-2">
                            <input type="text" inputMode="numeric" maxLength={6} value={bindCode} onChange={(e) => setBindCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6 位短信验证码"
                              className="flex-1 h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs tabular-nums tracking-widest outline-none focus:border-emerald-600" />
                            <button type="button" disabled={isBinding} onClick={handleConfirmBind}
                              className="shrink-0 h-8 px-3 rounded-lg bg-emerald-700 text-white text-[11px] font-bold hover:bg-emerald-800 disabled:opacity-40 transition">
                              {isBinding ? '校验中...' : '确认绑定'}
                            </button>
                          </div>
                        </div>
                        {phone && !oldPhoneVerified && <p className="text-[10px] text-amber-600 flex items-center gap-1"><Lock className="w-3 h-3" />请先验证旧手机号后再设置新号</p>}
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-neutral-400">验证码 5 分钟有效 · 最多试 5 次</span>
                          <button type="button" onClick={closeBindPanel} className="text-[10px] text-neutral-400 hover:text-neutral-700 underline underline-offset-2 cursor-pointer">取消</button>
                        </div>
                        <p className="text-[10px] leading-relaxed text-neutral-400 border-t border-neutral-200 pt-2">绑定后可用于登录与找回，一个手机号仅可绑定一个账号</p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 mb-1.5">性别偏好 (称谓使用)</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[{ val: 'secret', label: '保密' }, { val: 'male', label: '先生' }, { val: 'female', label: '女士' }].map((item) => (
                        <button key={item.val} type="button" onClick={() => setGender(item.val as any)}
                          className={`h-8 text-xs font-bold rounded-lg border cursor-pointer transition ${
                            gender === item.val ? 'bg-white text-emerald-700 border-emerald-600 ring-1.5 ring-emerald-600/15 shadow-xs font-bold' : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50'
                          }`}>
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 mb-1.5" htmlFor="birthday">生日 (享会员日专属双倍积分)</label>
                    <div className="relative">
                      <input id="birthday" type="text" value={birthday} onChange={(e) => setBirthday(e.target.value)} placeholder="YYYY/MM/DD (例如 1990/01/01)"
                        className="w-full h-8 px-2.5 pr-8 rounded-lg border border-neutral-200 bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/20 text-xs text-neutral-900 outline-none transition tabular-nums" />
                      <Calendar className="w-3.5 h-3.5 text-neutral-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-neutral-700 mb-1.5" htmlFor="bio">个性签名 / 站台运营职务备注</label>
                  <textarea id="bio" rows={2} value={bio} maxLength={60} onChange={(e) => setBio(e.target.value)} placeholder="写下您的点单偏好或业务备注..."
                    className="w-full p-2.5 rounded-xl border border-neutral-200 bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/20 text-xs text-neutral-900 outline-none transition resize-none" />
                  <div className="flex justify-between items-center text-[10px] text-neutral-400 mt-1">
                    <span>此内容将在站台呼叫屏与订单流水日志中作为备用字段呈现</span>
                    <span className="tabular-nums">{bio.length}/60</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 就餐偏好与策略 */}
          {activeTab === 'tab-preference' && (
            <div className="tab-panel animate-in fade-in duration-normal space-y-4" id="tab-panel-preference">
              <div className="bg-white/72 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.07] shadow-[0_12px_32px_-16px_rgba(17,24,39,0.3),inset_0_1px_0_rgba(255,255,255,0.85)] p-4 sm:p-5 space-y-5">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-neutral-200/80">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      就餐偏好与出餐策略联动
                      <span className="text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">后厨联动</span>
                    </h3>
                    <p className="text-[11px] text-neutral-500 mt-1">设置您的辣度基准、环保餐具与自动抵扣规则，下单时无需重复叮嘱。</p>
                  </div>
                  <button type="button" onClick={handleResetToInitial}
                    className="h-8 px-3 shrink-0 rounded-lg bg-white text-neutral-500 border border-neutral-200 hover:bg-neutral-50 hover:text-neutral-800 text-[11px] font-bold cursor-pointer transition">恢复默认偏好</button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-2 flex items-center gap-1.5"><Flame className="w-3.5 h-3.5 text-amber-500" />默认风味辣度基准 (后厨出餐统一参考)</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { id: 'none', label: '免辣', desc: '纯鲜原味，不加椒粉' },
                      { id: 'mild', label: '微辣', desc: '少许香辣，提鲜不燥' },
                      { id: 'medium', label: '中辣', desc: '经典川味，过瘾香麻' },
                      { id: 'hot', label: '重辣', desc: '地道川湘，嗜辣专享' }
                    ].map((item) => {
                      const isSelected = spiciness === item.id;
                      return (
                        <button key={item.id} type="button" onClick={() => setSpiciness(item.id as any)}
                          className={`p-3 text-left rounded-xl border cursor-pointer transition ${
                            isSelected ? 'bg-white text-emerald-700 border-emerald-600 ring-1.5 ring-emerald-600/15 shadow-xs' : 'bg-white border-neutral-200 hover:border-neutral-300 text-neutral-800'
                          }`}>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold">{item.label}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-emerald-700" />}
                          </div>
                          <span className={`text-[10px] block mt-1 ${isSelected ? 'text-emerald-700/80' : 'text-neutral-400'}`}>{item.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3 pt-1">
                  {[
                    { icon: Leaf, color: 'text-emerald-600', title: '践行低碳就餐 (免一次性餐具)', badge: '每次点单 +5 积分', desc: '开启后外送将默认不配送一次性筷子与勺子，助力减少碳足迹。', val: ecoMode, set: () => setEcoMode(!ecoMode) },
                    { icon: Tag, color: 'text-violet-600', title: '自动选用最优满减券与折扣方案', badge: '省心立减', desc: '结算时由系统算法自动比对优惠券与储值立减，始终应用最大优惠。', val: autoCoupons, set: () => setAutoCoupons(!autoCoupons) },
                    { icon: BellOff, color: 'text-neutral-500', title: '免电话打扰 (仅限短信或雷达提醒)', badge: '', desc: '出餐或送达时仅通过车载雷达推送与短信通知，骑手不主动拨打电话。', val: silentCall, set: () => setSilentCall(!silentCall) }
                  ].map((row) => {
                    const Icon = row.icon;
                    return (
                      <div key={row.title} className="p-3.5 rounded-xl border border-neutral-200 bg-white flex items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <Icon className={`w-4 h-4 ${row.color} mt-0.5 shrink-0`} />
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-neutral-900">{row.title}</span>
                              {row.badge && <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded-full">{row.badge}</span>}
                            </div>
                            <p className="text-[11px] text-neutral-500 mt-0.5">{row.desc}</p>
                          </div>
                        </div>
                        <button type="button" onClick={row.set}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 border ${row.val ? 'bg-emerald-600 border-emerald-600' : 'bg-neutral-200 border-neutral-200'}`}>
                          <div className={`w-4.5 h-4.5 rounded-full bg-white shadow-sm transition-transform ${row.val ? 'translate-x-5' : 'translate-x-0'}`} />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-800 mb-1.5" htmlFor="dietary-notes">常规忌口标签与叮嘱 (点击快速添加)</label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {dietaryPresets.map((tag) => {
                      const isIncluded = dietaryNotes.includes(tag);
                      return (
                        <button key={tag} type="button" onClick={() => handleToggleDietaryTag(tag)}
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border cursor-pointer transition ${
                            isIncluded ? 'bg-white text-emerald-700 border-emerald-600 ring-1.5 ring-emerald-600/15 font-bold' : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300'
                          }`}>
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                  <input id="dietary-notes" type="text" value={dietaryNotes} onChange={(e) => setDietaryNotes(e.target.value)} placeholder="输入其他过敏原或打包注意事项..."
                    className="w-full h-8 px-2.5 rounded-lg border border-neutral-200 bg-white focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/20 text-xs text-neutral-900 outline-none transition" />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: 常用收货地址簿 */}
          {activeTab === 'tab-address' && (
            <div className="tab-panel animate-in fade-in duration-normal space-y-4" id="tab-panel-address">
              <div className="bg-white/72 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.07] shadow-[0_12px_32px_-16px_rgba(17,24,39,0.3),inset_0_1px_0_rgba(255,255,255,0.85)] p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200/80">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-brand-emerald" />
                      常用送达地址簿与调度站台
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">全端自适应网格</span>
                    </h3>
                    <p className="text-[11px] text-neutral-500 mt-1">双向同步至流动餐车车载 GPS 与骑手专送调度台。</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-xs text-neutral-500 bg-neutral-50 border border-neutral-200 px-2.5 py-1 rounded-lg">共 <strong className="text-neutral-900 tabular-nums">{addresses.length}</strong> 处点位</span>
                    <button type="button" id="btn-add-address" onClick={() => {
                      setIsAddingAddress(true); setEditingAddress(null); setAddrName(nickname); setAddrPhone(phone);
                      setAddrLocation(''); setAddrHouseNumber(''); setAddrDetail(''); setAddrRemarks('');
                      setAddrLat(31.2435); setAddrLng(121.469);
                    }} className="h-8 px-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center rounded-lg cursor-pointer shadow-xs active:scale-95">
                      <Plus className="w-3.5 h-3.5 mr-1" /><span>新增地址</span>
                    </button>
                  </div>
                </div>

                {/* 商圈预设 */}
                <div className="bg-neutral-50/70 border border-neutral-200 rounded-xl p-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-800 shrink-0"><Compass className="w-3.5 h-3.5 text-neutral-500" /><span>商圈常用点位快速录入：</span></div>
                  <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto py-0.5">
                    {PRESET_DISTRICT_ADDRESSES.map((preset, idx) => (
                      <button key={idx} type="button" onClick={() => handleApplyPreset(preset)} title="点击快速以此模板载入"
                        className="text-[11px] bg-white hover:bg-neutral-50 text-neutral-600 hover:text-neutral-900 border border-neutral-200 px-2 py-1 rounded-lg cursor-pointer flex items-center gap-1 shadow-2xs transition">
                        <span className="font-bold text-neutral-800">[{preset.tag}]</span>
                        <span className="truncate max-w-[130px]">{preset.address}</span>
                        <span className="text-neutral-400 text-[10px]">+导入</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 搜索 + 标签筛选 */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                    {([
                      { key: 'all', label: '全部点位', count: addresses.length },
                      { key: '公司', label: '写字楼', count: addresses.filter((a) => a.tag === '公司').length },
                      { key: '家', label: '住宅公寓', count: addresses.filter((a) => a.tag === '家').length },
                      { key: '学校', label: '高校校区', count: addresses.filter((a) => a.tag === '学校').length },
                      { key: '其他', label: '临时驻点', count: addresses.filter((a) => a.tag === '其他').length }
                    ] as const).map((item) => (
                      <button key={item.key} type="button" onClick={() => setAddressTagFilter(item.key as any)}
                        className={`h-8 px-3 rounded-full text-[11px] font-semibold border cursor-pointer whitespace-nowrap flex items-center gap-1 shrink-0 transition ${
                          addressTagFilter === item.key ? 'bg-white text-emerald-700 border-emerald-600 ring-1.5 ring-emerald-600/15 shadow-xs font-bold' : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                        }`}>
                        <span>{item.label}</span><span className="opacity-60 text-[10px] tabular-nums">({item.count})</span>
                      </button>
                    ))}
                  </div>
                  <div className="relative w-full sm:w-56 shrink-0">
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input type="text" value={addressSearchQuery} onChange={(e) => setAddressSearchQuery(e.target.value)} placeholder="搜索写字楼 / 房间 / 备注..."
                      className="w-full h-8 pl-8 pr-7 rounded-lg bg-white border border-neutral-200 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none focus:border-emerald-600" />
                    {addressSearchQuery && (
                      <button type="button" onClick={() => setAddressSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                </div>

                {/* 内联新增/编辑地址卡 */}
                {(isAddingAddress || editingAddress) && (
                  <div className="p-4 rounded-xl bg-white border border-emerald-200 ring-1 ring-emerald-600/10 space-y-3.5 animate-in fade-in duration-fast shadow-xs">
                    <div className="flex items-center justify-between text-xs font-bold text-neutral-900 border-b border-neutral-200 pb-2.5">
                      <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-600" /><span className="text-sm font-bold">{editingAddress ? '编辑送达地址与调度参数' : '录入新常用送达地址与驻点'}</span></span>
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={handleSimulateGpsAutofill} className="h-8 px-2.5 bg-neutral-50 hover:bg-neutral-100 text-neutral-700 border border-neutral-200 rounded-lg cursor-pointer flex items-center gap-1 text-[11px] shadow-2xs">
                          <Crosshair className="w-3 h-3 text-neutral-500" /><span>读取当前 GPS 坐标（演示）</span>
                        </button>
                        <button type="button" onClick={() => { setIsAddingAddress(false); setEditingAddress(null); }} className="text-neutral-400 hover:text-neutral-700 cursor-pointer p-1"><X className="w-4 h-4" /></button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div><label className="block text-[11px] font-bold text-neutral-700 mb-1">收件联系人姓名</label><input type="text" value={addrName} onChange={(e) => setAddrName(e.target.value)} placeholder="收货人姓名" className="w-full h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs outline-none focus:border-emerald-600" /></div>
                      <div><label className="block text-[11px] font-bold text-neutral-700 mb-1">联系手机号码</label><input type="text" value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} placeholder="联系电话" className="w-full h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs tabular-nums outline-none focus:border-emerald-600" /></div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-700 mb-1">地址类别标签</label>
                      <div className="flex items-center gap-2">
                        {(['公司', '家', '学校', '其他'] as const).map((tag) => (
                          <button key={tag} type="button" onClick={() => setAddrTag(tag)}
                            className={`h-8 px-3 rounded-lg text-xs font-bold border cursor-pointer transition ${addrTag === tag ? 'bg-white text-emerald-700 border-emerald-600 ring-1.5 ring-emerald-600/15' : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300'}`}>
                            {tag}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div><label className="block text-[11px] font-bold text-neutral-700 mb-1">建筑物 / 园区 / 商圈名称</label><input type="text" value={addrLocation} onChange={(e) => setAddrLocation(e.target.value)} placeholder="例: 静安大悦城南座办公楼" className="w-full h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs outline-none focus:border-emerald-600" /></div>
                      <div><label className="block text-[11px] font-bold text-neutral-700 mb-1">门牌号 / 楼层 / 室号</label><input type="text" value={addrHouseNumber} onChange={(e) => setAddrHouseNumber(e.target.value)} placeholder="例: 南座8楼801室" className="w-full h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs outline-none focus:border-emerald-600" /></div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div><label className="block text-[11px] font-bold text-neutral-700 mb-1">详细街道位置</label><input type="text" value={addrDetail} onChange={(e) => setAddrDetail(e.target.value)} placeholder="例: 西藏北路166号" className="w-full h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs outline-none focus:border-emerald-600" /></div>
                      <div><label className="block text-[11px] font-bold text-neutral-700 mb-1">外送嘱咐与交接备注</label><input type="text" value={addrRemarks} onChange={(e) => setAddrRemarks(e.target.value)} placeholder="例: 放前台外卖架 / 到楼下电联" className="w-full h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs outline-none focus:border-emerald-600" /></div>
                    </div>
                    {addrLat && addrLng && (
                      <div className="flex items-center gap-2 text-[11px] text-neutral-600 bg-neutral-50 p-2 rounded-lg border border-neutral-200">
                        <Navigation className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span className="tabular-nums">绑定的 GPS 空间坐标：{addrLat.toFixed(4)}°N, {addrLng.toFixed(4)}°E (已校准)</span>
                      </div>
                    )}
                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-neutral-200">
                      <button type="button" onClick={() => { setIsAddingAddress(false); setEditingAddress(null); }} className="h-8 px-3 rounded-lg bg-white border border-neutral-300 hover:bg-neutral-50 text-neutral-700 text-xs font-bold cursor-pointer">取消</button>
                      <button type="button" id="btn-confirm-save-addr" onClick={handleSaveAddress} className="h-8 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer shadow-xs active:scale-95">保存常用地址</button>
                    </div>
                  </div>
                )}

                {/* 地址网格 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 items-stretch" id="address-list-container">
                  {filteredAddresses.map((addr, idx) => {
                    const isDef = !!addr.isDefault;
                    return (
                      <div key={addr.id} id={`address-card-${addr.id}`} className={`rounded-xl p-3.5 transition flex flex-col justify-between relative group ${isDef ? 'bg-white border border-emerald-600 ring-1.5 ring-emerald-600/15 shadow-xs' : 'bg-white border border-neutral-200 hover:border-neutral-300 hover:shadow-xs'}`}>
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-2">
                            <div className="flex items-center gap-1.5">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${addr.tag === '公司' ? 'bg-neutral-900 text-white' : addr.tag === '家' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : addr.tag === '学校' ? 'bg-violet-50 text-violet-700 border border-violet-200' : 'bg-neutral-100 text-neutral-600 border border-neutral-200'}`}>{addr.tag}</span>
                              {isDef ? (
                                <span className="text-[10px] font-bold bg-emerald-600 text-white px-2 py-0.5 rounded-full flex items-center gap-1"><Check className="w-2.5 h-2.5 stroke-[3]" />默认送达</span>
                              ) : (
                                <span className="text-[10px] text-neutral-400 tabular-nums">LOC-{String(idx + 1).padStart(2, '0')}</span>
                              )}
                            </div>
                            <div className="text-[10px] text-neutral-400 flex items-center gap-1"><Navigation className="w-2.5 h-2.5 text-neutral-400" /><span className="tabular-nums">{addr.latitude ? `${addr.latitude.toFixed(2)}°N` : '31.24°N'}</span></div>
                          </div>
                          <div className="flex items-start gap-1.5"><MapPin className="w-4 h-4 text-neutral-500 shrink-0 mt-0.5" /><h4 className="text-xs sm:text-sm font-bold text-neutral-900 leading-snug break-words">{addr.address}</h4></div>
                          <p className="text-xs text-neutral-500 mt-1 pl-5.5 leading-relaxed">{addr.detail} {addr.houseNumber ? `· ${addr.houseNumber}` : ''}</p>
                          <div className="mt-2.5 pt-2 border-t border-neutral-200/80 flex items-center justify-between text-xs text-neutral-500">
                            <div className="flex items-center gap-1.5 truncate"><User className="w-3 h-3 text-neutral-400 shrink-0" /><span className="font-bold text-neutral-800">{addr.name}</span><span className="text-neutral-400 tabular-nums">({addr.phone})</span></div>
                          </div>
                          {addr.remarks && <div className="mt-2 text-[11px] text-neutral-500 bg-neutral-50 px-2 py-1 rounded-lg border border-neutral-200/60 flex items-center gap-1.5 truncate"><span className="text-[10px] text-neutral-400 font-bold shrink-0">嘱咐:</span><span className="truncate">{addr.remarks}</span></div>}
                        </div>
                        <div className="mt-3 pt-2.5 border-t border-neutral-200 flex items-center justify-between gap-1 text-xs">
                          <div>
                            {!isDef ? (
                              <button type="button" onClick={() => handleSetDefaultAddress(addr.id)} className="text-[10px] text-neutral-600 hover:text-neutral-900 border border-neutral-200 px-2 py-1 rounded-lg cursor-pointer bg-white hover:bg-neutral-50 transition">设为默认</button>
                            ) : (
                              <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />极速派送优先</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => handleSimulateRadarCheck(addr)} className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50 rounded-lg border border-neutral-200 transition cursor-pointer" title="雷达测距与送达模拟"><Crosshair className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={() => handleCopyAddressInfo(addr)} className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50 rounded-lg border border-neutral-200 transition cursor-pointer" title="复制完整联系地址"><Copy className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={() => { setEditingAddress(addr); setIsAddingAddress(false); setAddrName(addr.name); setAddrPhone(addr.phone); setAddrTag(addr.tag); setAddrLocation(addr.address); setAddrHouseNumber(addr.houseNumber || ''); setAddrDetail(addr.detail); setAddrRemarks(addr.remarks || ''); setAddrLat(addr.latitude); setAddrLng(addr.longitude); }} className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50 rounded-lg border border-neutral-200 transition cursor-pointer" title="编辑此地址"><Edit2 className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={() => { if (window.confirm(`确定移除常用地址【${addr.address}】？`)) handleDeleteAddress(addr.id); }} className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-neutral-200 transition cursor-pointer" title="删除地址"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* 快速添加卡 */}
                  <div onClick={() => { setIsAddingAddress(true); setEditingAddress(null); setAddrName(nickname); setAddrPhone(phone); setAddrLocation(''); setAddrHouseNumber(''); setAddrDetail(''); setAddrRemarks(''); setAddrLat(31.2435); setAddrLng(121.469); }}
                    className="border-2 border-dashed border-neutral-300 hover:border-emerald-500 bg-white/40 hover:bg-emerald-50/30 transition flex flex-col items-center justify-center p-6 rounded-xl cursor-pointer min-h-[170px] group text-center">
                    <div className="w-9 h-9 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-neutral-500 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600 transition shadow-2xs mb-2"><Plus className="w-4 h-4" /></div>
                    <span className="text-xs font-bold text-neutral-800">新增送达地址点位</span>
                    <span className="text-[10px] text-neutral-400 mt-0.5">点击录入写字楼、园区或住宅</span>
                  </div>
                </div>

                {filteredAddresses.length === 0 && (
                  <div id="address-empty-state" className="flex flex-col items-center justify-center py-10 px-4 bg-neutral-50/50 border border-dashed border-neutral-300 rounded-xl text-center">
                    <MapPin className="w-7 h-7 text-neutral-400 mb-2" />
                    <span className="text-xs text-neutral-800 font-bold">未匹配到符合条件的常用地址</span>
                    <span className="text-[11px] text-neutral-400 mt-0.5">请尝试清除搜索关键词或切换分类标签</span>
                    <button type="button" onClick={() => { setAddressSearchQuery(''); setAddressTagFilter('all'); }} className="mt-3 text-xs text-neutral-800 bg-white border border-neutral-200 px-3 py-1 rounded-lg hover:bg-neutral-50 cursor-pointer">重置所有筛选</button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: 安全凭据与硬件指纹 */}
          {activeTab === 'tab-security' && (
            <div className="tab-panel animate-in fade-in duration-normal space-y-4" id="tab-panel-security">
              <div className="bg-white/72 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.07] shadow-[0_12px_32px_-16px_rgba(17,24,39,0.3),inset_0_1px_0_rgba(255,255,255,0.85)] p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-neutral-200/80">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-brand-emerald" />
                      云端安全凭据与硬件芯片级指纹
                      <span className="text-[10px] font-bold text-neutral-600 bg-neutral-100 border border-neutral-200 px-2 py-0.5 rounded-full">99.8% 匹配率</span>
                    </h3>
                    <p className="text-[11px] text-neutral-500 mt-1">基于 SHA-256 HMAC 与设备芯片生成的唯一密钥，防止账号盗用与刷单行为。</p>
                  </div>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5 flex-shrink-0"><ShieldCheck className="w-3.5 h-3.5" />安全防御生效中</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
                    <div className="flex justify-between items-center text-[10px] text-neutral-500 uppercase mb-1 font-bold"><span>云端用户权威唯一 UID</span><span className="text-emerald-700 font-bold">ACTIVE 在线</span></div>
                    <div className="text-xs text-neutral-900 truncate font-bold tabular-nums">merchant_{phone}</div>
                    <div className="text-[10px] text-neutral-400 mt-1.5">绑定生效时间: {userProfile.createdAt || '2024-01-15 09:20:11 UTC+8'}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
                    <div className="flex justify-between items-center text-[10px] text-neutral-500 uppercase mb-1 font-bold"><span>POS 硬件芯片签名令牌 (HW TOKEN)</span><span className="text-neutral-700 font-bold">ENCRYPTED</span></div>
                    <div className="text-xs text-neutral-900 truncate font-bold flex items-center justify-between tabular-nums">
                      <span>{hwToken}</span>
                      <button type="button" onClick={() => { navigator.clipboard.writeText(hwToken); toast.info('复制成功', '硬件 Token 已复制到剪贴板'); }} className="p-1 text-neutral-400 hover:text-neutral-800 cursor-pointer" title="复制硬件 Token"><Copy className="w-3.5 h-3.5" /></button>
                    </div>
                    <div className="text-[10px] text-neutral-400 mt-1.5">芯片级防重放攻击 / 双向鉴权校验</div>
                  </div>
                </div>
                <div className="rounded-xl border border-neutral-200 p-3.5 bg-neutral-50/60 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-neutral-600"><KeyRound className="w-4 h-4 text-amber-500 shrink-0" /><div><span className="font-bold text-neutral-900">更换设备或重装系统：</span><span className="text-neutral-600">若检测到硬件指纹变更，需重新签发安全凭证。</span></div></div>
                  <button type="button" id="reissue-key-btn" onClick={handleReissueKey} className="w-full sm:w-auto h-8 px-3.5 rounded-lg bg-white border border-neutral-200 hover:border-emerald-600 hover:text-emerald-700 text-xs font-bold text-neutral-800 transition cursor-pointer shadow-2xs active:scale-95 shrink-0">重新签发密钥</button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: 财务账户与流水快照 */}
          {activeTab === 'tab-finance' && (
            <div className="tab-panel animate-in fade-in duration-normal space-y-4" id="tab-panel-finance">
              <div className="bg-white/72 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.07] shadow-[0_12px_32px_-16px_rgba(17,24,39,0.3),inset_0_1px_0_rgba(255,255,255,0.85)] p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-neutral-200/80">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-brand-emerald" />
                      财务账户与流水快照
                      <span className="text-[10px] font-bold text-neutral-600 bg-neutral-100 border border-neutral-200 px-2 py-0.5 rounded-full">实时结算对账</span>
                    </h3>
                    <p className="text-[11px] text-neutral-500 mt-1">查看账户可用储值额度、会员积分变动流水及最近对账明细。</p>
                  </div>
                  <span className="text-xs text-neutral-400 flex-shrink-0 hidden sm:block">近 30 天结算流水</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200"><span className="text-[10px] text-neutral-500 block uppercase mb-1 font-bold">储值账户可用额度</span><span className="text-2xl font-black text-neutral-900 block leading-tight tabular-nums">¥{balance.toFixed(2)}</span><span className="text-[10px] text-neutral-400 block mt-1">支持全额立减冲抵</span></div>
                  <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200"><span className="text-[10px] text-neutral-500 block uppercase mb-1 font-bold">活跃忠诚度积分</span><span className="text-2xl font-black text-brand-emerald block leading-tight tabular-nums">{points}</span><span className="text-[10px] text-neutral-400 block mt-1">100 积分抵扣 ¥1.00</span></div>
                  <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200"><span className="text-[10px] text-emerald-700 block uppercase mb-1 font-bold">挂账与待清算款项</span><span className="text-2xl font-black text-emerald-700 block leading-tight tabular-nums">¥0.00</span><span className="text-[10px] text-emerald-700/80 block mt-1">✓ 当前无挂账款项</span></div>
                </div>
                <div className="flex items-center gap-1.5 border-b border-neutral-200 pb-2 pt-1 text-xs overflow-x-auto scrollbar-none">
                  {[
                    { key: 'all', label: '全部流水' }, { key: 'recharge', label: '在线充值' }, { key: 'expense', label: '外送扣款' }, { key: 'points', label: '积分奖励' }
                  ].map((f) => (
                    <button key={f.key} type="button" onClick={() => setFinanceFilter(f.key as any)}
                      className={`h-8 px-3 rounded-full cursor-pointer transition whitespace-nowrap shrink-0 ${
                        financeFilter === f.key ? 'bg-white text-emerald-700 border border-emerald-600 ring-1.5 ring-emerald-600/15 font-bold shadow-xs' : 'text-neutral-600 hover:bg-neutral-50'
                      }`}>
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  {filteredFinancialRecords.map((item) => (
                    <div key={item.id} className="p-3 rounded-xl bg-white border border-neutral-200 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.type === 'recharge' ? 'bg-emerald-50 text-emerald-700' : item.type === 'points' ? 'bg-violet-50 text-violet-700' : 'bg-neutral-100 text-neutral-500'}`}><CreditCard className="w-3.5 h-3.5" /></div>
                        <div>
                          <div className="font-bold text-neutral-900 flex items-center gap-1.5"><span>{item.title}</span><span className="text-[10px] bg-neutral-50 border border-neutral-200 px-1.5 py-0.2 rounded-full">{item.status}</span></div>
                          <div className="text-[11px] text-neutral-400 mt-0.5">{item.sub} · {item.time}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0"><span className={`text-sm font-bold tabular-nums ${item.amount.startsWith('+') ? 'text-emerald-700' : 'text-neutral-900'}`}>{item.amount}</span></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
