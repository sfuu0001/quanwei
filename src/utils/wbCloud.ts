/**
 * WorkBuddy 云服务访问层（2026-10-06 迁移）
 * ----------------------------------------------------------------------------
 * 腾讯云开发环境欠费停服后，桌台点餐链路整体迁至 WorkBuddy 云服务。
 * 本文件是唯一的客户端初始化点：
 *   - publicConfig（endpoint + publishableKey）来自云服务激活结果，
 *     是官方允许进前端代码的仅有的两个字段；
 *   - 所有模块（数据库/认证/存储/LLM）共享同一个 client 实例；
 *   - 一期无匿名登录：顾客链路走 anon 公开读写表 + 设备指纹身份，
 *     商家端走邮箱登录（authenticated 角色）。
 */
import { createWorkBuddyCloud } from '@tencent-ai/workbuddy-cloud-sdk';

/**
 * 云服务激活结果中的 publicConfig（发布安全字段，可进前端代码，勿进日志）
 *
 * 【2026-10-09 迁移说明】原环境 wbapp_wO0xp2LSwr40YgEMII1vHq（foodtruck-ordering）
 * 经服务端确认「does not belong to caller」——不属于当前账号，无法继续部署与复用，
 * 其云库也随之不可达（这正是桌台数据在各端表现为「隔离/不是单一源」的根因）。
 * 现迁至当前账号下的新应用：applicationId=wbapp_bzfOr32eVPvI7qLACLS0yC，
 * 域名 https://urbanradar-foodtruck.app.workbuddy.host，云库已重建并播种桌台。
 * endpoint 必须取自 publicConfig，禁止硬编码其它域名或从 location/env 推导。
 */
export const WB_PUBLIC_CONFIG = {
  // 【2026-10-10 阿里云迁移】自建服务器（PostgREST + Caddy，API 路径与 WB 云完全一致）。
  // 【2026-10-15 HTTPS 自适应】https 页面（正式域名）→ 同源绝对地址（Caddy 同域反代 /.cloud 与 /ws）；
  // http 场景（本地预览 / IP 直访）→ 保持绝对地址不变。旧 WB 云 endpoint 备份：https://urbanradar-foodtruck.app.workbuddy.host
  // accessKey 自 2026-10-10 起为 Caddy 层校验 token（旧 key 失效于 Caddy 匹配表）
  endpoint: (typeof window !== 'undefined' && window.location.protocol === 'https:'
    ? `https://${window.location.host}` // 同源绝对地址：兼容 SDK 内任意 URL 拼法
    : 'http://8.218.78.55') as string,
  accessKey: 'wbpk_6dcf0ea44fcc5a8a406ad1bdead4234030f99a8f',
  publishableKey: 'wbpk_6dcf0ea44fcc5a8a406ad1bdead4234030f99a8f'
} as const;

/** 应用标识（云服务与站点发布共用同一身份） */
export const WB_APPLICATION_ID = 'wbapp_bzfOr32eVPvI7qLACLS0yC';

/** 共享 client —— 全应用仅此一处初始化（泛型 any：行结构由调用方负责） */
export const wbCloud = createWorkBuddyCloud<any>({
  endpoint: WB_PUBLIC_CONFIG.endpoint,
  publishableKey: WB_PUBLIC_CONFIG.publishableKey
});

/** 数据库门面（supabase-js 风格 from()/rpc()） */
export const wbDb = wbCloud.database;

// WB 模式身份注入：一期无匿名登录 → 立即短路登录等待，
// 设备身份走确定性指纹（cust_local_<hash>，同设备恒定同值）
import { setIdentityProvider } from './identityBinding';
setIdentityProvider({
  async getUid() {
    return { ok: false, error: 'WB_MODE: 无云端匿名登录', permanent: true };
  }
});

/** { data, error } 信封 → 抛错式解包，调用点更干净 */
export function wbUnwrap<T>(result: { data: T; error: unknown }): T {
  const err = (result as { error?: unknown }).error;
  if (err) throw err;
  return result.data;
}

/** 掩码工具（与原 tableLink.maskId 同语义） */
export function wbMaskId(id: string | null | undefined): string {
  if (!id) return '';
  if (id.length <= 8) return id.replace(/.(?=.{2})/g, '*');
  return id.slice(0, 5) + '****' + id.slice(-4);
}
