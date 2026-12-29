import Image from 'next/image';
import { Sunrise } from 'lucide-react';

export default function AuthFrame({ title, intro, children }) {
  return (
    <div className="shell auth-wrap">
      <div className="auth-frame">
        <div className="auth-art">
          <Image src="/dawn.webp" alt="" fill sizes="(max-width: 820px) 1px, 480px" />
        </div>
        <section className="auth-form">
          <p className="kicker"><Sunrise size={20} /> ঊষাণ কমিউনিটি ফান্ড</p>
          <h1>{title}</h1>
          {intro && <p className="mt-2 text-muted text-sm">{intro}</p>}
          {children}
        </section>
      </div>
    </div>
  );
}
