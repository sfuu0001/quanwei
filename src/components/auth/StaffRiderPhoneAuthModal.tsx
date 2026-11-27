import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  ShieldCheck,
  X,
  Lock,
  ArrowRight,
  Sparkles,
  Store,
  Bike,
  Fingerprint,
  CheckCircle2,
  AlertCircle,
  RotateCw,
  Eye,
  EyeOff,
  Cpu,
  KeyRound,
  Zap,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { sendSmsCode, verifySmsCode, checkStaff, type SmsCaptcha, type SmsSendResult } from '../../utils/smsService';
import {
  PRESET_MERCHANT_STAFF,
  PRESET_RIDERS,
  loginMerchantWithPhone,
  loginRiderWithPhone,
  MerchantSession,
  RiderSession,
  maskPhoneNumber
} from '../../utils/staffAndRiderAuthEngine';
import { collectDeviceHardwareDetails, DeviceHardwareDetails } from '../../utils/deviceFingerprint';
import { useToast } from '../ui/ToastContext';

export interface StaffRiderPhoneAuthModalProps {
  isOpen: boolean;
  role: 'merchant' | 'rider';
  onClose: () => void;
  onSuccess: (session: MerchantSession | RiderSession) => void;
}

export const StaffRiderPhoneAuthModal: React.FC<StaffRiderPhoneAuthModalProps> = ({
  isOpen,
  role,
  onClose,
  onSuccess
}) => {
  const toast = useToast();

  const isMerchant = role === 'merchant';
  const roleName = isMerchant ? '商家端' : '骑手端';
  const roleTitle = isMerchant ? 'POS 商家工作台' : '骑士专送工作台';

  const [authMode, setAuthMode] = useState<'sms' | 'pwd' | 'presets'>('sms');
  const [phone, setPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  // 图形验证码面板（发码触发 HTTP 428 限频时弹出）
  const [captcha, setCaptcha] = useState<SmsCaptcha | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaError, setCaptchaError] = useState('');
  const [showFingerprintDetails, setShowFingerprintDetails] = useState(false);
  const [deviceDetails, setDeviceDetails] = useState<DeviceHardwareDetails | null>(null);

  // Initialize hardware fingerprint on open
  useEffect(() => {
    if (isOpen) {
      collectDeviceHardwareDetails().then((details) => {
        setDeviceDetails(details);
      });
      // Default to first preset phone for easy experience
      if (!phone) {
        const defaultPhone = isMerchant
          ? PRESET_MERCHANT_STAFF[0].phone
          : PRESET_RIDERS[0].phone;
        setPhone(defaultPhone);
      }
    }
  }, [isOpen, isMerchant]);

  // Countdown timer for SMS
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  if (!isOpen) return null;

  // Preset list based on current role
  const presetList = isMerchant ? PRESET_MERCHANT_STAFF : PRESET_RIDERS;

  /** 发码成功后的统一收尾：倒计时 + mock 自动填码 + 通道提示 */
  const applySendOk = (clean: string, res: SmsSendResult) => {
    setCountdown(res.retryAfter && res.retryAfter > 60 ? res.retryAfter : 60);
    if (res.mock && res.devCode) {
      // 演示通道：自动填入，避免联调时收不到短信
      setSmsCode(res.devCode);
      toast.info(
        `【演示通道】验证码 ${res.devCode}`,
        '服务器未配置阿里云短信（SMS_MOCK=1）；配置后即发真实短信'
      );
    } else {
      toast.success(
        `验证码已发送至 ${maskPhoneNumber(clean)}`,
        '5 分钟内有效，请查收短信（含运营商延迟）'
      );
    }
  };

  const handleSendCode = async () => {
    const clean = phone.replace(/\D/g, '');
    if (clean.length !== 11) {
      setErrorMessage('请输入正确的 11 位手机号码');
      return;
    }
    setErrorMessage('');
    // 先查在册白名单：非在册号码不发短信
    const staff = await checkStaff(clean, isMerchant ? 'merchant' : 'rider');
    if (!staff.allowed) {
      setErrorMessage(staff.message || '该手机号不在册，请联系店长添加员工');
      return;
    }
    setIsSending(true);
    // 真实短信验证（后端 /api/sms/send；开发机为 mock 通道时会回传 devCode）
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
    applySendOk(clean, res);
  };

  /** 图形验证码作答后重发（携带 captchaId/Answer/Sig） */
  const handleCaptchaSend = async () => {
    if (!captcha || !captchaAnswer.trim()) {
      setCaptchaError('请输入图形验证码答案');
      return;
    }
    setIsSending(true);
    setCaptchaError('');
    const clean = phone.replace(/\D/g, '');
    const res = await sendSmsCode(clean, 'login', {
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
    applySendOk(clean, res);
  };

  const handleSelectPreset = (pPhone: string) => {
    setPhone(pPhone);
    setSmsCode('');
    setPassword('888888');
    setErrorMessage('');
    setAuthMode('sms');
    toast.info(`已选定在册账号: ${maskPhoneNumber(pPhone)}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = phone.replace(/\D/g, '');
    if (clean.length !== 11) {
      setErrorMessage('请输入正确的 11 位手机号码');
      return;
    }

    if (authMode === 'sms' && !smsCode.trim()) {
      setErrorMessage('请输入手机短信验证码');
      return;
    }

    if (authMode === 'pwd' && !password.trim()) {
      setErrorMessage('请输入登录密码');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');

    try {
      // 短信模式：先向服务端核验验证码（6 位、5 分钟有效、最多试 5 次）
      if (authMode === 'sms') {
        const verified = await verifySmsCode(clean, smsCode.trim(), 'login');
        if (!verified.ok) {
          setIsLoading(false);
          setErrorMessage(verified.message || '验证码校验失败');
          return;
        }
      }

      if (isMerchant) {
        const res = await loginMerchantWithPhone({
          phone: clean,
          smsCode,
          password,
          authMethod: authMode === 'sms' ? 'phone_sms' : 'phone_pwd',
          smsVerified: authMode === 'sms'
        });
        setIsLoading(false);
        if (res.success && res.session) {
          toast.success('商家端手机实名登录成功', res.message);
          onSuccess(res.session);
          onClose();
        } else {
          setErrorMessage(res.message);
        }
      } else {
        const res = await loginRiderWithPhone({
          phone: clean,
          smsCode,
          password,
          authMethod: authMode === 'sms' ? 'phone_sms' : 'phone_pwd',
          smsVerified: authMode === 'sms'
        });
        setIsLoading(false);
        if (res.success && res.session) {
          toast.success('骑手端手机实名登录成功', res.message);
          onSuccess(res.session);
          onClose();
        } else {
          setErrorMessage(res.message);
        }
      }
    } catch (err: any) {
      setIsLoading(false);
      setErrorMessage(err.message || '登录失败，请重试');
    }
  };

  return (
    <div
      id="staff-rider-phone-auth-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-normal"
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 12 }}
        transition={{ type: 'spring', stiffness: 400, damping: 28 }}
        className="w-full max-w-lg bg-[#141517] text-white rounded-2xl border border-[#37352F] shadow-2xl overflow-hidden font-sans relative flex flex-col max-h-[92vh]"
      >
        {/* Top Decorative Border Accent */}
        <div
          className={`h-1.5 w-full ${
            isMerchant
              ? 'bg-gradient-to-r from-[#c26d00] via-[#c26d00] to-[#a85b00]'
              : 'bg-gradient-to-r from-[#4d7a45] via-[#1c5598] to-[#2b593f]'
          }`}
        />

        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#37352F]/80 flex items-start justify-between bg-[#111827]/60">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                isMerchant
                  ? 'bg-[#c26d00]/15 border-[#c26d00]/30 text-[#c99b3a]'
                  : 'bg-[#4d7a45]/15 border-[#4d7a45]/30 text-[#7fae76]'
              }`}
            >
              {isMerchant ? <Store className="w-5 h-5" /> : <Bike className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-base text-white tracking-tight">
                  {roleTitle} · 手机号实名认证
                </h2>
                <span
                  className={`text-[10px] tabular-nums font-bold px-1.5 py-0.5 rounded border ${
                    isMerchant
                      ? 'bg-[#c26d00]/20 text-[#dcbd7e] border-[#c26d00]/30'
                      : 'bg-[#4d7a45]/20 text-[#a3c79a] border-[#4d7a45]/30'
                  }`}
                >
                  {roleName}登录
                </span>
              </div>
              <p className="text-xs text-[#A8A6A1] mt-0.5">
                {isMerchant
                  ? '进入商家后台须先完成手机号验证 · 掌管餐车POS与出餐'
                  : '接单配送须先完成手机号验证 · 掌管车辆轨迹与抢单'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#37352F]/80 hover:bg-[#37352F] text-[#A8A6A1] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            title="关闭认证窗口"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hardware Fingerprint Preservation Banner */}
        <div className="px-4 py-2.5 bg-[#111827]/90 border-b border-[#37352F]/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Fingerprint className="w-4 h-4 text-[#7fae76] shrink-0" />
            <div className="text-[11.5px] leading-tight text-[#D3D1CB] truncate">
              <span className="text-white font-medium">设备指纹状态：</span>
              <span className="text-[#7fae76] tabular-nums font-bold">
                {deviceDetails?.hardwareHash || 'HW-COLLECTING...'}
              </span>
              <span className="text-[#A8A6A1] ml-1.5 hidden sm:inline">
                (已保持绑定不变 · 物理特征无损继承)
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowFingerprintDetails(!showFingerprintDetails)}
            className="text-[11px] text-[#A8A6A1] hover:text-[#E2E2DF] underline cursor-pointer shrink-0 font-medium"
          >
            {showFingerprintDetails ? '收起指纹矩阵' : '查看指纹'}
          </button>
        </div>

        {/* Collapsible Hardware Fingerprint Details */}
        <AnimatePresence>
          {showFingerprintDetails && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden bg-[#0d0e10] border-b border-[#37352F] px-4 py-3 text-[11px] tabular-nums text-[#D3D1CB] space-y-1.5"
            >
              <div className="flex justify-between border-b border-[#37352F]/60 pb-1 text-[#A8A6A1] text-[10px]">
                <span>硬件特征项 (Hardware Invariant Core)</span>
                <span className="text-[#7fae76]">状态: 100% 保持绑定不变</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                <div>
                  <span className="text-[#8A9096]">屏幕物理矩阵:</span>{' '}
                  <span className="text-[#E2E2DF]">{deviceDetails?.physicalResolution || '1920x1080 (2.0x)'}</span>
                </div>
                <div>
                  <span className="text-[#8A9096]">GPU 芯片与渲染器:</span>{' '}
                  <span className="text-[#E2E2DF] truncate block">
                    {deviceDetails?.gpuRenderer || 'Apple / WebGL Metal GPU'}
                  </span>
                </div>
                <div>
                  <span className="text-[#8A9096]">声卡 DSP 散列:</span>{' '}
                  <span className="text-[#E2E2DF]">{deviceDetails?.audioDspHash || 'ad_88b1'}</span>
                </div>
                <div>
                  <span className="text-[#8A9096]">Canvas 渲染哈希:</span>{' '}
                  <span className="text-[#E2E2DF]">{deviceDetails?.canvasHash || 'cv_c41e'}</span>
                </div>
              </div>
              <p className="text-[10px] text-[#8A9096] italic pt-0.5">
                * 注：登录手机号将直接与此底层硬件特征码安全关联，无论切换多少次员工，设备指纹均持久保持不变。
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Mode Switcher Tabs */}
          <div className="flex p-1 bg-[#111827] rounded-xl border border-[#37352F] gap-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode('sms');
                setErrorMessage('');
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                authMode === 'sms'
                  ? 'bg-[#37352F] text-white shadow-xs'
                  : 'text-[#A8A6A1] hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>短信验证码登录</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('pwd');
                setErrorMessage('');
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                authMode === 'pwd'
                  ? 'bg-[#37352F] text-white shadow-xs'
                  : 'text-[#A8A6A1] hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>手机密码登录</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('presets');
                setErrorMessage('');
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                authMode === 'presets'
                  ? 'bg-[#37352F] text-white shadow-xs'
                  : 'text-[#A8A6A1] hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#c99b3a]" />
              <span>在册账号选单</span>
            </button>
          </div>

          {/* Preset Accounts Quick Picker */}
          {authMode === 'presets' ? (
            <div className="space-y-2.5">
              <div className="text-xs text-[#A8A6A1] flex items-center justify-between">
                <span>选择已登记的{isMerchant ? '餐车在职员工' : '注册配送骑士'}手机号：</span>
                <span className="text-[11px] text-[#8A9096]">点击一键登录</span>
              </div>
              <div className="space-y-2">
                {presetList.map((preset) => {
                  const isCur = phone.replace(/\D/g, '') === preset.phone;
                  return (
                    <div
                      key={preset.phone}
                      onClick={() => handleSelectPreset(preset.phone)}
                      className={`p-3 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                        isCur
                          ? isMerchant
                            ? 'bg-[#c26d00]/10 border-[#c26d00]/40 text-white'
                            : 'bg-[#4d7a45]/10 border-[#4d7a45]/40 text-white'
                          : 'bg-[#111827]/70 border-[#37352F] hover:border-[#5A5854] text-[#E2E2DF]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[#37352F] flex items-center justify-center text-base shrink-0">
                          {preset.avatar}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-white truncate">
                              {preset.name}
                            </span>
                            <span className="text-[10px] tabular-nums px-1.5 py-0.2 rounded bg-[#37352F] text-[#D3D1CB]">
                              {'staffNo' in preset ? preset.staffNo : preset.riderNo}
                            </span>
                          </div>
                          <div className="text-xs tabular-nums text-[#A8A6A1] mt-0.5">
                            手机号: {maskPhoneNumber(preset.phone)} · {preset.tag}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectPreset(preset.phone);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 ${
                          isCur
                            ? isMerchant
                              ? 'bg-[#c26d00] text-[#001020] font-black'
                              : 'bg-[#4d7a45] text-[#001020] font-black'
                            : 'bg-[#37352F] hover:bg-[#5A5854] text-[#D3D1CB]'
                        }`}
                      >
                        {isCur ? '已选定' : '选择此号'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Phone Input */}
              <div>
                <label className="block text-xs font-semibold text-[#D3D1CB] mb-1.5 flex items-center justify-between">
                  <span>登录手机号 (必填)</span>
                  <span className="text-[11px] text-[#8A9096] tabular-nums">11位大陆号码</span>
                </label>
                <div className="relative flex items-center">
                  <div className="absolute left-3 text-[#A8A6A1] text-xs tabular-nums font-bold select-none">
                    +86
                  </div>
                  <input
                    type="tel"
                    maxLength={11}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="请输入手机号码"
                    className="w-full bg-[#111827] border border-[#5A5854] rounded-xl pl-12 pr-4 py-2.5 text-sm text-white tabular-nums placeholder:text-[#71767B] focus:outline-none focus:border-[#c26d00] transition-colors"
                  />
                  {phone && (
                    <button
                      type="button"
                      onClick={() => setPhone('')}
                      className="absolute right-3 text-[#8A9096] hover:text-[#D3D1CB] text-xs cursor-pointer"
                    >
                      清空
                    </button>
                  )}
                </div>
              </div>

              {/* Mode 1: SMS Code Input */}
              {authMode === 'sms' && (
                <div>
                  <label className="block text-xs font-semibold text-[#D3D1CB] mb-1.5 flex items-center justify-between">
                    <span>短信验证码</span>
                    <span className="text-[11px] text-[#8A9096]">
                      6 位数字 · 5 分钟有效
                    </span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      value={smsCode}
                      onChange={(e) => setSmsCode(e.target.value.trim())}
                      placeholder="6位短信验证码"
                      className="flex-1 bg-[#111827] border border-[#5A5854] rounded-xl px-3.5 py-2.5 text-sm text-white tabular-nums tracking-wider placeholder:text-[#71767B] focus:outline-none focus:border-[#c26d00] transition-colors"
                    />
                    <button
                      type="button"
                      disabled={countdown > 0 || isSending}
                      onClick={handleSendCode}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 border ${
                        countdown > 0
                          ? 'bg-[#37352F] text-[#8A9096] border-[#5A5854] cursor-not-allowed'
                          : isMerchant
                          ? 'bg-[#c26d00]/20 hover:bg-[#c26d00]/30 text-[#dcbd7e] border-[#c26d00]/40'
                          : 'bg-[#4d7a45]/20 hover:bg-[#4d7a45]/30 text-[#a3c79a] border-[#4d7a45]/40'
                      }`}
                    >
                      {isSending ? '发送中...' : countdown > 0 ? `${countdown}s 后重新发送` : '获取验证码'}
                    </button>
                  </div>

                  {/* 图形验证码：发码触发限频（HTTP 428）时展开 */}
                  {captcha && (
                    <div className="mt-2 p-2.5 bg-[#c26d00]/10 border border-[#c26d00]/30 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#dcbd7e] flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5" /> 操作过于频繁，请完成验证
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCaptcha(null);
                            setCaptchaAnswer('');
                            setCaptchaError('');
                          }}
                          className="text-[11px] text-[#A8A6A1] hover:text-white cursor-pointer"
                        >
                          取消
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="select-none tabular-nums text-sm font-bold tracking-wider text-white bg-[#111827] border border-[#5A5854] rounded-lg px-3 py-2">
                          {captcha.question}
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={captchaAnswer}
                          onChange={(e) => setCaptchaAnswer(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="答案"
                          className="w-20 bg-[#111827] border border-[#5A5854] rounded-xl px-3 py-2.5 text-sm text-white tabular-nums focus:outline-none focus:border-[#c26d00]"
                        />
                        <button
                          type="button"
                          disabled={isSending || !captchaAnswer.trim()}
                          onClick={handleCaptchaSend}
                          className={`px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 border ${
                            isMerchant
                              ? 'bg-[#c26d00]/20 hover:bg-[#c26d00]/30 text-[#dcbd7e] border-[#c26d00]/40'
                              : 'bg-[#4d7a45]/20 hover:bg-[#4d7a45]/30 text-[#a3c79a] border-[#4d7a45]/40'
                          }`}
                        >
                          {isSending ? '提交中...' : '验证并发送'}
                        </button>
                      </div>
                      {captchaError && (
                        <div className="text-[11px] text-[#d4736d] tabular-nums">{captchaError}</div>
                      )}
                    </div>
                  )}
                  {/* 通道说明：区分「演示通道」与「真实短信」 */}
                  <p className="text-[10.5px] text-[#8A9096] mt-1.5 leading-snug">
                    验证码由服务端下发并校验（5 分钟有效 · 最多试 5 次）。
                    若服务器未配置阿里云短信，会走演示通道并自动填码。
                  </p>
                </div>
              )}

              {/* Mode 2: Password Input */}
              {authMode === 'pwd' && (
                <div>
                  <label className="block text-xs font-semibold text-[#D3D1CB] mb-1.5 flex items-center justify-between">
                    <span>账号密码</span>
                    <span className="text-[11px] text-[#8A9096]">预设密码: 888888</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="请输入登录密码"
                      className="w-full bg-[#111827] border border-[#5A5854] rounded-xl px-3.5 pr-10 py-2.5 text-sm text-white placeholder:text-[#71767B] focus:outline-none focus:border-[#c26d00] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 text-[#A8A6A1] hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {/* Error Message Alert */}
              {errorMessage && (
                <div className="p-2.5 rounded-xl bg-[#ba1a1a]/10 border border-[#ba1a1a]/30 text-[#d4736d] text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className={`w-full py-3 rounded-xl font-bold text-sm text-[#001020] flex items-center justify-center gap-2 cursor-pointer shadow-lg transition ${
                  isMerchant
                    ? 'bg-gradient-to-r from-[#c99b3a] to-[#c26d00] hover:from-[#dcbd7e] hover:to-[#c99b3a]'
                    : 'bg-gradient-to-r from-[#7fae76] to-[#4d7a45] hover:from-[#a3c79a] hover:to-[#7fae76]'
                } ${isLoading ? 'opacity-70 cursor-wait' : ''}`}
              >
                {isLoading ? (
                  <>
                    <RotateCw className="w-4 h-4 animate-spin" />
                    <span>正在核验手机号与绑定硬件特征...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      手机号验证并进入{roleName}工作台
                    </span>
                    <ArrowRight className="w-4 h-4 ml-0.5" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Security and Fingerprint Invariance Note Footer */}
        <div className="p-3 bg-[#001020] border-t border-[#37352F]/80 text-[11px] text-[#A8A6A1] flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[#A8A6A1]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#7fae76] shrink-0" />
            <span>手机号实名鉴权 · 设备硬件指纹信息持续不变</span>
          </div>
          <span className="text-[10px] text-[#8A9096] tabular-nums">Urban Radar Auth v3.2</span>
        </div>
      </motion.div>
    </div>
  );
};
