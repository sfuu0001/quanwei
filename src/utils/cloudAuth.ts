/**
 * 云登录（阶段四增强，2026-10-09）
 * ----------------------------------------------------------------------------
 * 堂食点餐的默认形态是「扫码即用、不登录」，所以登录是**可选增强**而不是门禁：
 * 未登录照样能开台、加菜、结算（走设备码 + 心跳撞车那套设备身份）。
 *
 * 登录后多一层保障：**同一个账号在任何设备、任何浏览器都是同一个人** ——
 * 身份认领从「按指纹猜」升级为「按 auth_uid 认」，不再受同型号撞车的影响。
 *
 * 【必须遵守的平台约束】（auth/code-generation.md）
 *   · 只支持邮箱密码 + 邮箱验证码；**没有**匿名登录、手机号登录、二维码登录
 *   · 只在已发布的 HTTPS 域名上可用（localhost / preview 均不支持）
 *   · 绝不用 localStorage 伪造用户或 mock 会话
 *   · 一律走 SDK，不手写 fetch('/.cloud/auth/**')
 */
import { wbCloud } from './wbCloud';

export interface CloudUser {
  uid: string;
  email: string;
}

/** 当前会话（未登录返回 null；网络类异常也返回 null，不阻塞界面） */
export async function getCloudSession(): Promise<CloudUser | null> {
  try {
    const { data: session, error } = await wbCloud.auth.getSession();
    if (error || !session) return null;
    const user = (session as unknown as { user?: { id?: string; email?: string } }).user;
    if (!user?.id) return null;
    return { uid: String(user.id), email: String(user.email || '') };
  } catch {
    return null;
  }
}

/** 邮箱 + 密码登录 */
export async function signInWithPassword(email: string, password: string): Promise<CloudUser | null> {
  const { data: session, error } = await wbCloud.auth.signInWithPassword({ email, password });
  if (error || !session) return null;
  const user = (session as unknown as { user?: { id?: string; email?: string } }).user;
  return user?.id ? { uid: String(user.id), email: String(user.email || email) } : null;
}

/** 邮箱验证码登录：第一步发码，返回 verify 句柄 */
export async function sendOtpCode(email: string) {
  return wbCloud.auth.signInWithOtp({ email });
}

/** 邮箱验证码登录：第二步校验（把返回的 data 原样交给调用方拿 verify 用） */
export async function startSignupOtp(email: string) {
  return wbCloud.auth.sendOtp({ email });
}

/** 校验验证码并可带密码完成注册（注册要有密码才能用密码登录） */
export async function verifyOtp(params: {
  verificationId: string;
  token: string;
  email: string;
  isExistingUser: boolean;
  password?: string;
}) {
  return wbCloud.auth.verifyOtp(params);
}

/** 忘记密码：发起 */
export async function startPasswordReset(email: string) {
  return wbCloud.auth.resetPasswordForEmail(email);
}

/** 已登录时改密码 */
export async function changePassword(oldPassword: string, newPassword: string) {
  return wbCloud.auth.resetPasswordForOld({ oldPassword, newPassword });
}

/** 退出登录 */
export async function signOut(): Promise<void> {
  try {
    await wbCloud.auth.signOut();
  } catch {
    /* 静默 */
  }
}

/** 监听登录态变化（返回取消订阅函数） */
export function onAuthStateChange(cb: (user: CloudUser | null) => void): () => void {
  try {
    const unsub = wbCloud.auth.onAuthStateChange((_event: string, session: unknown) => {
      const user = (session as { user?: { id?: string; email?: string } } | null)?.user;
      cb(user?.id ? { uid: String(user.id), email: String(user.email || '') } : null);
    });
    return () => {
      try {
        (unsub as unknown as { unsubscribe?: () => void })?.unsubscribe?.();
      } catch {
        /* 静默 */
      }
    };
  } catch {
    return () => {};
  }
}
