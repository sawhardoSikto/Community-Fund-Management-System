'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Layers3, Minus, Plus } from 'lucide-react';
import api from '@/lib/api';
import { useInvalidateMemberLists } from '@/lib/useList';

const taka = amount => '৳ ' + amount.toLocaleString('bn-BD');

export function useSharePrice() {
  return useQuery({
    queryKey: ['/settings/shares'],
    queryFn: async ({ signal }) => (await api.get('/settings/shares', { signal })).data.sharePrice,
    gcTime: 0,
    retry: 1,
  });
}

export function SharePicker({ count, onChange, price }) {
  const shares = Number(count);
  const max = price ? Math.floor(99999999 / price) : 1;
  const valid = Number.isInteger(shares) && shares >= 1 && shares <= max;
  return (
    <div>
      <label htmlFor="shareCount" className="block text-sm font-semibold text-ink mb-2">মাসিক চাঁদা · শেয়ার সংখ্যা *</label>
      <div className="flex items-center gap-1.5">
        <button type="button" className="p-3 rounded-lg bg-mint text-brand disabled:opacity-40" aria-label="শেয়ার কমান"
          disabled={!price || shares <= 1} onClick={() => onChange(shares - 1)}><Minus size={18} /></button>
        <input className="auth-input text-center" type="number" inputMode="numeric" required min="1" max={max}
          disabled={!price} name="shareCount" id="shareCount" value={count} onChange={e => onChange(e.target.value)} />
        <button type="button" className="p-3 rounded-lg bg-mint text-brand disabled:opacity-40" aria-label="শেয়ার বাড়ান"
          disabled={!price || shares >= max} onClick={() => onChange(shares + 1)}><Plus size={18} /></button>
      </div>
      <p aria-live="polite" className="mt-2 text-sm font-semibold text-brand">
        {!price ? 'চাঁদার হার লোড হচ্ছে…' : valid ? `${shares}x শেয়ার · ${taka(price * shares)} / মাস` : 'সঠিক শেয়ার সংখ্যা দিন'}
      </p>
    </div>
  );
}

function MemberShares({ members, price, save, busy }) {
  const [memberId, setMemberId] = useState('');
  const [count, setCount] = useState(1);
  const member = members.find(u => u.id === Number(memberId));
  return (
    <form className="space-y-4" onSubmit={event => {
      event.preventDefault();
      if (member) save('/users/' + member.id, { shareCount: Number(count) });
    }}>
      <label className="block font-semibold">সদস্যের শেয়ার
        <select required className="auth-input mt-2" value={memberId} onChange={event => {
          const id = event.target.value;
          setMemberId(id);
          setCount(members.find(u => u.id === Number(id))?.shareCount || 1);
        }}>
          <option value="">সদস্য নির্বাচন করুন</option>
          {members.map(u => <option value={u.id} key={u.id}>{u.name} · {u.shareCount}x · {u.email}</option>)}
        </select>
      </label>
      {member && <>
        <SharePicker price={price} count={count} onChange={setCount} />
        <button className="action compact" disabled={busy || member.shareCount === Number(count)}>শেয়ার সংরক্ষণ</button>
      </>}
    </form>
  );
}

export default function ShareSettings({ members, showToast, refresh }) {
  const { data: price, isError, refetch } = useSharePrice();
  const invalidate = useInvalidateMemberLists();
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(null);

  async function save(url, changes) {
    setBusy(true);
    try {
      if (changes.sharePrice) await api.post(url, changes);
      else await api.patch(url, changes);
      invalidate();
      showToast('মাসিক চাঁদা ও শেয়ার হালনাগাদ হয়েছে।');
      await refresh();
    } catch (error) {
      showToast(error.response?.data?.message || 'সংরক্ষণ করা যায়নি।', false);
      setBusy(false);
    }
  }

  const proposed = Number(draft ?? price);
  return (
    <section className="panel p-5 text-sm">
      <h2 className="text-base font-bold flex items-center gap-2"><Layers3 className="text-brand" size={20} />মাসিক চাঁদা ও শেয়ার</h2>
      <p className="mt-1 mb-5 text-muted leading-relaxed">পরিবর্তন চলতি মাস থেকে কার্যকর হবে। আগের মাসের বকেয়া ও জমা দেওয়া বিল অপরিবর্তিত থাকবে।</p>
      {isError ? <button className="text-link" onClick={() => refetch()}>হার লোড হয়নি। আবার চেষ্টা করুন</button>
        : !price ? <p>লোড হচ্ছে…</p> : (
          <div className="grid gap-6 sm:grid-cols-2">
            <form className="space-y-4" onSubmit={event => {
              event.preventDefault();
              if (confirm(`সবার প্রতি শেয়ারের মাসিক চাঁদা ${taka(price)} থেকে ${taka(proposed)} করবেন?`)) {
                save('/settings/shares', { sharePrice: proposed });
              }
            }}>
              <label className="block font-semibold">প্রতি শেয়ারের মাসিক চাঁদা (৳)
                <input type="number" className="auth-input mt-2" value={draft ?? price} min="1" max="99999999"
                  required onChange={e => setDraft(e.target.value)} />
              </label>
              <div className="bg-mist rounded-lg p-3 flex flex-wrap gap-3 text-brand font-medium">
                {[1, 2, 3].map(n => <span key={n}>{n}x · {taka(proposed * n)}</span>)}
              </div>
              <button className="action compact" disabled={busy || proposed === price}>চাঁদার হার সংরক্ষণ</button>
            </form>
            <MemberShares members={members} price={price} save={save} busy={busy} />
          </div>
        )}
    </section>
  );
}
