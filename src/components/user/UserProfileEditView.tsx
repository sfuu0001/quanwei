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
  Award,
  KeyRound,
  Smartphone,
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
      <div className="w-full max-w-3xl mx-auto px-3.5 sm:px-6 pt-4 flex flex-col gap-3.5">

        {/* ===== Header ===== */}
        <header className="bg-white/80 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.06] shadow-[0_10px_30px_-16px_rgba(17,24,39,0.28),inset_0_1px_0_rgba(255,255,255,0.9)] px-3 py-2.5 flex items-center justify-between gap-2" data-purpose="page-header">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBack && (
              <button onClick={onBack} type="button" id="back-to-member-center-btn"
                className="w-9 h-9 shrink-0 rounded-xl bg-neutral-50 ring-1 ring-black/[0.06] flex items-center justify-center hover:bg-neutral-100 active:scale-95 transition cursor-pointer">
                <ArrowLeft className="w-4 h-4 text-neutral-700" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold text-neutral-900 tracking-tight truncate">会员资料与参数控制台</h1>
              <div className="flex items-center gap-1 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[10px] text-neutral-400 tabular-nums">上次同步 {lastSyncTime}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenCloudMonitor && (
              <button type="button" onClick={onOpenCloudMonitor} title="云监控"
                className="w-9 h-9 rounded-xl bg-neutral-50 ring-1 ring-black/[0.06] flex items-center justify-center hover:bg-neutral-100 active:scale-95 transition cursor-pointer">
                <Radio className="w-4 h-4 text-emerald-600 animate-pulse" />
              </button>
            )}
            <button onClick={handleSaveAndSync} disabled={isSyncing} className="inline-flex items-center gap-1.5 h-9 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 transition cursor-pointer disabled:opacity-70" id="top-sync-btn" type="button">
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? '同步中...' : '保存并下发'}</span>
            </button>
          </div>
        </header>

        {/* ===== 会员概要卡（毛玻璃 + 等级徽章 + 数据） ===== */}
        <section className="relative overflow-hidden bg-white/80 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.06] shadow-[0_10px_30px_-16px_rgba(17,24,39,0.28),inset_0_1px_0_rgba(255,255,255,0.9)] px-4 py-3.5" data-purpose="user-profile-summary">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#0b4a6f] via-emerald-500 to-emerald-300" />
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              <div className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-white bg-neutral-100 flex items-center justify-center shadow-sm">
                {avatar && /^(https?:|\/|data:)/.test(avatar) ? (
                  <img src={avatar} alt={nickname} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-2xl leading-none">{avatar || '🧑‍💻'}</span>
                )}
              </div>
              <span className="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-500 rounded-full flex items-center justify-center text-white ring-2 ring-white"><Check className="w-3 h-3 stroke-[3]" /></span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-extrabold text-neutral-900 truncate">{nickname || '张伟 (店长)'}</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <Award className="w-3 h-3" />BLACK ELITE
                </span>
              </div>
              <div className="text-[11px] text-neutral-500 tabular-nums truncate mt-1">{phone || '未绑定手机号'}</div>
              <div className="text-[10px] text-neutral-400 truncate mt-0.5">{bio}</div>
            </div>
            <div className="flex items-center gap-3 shrink-0 pl-3 border-l border-neutral-200/80">
              <div className="text-right">
                <div className="text-sm font-extrabold text-neutral-900 leading-none tabular-nums">¥{balance.toFixed(2)}</div>
                <div className="text-[10px] text-neutral-400 mt-1">账户余额</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-extrabold text-emerald-600 leading-none tabular-nums">{points}</div>
                <div className="text-[10px] text-neutral-400 mt-1">积分</div>
              </div>
            </div>
          </div>
        </section>

        {/* ===== 胶囊导航 ===== */}
        <nav className="bg-white/80 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.06] shadow-[0_10px_30px_-16px_rgba(17,24,39,0.28)] p-1.5 flex items-center gap-1 overflow-x-auto scrollbar-none" data-purpose="tab-navigator">
          {tabsList.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button key={t.id} type="button" data-tab={t.id} id={`tab-nav-${t.id}`} onClick={() => setActiveTab(t.id)}
                className={`flex-1 shrink-0 h-9 px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                  isActive ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20 font-bold' : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50'
                }`}>
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-neutral-400'}`} />
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* ===== 内容工作区 ===== */}
        <section className="bg-white/80 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.06] shadow-[0_10px_30px_-16px_rgba(17,24,39,0.28),inset_0_1px_0_rgba(255,255,255,0.9)] px-4 sm:px-5 py-5">

          {/* TAB 1: 基本资料 */}
          {activeTab === 'tab-profile' && (
            <div className="animate-in fade-in duration-normal space-y-5" id="tab-panel-profile">
              {/* 区块标题 */}
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 ring-1 ring-emerald-200/70 flex items-center justify-center shrink-0">
                  <User className="w-4.5 h-4.5 text-emerald-700" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-neutral-900">基本资料与数字身份</h3>
                  <p className="text-[11px] text-neutral-400 mt-0.5">用于站台识别、配送呼叫与电子小票出票人称呼</p>
                </div>
              </div>

              {/* 头像选择：浅灰底衬卡 */}
              <div className="rounded-xl bg-[#f8f9f7] ring-1 ring-black/[0.04] p-3.5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span className="text-xs font-bold text-neutral-800">数字头像</span>
                  </div>
                  <span className="text-[10px] text-neutral-400">{avatarPresets.length} 款可选</span>
                </div>
                <div className="flex flex-wrap gap-2.5" id="avatar-container">
                  {avatarPresets.map((icon, idx) => {
                    const isSelected = avatar === icon;
                    return (
                      <button key={icon} type="button" data-avatar-id={idx + 1} onClick={() => setAvatar(icon)}
                        className={`w-11 h-11 flex items-center justify-center rounded-xl text-2xl transition cursor-pointer ${
                          isSelected ? 'ring-2 ring-emerald-500 bg-white shadow-sm scale-105' : 'bg-white/70 ring-1 ring-black/[0.06] hover:ring-emerald-300 hover:bg-white'
                        }`}>
                        {icon}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 字段卡：键值行 */}
              <div className="rounded-xl ring-1 ring-black/[0.05] divide-y divide-neutral-100 overflow-hidden">
                {/* 昵称 */}
                <div className="flex items-center justify-between gap-4 px-3.5 py-3 hover:bg-neutral-50/60 transition">
                  <label className="flex items-center gap-2 text-xs font-bold text-neutral-700 shrink-0" htmlFor="nickname">
                    <span className="w-7 h-7 rounded-lg bg-sky-50 flex items-center justify-center"><User className="w-3.5 h-3.5 text-sky-600" /></span>
                    公开昵称
                  </label>
                  <div className="relative w-full max-w-[220px]">
                    <input id="nickname" type="text" value={nickname} maxLength={20} onChange={(e) => setNickname(e.target.value)} placeholder="输入您的称呼"
                      className="w-full h-9 px-3 pr-11 rounded-lg border border-neutral-200 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 text-xs text-neutral-900 outline-none transition tabular-nums shadow-inner shadow-black/[0.02]" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400 tabular-nums">{nickname.length}/20</span>
                  </div>
                </div>

                {/* 手机号 */}
                <div className="px-3.5 py-3 hover:bg-neutral-50/60 transition">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="w-7 h-7 rounded-lg bg-violet-50 flex items-center justify-center"><Smartphone className="w-3.5 h-3.5 text-violet-600" /></span>
                      <span className="text-xs font-bold text-neutral-700">绑定手机号</span>
                      {phone ? <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-0.5"><ShieldCheck className="w-3 h-3" />已验证</span>
                        : <span className="text-[10px] font-bold text-amber-600 flex items-center gap-0.5"><AlertCircle className="w-3 h-3" />未绑定</span>}
                    </div>
                    {!isBindOpen && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-neutral-500 tabular-nums">{phone ? (phone.slice(0, 3) + '****' + phone.slice(-4)) : '尚未绑定'}</span>
                        <button type="button" onClick={openBindPanel} className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 transition cursor-pointer shadow-sm">{phone ? '更换' : '去绑定'}</button>
                      </div>
                    )}
                  </div>
                  {phone && !isBindOpen && (
                    <button type="button" disabled={!userProfile.uid || isUnbinding} onClick={handleUnbindPhone} title={!userProfile.uid ? '当前为本地档案，暂不支持解绑' : undefined}
                      className={`mt-2 ml-9 text-[10px] underline underline-offset-2 disabled:opacity-40 disabled:cursor-not-allowed ${unbindConfirming ? 'font-bold text-amber-600' : 'text-neutral-400 hover:text-amber-600'}`}>
                      {isUnbinding ? '解绑中...' : unbindConfirming ? '确认解绑' : '解绑手机号'}
                    </button>
                  )}
                  {isBindOpen && (
                    <div className="mt-3 ml-9 rounded-xl border border-emerald-200 bg-emerald-50/30 p-3 space-y-2.5">
                      {phone && (
                        <div className="space-y-2 pb-2.5 border-b border-emerald-200/60">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-neutral-700">验证旧号 {phone.slice(0, 3)}****{phone.slice(-4)}</span>
                            {oldPhoneVerified && <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />已通过</span>}
                          </div>
                          {!oldPhoneVerified && (
                            <div className="flex flex-wrap items-center gap-2">
                              <input type="text" inputMode="numeric" maxLength={6} value={oldPhoneCode} onChange={(e) => setOldPhoneCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="旧号验证码"
                                className="w-32 h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs tabular-nums tracking-widest outline-none focus:border-emerald-500" />
                              <button type="button" disabled={oldPhoneCountdown > 0 || isSendingOldCode} onClick={handleSendOldCode} className="h-8 px-2.5 rounded-lg bg-white text-emerald-700 border border-emerald-300 text-[11px] font-bold disabled:opacity-40 cursor-pointer">{isSendingOldCode ? '发送中' : oldPhoneCountdown > 0 ? oldPhoneCountdown + 's' : '获取验证码'}</button>
                              <button type="button" disabled={isVerifyingOld} onClick={handleVerifyOldPhone} className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-[11px] font-bold disabled:opacity-40 cursor-pointer">{isVerifyingOld ? '校验中' : '验证'}</button>
                            </div>
                          )}
                        </div>
                      )}
                      <div className={`space-y-2 ${phone && !oldPhoneVerified ? 'opacity-40 pointer-events-none' : ''}`}>
                        <div className="flex flex-wrap items-center gap-2">
                          <input type="tel" inputMode="numeric" maxLength={11} value={bindPhone} onChange={(e) => setBindPhone(e.target.value.replace(/\D/g, '').slice(0, 11))} placeholder="11 位新手机号"
                            className="w-40 h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs tabular-nums outline-none focus:border-emerald-500" />
                          <button type="button" disabled={bindCountdown > 0 || isSendingBind} onClick={handleSendBindCode} className="h-8 px-2.5 rounded-lg bg-white text-emerald-700 border border-emerald-300 text-[11px] font-bold disabled:opacity-40 cursor-pointer">{isSendingBind ? '发送中' : bindCountdown > 0 ? bindCountdown + 's' : '获取验证码'}</button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input type="text" inputMode="numeric" maxLength={6} value={bindCode} onChange={(e) => setBindCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6 位验证码"
                            className="w-32 h-8 px-2.5 rounded-lg border border-neutral-200 bg-white text-xs tabular-nums tracking-widest outline-none focus:border-emerald-500" />
                          <button type="button" disabled={isBinding} onClick={handleConfirmBind} className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 disabled:opacity-40 cursor-pointer">{isBinding ? '校验中' : '确认绑定'}</button>
                          <button type="button" onClick={closeBindPanel} className="ml-auto text-[11px] text-neutral-400 hover:text-neutral-700 cursor-pointer">取消</button>
                        </div>
                      </div>
                      <p className="text-[10px] text-neutral-400 border-t border-emerald-200/60 pt-2">验证码 5 分钟有效 · 一个手机号仅可绑定一个账号</p>
                    </div>
                  )}
                </div>

                {/* 性别 */}
                <div className="flex items-center justify-between gap-4 px-3.5 py-3 hover:bg-neutral-50/60 transition">
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="w-7 h-7 rounded-lg bg-rose-50 flex items-center justify-center"><User className="w-3.5 h-3.5 text-rose-600" /></span>
                    <span className="text-xs font-bold text-neutral-700">性别称谓</span>
                  </div>
                  <div className="inline-flex rounded-lg bg-neutral-100 p-0.5">
                    {[{ val: 'secret', label: '保密' }, { val: 'male', label: '先生' }, { val: 'female', label: '女士' }].map((item) => (
                      <button key={item.val} type="button" onClick={() => setGender(item.val as any)}
                        className={`h-7 px-3 rounded-md text-[11px] font-bold cursor-pointer transition ${gender === item.val ? 'bg-white text-emerald-700 shadow-xs' : 'text-neutral-500 hover:text-neutral-800'}`}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 生日 */}
                <div className="flex items-center justify-between gap-4 px-3.5 py-3 hover:bg-neutral-50/60 transition">
                  <label className="flex items-center gap-2 text-xs font-bold text-neutral-700 shrink-0" htmlFor="birthday">
                    <span className="w-7 h-7 rounded-lg bg-amber-50 flex items-center justify-center"><Calendar className="w-3.5 h-3.5 text-amber-600" /></span>
                    生日
                  </label>
                  <div className="relative w-full max-w-[220px]">
                    <input id="birthday" type="text" value={birthday} onChange={(e) => setBirthday(e.target.value)} placeholder="YYYY/MM/DD"
                      className="w-full h-9 px-3 pr-8 rounded-lg border border-neutral-200 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 text-xs text-neutral-900 outline-none transition tabular-nums shadow-inner shadow-black/[0.02]" />
                    <Calendar className="w-3.5 h-3.5 text-neutral-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* 签名 */}
                <div className="flex items-start justify-between gap-4 px-3.5 py-3 hover:bg-neutral-50/60 transition">
                  <div className="shrink-0 pt-1.5 flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-sky-50 flex items-center justify-center"><Edit2 className="w-3.5 h-3.5 text-sky-600" /></span>
                    <div>
                      <label className="text-xs font-bold text-neutral-700" htmlFor="bio">个性签名</label>
                      <div className="text-[10px] text-neutral-400 tabular-nums mt-1">{bio.length}/60</div>
                    </div>
                  </div>
                  <textarea id="bio" rows={3} value={bio} maxLength={60} onChange={(e) => setBio(e.target.value)} placeholder="写点什么..."
                    className="w-full max-w-[280px] p-2.5 rounded-lg border border-neutral-200 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 text-xs text-neutral-900 outline-none transition resize-none shadow-inner shadow-black/[0.02]" />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 就餐偏好 */}
          {activeTab === 'tab-preference' && (
            <div className="animate-in fade-in duration-normal space-y-5" id="tab-panel-preference">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 ring-1 ring-amber-200/70 flex items-center justify-center shrink-0">
                  <Sliders className="w-4.5 h-4.5 text-amber-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-extrabold text-neutral-900">就餐偏好与出餐策略</h3>
                  <p className="text-[11px] text-neutral-400 mt-0.5">让厨房提前知道你的口味，每单都不必重复叮嘱</p>
                </div>
                <button type="button" onClick={handleResetToInitial} className="h-8 px-3 shrink-0 rounded-lg bg-neutral-50 ring-1 ring-black/[0.06] text-[11px] font-bold text-neutral-500 hover:text-neutral-800 cursor-pointer">恢复默认</button>
              </div>

              <div className="rounded-xl bg-[#f8f9f7] ring-1 ring-black/[0.04] p-3.5">
                <div className="flex items-center gap-1.5 mb-3"><Flame className="w-3.5 h-3.5 text-amber-500" /><span className="text-xs font-bold text-neutral-800">默认辣度基准</span></div>
                <div className="grid grid-cols-4 gap-2">
                  {[{ id: 'none', label: '免辣' }, { id: 'mild', label: '微辣' }, { id: 'medium', label: '中辣' }, { id: 'hot', label: '重辣' }].map((item) => {
                    const isSel = spiciness === item.id;
                    return (
                      <button key={item.id} type="button" onClick={() => setSpiciness(item.id as any)}
                        className={`h-10 rounded-lg text-[11px] font-bold cursor-pointer transition ${isSel ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20' : 'bg-white text-neutral-600 ring-1 ring-black/[0.06] hover:ring-emerald-300'}`}>
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl ring-1 ring-black/[0.05] divide-y divide-neutral-100 overflow-hidden">
                {[
                  { icon: Leaf, color: 'text-emerald-600', bg: 'bg-emerald-50', title: '低碳就餐（免一次性餐具）', sub: '每次点单 +5 积分', val: ecoMode, set: () => setEcoMode(!ecoMode) },
                  { icon: Tag, color: 'text-violet-600', bg: 'bg-violet-50', title: '自动选用最优满减券', sub: '省心立减，始终应用最大优惠', val: autoCoupons, set: () => setAutoCoupons(!autoCoupons) },
                  { icon: BellOff, color: 'text-sky-600', bg: 'bg-sky-50', title: '免电话打扰', sub: '仅短信或雷达提醒，骑手不主动来电', val: silentCall, set: () => setSilentCall(!silentCall) }
                ].map((row) => {
                  const Icon = row.icon;
                  return (
                    <div key={row.title} className="flex items-center justify-between gap-4 px-3.5 py-3 hover:bg-neutral-50/60 transition">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-8 h-8 rounded-lg ${row.bg} flex items-center justify-center shrink-0`}><Icon className={`w-4 h-4 ${row.color}`} /></span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-neutral-800 truncate">{row.title}</div>
                          <div className="text-[10px] text-neutral-400 mt-0.5">{row.sub}</div>
                        </div>
                      </div>
                      <button type="button" onClick={row.set} aria-label={row.title}
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${row.val ? 'bg-emerald-600' : 'bg-neutral-300'}`}>
                        <div className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${row.val ? 'translate-x-5' : 'translate-x-0'}`} />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-[#f8f9f7] ring-1 ring-black/[0.04] p-3.5">
                <div className="flex items-center gap-1.5 mb-3"><Tag className="w-3.5 h-3.5 text-amber-500" /><span className="text-xs font-bold text-neutral-800">忌口标签</span><span className="text-[10px] text-neutral-400">点击快速添加</span></div>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {dietaryPresets.map((tag) => {
                    const isIncluded = dietaryNotes.includes(tag);
                    return (
                      <button key={tag} type="button" onClick={() => handleToggleDietaryTag(tag)}
                        className={`text-[11px] px-2.5 py-1 rounded-full border font-semibold cursor-pointer transition ${isIncluded ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-neutral-600 border-neutral-200 hover:border-emerald-300'}`}>
                        {tag}
                      </button>
                    );
                  })}
                </div>
                <input id="dietary-notes" type="text" value={dietaryNotes} onChange={(e) => setDietaryNotes(e.target.value)} placeholder="其他过敏原或备注"
                  className="w-full h-9 px-3 rounded-lg border border-neutral-200 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 text-xs text-neutral-900 outline-none transition shadow-inner shadow-black/[0.02]" />
              </div>
            </div>
          )}

          {/* TAB 3: 常用地址 */}
          {activeTab === 'tab-address' && (
            <div className="animate-in fade-in duration-normal space-y-5" id="tab-panel-address">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-50 ring-1 ring-sky-200/70 flex items-center justify-center shrink-0">
                  <MapPin className="w-4.5 h-4.5 text-sky-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-extrabold text-neutral-900">常用送达地址簿</h3>
                  <p className="text-[11px] text-neutral-400 mt-0.5">共 {addresses.length} 处 · 双向同步至车载 GPS 与骑手调度台</p>
                </div>
                <button type="button" id="btn-add-address" onClick={() => { setIsAddingAddress(true); setEditingAddress(null); setAddrName(nickname); setAddrPhone(phone); setAddrLocation(''); setAddrHouseNumber(''); setAddrDetail(''); setAddrRemarks(''); setAddrLat(31.2435); setAddrLng(121.469); }}
                  className="h-9 px-3.5 shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center rounded-xl cursor-pointer shadow-sm shadow-emerald-600/20"><Plus className="w-3.5 h-3.5 mr-1" />新增地址</button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {([
                  { key: 'all', label: '全部' }, { key: '公司', label: '写字楼' }, { key: '家', label: '住宅' }, { key: '学校', label: '高校' }, { key: '其他', label: '临时' }
                ] as const).map((item) => (
                  <button key={item.key} type="button" onClick={() => setAddressTagFilter(item.key as any)}
                    className={`h-8 px-3.5 rounded-full text-[11px] font-bold border cursor-pointer whitespace-nowrap transition ${addressTagFilter === item.key ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'bg-white text-neutral-600 border-neutral-200 hover:border-emerald-300'}`}>
                    {item.label}
                  </button>
                ))}
                <div className="relative ml-auto w-40">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input type="text" value={addressSearchQuery} onChange={(e) => setAddressSearchQuery(e.target.value)} placeholder="搜索地址..."
                    className="w-full h-8 pl-8 pr-3 rounded-full bg-white border border-neutral-200 text-[11px] outline-none focus:border-emerald-500" />
                </div>
              </div>

              {/* 内联表单 */}
              {(isAddingAddress || editingAddress) && (
                <div className="p-4 rounded-xl bg-[#f8f9f7] ring-1 ring-emerald-200 space-y-3 animate-in fade-in duration-fast">
                  <div className="flex items-center justify-between pb-3 border-b border-emerald-200/60">
                    <span className="text-xs font-extrabold text-neutral-900 flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-600" />{editingAddress ? '编辑送达地址' : '录入新地址'}</span>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={handleSimulateGpsAutofill} className="h-8 px-2.5 rounded-lg bg-white border border-neutral-200 text-[10px] font-bold text-neutral-600 cursor-pointer flex items-center gap-1"><Crosshair className="w-3 h-3" />GPS 演示</button>
                      <button type="button" onClick={() => { setIsAddingAddress(false); setEditingAddress(null); }} className="text-neutral-400 hover:text-neutral-700 cursor-pointer p-1"><X className="w-4 h-4" /></button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { label: '联系人', val: addrName, set: setAddrName, ph: '收货人姓名' },
                      { label: '手机号', val: addrPhone, set: setAddrPhone, ph: '联系电话' },
                      { label: '建筑/商圈', val: addrLocation, set: setAddrLocation, ph: '例: 静安大悦城南座' },
                      { label: '门牌号', val: addrHouseNumber, set: setAddrHouseNumber, ph: '例: 南座8楼801室' },
                      { label: '详细街道', val: addrDetail, set: setAddrDetail, ph: '例: 西藏北路166号' },
                      { label: '交接备注', val: addrRemarks, set: setAddrRemarks, ph: '例: 放前台外卖架' }
                    ].map((f) => (
                      <div key={f.label}>
                        <label className="block text-[11px] font-bold text-neutral-600 mb-1">{f.label}</label>
                        <input type="text" value={f.val} onChange={(e) => f.set(e.target.value)} placeholder={f.ph}
                          className="w-full h-9 px-3 rounded-lg border border-neutral-200 bg-white text-xs outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 shadow-inner shadow-black/[0.02]" />
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-neutral-600">类别</span>
                    {(['公司', '家', '学校', '其他'] as const).map((tag) => (
                      <button key={tag} type="button" onClick={() => setAddrTag(tag)} className={`h-8 px-3 rounded-lg text-[11px] font-bold border cursor-pointer ${addrTag === tag ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-neutral-600 border-neutral-200'}`}>{tag}</button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] text-neutral-400 flex items-center gap-1"><Compass className="w-3 h-3" />快速导入</span>
                    {PRESET_DISTRICT_ADDRESSES.map((preset, idx) => (
                      <button key={idx} type="button" onClick={() => handleApplyPreset(preset)} title={preset.address}
                        className="text-[10px] px-2 py-1 rounded-full bg-white border border-neutral-200 text-neutral-500 hover:text-emerald-700 hover:border-emerald-300 cursor-pointer truncate max-w-[120px]">{preset.address}</button>
                    ))}
                  </div>
                  {addrLat && addrLng && <div className="text-[10px] text-neutral-500 flex items-center gap-1.5 tabular-nums"><Navigation className="w-3 h-3 text-emerald-600" />GPS {addrLat.toFixed(4)}°N, {addrLng.toFixed(4)}°E</div>}
                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-emerald-200/60">
                    <button type="button" onClick={() => { setIsAddingAddress(false); setEditingAddress(null); }} className="h-9 px-4 rounded-lg bg-white border border-neutral-300 text-neutral-700 text-[11px] font-bold cursor-pointer">取消</button>
                    <button type="button" id="btn-confirm-save-addr" onClick={handleSaveAddress} className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer shadow-sm">保存地址</button>
                  </div>
                </div>
              )}

              {/* 地址网格 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" id="address-list-container">
                {filteredAddresses.map((addr, idx) => {
                  const isDef = !!addr.isDefault;
                  return (
                    <div key={addr.id} id={`address-card-${addr.id}`} className={`rounded-xl p-3.5 transition flex flex-col gap-2.5 ${isDef ? 'bg-emerald-50/40 ring-1 ring-emerald-300' : 'bg-white ring-1 ring-black/[0.06] hover:ring-emerald-200'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${addr.tag === '公司' ? 'bg-neutral-900 text-white' : addr.tag === '家' ? 'bg-emerald-100 text-emerald-700' : 'bg-neutral-100 text-neutral-600'}`}>{addr.tag}</span>
                          {isDef && <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-0.5"><Check className="w-3 h-3 stroke-[3]" />默认</span>}
                        </div>
                        <span className="text-[10px] text-neutral-400 tabular-nums">{addr.latitude ? addr.latitude.toFixed(2) + '°N' : ''}</span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-neutral-900 truncate">{addr.address}</div>
                          <div className="text-[11px] text-neutral-500 mt-0.5">{addr.detail}{addr.houseNumber ? ' · ' + addr.houseNumber : ''}</div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-2.5 border-t border-black/[0.06]">
                        <span className="text-[10px] text-neutral-500 truncate"><span className="font-bold text-neutral-700">{addr.name}</span> · <span className="tabular-nums">{addr.phone}</span></span>
                        <div className="flex items-center gap-1 shrink-0">
                          {!isDef && <button type="button" onClick={() => handleSetDefaultAddress(addr.id)} className="text-[10px] px-2 py-1 rounded-lg bg-white ring-1 ring-black/[0.08] text-neutral-600 hover:text-emerald-700 cursor-pointer">默认</button>}
                          <button type="button" onClick={() => handleSimulateRadarCheck(addr)} className="p-1.5 rounded-lg bg-white ring-1 ring-black/[0.08] text-neutral-500 hover:text-emerald-700 cursor-pointer" title="雷达测距"><Crosshair className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => handleCopyAddressInfo(addr)} className="p-1.5 rounded-lg bg-white ring-1 ring-black/[0.08] text-neutral-500 hover:text-emerald-700 cursor-pointer" title="复制"><Copy className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => { setEditingAddress(addr); setIsAddingAddress(false); setAddrName(addr.name); setAddrPhone(addr.phone); setAddrTag(addr.tag); setAddrLocation(addr.address); setAddrHouseNumber(addr.houseNumber || ''); setAddrDetail(addr.detail); setAddrRemarks(addr.remarks || ''); setAddrLat(addr.latitude); setAddrLng(addr.longitude); }} className="p-1.5 rounded-lg bg-white ring-1 ring-black/[0.08] text-neutral-500 hover:text-emerald-700 cursor-pointer" title="编辑"><Edit2 className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => { if (window.confirm(`确定移除常用地址【${addr.address}】？`)) handleDeleteAddress(addr.id); }} className="p-1.5 rounded-lg bg-white ring-1 ring-black/[0.08] text-neutral-400 hover:text-rose-600 cursor-pointer" title="删除"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div onClick={() => { setIsAddingAddress(true); setEditingAddress(null); setAddrName(nickname); setAddrPhone(phone); setAddrLocation(''); setAddrHouseNumber(''); setAddrDetail(''); setAddrRemarks(''); setAddrLat(31.2435); setAddrLng(121.469); }}
                  className="border-2 border-dashed border-neutral-300 hover:border-emerald-500 hover:bg-emerald-50/30 rounded-xl flex flex-col items-center justify-center p-5 min-h-[130px] cursor-pointer group">
                  <div className="w-10 h-10 rounded-xl bg-white ring-1 ring-black/[0.08] flex items-center justify-center text-neutral-400 group-hover:bg-emerald-600 group-hover:text-white group-hover:ring-emerald-600 transition"><Plus className="w-5 h-5" /></div>
                  <span className="text-[11px] font-bold text-neutral-600 mt-2.5">新增送达地址</span>
                </div>
              </div>

              {filteredAddresses.length === 0 && (
                <div id="address-empty-state" className="flex flex-col items-center py-10 text-center">
                  <MapPin className="w-7 h-7 text-neutral-300 mb-2" />
                  <span className="text-xs text-neutral-500 font-bold">未匹配到地址</span>
                  <button type="button" onClick={() => { setAddressSearchQuery(''); setAddressTagFilter('all'); }} className="mt-2 text-[11px] text-emerald-700 font-bold cursor-pointer">重置筛选</button>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: 安全凭据 */}
          {activeTab === 'tab-security' && (
            <div className="animate-in fade-in duration-normal space-y-5" id="tab-panel-security">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-violet-50 ring-1 ring-violet-200/70 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4.5 h-4.5 text-violet-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-extrabold text-neutral-900">安全凭据与硬件指纹</h3>
                  <p className="text-[11px] text-neutral-400 mt-0.5">芯片级密钥防重放，保护账号安全</p>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />防御生效中</span>
              </div>
              <div className="rounded-xl ring-1 ring-black/[0.05] divide-y divide-neutral-100 overflow-hidden">
                <div className="flex items-center justify-between gap-4 px-3.5 py-3.5">
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center"><Fingerprint className="w-4 h-4 text-emerald-600" /></span>
                    <span className="text-xs font-bold text-neutral-700">云端唯一 UID</span>
                  </div>
                  <span className="text-xs text-neutral-600 tabular-nums truncate max-w-[220px]">merchant_{phone}</span>
                </div>
                <div className="flex items-center justify-between gap-4 px-3.5 py-3.5">
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="w-8 h-8 rounded-lg bg-violet-50 flex items-center justify-center"><KeyRound className="w-4 h-4 text-violet-600" /></span>
                    <span className="text-xs font-bold text-neutral-700">硬件签名令牌</span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs text-neutral-600 tabular-nums truncate max-w-[190px]">{hwToken}</span>
                    <button type="button" onClick={() => { navigator.clipboard.writeText(hwToken); toast.info('复制成功', '硬件 Token 已复制到剪贴板'); }} className="p-1.5 rounded-lg text-neutral-400 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer" title="复制"><Copy className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 px-3.5 py-3.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center shrink-0"><KeyRound className="w-4 h-4 text-amber-600" /></span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-neutral-800">重新签发凭证</div>
                      <div className="text-[10px] text-neutral-400 mt-0.5">更换设备或重装系统后使用</div>
                    </div>
                  </div>
                  <button type="button" id="reissue-key-btn" onClick={handleReissueKey} className="h-9 px-4 shrink-0 rounded-xl bg-white ring-1 ring-black/[0.08] hover:ring-emerald-400 hover:text-emerald-700 text-[11px] font-bold text-neutral-800 cursor-pointer shadow-xs">重新签发</button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: 财务对账 */}
          {activeTab === 'tab-finance' && (
            <div className="animate-in fade-in duration-normal space-y-5" id="tab-panel-finance">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 ring-1 ring-emerald-200/70 flex items-center justify-center shrink-0">
                  <Wallet className="w-4.5 h-4.5 text-emerald-700" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-neutral-900">财务账户与流水快照</h3>
                  <p className="text-[11px] text-neutral-400 mt-0.5">近 30 天结算流水 · 实时对账</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="p-4 rounded-xl bg-gradient-to-br from-neutral-50 to-white ring-1 ring-black/[0.06] text-center"><div className="text-[10px] text-neutral-400 font-bold">可用余额</div><div className="text-xl font-black text-neutral-900 leading-tight tabular-nums mt-1.5">¥{balance.toFixed(2)}</div></div>
                <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-50 to-white ring-1 ring-emerald-200/70 text-center"><div className="text-[10px] text-emerald-600/70 font-bold">尊享积分</div><div className="text-xl font-black text-emerald-600 leading-tight tabular-nums mt-1.5">{points}</div></div>
                <div className="p-4 rounded-xl bg-gradient-to-br from-sky-50 to-white ring-1 ring-sky-200/70 text-center"><div className="text-[10px] text-sky-600/70 font-bold">待清算</div><div className="text-xl font-black text-sky-600 leading-tight tabular-nums mt-1.5">¥0.00</div></div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {[{ key: 'all', label: '全部流水' }, { key: 'recharge', label: '在线充值' }, { key: 'expense', label: '外送扣款' }, { key: 'points', label: '积分奖励' }].map((f) => (
                  <button key={f.key} type="button" onClick={() => setFinanceFilter(f.key as any)} className={`h-8 px-3.5 rounded-full text-[11px] font-bold cursor-pointer whitespace-nowrap transition ${financeFilter === f.key ? 'bg-emerald-600 text-white shadow-sm' : 'bg-white text-neutral-600 ring-1 ring-black/[0.06] hover:ring-emerald-300'}`}>{f.label}</button>
                ))}
              </div>
              <div className="space-y-2.5">
                {filteredFinancialRecords.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white ring-1 ring-black/[0.05]">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.type === 'recharge' ? 'bg-emerald-50 text-emerald-600' : item.type === 'points' ? 'bg-violet-50 text-violet-600' : 'bg-neutral-100 text-neutral-500'}`}><CreditCard className="w-4 h-4" /></div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-neutral-900 truncate">{item.title}</div>
                        <div className="text-[10px] text-neutral-400 mt-0.5">{item.sub} · {item.time}</div>
                      </div>
                    </div>
                    <span className={`text-sm font-black tabular-nums shrink-0 ${item.amount.startsWith('+') ? 'text-emerald-600' : 'text-neutral-900'}`}>{item.amount}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 底部收尾 */}
        <div className="flex items-center justify-center gap-2 pt-1 pb-2 text-[10px] text-neutral-400">
          <ShieldCheck className="w-3 h-3 text-emerald-500" />
          <span>资料变更将同步下发至 POS 终端与云端档案</span>
        </div>
      </div>
    </div>
  );
};
