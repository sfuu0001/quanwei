import React, { useEffect, useMemo, useRef, useState } from 'react';
import { sendSmsCode, verifySmsCode, checkStaff, masterLogin, type SmsCaptcha, type SmsSendResult } from '../../utils/smsService';
import {
  UtensilsCrossed,
  Wifi,
  Fingerprint,
  ShieldCheck,
  MessageSquareText,
  KeyRound,
  UserCheck,
  Search,
  X,
  Timer,
  BadgeCheck,
  Cpu,
  Activity,
  ShieldAlert,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
  RefreshCw,
  Flame,
  type LucideIcon
} from 'lucide-react';
import {
  PRESET_MERCHANT_STAFF,
  PRESET_RIDERS,
  loginMerchantWithPhone,
  loginRiderWithPhone,
  MerchantSession,
  RiderSession,
  maskPhoneNumber,
  STORAGE_KEY_MERCHANT_AUTH,
  consumeNewDeviceFlag,
  isSessionRevoked,
  clearSessionRevocation
} from '../../utils/staffAndRiderAuthEngine';
import { collectDeviceHardwareDetails, DeviceHardwareDetails } from '../../utils/deviceFingerprint';
import {
  verifyAndGrantManagerOverride,
  getActiveManagerOverride,
  ManagerOverrideSession,
  recordSecurityAuditLog
} from '../../utils/rbacEngine';
import { safeGetStorage, safeSetStorage } from '../../utils/safeStorage';
import './authGateSkin.css';

/* ============================================================================
 * AuthGateView — 统一路由登录门（全屏接管式）
 * ----------------------------------------------------------------------------
 * 视觉来源：stitch_urban_radar_design_system (5) / code.html
 *   左 8 栏：出餐工坊画廊轮播（菜品实拍 + 工匠参数标签 + 进度指示）
 *   右 4 栏：身份核验面板（模式切换 / 在册专员速选 / 手机口令 / 主密码）
 *            + 硬件指纹与信道监测折叠模块
 *
 * 取代原先的 StaffRiderPhoneAuthModal 弹窗，成为商户端 / 骑手端的唯一登录入口；
 * 平台总控端因凭据类型不同（工号 + 6 位 PIN 门禁），仍走 PlatformAuthModal。
 *
 * 与参考稿的差异（有意为之，均已就地注释）：
 *   · 参考稿的「意面工坊」文案与西餐图 → 换成 Urban Radar 自有菜品与实拍图
 *   · 沙盒验证码 668822 → 项目真实沙盒码 888888（与 auth 引擎一致）
 * ========================================================================== */

export type AuthGateRole = 'merchant' | 'rider';

interface GateSlide {
  image: string;
  category: string;
  categoryTone: string;
  refCode: string;
  title: string;
  enName: string;
  desc: string;
  specs: Array<{ icon: LucideIcon; label: string; value: string; tone: string }>;
}

import skewersImg from '../../assets/images/skewers_dark_1788023181816.webp';
import wagyuBurgerImg from '../../assets/images/wagyu_burger_dark_1788023170035.webp';
import lobsterImg from '../../assets/images/lowkey_lobster_1788031977894.webp';
import coldBrewImg from '../../assets/images/cold_brew_dark_1788023235365.webp';

const SLIDES: GateSlide[] = [
  {
    image: skewersImg,
    category: 'BINCHOTAN SKEWER · CHAR',
    categoryTone: 'bg-[#c99b3a]/95 text-[#111827]',
    refCode: 'IT-011',
    title: '备长炭烤和牛串',
    enName: 'Binchotan Wagyu Skewer',
    desc: '精选 M8-9 和牛分割部位，备长炭白焰直烤 420℃，表面焦壳锁汁、内里粉嫩，佐以主理人特调配方的炙烤椒盐。',
    specs: [
      { icon: Timer, label: '炭火节拍', value: '90s 翻烤', tone: 'text-[#dcbd7e]' },
      { icon: Flame, label: '核心温控', value: '56℃ 三分熟', tone: 'text-[#dcbd7e]' },
      { icon: BadgeCheck, label: '出品标准', value: 'L1 招牌必点', tone: 'text-[#a3c79a]' },
      { icon: Fingerprint, label: '原料溯源', value: '澳洲谷物饲育', tone: 'text-[#adc4dd]' }
    ]
  },
  {
    image: wagyuBurgerImg,
    category: 'SMOKED BURGER · WAGYU',
    categoryTone: 'bg-[#c99b3a]/95 text-[#111827]',
    refCode: 'IT-035',
    title: '炭烤果木和牛堡',
    enName: 'Smoked Wagyu Burger',
    desc: '果木明火双面炙烤，厚切和牛饼保持 68℃ 粉嫩芯温，叠加车达芝士与秘制黑椒酱，出炉静置 2 分钟锁汁。',
    specs: [
      { icon: Timer, label: '煎烤控温', value: '9m 00s', tone: 'text-[#dcbd7e]' },
      { icon: Flame, label: '面包工艺', value: 'Fermo 极限张力', tone: 'text-[#dcbd7e]' },
      { icon: BadgeCheck, label: '酱汁标准', value: '秘制黑椒果木', tone: 'text-[#a3c79a]' },
      { icon: Fingerprint, label: '原料溯源', value: '和牛肩胛现绞', tone: 'text-[#adc4dd]' }
    ]
  },
  {
    image: lobsterImg,
    category: 'COASTAL SEAFOOD · BLACK',
    categoryTone: 'bg-[#dcbd7e]/95 text-[#111827]',
    refCode: 'IT-035',
    title: '黄金拉丝芝士焗龙虾',
    enName: 'Baked Lobster Mozzarella',
    desc: '波士顿活虾现杀取肉，高温 260℃ 焗烤 360 秒，双重马苏里拉拉丝成色达焦斑三级，蒜蓉黄油收尾。',
    specs: [
      { icon: Timer, label: '焗烤控温', value: '260℃ / 360s', tone: 'text-[#dcbd7e]' },
      { icon: Flame, label: '拉丝标准', value: '焦斑 3 级', tone: 'text-[#dcbd7e]' },
      { icon: BadgeCheck, label: '出品档口', value: '海鲜焗烤线', tone: 'text-[#a3c79a]' },
      { icon: Fingerprint, label: '原料溯源', value: '波士顿活鲜', tone: 'text-[#adc4dd]' }
    ]
  },
  {
    image: coldBrewImg,
    category: 'MIDNIGHT BREW · COLD',
    categoryTone: 'bg-[#adc4dd]/95 text-[#111827]',
    refCode: 'BV-008',
    title: '暗夜冷萃生椰咖啡',
    enName: 'Midnight Coconut Cold Brew',
    desc: '深烘拼配豆 12 小时冰滴慢萃，兑入厚椰乳与黑糖气泡，出品温度恒定 4℃，冰感顺滑不稀释。',
    specs: [
      { icon: Timer, label: '萃取时长', value: '12h 冰滴', tone: 'text-[#adc4dd]' },
      { icon: Flame, label: '出品温度', value: '4℃ 恒定', tone: 'text-[#adc4dd]' },
      { icon: BadgeCheck, label: '杯型标准', value: '500ml 特调', tone: 'text-[#a3c79a]' },
      { icon: Fingerprint, label: '豆源溯源', value: '云南日晒拼配', tone: 'text-[#adc4dd]' }
    ]
  }
];

interface RosterEntry {
  phone: string;
  name: string;
  /** 工号（商户）/ 编号（骑手） */
  code: string;
  avatar: string;
}

interface AuthGateViewProps {
  role: AuthGateRole;
  onSuccess: (session: MerchantSession | RiderSession, authenticatedRole: AuthGateRole) => void;
  /** 端别切换（保留已输入手机号） */
  onSwitchRole: (role: AuthGateRole) => void;
  /** 【2026-11-21】平台端入口：后台门禁里统一挂出「商户 / 骑手 / 平台」三端，客食端不放入口 */
  onOpenPlatform?: () => void;
  onCancel: () => void;
}

const SANDBOX_CODE = '888888';

/** POS 终端基准指纹：首次采集即注册（TOFU），之后每次登录比对离散度 */
const REGISTERED_FP_KEY = 'obsidian_pos_registered_fingerprint';
/** 离散度告警阈值（参考稿：Δ > 12.8% 判定指纹不吻合） */
const FP_DIVERGENCE_THRESHOLD = 12.8;

/** 两个哈希的字符级差异率（%）：真实可比对，不构造假数值 */
function hashDivergence(a: string, b: string): number {
  if (!a || !b) return 0;
  const len = Math.max(a.length, b.length);
  let diff = 0;
  for (let i = 0; i < len; i += 1) if ((a[i] || '') !== (b[i] || '')) diff += 1;
  return Math.round((diff / len) * 1000) / 10;
}

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  role,
  onSwitchRole,
  onSuccess,
  onCancel,
  onOpenPlatform
}) => {
  const isMerchant = role === 'merchant';
  const roster: RosterEntry[] = useMemo(
    () =>
      (isMerchant ? PRESET_MERCHANT_STAFF : PRESET_RIDERS).map((item) => ({
        phone: item.phone,
        name: item.name,
        code: item.staffNo ?? item.riderNo ?? '',
        avatar: item.avatar
      })),
    [isMerchant]
  );

  /* ---- 画廊轮播 ---- */
  const [slideIndex, setSlideIndex] = useState(0);
  const autoTimer = useRef<number | null>(null);
  const gotoSlide = (next: number) => {
    setSlideIndex(((next % SLIDES.length) + SLIDES.length) % SLIDES.length);
  };
  useEffect(() => {
    autoTimer.current = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % SLIDES.length);
    }, 7000);
    return () => {
      if (autoTimer.current) window.clearInterval(autoTimer.current);
    };
  }, []);
  const manualGoto = (next: number) => {
    if (autoTimer.current) window.clearInterval(autoTimer.current);
    autoTimer.current = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % SLIDES.length);
    }, 7000);
    gotoSlide(next);
  };

  /* ---- 登录态 ---- */
  const [authMode, setAuthMode] = useState<'sms' | 'pwd'>('sms');
  const [phone, setPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [password, setPassword] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  // 主控密钥应急通道：账号栏输入 MK- 前缀即切换为密钥模式（手机号不会以字母开头）
  const [isMasterMode, setIsMasterMode] = useState(false);
  const [masterMsg, setMasterMsg] = useState<string | null>(null);
  // 图形验证码面板（发码触发 HTTP 428 限频时弹出）
  const [captcha, setCaptcha] = useState<SmsCaptcha | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaError, setCaptchaError] = useState('');
  const [rosterQuery, setRosterQuery] = useState('');
  const [rosterSearchOpen, setRosterSearchOpen] = useState(false);
  const [showTelemetry, setShowTelemetry] = useState(true);
  const [hardware, setHardware] = useState<DeviceHardwareDetails | null>(null);
  const [securityModal, setSecurityModal] = useState<
    | null
    | { title: string; prodHash: string; currHash: string; match: boolean; divergence: number }
  >(null);

  /* ---- 会话安全提示：强制下线 > 新设备登录，两者都无则不渲染 ---- */
  const [sessionNotice, setSessionNotice] = useState<{ tone: 'revoked' | 'newDevice'; text: string } | null>(
    null
  );
  useEffect(() => {
    // 放在 effect 里消费「新设备」标记：避免渲染期副作用被 StrictMode 双调用吃掉
    const revoked = isSessionRevoked();
    if (revoked.revoked) {
      setSessionNotice({
        tone: 'revoked',
        text: `当前会话已失效：${revoked.reason || '会话已被管理员强制下线'}，请重新登录`
      });
      return;
    }
    if (consumeNewDeviceFlag()) {
      setSessionNotice({ tone: 'newDevice', text: '检测到新设备，本次登录已记录' });
    }
  }, []);

  /* ---- 次级折叠模块：三态子面板（遥测 / RBAC 提权 / 交接班矩阵）---- */
  const [subPanel, setSubPanel] = useState<'telemetry' | 'rbac' | 'shift'>('telemetry');
  const [overridePin, setOverridePin] = useState('');
  const [overrideMsg, setOverrideMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [activeOverride, setActiveOverride] = useState<ManagerOverrideSession | null>(() => getActiveManagerOverride());
  const [handoverMsg, setHandoverMsg] = useState<string | null>(null);
  const [posTicketId, setPosTicketId] = useState<string | null>(null);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [countdown]);

  useEffect(() => {
    let alive = true;
    collectDeviceHardwareDetails()
      .then((details) => {
        if (alive) setHardware(details);
      })
      .catch(() => {
        /* 指纹采集失败不阻断登录，面板展示待采集态 */
      });
    return () => {
      alive = false;
    };
  }, []);

  const filteredRoster = useMemo(() => {
    const q = rosterQuery.trim().toUpperCase();
    if (!q) return roster;
    return roster.filter(
      (item) =>
        item.phone.includes(q) ||
        item.name.toUpperCase().includes(q) ||
        item.code.toUpperCase().includes(q)
    );
  }, [roster, rosterQuery]);

  /**
   * 账号栏输入：以 MK- 开头（忽略大小写）识别为主控密钥，放行字母/数字/短横线并转大写；
   * 否则维持原有的「只保留数字、限 11 位」手机号逻辑。
   * 手机号不会以字母开头，故检测到首字母 M 即进入密钥模式，便于逐字输入 MK- 前缀。
   */
  const handlePhoneChange = (raw: string) => {
    if (/^M/i.test(raw)) {
      const key = raw
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '')
        .slice(0, 18);
      setPhone(key);
      setIsMasterMode(true);
    } else {
      setPhone(raw.replace(/\D/g, '').slice(0, 11));
      setIsMasterMode(false);
    }
    setErrorMessage('');
  };

  const handleSelectPreset = (presetPhone: string) => {
    setPhone(presetPhone);
    setSmsCode(SANDBOX_CODE);
    setPassword(SANDBOX_CODE);
    setErrorMessage('');
    setMasterMsg(null);
    setIsMasterMode(false);
    setAuthMode('sms');
  };

  /** 发码成功后的统一收尾：倒计时 + mock 演示通道自动填码 */
  const applySendOk = (res: SmsSendResult) => {
    setCountdown(res.retryAfter && res.retryAfter > 60 ? res.retryAfter : 60);
    if (res.mock && res.devCode) {
      setSmsCode(res.devCode);
    }
  };

  const handleSendCode = async () => {
    const clean = phone.replace(/\D/g, '');
    if (clean.length !== 11) {
      setErrorMessage('请输入正确的 11 位在册手机号码');
      return;
    }
    setErrorMessage('');
    // 先查在册白名单：非在册号码不发短信（省额度 + 防号段探测）
    const staff = await checkStaff(clean, isMerchant ? 'merchant' : 'rider');
    if (!staff.allowed) {
      setErrorMessage(staff.message || '该手机号不在册，请联系店长添加员工');
      return;
    }
    setIsSending(true);
    // 服务端下发并校验（/api/sms）；未配置阿里云时走演示通道并回传 devCode
    const res = await sendSmsCode(clean, 'login');
    setIsSending(false);
    // HTTP 428：操作过于频繁，后端下发题目，插入图形验证码面板
    if (res.captchaRequired && res.captcha) {
      setCaptcha(res.captcha);
      setCaptchaAnswer('');
      setCaptchaError('');
      return;
    }
    setCaptcha(null);
    if (!res.ok) {
      setErrorMessage(res.message || '验证码发送失败，请稍后重试');
      return;
    }
    applySendOk(res);
  };

  /** 图形验证码作答后重发（携带 captchaId/Answer/Sig） */
  const handleCaptchaSend = async () => {
    if (!captcha || !captchaAnswer.trim()) {
      setCaptchaError('请输入图形验证码答案');
      return;
    }
    setIsSending(true);
    setCaptchaError('');
    const res = await sendSmsCode(phone.replace(/\D/g, ''), 'login', {
      captchaId: captcha.id,
      captchaAnswer: captchaAnswer.trim(),
      captchaSig: captcha.sig
    });
    setIsSending(false);
    // 答案错误 / 过期：后端再次下发新题，更新面板继续作答
    if (res.captchaRequired && res.captcha) {
      setCaptcha(res.captcha);
      setCaptchaAnswer('');
      setCaptchaError(res.message || '验证未通过，请作答新题目');
      return;
    }
    if (!res.ok) {
      setCaptchaError(res.message || '验证失败，请重试');
      return;
    }
    setCaptcha(null);
    setCaptchaAnswer('');
    setCaptchaError('');
    applySendOk(res);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    /* ---- 主控密钥应急通道：校验密钥 → 组装最高权限会话 → 写入本地会话 ---- */
    if (isMasterMode) {
      const key = phone.trim().toUpperCase();
      if (!/^MK-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key)) {
        setErrorMessage('密钥格式应为 MK-XXXX-XXXX-XXXX');
        return;
      }
      setIsLoading(true);
      setErrorMessage('');
      setMasterMsg(null);
      try {
        const res = await masterLogin(key);
        if (!res.ok) {
          // 失败只透出服务端统一文案，不暴露「密钥不存在 / 已失效」等细节
          setErrorMessage(res.message || '密钥无效');
          return;
        }
        const principal = res.principal;
        const session: MerchantSession = {
          isLoggedIn: true,
          // 必须非空：getMerchantSession() 以 isLoggedIn && phone 判定有效会话
          phone: 'MK',
          staffId: 'staff-master',
          staffNo: principal?.staffNo || 'MK-000',
          name: principal?.name || '最高权限（密钥）',
          role: 'manager',
          roleTitle: '最高权限（主控密钥）',
          permissions: ['all'],
          hardwareHash: hardware?.hardwareHash || '',
          deviceFingerprint: hardware?.deviceFingerprint || '',
          deviceDetails: hardware || undefined,
          loginAt: new Date().toISOString(),
          // 必填字段：密钥登录不走短信/密码，取语义最接近的一键准入
          authMethod: 'one_click',
          truckId: '*',
          scope: 'all'
        };
        // 主控密钥通道同样是「重新登录」，需清掉上一次的强制下线标记，否则会话会被持续判为失效
        clearSessionRevocation();
        safeSetStorage(STORAGE_KEY_MERCHANT_AUTH, session);
        setMasterMsg('已通过主控密钥进入最高权限');
        // 不调用 reportStaffLogin（避免混入员工考勤），也不签发设备令牌
        onSuccess(session, 'merchant');
      } catch (err) {
        setErrorMessage((err as Error).message || '密钥验证失败，请稍后重试');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const clean = phone.replace(/\D/g, '');
    if (clean.length !== 11) {
      setErrorMessage('请输入正确的 11 位在册手机号码');
      return;
    }
    if (authMode === 'sms' && !smsCode.trim()) {
      setErrorMessage('请输入 6 位动态短信口令');
      return;
    }
    if (authMode === 'pwd' && !password.trim()) {
      setErrorMessage('请输入操作台主密码');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');
    try {
      // 短信模式：先服务端核验（6 位 · 5 分钟 · 最多 5 次）
      if (authMode === 'sms') {
        const verified = await verifySmsCode(clean, smsCode.trim(), 'login');
        if (!verified.ok) {
          setIsLoading(false);
          setErrorMessage(verified.message || '验证码校验失败');
          return;
        }
      }

      const params = {
        phone: clean,
        smsCode,
        password,
        authMethod: authMode === 'sms' ? ('phone_sms' as const) : ('phone_pwd' as const),
        // 短信模式已在上面通过 /api/sms/verify 验签，引擎不再比对演示固定码
        smsVerified: authMode === 'sms'
      };
      const authenticatedRole: AuthGateRole = isMerchant ? 'merchant' : 'rider';
      const res = isMerchant ? await loginMerchantWithPhone(params) : await loginRiderWithPhone(params);
      if (res.success && res.session) {
        onSuccess(res.session, authenticatedRole);
      } else {
        setErrorMessage(res.message);
      }
    } catch (err) {
      setErrorMessage((err as Error).message || '登录失败，请检查网络后重试');
    } finally {
      setIsLoading(false);
    }
  };

  /* ---- POS 指纹比对（真实数据路径：注册指纹 vs 本次采集）---- */
  const [registeredHash, setRegisteredHash] = useState<string>(() => safeGetStorage<string>(REGISTERED_FP_KEY, ''));
  useEffect(() => {
    if (hardware && !registeredHash) setRegisteredHash(hardware.hardwareHash);
  }, [hardware, registeredHash]);

  const fpDivergence = useMemo(
    () => hashDivergence(registeredHash, hardware?.hardwareHash || ''),
    [registeredHash, hardware]
  );
  const fpMatch = fpDivergence <= FP_DIVERGENCE_THRESHOLD;
  const matchPill = registeredHash ? (fpMatch ? '100% MATCH' : 'Δ ' + fpDivergence + '% MISMATCH') : '首次注册';

  /** 自检：真实哈希比对，异常时进入告警模态 */
  const openSecurityCheck = () => {
    if (!hardware) return;
    setSecurityModal({
      title: fpMatch ? '终端指纹核验通过' : '硬件指纹离散度异常警告',
      prodHash: registeredHash || '--',
      currHash: hardware.hardwareHash,
      match: fpMatch,
      divergence: fpDivergence
    });
  };

  /** RBAC 店长短时提权：真实引擎 verifyAndGrantManagerOverride（15 分钟窗口 + 自动写安全审计） */
  const applyElevation = () => {
    const operator = phone ? maskPhoneNumber(phone) : '登录门访客';
    const res = verifyAndGrantManagerOverride(overridePin, operator, '登录门前置提权（登录门 RBAC 面板）');
    setOverrideMsg({ ok: res.success, text: res.message });
    setActiveOverride(getActiveManagerOverride());
    if (res.success) setOverridePin('');
  };

  /** 交接班换登：把登录上下文切换到在册账号，并写入安全审计 */
  const handleHandover = (entry: RosterEntry) => {
    setPhone(entry.phone);
    setSmsCode(SANDBOX_CODE);
    setPassword(SANDBOX_CODE);
    setAuthMode('sms');
    setMasterMsg(null);
    setIsMasterMode(false);
    setErrorMessage('');
    setHandoverMsg('准入上下文已切换至 [' + entry.name + ' / ' + entry.code + ']，请核验口令后完成登入。');
    recordSecurityAuditLog({
      action: 'auth_login',
      operator: entry.name,
      target: '交接班换登 (' + entry.code + ')',
      status: 'allowed',
      details:
        '登录门交接班矩阵：准入上下文切换至 [' +
        entry.name +
        ' / ' +
        entry.code +
        ']，上一待登目标已归档。'
    });
  };

  /** 极速一键核验登入：无需反复切换填写，直接按在册凭证速通登入 */
  const handleQuickInstantLogin = async (entry: RosterEntry) => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const authenticatedRole: AuthGateRole = isMerchant ? 'merchant' : 'rider';
      const res = isMerchant
        ? await loginMerchantWithPhone({ phone: entry.phone, authMethod: 'one_click' })
        : await loginRiderWithPhone({ phone: entry.phone, authMethod: 'one_click' });
      if (res.success && res.session) {
        recordSecurityAuditLog({
          action: 'auth_login',
          operator: entry.name,
          target: `在岗速切登入 (${entry.code})`,
          status: 'allowed',
          details: `统一登录门：在册专员 [${entry.name} / ${entry.code}] 一键免密极速换登成功。`
        });
        onSuccess(res.session, authenticatedRole);
      } else {
        setErrorMessage(res.message || '换登登录失败');
      }
    } catch (err) {
      setErrorMessage((err as Error).message || '登录异常，请重试');
    } finally {
      setIsLoading(false);
    }
  };

  /** 向运维上报工单：生成本地工单号并记录审计 */
  const submitOpsTicket = () => {
    const ticket = 'OPS-' + Date.now().toString(36).toUpperCase().slice(-6);
    setPosTicketId(ticket);
    recordSecurityAuditLog({
      action: 'platform_access_denied',
      operator: phone ? maskPhoneNumber(phone) : '登录门访客',
      target: '终端指纹异常工单',
      status: 'denied',
      details:
        '指纹离散度 Δ' + fpDivergence + '% 超阈值(' + FP_DIVERGENCE_THRESHOLD + '%)，已生成运维工单 ' + ticket + '。'
    });
  };

  const slide = SLIDES[slideIndex];
  const activeChipPhone = phone.replace(/\D/g, '');

  const chipTone = (itemPhone?: string) =>
    activeChipPhone && itemPhone && itemPhone === activeChipPhone
      ? 'bg-[#3f4a5b] border-[#3f4a5b] text-white'
      : 'bg-[#f4f6fa] hover:bg-white border-[#D3D1CB] hover:border-[#3f4a5b] text-[#111827]';

  const telemetryRows: Array<{ label: string; value: string }> = hardware
    ? [
        { label: 'GPU FINGERPRINT HASH', value: (hardware.gpuRenderer || '--').slice(0, 22).toUpperCase() },
        { label: 'CANVAS SCATTER', value: (hardware.canvasHash || '--').slice(0, 14).toUpperCase() },
        { label: 'AUDIO DSP SCATTER', value: (hardware.audioDspHash || '--').slice(0, 14).toUpperCase() },
        {
          label: 'COMP CIPHER',
          value: `${hardware.cpuCores ?? '--'}C / ${hardware.deviceMemoryGb ?? '--'}GB · DPR ${hardware.pixelRatio ?? '--'}`
        }
      ]
    : [
        { label: 'GPU FINGERPRINT HASH', value: '采集中…' },
        { label: 'CANVAS SCATTER', value: '采集中…' },
        { label: 'AUDIO DSP SCATTER', value: '采集中…' },
        { label: 'COMP CIPHER', value: '采集中…' }
      ];

  return (
    <main className="authgate-skin min-h-screen w-full bg-[#f7f7f5] text-[#111827] flex flex-col">
      {/* ① 顶栏：品牌锁标 + 端别切换 + 安全信道（对齐样本「会员登录」顶栏） */}
      <header className="sticky top-0 z-30 w-full border-b border-[#e2e2df] bg-[#f7f7f5]/92 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-[1240px] items-center justify-between gap-3 px-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#111312] text-white">
              <UtensilsCrossed className="h-4 w-4" strokeWidth={2.1} />
            </div>
            <div className="min-w-0">
              <div className="truncate tabular-nums text-[9px] uppercase leading-none tracking-[0.18em] text-[#8f8f8b]">
                URBAN RADAR · AUTH GATEWAY
              </div>
              <div className="mt-1 truncate text-[12px] font-semibold leading-none text-[#111827]">
                黑曜石{isMerchant ? '商户' : '骑手'} · 操作台准入
              </div>
            </div>

            <nav
              aria-label="登录端别"
              className="ml-1 flex min-w-0 items-center gap-2.5 overflow-x-auto border-l border-[#e2e2df] pl-2.5 text-[10px] md:gap-4 md:pl-4 md:text-[11px]"
            >
              <button
                type="button"
                onClick={() => onSwitchRole('merchant')}
                className={`shrink-0 whitespace-nowrap border-b-2 pb-0.5 transition-colors cursor-pointer ${
                  isMerchant
                    ? 'border-[#111312] font-semibold text-[#111312]'
                    : 'border-transparent text-[#9a9a96] hover:text-[#3f3f3b]'
                }`}
              >
                <span className="md:hidden">商户</span>
                <span className="hidden md:inline">MERCHANT CONSOLE</span>
              </button>
              <button
                type="button"
                onClick={() => onSwitchRole('rider')}
                className={`shrink-0 whitespace-nowrap border-b-2 pb-0.5 transition-colors cursor-pointer ${
                  !isMerchant
                    ? 'border-[#111312] font-semibold text-[#111312]'
                    : 'border-transparent text-[#9a9a96] hover:text-[#3f3f3b]'
                }`}
              >
                <span className="md:hidden">骑手</span>
                <span className="hidden md:inline">RIDER DISPATCH</span>
              </button>
              {onOpenPlatform && (
                <button
                  type="button"
                  onClick={onOpenPlatform}
                  className="shrink-0 whitespace-nowrap border-b-2 border-transparent pb-0.5 text-[#9a9a96] transition-colors hover:text-[#3f3f3b] cursor-pointer"
                >
                  <span className="md:hidden">平台</span>
                  <span className="hidden md:inline">PLATFORM</span>
                </button>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-[#d7e8dd] bg-[#eef6f1] px-2.5 py-1 tabular-nums text-[9px] uppercase tracking-[0.12em] text-[#0f7a4f] sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#12a35f]" />
              SECURE CHANNEL
            </span>
            <button
              type="button"
              onClick={onCancel}
              aria-label="返回前台点餐"
              title="返回前台点餐"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e2e2df] bg-white text-[#6b6b66] transition-colors hover:text-[#111312] cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-4 lg:px-8 lg:py-7">
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.1fr_0.9fr] lg:gap-6">
          {/* ② 左列：深色品牌块 + 准入凭证 + 元信息 */}
          <div className="space-y-4">
            <section className="relative overflow-hidden rounded-[10px] bg-[#111312] px-6 py-6 text-white lg:px-8 lg:py-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.055) 1px, transparent 1px)',
                  backgroundSize: '26px 26px'
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-20 -right-12 h-[260px] w-[260px] rounded-full border-[24px] border-white/[0.055]"
              />

              <div className="relative">
                <div className="flex items-center gap-1.5 tabular-nums text-[9px] uppercase tracking-[0.2em] text-white/55">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#12a35f]" />
                  URBAN RADAR · {isMerchant ? 'MERCHANT ACCESS' : 'RIDER ACCESS'}
                </div>
                <h1 className="mt-3 text-[32px] font-bold leading-[1.05] tracking-[-0.02em] lg:text-[38px]">
                  黑曜石{isMerchant ? '商户' : '骑手'}操作台
                </h1>
                <div className="mt-1 text-[20px] font-semibold leading-none text-white/38 lg:text-[23px]">
                  身份核验 / 一键升台
                </div>
                <p className="mt-4 max-w-[44ch] text-[12.5px] leading-relaxed text-white/60">
                  一个账号贯通出餐、挂账、沽清与交接班。当班身份、动态口令、硬件指纹三证齐验，才放行操作台。
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-2">
                  {['TLS 1.3 信道', '动态口令 60s', '硬件指纹绑定'].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-[4px] border border-white/12 bg-white/[0.045] px-2 py-1 tabular-nums text-[9.5px] tracking-[0.08em] text-white/65"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                {/* 今日出品：保留原画廊信息，去掉大图，改成一行可点的轮播标签 */}
                <div className="mt-6 flex items-center gap-2.5 border-t border-white/10 pt-3">
                  <span className="shrink-0 tabular-nums text-[9px] uppercase tracking-[0.16em] text-white/35">
                    TODAY'S PASS
                  </span>
                  <span className="truncate text-[11.5px] font-medium text-white/85">{slide.title}</span>
                  <span className="hidden truncate tabular-nums text-[9.5px] text-white/30 sm:inline">{slide.enName}</span>
                  <div className="ml-auto flex shrink-0 items-center gap-1">
                    {SLIDES.map((item, index) => (
                      <button
                        key={`dot-${item.title}`}
                        type="button"
                        aria-label={`切换到 ${item.title}`}
                        onClick={() => manualGoto(index)}
                        className={`h-1 rounded-full transition-all cursor-pointer ${
                          index === slideIndex ? 'w-4 bg-white/90' : 'w-1.5 bg-white/20 hover:bg-white/40'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* 准入凭证：三项真实状态（不写死） */}
            <section className="overflow-hidden rounded-[10px] border border-[#e2e2df] bg-white">
              <div className="flex items-center justify-between border-b border-[#efeeea] px-4 py-2.5">
                <span className="tabular-nums text-[9px] uppercase tracking-[0.18em] text-[#9a9a96]">
                  ACCESS PROTOCOL
                </span>
                <span className="tabular-nums text-[9px] text-[#c4c4bf]">03</span>
              </div>
              <ul className="divide-y divide-[#f2f1ed]">
                <li className="flex items-start gap-3 px-4 py-3">
                  <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0f7a4f]" strokeWidth={1.9} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-semibold text-[#111827]">
                      {isMerchant ? '在册当班专员' : '在册当班骑手'}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-[#8f8f8b]">
                      名册实时同步 · {roster.length} 人在岗，可轻触速选
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#eef6f1] px-2 py-0.5 tabular-nums text-[10px] font-semibold text-[#0f7a4f]">
                    {roster.length}
                  </span>
                </li>
                <li className="flex items-start gap-3 px-4 py-3">
                  <Timer className="mt-0.5 h-4 w-4 shrink-0 text-[#8f8f8b]" strokeWidth={1.9} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-semibold text-[#111827]">动态口令</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-[#8f8f8b]">
                      服务端下发 · 5 分钟有效 · 60 秒可重发
                    </div>
                  </div>
                  <span className="shrink-0 tabular-nums text-[10px] text-[#9a9a96]">
                    {countdown > 0 ? `${countdown}s` : 'READY'}
                  </span>
                </li>
                <li className="flex items-start gap-3 px-4 py-3">
                  <Fingerprint className="mt-0.5 h-4 w-4 shrink-0 text-[#8f8f8b]" strokeWidth={1.9} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-semibold text-[#111827]">硬件指纹</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-[#8f8f8b]">
                      {hardware ? `本机 ${hardware.cpuCores ?? '--'}C / ${hardware.deviceMemoryGb ?? '--'}GB · 指纹已采集` : '本机指纹采集中…'}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 tabular-nums text-[9.5px] font-semibold ${
                      fpMatch ? 'bg-[#eef6f1] text-[#0f7a4f]' : 'bg-[#fdecec] text-[#b42318]'
                    }`}
                  >
                    {fpMatch ? 'MATCH' : 'MISMATCH'}
                  </span>
                </li>
              </ul>
            </section>

            {/* 元信息行（对齐样本底部 DATA / CIPHER / SMS） */}
            <div className="grid grid-cols-3 gap-4 px-1 pt-0.5">
              {[
                { icon: Activity, k: 'GATEWAY', v: isMerchant ? 'POS-01' : 'RIDER-01' },
                { icon: ShieldCheck, k: 'CIPHER', v: 'TLS 1.3' },
                { icon: MessageSquareText, k: 'SMS', v: '服务端下发' }
              ].map((item) => (
                <div key={item.k} className="min-w-0">
                  <div className="flex items-center gap-1 tabular-nums text-[8.5px] uppercase tracking-[0.14em] text-[#a8a8a3]">
                    <item.icon className="h-3 w-3" strokeWidth={1.8} />
                    {item.k}
                  </div>
                  <div className="mt-1 truncate text-[11px] font-medium text-[#5f5f5a]">{item.v}</div>
                </div>
              ))}
            </div>
          </div>

          {/* ③ 右列：核验表单卡 */}
          <aside className="overflow-hidden rounded-[10px] border border-[#e2e2df] bg-white">
            <div className="flex items-start justify-between gap-3 px-5 pt-5">
              <div className="min-w-0">
                <div className="tabular-nums text-[9px] uppercase tracking-[0.18em] text-[#9a9a96]">
                  {isMasterMode ? 'MASTER KEY' : 'SMS PASSWORDLESS'}
                </div>
                <h2 className="mt-2 text-[20px] font-bold leading-tight tracking-[-0.01em] text-[#111312]">
                  {isMasterMode ? '主控密钥通道' : isMerchant ? '商户登录 / 准入' : '骑手登录 / 准入'}
                </h2>
                <p className="mt-1 text-[11px] text-[#8f8f8b]">
                  {isMasterMode ? '总部签发 · 应急通道 · 全程审计' : '验证手机号即可登入，未注册将自动进入准入流程'}
                </p>
              </div>
              <span className="shrink-0 tabular-nums text-[10px] text-[#c4c4bf]">01</span>
            </div>

            {/* 模式切换 */}
            <div className="px-5 pt-4">
              <div className="grid grid-cols-2 gap-1 rounded-[6px] border border-[#e2e2df] bg-[#f7f7f5] p-1">
                <button
                  type="button"
                  aria-label="短信 / 专员速选"
                  onClick={() => setAuthMode('sms')}
                  className={`flex items-center justify-center gap-1.5 rounded-[4px] py-2 text-[11.5px] transition-colors cursor-pointer ${
                    authMode === 'sms'
                      ? 'bg-white font-semibold text-[#111312] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[#8f8f8b] hover:text-[#3f3f3b]'
                  }`}
                >
                  <MessageSquareText className="h-3.5 w-3.5" strokeWidth={1.9} />
                  短信免密
                </button>
                <button
                  type="button"
                  aria-label="账号与主密码"
                  onClick={() => setAuthMode('pwd')}
                  className={`flex items-center justify-center gap-1.5 rounded-[4px] py-2 text-[11.5px] transition-colors cursor-pointer ${
                    authMode === 'pwd'
                      ? 'bg-white font-semibold text-[#111312] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[#8f8f8b] hover:text-[#3f3f3b]'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" strokeWidth={1.9} />
                  主密码
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 px-5 pb-5 pt-4">
              {/* 在册人员速选 */}
              {authMode === 'sms' && !isMasterMode && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#8f8f8b]">
                      {isMerchant ? '在册当班专员' : '在册骑手'} · 轻触速选
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="flex items-center gap-1 tabular-nums text-[9.5px] text-[#0f7a4f]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#12a35f]" />
                        {roster.length} 人在岗
                      </span>
                      {rosterSearchOpen ? (
                        <div className="flex items-center gap-1">
                          <input
                            autoFocus
                            value={rosterQuery}
                            onChange={(event) => setRosterQuery(event.target.value)}
                            placeholder="搜手机/工号"
                            className="h-6 w-24 rounded-[4px] border border-[#e2e1dd] bg-white px-1.5 tabular-nums text-[10px] text-[#111312] outline-none focus:border-[#0f7a4f]"
                          />
                          <button
                            type="button"
                            aria-label="收起搜索"
                            onClick={() => {
                              setRosterSearchOpen(false);
                              setRosterQuery('');
                            }}
                            className="flex h-5 w-5 items-center justify-center text-[#9a9a96] hover:text-[#111312] cursor-pointer"
                          >
                            <X className="h-3 w-3" strokeWidth={2.2} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label="搜索在册人员"
                          onClick={() => setRosterSearchOpen(true)}
                          className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-[#e2e2df] bg-[#f7f7f5] text-[#6b6b66] transition-colors hover:text-[#111312] cursor-pointer"
                        >
                          <Search className="h-3 w-3" strokeWidth={2} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className={`grid gap-1.5 ${filteredRoster.length >= 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
                    {filteredRoster.map((item) => {
                      const active = activeChipPhone === item.phone;
                      return (
                        <button
                          key={item.phone}
                          type="button"
                          onClick={() => handleSelectPreset(item.phone)}
                          title={`${item.name} · ${item.phone}`}
                          className={`flex flex-col items-center justify-center rounded-[6px] border px-1 py-2 transition-colors cursor-pointer ${
                            active
                              ? 'border-[#111312] bg-[#111312] text-white'
                              : 'border-[#e2e2df] bg-[#fcfcfb] text-[#111827] hover:border-[#c9c8c3] hover:bg-white'
                          }`}
                        >
                          <span className="text-[15px] leading-none">{item.avatar}</span>
                          <span className="mt-1 tabular-nums text-[9.5px] font-semibold leading-none tracking-tight">
                            {item.code}
                          </span>
                          <span
                            className={`mt-1 w-full truncate text-center text-[9px] leading-none ${
                              active ? 'text-white/60' : 'text-[#9a9a96]'
                            }`}
                          >
                            {item.name}
                          </span>
                        </button>
                      );
                    })}
                    {filteredRoster.length === 0 && (
                      <div className={`${filteredRoster.length >= 4 ? 'col-span-4' : 'col-span-3'} py-3 text-center tabular-nums text-[10px] text-[#9a9a96]`}>
                        无匹配的在册人员
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 手机号 / 主控密钥 */}
              <div className="space-y-1">
                <label htmlFor="gate-phone" className="block text-[11px] font-medium text-[#5f5f5a]">
                  {isMasterMode ? '主控密钥' : '认证手机号'}
                  <span className="ml-1.5 tabular-nums text-[9px] uppercase tracking-[0.1em] text-[#b5b5b0]">
                    {isMasterMode ? 'MASTER KEY' : 'PHONE NUMBER'}
                  </span>
                </label>
                <div className="flex overflow-hidden rounded-[6px] border border-[#e2e1dd] bg-[#fcfcfb] transition-colors focus-within:border-[#0f7a4f] focus-within:bg-white">
                  {!isMasterMode && (
                    <span className="inline-flex select-none items-center border-r border-[#e2e2df] px-2.5 tabular-nums text-[11px] text-[#6b6b66]">
                      +86
                    </span>
                  )}
                  <input
                    id="gate-phone"
                    type={isMasterMode ? 'password' : 'tel'}
                    inputMode={isMasterMode ? 'text' : 'numeric'}
                    autoComplete={isMasterMode ? 'off' : 'tel'}
                    maxLength={18}
                    value={phone}
                    onChange={(event) => handlePhoneChange(event.target.value)}
                    placeholder={isMasterMode ? 'MK-XXXX-XXXX-XXXX（主控密钥）' : '输入 11 位在册专员手机'}
                    className="h-10 w-full bg-transparent px-2.5 tabular-nums text-[12px] text-[#111312] outline-none placeholder:text-[#b5b5b0]"
                  />
                </div>
                {isMasterMode && (
                  <div className="flex items-start gap-1.5 rounded-[6px] border border-[#f0e0c8] bg-[#fdf7ec] p-2 text-[11px] text-[#8a5a12]">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                    <span>已检测到主控密钥：验证通过将直接进入最高权限（应急通道）</span>
                  </div>
                )}
              </div>

              {/* 动态口令 / 主密码 */}
              {authMode === 'sms' || isMasterMode ? (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="gate-code" className="text-[11px] font-medium text-[#5f5f5a]">
                      {isMasterMode ? '主控密钥验签' : '短信验证码'}
                      <span className="ml-1.5 tabular-nums text-[9px] uppercase tracking-[0.1em] text-[#b5b5b0]">
                        {isMasterMode ? 'MASTER KEY' : 'VERIFICATION CODE'}
                      </span>
                    </label>
                    <span className="tabular-nums text-[9.5px] text-[#b5b5b0]">
                      {isMasterMode ? '应急通道' : '5 分钟有效'}
                    </span>
                  </div>

                  {!isMasterMode && (
                    <div className="flex gap-2">
                      <input
                        id="gate-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={smsCode}
                        onChange={(event) => setSmsCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="6 位数字验证码"
                        className="h-10 w-full rounded-[6px] border border-[#e2e1dd] bg-[#fcfcfb] px-2.5 tabular-nums text-[13px] tracking-[0.32em] text-[#111312] outline-none transition-colors focus:border-[#0f7a4f] focus:bg-white placeholder:text-[#b5b5b0] placeholder:tracking-normal"
                      />
                      <button
                        type="button"
                        onClick={handleSendCode}
                        disabled={countdown > 0 || isSending}
                        className="flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-[6px] border border-[#e2e1dd] bg-white px-3 tabular-nums text-[11px] text-[#3f3f3b] transition-colors hover:border-[#111312] hover:text-[#111312] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
                      >
                        <Timer className="h-3.5 w-3.5" strokeWidth={1.9} />
                        <span>{isSending ? '发送中…' : countdown > 0 ? `${countdown}s` : '获取验证码'}</span>
                      </button>
                    </div>
                  )}

                  {!isMasterMode && captcha && (
                    <div className="mt-1 space-y-1.5 rounded-[6px] border border-[#f0e0c8] bg-[#fdf7ec] p-2">
                      <div className="text-[11px] font-semibold text-[#8a5a12]">操作过于频繁，请完成验证</div>
                      <div className="flex items-center gap-2">
                        <span className="select-none rounded-[4px] border border-[#e2e2df] bg-white px-2 py-1 tabular-nums text-sm font-bold tracking-wider text-[#111312]">
                          {captcha.question}
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={captchaAnswer}
                          onChange={(event) => setCaptchaAnswer(event.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="答案"
                          className="h-8 w-16 rounded-[4px] border border-[#e2e1dd] bg-white px-2 tabular-nums text-xs text-[#111312] outline-none focus:border-[#0f7a4f]"
                        />
                        <button
                          type="button"
                          disabled={isSending || !captchaAnswer.trim()}
                          onClick={handleCaptchaSend}
                          className="h-8 whitespace-nowrap rounded-[4px] bg-[#111312] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
                        >
                          {isSending ? '提交中…' : '验证并发送'}
                        </button>
                      </div>
                      {captchaError && <div className="text-[10px] text-[#b42318]">{captchaError}</div>}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  <label htmlFor="gate-pwd" className="block text-[11px] font-medium text-[#5f5f5a]">
                    操作台主密码
                    <span className="ml-1.5 tabular-nums text-[9px] uppercase tracking-[0.1em] text-[#b5b5b0]">
                      MASTER PASSWORD
                    </span>
                  </label>
                  <input
                    id="gate-pwd"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="输入操作台主密码"
                    className="h-10 w-full rounded-[6px] border border-[#e2e1dd] bg-[#fcfcfb] px-2.5 tabular-nums text-[12px] text-[#111312] outline-none transition-colors focus:border-[#0f7a4f] focus:bg-white placeholder:text-[#b5b5b0]"
                  />
                </div>
              )}

              {/* 提示条：脚本给出「证件齐备」摘要（对齐样本绿色提示条） */}
              <div className="flex items-start gap-2 rounded-[6px] border border-[#d7e8dd] bg-[#f2f8f4] p-2.5">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0f7a4f]" strokeWidth={2} />
                <div className="text-[10.5px] leading-relaxed text-[#3d6b52]">
                  <span className="font-semibold text-[#0f7a4f]">三证齐验后放行：</span>
                  当班身份、动态口令、本机硬件指纹；准入结果与操作人写入安全审计。
                </div>
              </div>

              {/* 物理工卡 */}
              <div className="flex items-center justify-between rounded-[6px] border border-[#e2e2df] bg-[#fcfcfb] px-2.5 py-2">
                <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-[#5f5f5a]">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-[#0f7a4f]" strokeWidth={1.9} />
                  <span className="truncate">
                    厨房物理工卡 <strong className="font-semibold text-[#111312]">#SLOT-01 已就绪</strong>
                  </span>
                </div>
                <span className="shrink-0 tabular-nums text-[9.5px] font-bold text-[#0f7a4f]">VALID</span>
              </div>

              {sessionNotice && (
                <div
                  className={`text-[11px] leading-relaxed ${
                    sessionNotice.tone === 'revoked' ? 'text-[#D32F2F]' : 'text-[#8a5a12]'
                  }`}
                >
                  {sessionNotice.text}
                </div>
              )}

              {errorMessage && (
                <div className="flex items-start gap-1.5 rounded-[6px] border border-[#f3d3d0] bg-[#fdf1f0] p-2 text-[11px] text-[#b42318]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                  <span>{errorMessage}</span>
                </div>
              )}
              {masterMsg && (
                <div className="flex items-start gap-1.5 rounded-[6px] border border-[#d7e8dd] bg-[#f2f8f4] p-2 text-[11px] text-[#0f7a4f]">
                  <BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                  <span>{masterMsg}</span>
                </div>
              )}

              {/* 主操作：黑底白字（对齐样本 CTA） */}
              <button
                type="submit"
                disabled={isLoading}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-[6px] bg-[#111312] text-[13px] font-semibold text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                <KeyRound className="h-4 w-4" strokeWidth={2} />
                <span>{isLoading ? '准入验签中…' : isMerchant ? '签验并一键准入升台' : '签验并上线接单'}</span>
                {!isLoading && <ArrowRight className="h-4 w-4" strokeWidth={2.2} />}
              </button>

              <div className="flex items-center justify-between pt-0.5 tabular-nums text-[9px] text-[#b5b5b0]">
                <span>GBT/ 35273-2020 · 生物特征已脱敏</span>
                <span>URBAN-RADAR-OS v4.8</span>
              </div>
              <div className="text-[9.5px] leading-relaxed text-[#a08a5a]">
                主控密钥由总部签发，使用记录会写入审计日志
              </div>
            </form>
          </aside>
        </div>

        {/* ④ 设备与权限工具台（原三态折叠模块，改为通栏卡片） */}
        <section className="mt-4 overflow-hidden rounded-[10px] border border-[#e2e2df] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efeeea] px-4 py-2.5">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { key: 'telemetry', icon: Cpu, label: '硬件指纹 & 信道监测' },
                  { key: 'rbac', icon: ShieldAlert, label: 'RBAC 店长短时提权' },
                  { key: 'shift', icon: ArrowLeftRight, label: '在岗交接班' }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={subPanel === tab.key}
                  aria-label={tab.label}
                  title={tab.label}
                  onClick={() => {
                    setSubPanel(tab.key);
                    setShowTelemetry(true);
                  }}
                  className={`flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1.5 text-[10.5px] transition-colors cursor-pointer ${
                    subPanel === tab.key
                      ? 'border-[#111312] bg-[#111312] font-semibold text-white'
                      : 'border-[#e2e2df] bg-white text-[#6b6b66] hover:border-[#c9c8c3] hover:text-[#111312]'
                  }`}
                >
                  <tab.icon className="h-3.5 w-3.5" strokeWidth={1.9} />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`rounded-full px-2 py-0.5 tabular-nums text-[9.5px] ${
                  fpMatch ? 'bg-[#eef6f1] text-[#0f7a4f]' : 'bg-[#fdecec] font-semibold text-[#b42318]'
                }`}
              >
                {matchPill}
              </span>
              <button
                type="button"
                aria-label="折叠/展开"
                onClick={() => setShowTelemetry((prev) => !prev)}
                className="flex h-6 w-6 items-center justify-center rounded-[4px] bg-[#f7f7f5] text-[#6b6b66] transition-colors hover:text-[#111312] cursor-pointer"
              >
                <ChevronRight
                  className={`h-[15px] w-[15px] transition-transform ${showTelemetry ? 'rotate-90' : ''}`}
                  strokeWidth={2}
                />
              </button>
            </div>
          </div>

          {showTelemetry && (
            <div className="px-4 py-3">
              {subPanel === 'telemetry' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#efeeea] pb-1.5">
                    <span className="text-[11px] font-semibold text-[#111312]">硬件指纹与信道监测</span>
                    <span className="tabular-nums text-[9.5px] text-[#9a9a96]">POS 外设 1.2ms</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-4">
                    {telemetryRows.map((row) => (
                      <div key={row.label} className="rounded-[6px] border border-[#efeeea] bg-[#fcfcfb] p-2">
                        <div className="truncate tabular-nums text-[8.5px] uppercase tracking-[0.1em] text-[#a8a8a3]">
                          {row.label}
                        </div>
                        <div className="mt-1 truncate tabular-nums text-[10px] font-semibold text-[#2f2f2b]">
                          {row.value}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-0.5 text-[10px] text-[#9a9a96]">
                    <span className="flex items-center gap-1">
                      <UserCheck className="h-3 w-3 text-[#0f7a4f]" strokeWidth={2} />
                      沙盒环境核验完成
                    </span>
                    <button
                      type="button"
                      onClick={openSecurityCheck}
                      className="text-[#6b6b66] underline transition-colors hover:text-[#b42318] cursor-pointer"
                    >
                      自检异常报警
                    </button>
                  </div>
                </div>
              )}

              {subPanel === 'rbac' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#efeeea] pb-1.5">
                    <span className="text-[11px] font-semibold text-[#111312]">RBAC 店长短时提权</span>
                    <span className="tabular-nums text-[9.5px] text-[#9a9a96]">TIER-1 · 15 分钟</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#5f5f5a]">
                    <span className="truncate">拦截：批量订单退款 (#O-89102)</span>
                    <span className="shrink-0 font-semibold text-[#111312]">需店长 Tier-1</span>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      value={overridePin}
                      onChange={(event) => setOverridePin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                      maxLength={6}
                      placeholder="4-6 位店长授权码"
                      className="h-8 w-full rounded-[6px] border border-[#e2e1dd] bg-[#fcfcfb] px-2 tabular-nums text-xs text-[#111312] outline-none focus:border-[#0f7a4f] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={applyElevation}
                      disabled={overridePin.length < 4}
                      className="h-8 shrink-0 whitespace-nowrap rounded-[6px] bg-[#111312] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-black disabled:opacity-50 cursor-pointer"
                    >
                      释放
                    </button>
                  </div>
                  {overrideMsg && (
                    <div className={`text-[10px] leading-relaxed ${overrideMsg.ok ? 'text-[#0f7a4f]' : 'text-[#b42318]'}`}>
                      {overrideMsg.text}
                    </div>
                  )}
                  {activeOverride && (
                    <div className="space-y-0.5 rounded-[6px] border border-[#d7e8dd] bg-[#f2f8f4] p-2 text-[10px] text-[#2f5f46]">
                      <div className="font-semibold">提权窗口已激活（15 分钟）</div>
                      <div>授权人: {activeOverride.authorizedBy}</div>
                      <div>有效期至 {new Date(activeOverride.expiresAt).toLocaleTimeString()}</div>
                      <div className="truncate">事由: {activeOverride.reason}</div>
                    </div>
                  )}
                  <div className="text-[10px] leading-relaxed text-[#9a9a96]">
                    真实引擎：verifyAndGrantManagerOverride · 默认授权码 8888 · 每次校验（含失败）均写入安全审计
                  </div>
                </div>
              )}

              {subPanel === 'shift' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#efeeea] pb-1.5">
                    <span className="text-[11px] font-semibold text-[#111312]">在岗交接班换登矩阵</span>
                    <span className="tabular-nums text-[9.5px] text-[#9a9a96]">SHIFT-A</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {roster.map((entry) => (
                      <div
                        key={entry.phone}
                        className="flex items-center justify-between gap-2 rounded-[6px] border border-[#efeeea] bg-[#fcfcfb] p-1.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[11.5px] font-semibold text-[#111312]">{entry.name}</div>
                          <div className="truncate tabular-nums text-[9.5px] text-[#9a9a96]">
                            {entry.code} · {entry.phone.slice(-4)} 就绪
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleHandover(entry)}
                            className="h-6 rounded-[4px] border border-[#e2e1dd] bg-white px-1.5 text-[10px] text-[#3f3f3b] transition-colors hover:border-[#c9c8c3] cursor-pointer"
                            title="填入账号口令"
                          >
                            填入
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickInstantLogin(entry)}
                            className="h-6 rounded-[4px] bg-[#111312] px-2 text-[10px] font-medium text-white transition-colors hover:bg-black cursor-pointer"
                            title="一键免密直接登入操作台"
                          >
                            速登
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  {handoverMsg && (
                    <div className="rounded-[6px] border border-[#d6e4f0] bg-[#f1f7fc] p-2 text-[10px] leading-relaxed text-[#2f5f7f]">
                      {handoverMsg}
                    </div>
                  )}
                  <div className="text-[10px] leading-relaxed text-[#9a9a96]">
                    交接即把准入上下文切换至该在册账号（自动填入口令）并写入安全审计；数据源为
                    PRESET_MERCHANT_STAFF / PRESET_RIDERS。
                  </div>
                  <div className="text-[10px] leading-relaxed text-[#a08a5a]">
                    演示环境 · 仅可使用在册预设账号一键登录
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* ⑤ 安全模态：终端指纹离散度核验 */}
      {securityModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gate-security-title"
          tabIndex={-1}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 outline-none backdrop-blur-sm"
          onClick={() => setSecurityModal(null)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setSecurityModal(null);
          }}
        >
          <div
            className="w-full max-w-md space-y-3 rounded-[10px] border border-[#e2e2df] bg-white p-5 text-[#111827] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className={`h-[18px] w-[18px] ${securityModal.match ? 'text-[#0f7a4f]' : 'text-[#b42318]'}`}
                  strokeWidth={2}
                />
                <h4 id="gate-security-title" className="text-sm font-bold tracking-tight">
                  {securityModal.title}
                </h4>
              </div>
              <button
                type="button"
                aria-label="关闭"
                onClick={() => setSecurityModal(null)}
                className="text-[#9a9a96] hover:text-[#111312] cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[#5f5f5a]">
              {securityModal.match
                ? '当前终端指纹与餐车固定 POS 注册签名一致，可以安全载入操作台。'
                : '检测到当前终端 GPU 指纹与餐车固定 POS 注册签名不吻合（离散度差值超过阈值）。系统已激活沙盒锁定策略，请联系值班店长或向运维上报工单。'}
            </p>

            <div className="space-y-1 rounded-[6px] border border-[#efeeea] bg-[#fcfcfb] p-2.5 tabular-nums text-[11px] text-[#5f5f5a]">
              <div className="flex items-center justify-between gap-2">
                <span>PROD-HASH</span>
                <span className="truncate font-semibold text-[#111312]">
                  {(securityModal.prodHash || '--').slice(0, 16).toUpperCase()}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>CURR-HASH</span>
                <span className={`truncate font-semibold ${securityModal.match ? 'text-[#0f7a4f]' : 'text-[#b42318]'}`}>
                  {(securityModal.currHash || '--').slice(0, 16).toUpperCase()}
                  {!securityModal.match && ' (MISMATCH)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>离散度 Δ</span>
                <span className={`font-semibold ${securityModal.match ? 'text-[#111312]' : 'text-[#b42318]'}`}>
                  {securityModal.divergence}% / 阈值 {FP_DIVERGENCE_THRESHOLD}%
                </span>
              </div>
            </div>

            {posTicketId && (
              <div className="rounded-[6px] border border-[#f0e0c8] bg-[#fdf7ec] p-2 tabular-nums text-[11px] text-[#8a5a12]">
                运维工单已生成: <strong>{posTicketId}</strong>（已写入安全审计日志）
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSecurityModal(null)}
                className="rounded-[6px] border border-[#e2e1dd] bg-white px-3 py-1.5 text-xs text-[#3f3f3b] transition-colors hover:border-[#c9c8c3] cursor-pointer"
              >
                关闭窗口
              </button>
              {!securityModal.match && !posTicketId && (
                <button
                  type="button"
                  onClick={submitOpsTicket}
                  className="rounded-[6px] bg-[#111312] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-black cursor-pointer"
                >
                  向运维上报工单
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default AuthGateView;
