import React, { useState, useEffect } from 'react';
import { MerchantSession, resolveSessionAvatar } from '../../utils/staffAndRiderAuthEngine';

interface StaffAvatarProps {
  session?: MerchantSession | null;
  size?: 'sm' | 'md';
}

export const StaffAvatar: React.FC<StaffAvatarProps> = ({ session, size = 'sm' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const name = session?.name || '张伟 (店长)';
  const avatarSrc = resolveSessionAvatar(session);
  const initial = name.trim().slice(0, 1) || '店';

  useEffect(() => {
    setImgFailed(false);
  }, [avatarSrc]);

  const sizeClass = size === 'sm' ? 'w-5 h-5 text-[10px]' : 'w-8 h-8 text-[12px]';

  if (avatarSrc && !imgFailed) {
    return (
      <img
        src={avatarSrc}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover border border-[var(--sc-line-soft)] shrink-0 transition-transform duration-fast group-hover/staff:scale-105 hover:scale-105`}
      />
    );
  }

  return (
    <span
      aria-label={name}
      className={`${sizeClass} rounded-full bg-[var(--sc-brand-primary-soft)] text-[var(--sc-brand-primary)] border border-[var(--sc-brand-primary)]/30 font-bold flex items-center justify-center shrink-0 select-none transition-transform duration-fast group-hover/staff:scale-105 hover:scale-105`}
    >
      {initial}
    </span>
  );
};
