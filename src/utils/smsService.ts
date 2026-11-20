/**
 * 短信验证码客户端（唯一入口）
 * ----------------------------------------------------------------------------
 * 后端：服务器 /opt/foodtruck/sms-service.js（systemd: sms-service，127.0.0.1:3300）
 * 反代：Caddy `/api/sms/*` → strip_prefix → 127.0.0.1:3300（同源，无 CORS）
 *
 * 约定：
 *   · 前端不接触任何 AccessKey / 签名 / 模板，只调本文件两个函数；
 *   · 后端在 SMS_MOCK=1 时返回 devCode，本文件把它透出给调用方，仅开发期自动填码；
 *   · 生产（SMS_MOCK=0 + 阿里云配置齐全）时不返回 devCode。
 *
 * 2026-11-18 新增：替换此前写死的 888888 假验证码。
 * 2026-11-18 二轮：接入图形验证码（HTTP 428）+ 员工白名单校验 / 登录审计上报。
 */

import { safeGetStorage, safeSetStorage } from './safeStorage';

export type SmsPurpose = 'login' | 'bind' | 'reset';

/** 图形验证码题目（后端 /send 428 时下发，或 /captcha 主动拉取） */
export interface SmsCaptcha {
  id: string;
  question: string;
  sig: string;
}

/** 提交图形验证码答案 */
export interface SmsCaptchaAnswer {
  captchaId: string;
  captchaAnswer: string;
  captchaSig: string;
}

export interface SmsSendResult {
  ok: boolean;
  mock?: boolean;
  /** 仅 mock 模式返回，便于开发期自测 */
  devCode?: string;
  expiresIn?: number;
  error?: string;
  message?: string;
  retryAfter?: number;
  /** 【2026-11-21】统一倒计时字段：新版资料页按此值起倒计时，服务端只给 retryAfter 时由下方归一化补齐 */
  cooldownSeconds?: number;
  /** HTTP 428：需要先完成图形验证码再发码 */
  captchaRequired?: boolean;
  /** HTTP 428 时下发的题目与签名 */
  captcha?: SmsCaptcha;
  /** 原始 HTTP 状态码（可选，便于调用方诊断） */
  httpStatus?: number;
}

export interface SmsVerifyResult {
  ok: boolean;
  verified?: boolean;
  /** 绑定场景：手机号是否已写入账号档案 */
  bound?: boolean;
  /** 登录成功后服务端签发的会话令牌，用于受控写接口鉴权 */
  sessionToken?: string;
  error?: string;
  message?: string;
  remaining?: number;
}

/** 在册员工信息（服务端 staff_members 表为准） */
export interface StaffCheckMember {
  phone: string;
  name: string;
  role: string;
  roleTitle: string;
  staffNo: string;
}

/** 员工白名单校验结果 */
export interface StaffCheckResult {
  ok: boolean;
  allowed: boolean;
  member?: StaffCheckMember;
  message?: string;
}

/** 登录审计上报载荷（写 login_logs + upsert staff_accounts） */
export interface StaffLoginReport {
  phone: string;
  kind: 'merchant' | 'rider';
  name?: string;
  role?: string;
  staffNo?: string;
  hardwareHash?: string;
  success: boolean;
  reason?: string;
}

const BASE = '/api/sms';

/** 登录会话令牌本地键：所有受控写接口（/data/write）都要带它 */
export const SESSION_TOKEN_KEY = 'obsidian_session_token';

function timeout(ms: number): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), ms));
}

async function readJson<T>(res: Response): Promise<{ data: T; status: number }> {
  const data = (await res.json().catch(() => ({}))) as T;
  return { data, status: res.status };
}

async function request<T>(path: string, body: unknown, ms = 8000, headers?: Record<string, string>): Promise<{ data: T; status: number }> {
  const res = await Promise.race([
    fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(headers || {}) },
      body: JSON.stringify(body)
    }),
    timeout(ms)
  ]);
  return readJson<T>(res);
}

async function get<T>(path: string, ms = 8000): Promise<{ data: T; status: number }> {
  const res = await Promise.race([
    fetch(`${BASE}${path}`, { method: 'GET' }),
    timeout(ms)
  ]);
  return readJson<T>(res);
}

/** 发送验证码（后端限频：同号 60s 一次、24h 10 条；触发限频时返回 428 图形验证码） */
export async function sendSmsCode(
  phone: string,
  purpose: SmsPurpose = 'login',
  captcha?: SmsCaptchaAnswer
): Promise<SmsSendResult> {
  try {
    const body: Record<string, unknown> = { phone, purpose };
    if (captcha) {
      body.captchaId = captcha.captchaId;
      body.captchaAnswer = captcha.captchaAnswer;
      body.captchaSig = captcha.captchaSig;
    }
    const { data, status } = await request<SmsSendResult>('/send', body);
    // HTTP 428（或 error 标记）：需要先完成图形验证码，透出题目让 UI 插面板
    if (status === 428 || data.error === 'CAPTCHA_REQUIRED') {
      return {
        ...data,
        ok: false,
        captchaRequired: true,
        captcha: data.captcha,
        httpStatus: status,
        message: data.message || '操作过于频繁，请完成图形验证'
      };
    }
    return { ...data, httpStatus: status, cooldownSeconds: data.cooldownSeconds ?? data.retryAfter ?? (data.ok ? 60 : undefined) };
  } catch (e) {
    return { ok: false, error: 'NETWORK', message: `短信服务不可达：${(e as Error).message}` };
  }
}

/** 校验验证码；purpose=bind 且带 uid 时后端会把手机号写入 profiles */
export async function verifySmsCode(
  phone: string,
  code: string,
  purpose: SmsPurpose = 'login',
  uid?: string
): Promise<SmsVerifyResult> {
  try {
    const { data } = await request<SmsVerifyResult>('/verify', { phone, code, purpose, uid });
    // 登录成功后立即持久化会话令牌，供受控写接口使用
    if (data?.ok && data?.sessionToken) {
      safeSetStorage(SESSION_TOKEN_KEY, data.sessionToken);
    }
    return data;
  } catch (e) {
    return { ok: false, error: 'NETWORK', message: `短信服务不可达：${(e as Error).message}` };
  }
}

/**
 * 员工白名单校验：登录前必调，以服务端 staff_members 为唯一权威。
 * 网络异常时保守拒绝，避免「任意号码登录」漏洞。
 */
export async function checkStaff(phone: string, kind: 'merchant' | 'rider'): Promise<StaffCheckResult> {
  try {
    const { data } = await get<StaffCheckResult>(
      `/staff/check?phone=${encodeURIComponent(phone)}&kind=${encodeURIComponent(kind)}`,
      6000
    );
    return data;
  } catch (e) {
    return { ok: false, allowed: false, message: `员工名单校验服务不可达：${(e as Error).message}` };
  }
}

/** 登录审计上报（fire-and-forget，失败静默，绝不阻断登录主流程） */
export async function reportStaffLogin(payload: StaffLoginReport): Promise<void> {
  try {
    await request('/staff/login', payload, 3000);
  } catch {
    /* 上报失败静默 */
  }
}

/**
 * 主控密钥登录（应急通道）：用总部签发的 MK-XXXX-XXXX-XXXX 密钥换取最高权限主体。
 * 沿用 BASE('/api/sms') + POST request 辅助；密钥格式由服务端权威校验，
 * 失败时统一透出 message，前端不区分「密钥不存在 / 已失效」等细节。
 */
export async function masterLogin(key: string): Promise<{
  ok: boolean;
  principal?: { role: string; scope: string; name: string; staffNo: string; label?: string };
  expiresAt?: string | null;
  /** 主控登录成功后服务端签发的会话令牌 */
  sessionToken?: string;
  message?: string;
}> {
  try {
    const { data } = await request<{
      ok?: boolean;
      principal?: { role?: string; scope?: string; name?: string; staffNo?: string; label?: string };
      expiresAt?: string | null;
      sessionToken?: string;
      message?: string;
    }>('/auth/master/login', { key });
    // 主控登录后持久化会话令牌（总部会话，可写 trucks/auth_settings/dish_links 等）
    if (data?.ok && data?.sessionToken) {
      safeSetStorage(SESSION_TOKEN_KEY, data.sessionToken);
    }
    return {
      ok: Boolean(data?.ok),
      ...(data?.principal
        ? {
            principal: {
              role: String(data.principal.role ?? ''),
              scope: String(data.principal.scope ?? ''),
              name: String(data.principal.name ?? ''),
              staffNo: String(data.principal.staffNo ?? ''),
              ...(data.principal.label ? { label: String(data.principal.label) } : {})
            }
          }
        : {}),
      ...(data?.expiresAt !== undefined ? { expiresAt: data.expiresAt } : {}),
      ...(data?.sessionToken ? { sessionToken: data.sessionToken } : {}),
      ...(data?.message ? { message: data.message } : {})
    };
  } catch (e) {
    return { ok: false, message: `主控密钥服务不可达：${(e as Error).message}` };
  }
}

/** 主动拉取一张图形验证码（供 UI 刷新题目；失败返回 null） */
export async function getCaptcha(): Promise<SmsCaptcha | null> {
  try {
    const { data } = await get<{ id?: string; question?: string; sig?: string; captcha?: SmsCaptcha }>(
      '/captcha',
      5000
    );
    const cap = data.captcha || data;
    if (cap.id && cap.question && cap.sig) {
      return { id: cap.id, question: cap.question, sig: cap.sig };
    }
    return null;
  } catch {
    return null;
  }
}

/** 通道状态（页面可据此显示「演示通道 / 真实短信」） */
export async function getSmsMode(): Promise<{ mock: boolean; configured: boolean }> {
  try {
    const res = await Promise.race([
      fetch(`${BASE}/health`),
      timeout(4000)
    ]);
    const data = await res.json();
    return { mock: String(data?.mode) === 'mock', configured: Boolean(data?.configured) };
  } catch {
    return { mock: true, configured: false };
  }
}

/* ==========================================================================
 * 短信验证策略（总部统一配置）
 * 后端：GET/POST /api/sms/auth/settings，GET/POST /api/sms/auth/verify-state
 * 2026-11-18 新增：手机号验证有效期闸门 + 总部策略配置入口
 * ========================================================================== */

/** 短信验证策略设置 */
export interface AuthSettings {
  phoneReverifyDays: number;
  deviceLoginEnabled: boolean;
  presetsEnabled: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

/** 读取验证策略设置；失败返回 null，由调用方按默认值处理 */
export async function getAuthSettings(): Promise<AuthSettings | null> {
  try {
    const { data } = await get<{ ok?: boolean; settings?: AuthSettings }>('/auth/settings', 5000);
    return data?.settings ?? null;
  } catch {
    return null;
  }
}

/** 保存验证策略设置（权限由服务端按总部账号校验）；失败时透出 message */
export async function saveAuthSettings(p: {
  phoneReverifyDays: number;
  updatedBy?: string;
}): Promise<{ ok: boolean; message?: string; settings?: AuthSettings }> {
  try {
    const token = safeGetStorage<string>(SESSION_TOKEN_KEY, '');
    const { data } = await request<{
      ok?: boolean;
      message?: string;
      settings?: AuthSettings;
    }>(
      '/auth/settings',
      p,
      5000,
      token ? { 'x-session-token': token } : undefined
    );
    return {
      ok: Boolean(data?.ok),
      ...(data?.message ? { message: data.message } : {}),
      ...(data?.settings ? { settings: data.settings } : {})
    };
  } catch (e) {
    return { ok: false, message: `设置服务不可达：${(e as Error).message}` };
  }
}

/** 查询手机号验证状态（是否超过总部设置的有效期需要重新验证）；网络异常时保守放行 */
export async function getVerifyState(phone: string): Promise<{
  needsReverify: boolean;
  days: number;
  elapsedDays?: number;
  lastVerifiedAt?: string | null;
  message?: string | null;
}> {
  const fallback = { needsReverify: false, days: 30 };
  try {
    const { data } = await get<{
      ok?: boolean;
      needsReverify?: boolean;
      days?: number;
      elapsedDays?: number;
      lastVerifiedAt?: string | null;
      message?: string | null;
    }>(`/auth/verify-state?phone=${encodeURIComponent(phone)}`, 5000);
    return {
      needsReverify: Boolean(data?.needsReverify),
      days: typeof data?.days === 'number' ? data.days : fallback.days,
      ...(typeof data?.elapsedDays === 'number' ? { elapsedDays: data.elapsedDays } : {}),
      ...(data?.lastVerifiedAt !== undefined ? { lastVerifiedAt: data.lastVerifiedAt } : {}),
      ...(data?.message !== undefined ? { message: data.message } : {})
    };
  } catch {
    return fallback;
  }
}

/** 标记手机号已验证（fire-and-forget，失败静默，绝不阻断登录主流程） */
export async function markPhoneVerified(
  phone: string,
  uid?: string,
  deviceHash?: string
): Promise<void> {
  try {
    await request(
      '/auth/verify-state',
      { phone, ...(uid ? { uid } : {}), ...(deviceHash ? { deviceHash } : {}) },
      3000
    );
  } catch {
    /* 打点失败静默 */
  }
}

/* ==========================================================================
 * 双因子密码账密（短信码 + 密码）
 * 后端：POST /api/sms/auth/password/register | /auth/password/login
 * 规则：短信码校验通过后才比对密码；密码至少 8 位；密码错 5 次锁 15 分钟
 * ========================================================================== */

/** 双因子注册结果 */
export interface PasswordAuthResult {
  ok: boolean;
  uid?: string;
  /** 登录成功后服务端签发的会话令牌 */
  sessionToken?: string;
  message?: string;
  error?: string;
}

/** 双因子注册：短信验证码 + 密码同时校验，通过后建号并记录手机号已验证 */
export async function passwordRegister(p: {
  phone: string;
  password: string;
  code: string;
  uid?: string;
  deviceHash?: string;
}): Promise<PasswordAuthResult> {
  try {
    const { data } = await request<PasswordAuthResult>('/auth/password/register', p);
    return {
      ok: Boolean(data?.ok),
      ...(data?.uid ? { uid: String(data.uid) } : {}),
      ...(data?.message ? { message: data.message } : {}),
      ...(data?.error ? { error: data.error } : {})
    };
  } catch (e) {
    return { ok: false, error: 'NETWORK', message: `密码注册服务不可达：${(e as Error).message}` };
  }
}

/** 双因子登录：短信验证码 + 密码同时校验，通过后返回 uid（密码错 5 次锁 15 分钟） */
export async function passwordLogin(p: {
  phone: string;
  password: string;
  code: string;
  deviceHash?: string;
}): Promise<PasswordAuthResult> {
  try {
    const { data } = await request<PasswordAuthResult>('/auth/password/login', p);
    // 双因子登录成功后持久化会话令牌
    if (data?.ok && data?.sessionToken) {
      safeSetStorage(SESSION_TOKEN_KEY, data.sessionToken);
    }
    return {
      ok: Boolean(data?.ok),
      ...(data?.uid ? { uid: String(data.uid) } : {}),
      ...(data?.sessionToken ? { sessionToken: data.sessionToken } : {}),
      ...(data?.message ? { message: data.message } : {}),
      ...(data?.error ? { error: data.error } : {})
    };
  } catch (e) {
    return { ok: false, error: 'NETWORK', message: `密码登录服务不可达：${(e as Error).message}` };
  }
}

/* ==========================================================================
 * 设备免登录令牌（签发 / 校验 / 吊销）
 * 后端：POST /api/sms/auth/device/issue | /auth/device/validate | /auth/device/revoke
 * 语义：令牌有效期 = 管理员设置的 phoneReverifyDays；
 *       服务端每次校验都用「当前设置」重算，管理员改小立即失效。
 * 2026-11-18 新增：登录成功后签发令牌，指纹免登录改为先校验令牌。
 * ========================================================================== */

/** 签发设备免登录令牌（登录成功后调用；失败不阻断登录主流程） */
export async function issueDeviceToken(p: {
  phone: string;
  deviceHash?: string;
  uid?: string;
}): Promise<{
  ok: boolean;
  token?: string;
  days?: number;
  expiresAt?: string;
  message?: string;
}> {
  try {
    const { data } = await request<{
      ok?: boolean;
      token?: string;
      days?: number;
      expiresAt?: string;
      message?: string;
    }>('/auth/device/issue', p, 5000);
    return {
      ok: Boolean(data?.ok),
      ...(data?.token ? { token: String(data.token) } : {}),
      ...(typeof data?.days === 'number' ? { days: data.days } : {}),
      ...(data?.expiresAt ? { expiresAt: String(data.expiresAt) } : {}),
      ...(data?.message ? { message: String(data.message) } : {})
    };
  } catch (e) {
    return { ok: false, message: `设备令牌签发服务不可达：${(e as Error).message}` };
  }
}

/**
 * 校验设备免登录令牌：服务端按当前 phoneReverifyDays 重算有效期。
 * 网络异常时返回 ok:false + reason:'NETWORK' 且 valid:true（不误判为失效），
 * 由调用方决定是否走 /auth/verify-state 兜底。
 */
export async function validateDeviceToken(
  token: string,
  deviceHash?: string
): Promise<{
  ok: boolean;
  valid: boolean;
  phone?: string;
  uid?: string;
  days?: number;
  remainingSeconds?: number;
  reason?: string;
  message?: string;
}> {
  try {
    const { data } = await request<{
      ok?: boolean;
      valid?: boolean;
      phone?: string;
      uid?: string;
      days?: number;
      remainingSeconds?: number;
      reason?: string;
      message?: string;
    }>(
      '/auth/device/validate',
      { token, ...(deviceHash ? { deviceHash } : {}) },
      5000
    );
    return {
      ok: Boolean(data?.ok),
      valid: Boolean(data?.valid),
      ...(data?.phone ? { phone: String(data.phone) } : {}),
      ...(data?.uid ? { uid: String(data.uid) } : {}),
      ...(typeof data?.days === 'number' ? { days: data.days } : {}),
      ...(typeof data?.remainingSeconds === 'number' ? { remainingSeconds: data.remainingSeconds } : {}),
      ...(data?.reason ? { reason: String(data.reason) } : {}),
      ...(data?.message ? { message: String(data.message) } : {})
    };
  } catch (e) {
    // 接口不可达：不判失效，交给调用方用 verify-state 兜底，避免误踢用户
    return {
      ok: false,
      valid: true,
      reason: 'NETWORK',
      message: `设备令牌校验服务不可达：${(e as Error).message}`
    };
  }
}

/** 吊销设备令牌（fire-and-forget，失败静默） */
export async function revokeDeviceToken(token: string): Promise<void> {
  try {
    await request('/auth/device/revoke', { token }, 3000);
  } catch {
    /* 吊销失败静默 */
  }
}

/* ==========================================================================
 * 受控写接口（唯一写入出口）
 * ----------------------------------------------------------------------------
 * 数据库匿名写权限已收回，前端不得再直连 PostgREST 写（会 401）。
 * 所有 insert/upsert/update/delete 统一走 POST /api/sms/data/write，
 * 由服务端按会话令牌校验表白名单 / 总部 / 本店权限。
 * ========================================================================== */

export interface GuardedWriteParams {
  table: string;
  op: 'insert' | 'upsert' | 'update' | 'delete';
  /** 写入载荷（单条对象；接口只收单个对象，不收数组） */
  data?: Record<string, unknown>;
  /** update/delete 的匹配条件 */
  match?: Record<string, unknown>;
}

export interface GuardedWriteResult {
  ok: boolean;
  rows?: any[];
  error?: string;
  message?: string;
}

/** 受控写入：带 x-session-token 调服务端写接口；401 统一提示重新登录 */
export async function guardedWrite(p: GuardedWriteParams): Promise<GuardedWriteResult> {
  const token = safeGetStorage<string>(SESSION_TOKEN_KEY, '');
  const body: Record<string, unknown> = { table: p.table, op: p.op };
  if (p.data !== undefined) body.data = p.data;
  if (p.match !== undefined) body.match = p.match;

  try {
    const { data, status } = await request<GuardedWriteResult>(
      '/data/write',
      body,
      8000,
      token ? { 'x-session-token': token } : undefined
    );
    // 会话过期/无效：统一提示重新登录，不再透出技术码
    if (status === 401) {
      return { ok: false, error: data?.error || 'NO_SESSION', message: '登录已过期，请重新登录' };
    }
    if (!data?.ok) {
      return {
        ok: false,
        ...(data?.error ? { error: data.error } : {}),
        message: data?.message || '保存失败'
      };
    }
    return { ok: true, ...(Array.isArray(data?.rows) ? { rows: data.rows } : {}) };
  } catch (e) {
    return { ok: false, error: 'NETWORK', message: `写入服务不可达：${(e as Error).message}` };
  }
}
