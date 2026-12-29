'use client';

import Image from 'next/image';
import { useState } from 'react';

export default function UserAvatar({ user, className = 'size-8 rounded-full' }) {
  const [failed, setFailed] = useState(null);
  const photo = user?.photoUrl;
  if (photo && failed !== photo) {
    return (
      <Image unoptimized width={64} height={64}
        src={process.env.NEXT_PUBLIC_API_URL + photo}
        alt={user.name || 'প্রোফাইল ছবি'}
        onError={() => setFailed(photo)}
        className={`${className} shrink-0 object-cover`} />
    );
  }
  return (
    <span aria-hidden className={`${className} bg-mint text-brand flex items-center justify-center font-bold shrink-0 select-none`}>
      {user?.name?.[0]?.toUpperCase() || '?'}
    </span>
  );
}
