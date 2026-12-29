import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, ChartPie, HandCoins, Landmark, ReceiptText, Sunrise } from 'lucide-react';

const features = [
  [HandCoins, 'সদস্য চাঁদা', 'চলতি মাসের চাঁদা, আগের বকেয়া ও পেমেন্টের অবস্থা দেখুন।'],
  [ChartPie, 'প্রজেক্টের হিসাব', 'প্রতিটি উদ্যোগের বিনিয়োগ, মুনাফা ও ফেরত পাওয়া মূলধনের হিসাব রাখুন।'],
  [ReceiptText, 'বেতন ও খরচ', 'মাসভিত্তিক বেতন, সভা ও অন্যান্য খরচের বিস্তারিত দেখুন।'],
  [Landmark, 'তহবিলের অবস্থা', 'হাতে থাকা টাকা, বিনিয়োগ ও মোট সম্পদের হিসাব মিলিয়ে নিন।'],
];

export default function Home() {
  return (
    <div className="home">
      <section className="shell hero-layout">
        <div>
          <p className="kicker"><Sunrise aria-hidden size={23} /> ঊষাণ কমিউনিটি ফান্ড</p>
          <h1>সবার তহবিল,<br /><span>সবার হিসাব।</span></h1>
          <p className="intro">সদস্যদের মাসিক চাঁদা থেকে শুরু করে প্রজেক্টের আয়-ব্যয় আর সঞ্চয়। ঊষাণের সব হিসাব দেখুন এক জায়গায়।</p>
          <div className="flex items-center flex-wrap gap-x-7 gap-y-4">
            <Link href="/login" className="action">লগইন করুন <ArrowRight size={19} /></Link>
            <Link href="/register" className="text-link">নতুন নিবন্ধন <ArrowUpRight size={18} /></Link>
          </div>
        </div>
        <div className="landscape">
          <Image src="/dawn.webp" alt="ভোরের আলোয় বাংলার নদীতে পালতোলা নৌকা" fill preload sizes="(max-width: 760px) 94vw, (max-width: 1280px) 48vw, 580px" />
        </div>
      </section>
      <section id="services" className="services">
        <div className="shell">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2>তহবিল ব্যবস্থাপনা</h2>
            <Link href="/members" className="text-link text-sm">সদস্য তালিকা <ArrowUpRight size={17} /></Link>
          </div>
          <div className="features">
            {features.map(([Icon, title, description]) => (
              <article key={title}>
                <Icon strokeWidth={1.6} size={30} aria-hidden />
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="shell flex flex-wrap items-center justify-between gap-5 py-12">
        <div>
          <h2>আপনার ড্যাশবোর্ড</h2>
          <p className="text-muted mt-2">সংগঠনে আপনার দায়িত্ব অনুযায়ী পেমেন্ট, শিট, রিপোর্ট ও নোটিশ দেখুন।</p>
        </div>
        <Link href="/login" className="text-link">পোর্টালে প্রবেশ করুন <ArrowRight size={18} /></Link>
      </section>
    </div>
  );
}
