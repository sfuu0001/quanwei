import React, { useEffect, useState } from 'react';
import { Mail, Lock, LogOut, ShieldCheck } from 'lucide-react';
import {
  changePassword,
  getCloudSession,
  onAuthStateChange,
  sendOtpCode,
  signInWithPassword,
  signOut,
  startPasswordReset,
  startSignupOtp,
  verifyOtp,
  CloudUser
} from '../utils/cloudAuth';

/**
 * 云登录卡片（阶段四增强）
 * ----------------------------------------------------------------------------
 * 登录是**可选增强**而非门禁：不登录照样能扫码开台、加菜、结算。
 * 登录后的收益：同一个账号在任何设备、任何浏览器都被认成同一个人，
 * 不再受「两台同型号手机撞车」的影响。
 *
 * 平台只提供邮箱密码 + 邮箱验证码两种方式（无匿名登录、无手机号、无二维码），
 * 且仅在已发布的 HTTPS 域名上可用 —— 本地/preview 打开会失败，属预期行为。
 */
type Tab = 'password' | 'otp' | 'signup';

export const CloudAuthCard: React.FC = () => {
  const [user, setUser] = useState<CloudUser | null>(null);
  const [tab, setTab] = useState<Tab>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  // 验证码流程的中间态：注册验证码要记住 verificationId 与是否老用户
  const [pending, setPending] = useState<{ verificationId: string; isExistingUser: boolean } | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpHandle, setOtpHandle] = useState<any>(null);

  useEffect(() => {
    void getCloudSession().then(setUser).catch(() => setUser(null));
    const unsub = onAuthStateChange((u) => setUser(u));
    return unsub;
  }, []);

  const reset = () => {
    setCode('');
    setPending(null);
    setOtpSent(false);
    setOtpHandle(null);
  };

  const handlePasswordLogin = async () => {
    if (!email || !password) return setMsg('请填写邮箱与密码');
    setBusy(true); setMsg('');
    try {
      const u = await signInWithPassword(email.trim(), password);
      if (!u) return setMsg('账号或密码不正确');
      setUser(u);
      setMsg('已登录，正在刷新以应用身份…');
      setTimeout(() => window.location.reload(), 700);
    } catch {
      setMsg('登录失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  /** 验证码登录：发码 → 校验 */
  const handleSendLoginOtp = async () => {
    if (!email) return setMsg('请填写邮箱');
    setBusy(true); setMsg('');
    try {
      const started: any = await sendOtpCode(email.trim());
      if (started?.error) return setMsg(started.error.message || '验证码发送失败');
      setOtpHandle(started?.data ?? null);
      setOtpSent(true);
      setMsg('验证码已发送，请查收邮件');
    } catch {
      setMsg('验证码发送失败');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyLoginOtp = async () => {
    if (!otpHandle) return setMsg('请先获取验证码');
    setBusy(true); setMsg('');
    try {
      const completed: any = await otpHandle.verify({ token: code.trim() });
      if (completed?.error) return setMsg(completed.error.message || '验证码不正确');
      setMsg('已登录，正在刷新以应用身份…');
      setTimeout(() => window.location.reload(), 700);
    } catch {
      setMsg('验证失败');
    } finally {
      setBusy(false);
    }
  };

  /** 注册：先发验证码，校验时带上密码 */
  const handleSendSignupOtp = async () => {
    if (!email) return setMsg('请填写邮箱');
    if (!password || password.length < 6) return setMsg('密码至少 6 位');
    setBusy(true); setMsg('');
    try {
      const sent: any = await startSignupOtp(email.trim());
      if (sent?.error) return setMsg(sent.error.message || '验证码发送失败');
      // 已注册用户不应走注册流程，用中性文案引导去登录
      if (sent?.data?.isExistingUser) {
        setMsg('该邮箱已注册，请改用「密码登录」或「验证码登录」');
        setTab('password');
        return;
      }
      setPending({ verificationId: String(sent.data.verificationId || ''), isExistingUser: false });
      setMsg('验证码已发送，请查收邮件');
    } catch {
      setMsg('验证码发送失败');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteSignup = async () => {
    if (!pending) return setMsg('请先获取验证码');
    setBusy(true); setMsg('');
    try {
      const res: any = await verifyOtp({
        verificationId: pending.verificationId,
        token: code.trim(),
        email: email.trim(),
        isExistingUser: pending.isExistingUser,
        password
      });
      if (res?.error) return setMsg(res.error.message || '注册失败');
      setMsg('注册成功，正在刷新以应用身份…');
      setTimeout(() => window.location.reload(), 700);
    } catch {
      setMsg('注册失败');
    } finally {
      setBusy(false);
    }
  };

  /** 忘记密码：发码 → 用 nonce 设置新密码 */
  const handleResetPassword = async () => {
    if (!email) return setMsg('请填写邮箱');
    setBusy(true); setMsg('');
    try {
      const started: any = await startPasswordReset(email.trim());
      if (started?.error) return setMsg(started.error.message || '发送失败');
      const nonce = window.prompt('请输入邮件中的验证码');
      const np = window.prompt('请输入新密码（至少 6 位）');
      if (!nonce || !np) return setMsg('已取消');
      const done: any = await started.data.updateUser({ nonce: nonce.trim(), password: np });
      if (done?.error) return setMsg(done.error.message || '重置失败');
      setMsg('密码已重置，请重新登录');
      setTab('password');
    } catch {
      setMsg('重置失败');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async () => {
    const oldP = window.prompt('当前密码');
    const newP = window.prompt('新密码（至少 6 位）');
    if (!oldP || !newP) return;
    setBusy(true);
    try {
      const r: any = await changePassword(oldP, newP);
      setMsg(r?.error ? (r.error.message || '修改失败') : '密码已更新');
    } catch {
      setMsg('修改失败');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    await signOut();
    setUser(null);
    setMsg('已退出登录');
    setBusy(false);
  };

  const inputCls =
    'w-full bg-white/70 ring-1 ring-black/[0.08] rounded-lg px-3 py-2 text-sm outline-none transition focus:bg-white focus:ring-black/25 focus:shadow-[0_0_0_3px_rgba(20,24,28,0.06)] placeholder:text-neutral-400';

  return (
    <section data-purpose="cloud-auth" className="w-full">
      <h3 className="text-base font-black tracking-tight text-neutral-900 mb-2">账号（可选）</h3>
      <div className="bg-white/72 backdrop-blur-xl rounded-2xl ring-1 ring-black/[0.07] shadow-[0_12px_32px_-16px_rgba(17,24,39,0.3),inset_0_1px_0_rgba(255,255,255,0.85)] p-3.5">
        {user ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span className="text-xs font-bold text-neutral-900">已登录</span>
              <span className="ml-auto text-[11px] text-neutral-500 truncate max-w-[55%]">{user.email}</span>
            </div>
            <p className="text-[10px] text-neutral-500 leading-relaxed">
              同一账号在任何手机、任何浏览器都会被认成同一个人，换设备开台也能接着同桌的菜单继续点。
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleChangePassword}
                className="flex-1 py-2 rounded-lg bg-white/70 ring-1 ring-black/[0.08] text-xs font-bold text-neutral-700 active:scale-95 transition"
              >
                修改密码
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={busy}
                className="flex-1 py-2 rounded-lg bg-[#14181C] text-white text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition shadow-[0_6px_16px_-9px_rgba(20,24,28,0.7)]"
              >
                <LogOut className="w-3.5 h-3.5" />
                退出登录
              </button>
            </div>
            {msg && <p className="text-[10px] text-neutral-500">{msg}</p>}
          </div>
        ) : (
          <>
            <div className="flex gap-1 mb-3 bg-black/[0.05] ring-1 ring-black/[0.04] rounded-xl p-1">
              {([
                ['password', '密码登录'],
                ['otp', '验证码登录'],
                ['signup', '注册']
              ] as Array<[Tab, string]>).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => { setTab(key); reset(); setMsg(''); }}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-all duration-normal ${
                    tab === key
                      ? 'bg-white text-neutral-900 shadow-[0_2px_8px_-2px_rgba(17,24,39,0.18)] ring-1 ring-black/[0.05]'
                      : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="邮箱"
                  className={`${inputCls} pl-8`}
                />
              </div>

              {(tab === 'password' || tab === 'signup') && (
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tab === 'signup' ? '设置密码（至少 6 位）' : '密码'}
                    className={`${inputCls} pl-8`}
                  />
                </div>
              )}

              {(tab === 'otp' || (tab === 'signup' && pending)) && (
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="邮件中的验证码"
                  className={inputCls}
                />
              )}

              {tab === 'password' && (
                <button
                  type="button"
                  onClick={handlePasswordLogin}
                  disabled={busy}
                  className="w-full py-2 rounded-lg bg-[#14181C] text-white text-xs font-bold active:scale-95 transition shadow-[0_6px_16px_-9px_rgba(20,24,28,0.7)]"
                >
                  {busy ? '登录中…' : '登录'}
                </button>
              )}

              {tab === 'otp' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={otpSent ? handleVerifyLoginOtp : handleSendLoginOtp}
                    disabled={busy}
                    className="flex-1 py-2 rounded-lg bg-[#14181C] text-white text-xs font-bold active:scale-95 transition shadow-[0_6px_16px_-9px_rgba(20,24,28,0.7)]"
                  >
                    {busy ? '处理中…' : otpSent ? '验证并登录' : '发送验证码'}
                  </button>
                  {otpSent && (
                    <button
                      type="button"
                      onClick={reset}
                      className="px-3 py-2 rounded-lg bg-white/70 ring-1 ring-black/[0.08] text-xs font-bold text-neutral-600"
                    >
                      重来
                    </button>
                  )}
                </div>
              )}

              {tab === 'signup' && (
                <button
                  type="button"
                  onClick={pending ? handleCompleteSignup : handleSendSignupOtp}
                  disabled={busy}
                  className="w-full py-2 rounded-lg bg-[#14181C] text-white text-xs font-bold active:scale-95 transition shadow-[0_6px_16px_-9px_rgba(20,24,28,0.7)]"
                >
                  {busy ? '处理中…' : pending ? '验证并注册' : '发送验证码'}
                </button>
              )}

              <button
                type="button"
                onClick={handleResetPassword}
                className="text-[10px] text-neutral-500 underline"
              >
                忘记密码？
              </button>

              {msg && <p className="text-[10px] text-neutral-500">{msg}</p>}
              <p className="text-[10px] text-neutral-400 leading-relaxed">
                不登录也可以扫码开台点餐；登录只是为了让多台设备认出同一个人。
              </p>
            </div>
          </>
        )}
      </div>
    </section>
  );
};
