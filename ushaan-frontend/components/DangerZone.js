'use client';

import { useState } from 'react';
import { ShieldAlert, Trash2 } from 'lucide-react';
import api from '@/lib/api';

const actions = [
  ['সব শিট মুছুন', '/sheets/reset'],
  ['পুরোনো বেতনের রেকর্ড মুছুন', '/salaries/reset'],
  ['সব পেমেন্ট মুছুন', '/payments/reset'],
  ['সদস্যদের সব ওপেনিং ব্যালেন্স মুছুন', '/payments/opening-balances/reset'],
  ['তহবিলের প্রারম্ভিক ব্যালেন্স রিসেট করুন', '/settings/reset'],
  ['সব সাধারণ খরচ মুছুন', '/expenses/reset/all'],
];

export default function DangerZone({ refresh, showToast }) {
  const [busy, setBusy] = useState(false);
  async function reset(label, endpoint) {
    const confirmation = window.prompt(`“${label}” স্থায়ীভাবে তথ্য মুছে ফেলবে। নিশ্চিত করতে RESET লিখুন।`);
    if (confirmation !== 'RESET') return;
    setBusy(true);
    try {
      await api.delete(endpoint);
      showToast('রিসেট সম্পন্ন হয়েছে।');
      await refresh();
    } catch {
      showToast('রিসেট করা যায়নি।', false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-blush border border-red-200 rounded-2xl p-5">
      <h2 className="font-bold text-danger flex items-center gap-2">
        <ShieldAlert size={20} /> বিপজ্জনক অঞ্চল (Danger Zone)
      </h2>
      <p className="text-xs text-muted mt-2 mb-4">
        নির্বাচিত তথ্য স্থায়ীভাবে মুছে যাবে। আগে ব্যাকআপ সংরক্ষণ করুন।
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {actions.map(([label, endpoint]) => (
          <button key={endpoint} disabled={busy} onClick={() => reset(label, endpoint)}
            className="flex items-center justify-between gap-2 px-3 py-3 text-left bg-white hover:bg-red-50 border border-red-200 rounded-lg text-xs font-bold text-danger">
            {label}<Trash2 size={16} className="shrink-0" />
          </button>
        ))}
      </div>
    </section>
  );
}
