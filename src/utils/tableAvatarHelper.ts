/**
 * 同桌点餐食客头像工具库
 * 提供统一且确定性（Deterministic）的食客头像匹配算法
 */

export const TABLE_COMPANION_AVATARS = [
  '/img/2f13e669d5d0.webp',
  '/img/2c38b9bd3d58.webp',
  '/img/127f4695b431.webp',
  '/img/553a120937fd.webp',
  '/img/79542a867e9f.webp',
  '/img/89439772d906.webp',
];

export function getMemberAvatar(id: string, index: number = 0): string {
  if (!id) return TABLE_COMPANION_AVATARS[0];
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return TABLE_COMPANION_AVATARS[(hash + index) % TABLE_COMPANION_AVATARS.length];
}
