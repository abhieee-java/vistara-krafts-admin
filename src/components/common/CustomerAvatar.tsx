import React, { useState } from 'react';

interface CustomerAvatarProps {
  name?: string;
  avatarUrl?: string;
  className?: string;
  textClassName?: string;
}

export const CustomerAvatar: React.FC<CustomerAvatarProps> = ({
  name = '',
  avatarUrl = '',
  className = 'w-8 h-8 rounded-full',
  textClassName = 'text-xs font-bold'
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (name || 'V').trim().charAt(0).toUpperCase() || 'V';
  const showImg = Boolean(avatarUrl && /^https?:\/\//i.test(avatarUrl) && !imgFailed);

  if (showImg) {
    return (
      <img
        src={avatarUrl}
        alt={name || 'Customer'}
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
        className={`${className} object-cover border border-[#e6e2d8] bg-[#faf8f5] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${className} bg-[#1c1b18] text-[#cda851] flex items-center justify-center shrink-0 ${textClassName}`}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
};
