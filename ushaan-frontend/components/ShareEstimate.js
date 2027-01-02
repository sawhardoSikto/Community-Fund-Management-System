'use client';

import { useState } from 'react';
import { Calculator, ChevronDown } from 'lucide-react';
import { money } from '@/lib/accounting';
import { useSharePrice } from './ShareSettings';

function Estimate({ members, assets }) {
  const { data: price, isError, refetch } = useSharePrice();
  const [count, setCount] = useState('1');
  const [months, setMonths] = useState('0');
  const shares = members.reduce((n, member) => member.isApproved ? n + Number(member.shareCount) : n, 0);
  if (!shares || assets == null || Number(assets) < 0) {
    return <p className="mt-4 text-muted">মোট শেয়ার ও সম্পদ যাচাই করুন। এখন আনুমানিক মূল্য দেখানো যাচ্ছে না।</p>;
  }
  if (isError) return <button className="text-link mt-4" onClick={() => refetch()}>হার লোড হয়নি। আবার চেষ্টা করুন</button>;
  if (!price) return <p role="status" className="mt-4">লোড হচ্ছে…</p>;
  const current = Number(assets) / shares;
  const estimate = current + Number(months) * price;
  const valid = months !== '' && Number.isInteger(Number(months)) && Number(months) >= 0 &&
    Number.isInteger(Number(count)) && Number(count) > 0 && Number.isSafeInteger(Math.round(estimate * Number(count) * 100));

  return (
    <div className="mt-4 border-t border-line pt-4">
      <p>প্রকাশিত শিট অনুযায়ী মোট সম্পদ {money(assets)} ÷ {shares.toLocaleString('bn-BD')}টি শেয়ার = প্রতি শেয়ারে এখন {money(current)}</p>
      <div className="grid gap-4 mt-4 sm:grid-cols-2 lg:grid-cols-3 items-end">
        <label className="font-semibold">কত মাস পরে যোগ দেবেন
          <input type="number" min="0" step="1" inputMode="numeric" className="auth-input mt-1.5" value={months}
            onChange={e => setMonths(e.target.value)} />
        </label>
        <label className="font-semibold">নতুন সদস্যের শেয়ার সংখ্যা
          <input type="number" min="1" step="1" inputMode="numeric" className="auth-input mt-1.5" value={count}
            onChange={e => setCount(e.target.value)} />
        </label>
        <div aria-live="polite" className="rounded-xl bg-mint text-pine px-4 py-3 sm:col-span-2 lg:col-span-1">
          {valid ? <>
            <p>প্রতি শেয়ারে {money(estimate)}</p>
            <p className="font-bold text-lg">আনুমানিক মোট {money(estimate * Number(count))}</p>
          </> : 'সঠিক মাস ও শেয়ার সংখ্যা দিন।'}
        </div>
      </div>
      <p className="mt-3 text-muted leading-relaxed">হিসাবে প্রতি মাসে শেয়ারপ্রতি {money(price)} চাঁদা জমা ধরা হয়েছে। শেয়ার সংখ্যা অপরিবর্তিত ধরে ভবিষ্যতের লাভ, ক্ষতি বা খরচ বাদ রাখা হয়েছে। এই হিসাব থেকে কোনো বিল তৈরি হবে না।</p>
    </div>
  );
}

export default function ShareEstimate(props) {
  const [open, setOpen] = useState(false);
  return (
    <section className="panel p-5 text-sm">
      <button type="button" className="flex items-center gap-3 w-full text-left font-bold text-base"
        aria-expanded={open} onClick={() => setOpen(!open)}>
        <Calculator className="text-brand shrink-0" size={21} />
        নতুন সদস্যের সম্ভাব্য শেয়ার মূল্য
        <ChevronDown className={'ml-auto shrink-0 ' + (open ? 'rotate-180' : '')} size={18} />
      </button>
      {open && <Estimate {...props} />}
    </section>
  );
}
