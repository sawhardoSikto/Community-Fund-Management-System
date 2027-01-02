'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronRight, Plus, TrendingDown, TrendingUp } from 'lucide-react';
import { useList } from '@/lib/useList';
import { usePortalPage } from '@/lib/session';
import { dashboardPath } from '@/lib/constants';
import { accountingRoles, hubPath, sections } from '@/lib/accounting';
import api from '@/lib/api';
import PageLoading, { LoadError } from '../PageLoading';
import AccountingLinks from './AccountingLinks';
import EntryDialog from './EntryDialog';
import Records from './Records';

function ChartOfAccounts({ rows }) {
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      {[
        ['income', 'আয়', 'Income', TrendingUp, 'text-brand bg-mint'],
        ['expense', 'খরচ', 'Expense', TrendingDown, 'text-danger bg-blush'],
      ].map(([type, label, title, Icon, colors]) => {
        const heads = rows.filter(h => h.type === type);
        return (
          <details key={type} open className="group rounded-xl border border-line overflow-hidden">
            <summary className={'flex gap-2 items-center cursor-pointer p-4 font-bold ' + colors}>
              <Icon size={20} /> {label} · {title}
              <span className="ml-auto text-sm">{heads.length.toLocaleString('bn-BD')}</span>
              <ChevronRight size={17} className="group-open:rotate-90" />
            </summary>
            <ul className="pl-4 pr-3 text-sm py-2">
              {!heads.length && <li className="py-4 text-muted">এখনও কোনো খাত তৈরি হয়নি।</li>}
              {heads.map(h => (
                <li key={h.id} className="flex gap-2 items-center min-h-11 py-2 border-l border-line">
                  <span className="w-4 border-b border-line shrink-0" />
                  <span className="text-muted font-mono text-xs">#{h.id}</span>
                  <span className="font-medium break-all">{h.name}</span>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </div>
  );
}

const savedMessages = {
  chart: 'হিসাবের খাত তৈরি হয়েছে।',
  expense: 'খরচের বিল সংরক্ষিত হয়েছে।',
  receive: 'পেমেন্ট গ্রহণ করা হয়েছে।',
};

function Section({ view, userId }) {
  const section = sections[view];
  const { rows, loading, error, retry } = useList(section.url);
  const [creating, setCreating] = useState(false);
  const [processing, setProcessing] = useState(null);
  const [notice, setNotice] = useState(null);

  function saved() {
    setCreating(false);
    setNotice({ message: savedMessages[view] });
    retry();
  }

  async function undo(id) {
    const expense = view === 'expense';
    if (!confirm(expense ? 'এই খরচের বিল মুছে ফেলবেন?' : 'অনুমোদন বাতিল করে পেমেন্টটি অপেক্ষমাণ রাখবেন? শিটের ব্যালেন্স আবার হিসাব করা হবে।')) return;
    setProcessing(id);
    try {
      const { data } = expense
        ? await api.delete('/expenses/' + id)
        : await api.patch('/payments/' + id + '/status', { status: 'pending' });
      const message = expense ? 'খরচের বিল মুছে ফেলা হয়েছে।' : 'পেমেন্টটি আবার অনুমোদনের অপেক্ষায় আছে।';
      setNotice({ message: data?.sheetWarning || message, error: !!data?.sheetWarning });
      await retry();
    } catch (err) {
      setNotice({ error: true, message: err.response?.data?.message || 'পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।' });
    } finally {
      setProcessing(null);
    }
  }

  return (
    <>
      <div className="grid grid-cols-[1fr_auto] items-center gap-y-3 mb-5">
        <Link className="text-link justify-self-start text-sm" href={hubPath} aria-label="Accounting Hub">
          <ArrowLeft size={16} /><span className="max-[400px]:hidden">Accounting Hub</span><span className="min-[400px]:hidden">ফিরুন</span>
        </Link>
        <h1 className="col-span-2 sm:col-span-1 sm:row-start-2" lang="en">{section.title}</h1>
        <button className="action compact col-start-2 row-start-1 sm:row-span-2 sm:self-end" lang="en"
          onClick={() => { setNotice(null); setCreating(true); }}>
          <Plus size={17} />{section.action}
        </button>
      </div>
      {notice && (
        <div role={notice.error ? 'alert' : 'status'} className={'mb-4 flex items-center gap-3 justify-between px-4 py-3 rounded-lg text-sm ' +
          (notice.error ? 'bg-blush text-danger' : 'bg-mint text-brand')}>
          {notice.message}
          <button className="shrink-0 font-semibold" onClick={() => setNotice(null)}>বন্ধ করুন</button>
        </div>
      )}
      {loading ? <PageLoading /> : error ? <LoadError retry={retry} />
        : view === 'chart' ? <div className="panel p-5"><ChartOfAccounts rows={rows} /></div>
        : <Records expenses={view === 'expense'} rows={rows} undo={undo} processing={processing} />}
      {creating && <EntryDialog kind={view} userId={userId} close={() => setCreating(false)} saved={saved} />}
    </>
  );
}

export default function AccountingHub({ view }) {
  const user = usePortalPage(accountingRoles, null, true);
  if (!user) return <PageLoading />;
  return (
    <div className="portal shell pt-6 sm:pt-8">
      {view ? <Section view={view} userId={user.id} /> : (
        <>
          <Link className="text-link text-sm" href={dashboardPath(user.role)}>
            <ArrowLeft size={16} />ড্যাশবোর্ড
          </Link>
          <h1 className="mt-3 mb-5" lang="en">Accounting Hub</h1>
          <AccountingLinks />
        </>
      )}
    </div>
  );
}
