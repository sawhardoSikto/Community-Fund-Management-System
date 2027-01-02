'use client';

import { useState } from 'react';
import { ChevronDown, Plus, Vote } from 'lucide-react';
import api from '@/lib/api';
import { useList } from '@/lib/useList';
import { bn, errorMessage, positionKey } from '@/app/elections/shared';

const positionsUrl = '/elections/positions';

export function useElectionPositions() {
  return useList(positionsUrl);
}

export function PositionSettings({ catalog, initiallyOpen = false }) {
  const { rows, error, loading, retry } = catalog;
  const [expanded, setExpanded] = useState(initiallyOpen);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  async function create(event) {
    event.preventDefault();
    if (!name.trim() || busy) return;
    if (rows.some(row => positionKey(row.name) === positionKey(name))) {
      setNotice({ error: true, message: 'এই পদবি আগেই যোগ করা হয়েছে।' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const { data } = await api.post(positionsUrl, { name: name.trim() });
      setName('');
      setNotice({ message: '“' + data.name + '” পদবি যোগ হয়েছে।' });
      await retry();
    } catch (err) {
      setNotice({ error: true, message: errorMessage(err) });
      if (err.response?.status === 409) await retry();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel p-5 text-sm">
      <h2>
        <button type="button" className="flex items-center gap-3 w-full text-left" aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>
          <Vote className="text-brand shrink-0" size={21} />
          <span className="flex-1">
            <span className="block text-base font-bold">ভোট সেটিংস</span>
            <span className="block mt-1 text-muted">নির্বাচনের পদবি দেখুন ও নতুন পদবি তৈরি করুন</span>
          </span>
          <ChevronDown size={18} className={expanded ? 'rotate-180' : ''} />
        </button>
      </h2>
      {expanded && (
        <div className="border-t border-line mt-4 pt-4">
          <form className="flex flex-col sm:flex-row gap-3 sm:items-end" onSubmit={create}>
            <label className="flex-1 font-semibold">পদবির নাম
              <input className="auth-input mt-1.5 font-normal" maxLength={80} required placeholder="যেমন, সাংগঠনিক সম্পাদক"
                value={name} disabled={busy} onChange={e => { setName(e.target.value); setNotice(null); }} />
            </label>
            <button type="submit" className="action compact min-h-11" disabled={!name.trim() || busy || loading || error}>
              <Plus size={17} />{busy ? 'যোগ হচ্ছে…' : 'পদবি যোগ করুন'}
            </button>
          </form>
          {notice && <p className={'mt-3 ' + (notice.error ? 'text-danger' : 'text-brand')}
            role={notice.error ? 'alert' : 'status'}>{notice.message}</p>}
          <div className="mt-5">
            {error ? <button className="text-link" type="button" onClick={retry}>তালিকা লোড হয়নি। আবার চেষ্টা করুন</button>
              : loading ? <p role="status">পদবি লোড হচ্ছে…</p>
              : !rows.length ? <p className="text-muted">নির্বাচন তৈরি করতে প্রথমে একটি পদবি যোগ করুন।</p>
              : <>
                <h3 className="font-semibold">পদবির তালিকা ({bn(rows.length)})</h3>
                <ul className="flex flex-wrap gap-2 mt-2">
                  {rows.map(row => <li key={row.id} className="bg-mint text-pine rounded-lg px-3 py-1.5">{row.name}</li>)}
                </ul>
              </>}
          </div>
        </div>
      )}
    </section>
  );
}

export default function VoteSettings() {
  const catalog = useElectionPositions();
  return <PositionSettings catalog={catalog} initiallyOpen />;
}
