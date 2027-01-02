'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronRight, Plus, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { useList } from '@/lib/useList';
import { usePortalPage } from '@/lib/session';
import { dashboardPath } from '@/lib/constants';
import { accountingRoles, billingRoles, hubPath, sections } from '@/lib/accounting';
import api from '@/lib/api';
import PageLoading, { LoadError } from '../PageLoading';
import AccountingLinks from './AccountingLinks';
import EntryDialog from './EntryDialog';
import Records from './Records';

function ChartOfAccounts({ rows, undo, processing }) {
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
                  <button className="ml-auto rounded-lg p-2 text-muted hover:bg-blush hover:text-danger"
                    disabled={processing !== null} aria-label={h.name + ' খাত মুছুন'} onClick={() => undo(h.id)}>
                    <Trash2 size={16} />
                  </button>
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
  income: 'আয়ের বিল তৈরি হয়েছে।',
  chart: 'হিসাবের খাত তৈরি হয়েছে।',
  expense: 'খরচের বিল সংরক্ষিত হয়েছে।',
  receive: 'পেমেন্ট গ্রহণ করা হয়েছে।',
};

function Section({ view, user, self }) {
  const section = sections[view];
  const chart = view === 'chart';
  const backLabel = chart ? 'Accounting Hub' : 'ড্যাশবোর্ড';
  const { rows, loading, error, retry } = useList(section.url);
  const [creating, setCreating] = useState(self ? 'self' : null);
  const [processing, setProcessing] = useState(null);
  const [notice, setNotice] = useState(null);

  function saved() {
    setCreating(null);
    setNotice({ message: savedMessages[view] });
    retry();
  }

  async function undo(id) {
    const [question, message] = {
      chart: ['খাতটি মুছবেন? আগের বিল ও লেনদেনে খাতের নাম থাকবে।', 'খাত মুছে ফেলা হয়েছে।'],
      income: ['এই বকেয়া বিল বাতিল করবেন?', 'আয়ের বিল বাতিল হয়েছে।'],
      expense: ['এই খরচের বিল মুছে ফেলবেন?', 'খরচের বিল মুছে ফেলা হয়েছে।'],
      receive: ['অনুমোদন বাতিল করে পেমেন্টটি অপেক্ষমাণ রাখবেন? শিটের ব্যালেন্স আবার হিসাব করা হবে।', 'পেমেন্টটি আবার অনুমোদনের অপেক্ষায় আছে।'],
    }[view];
    if (!confirm(question)) return;
    setProcessing(id);
    try {
      const { data } = view === 'receive'
        ? await api.patch('/payments/' + id + '/status', { status: 'pending' })
        : await api.delete((view === 'expense' ? '/expenses' : section.url) + '/' + id);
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
        <Link className="text-link justify-self-start text-sm" href={chart ? hubPath : dashboardPath(user.role)} aria-label={backLabel}>
          <ArrowLeft size={16} /><span className="max-[400px]:hidden">{backLabel}</span><span className="min-[400px]:hidden">ফিরুন</span>
        </Link>
        <h1 className="col-span-2 sm:col-span-1 sm:row-start-2" lang="en">{section.title}</h1>
        <button className="action compact col-start-2 row-start-1 sm:row-span-2 sm:self-end" lang="en"
          onClick={() => { setNotice(null); setCreating('new'); }}>
          <Plus size={17} />{section.action}
        </button>
      </div>
      {view === 'income' && <p className="mb-4 text-sm text-muted">
        মাসের শুরুতে সদস্যের শেয়ার অনুযায়ী চাঁদার বিল স্বয়ংক্রিয়ভাবে তৈরি হয়। অন্য খাতের জন্য নতুন বিল তৈরি করুন।
      </p>}
      {view === 'expense' && <p className="mb-4 text-sm text-muted">
        বেতনের জন্য <Link className="font-semibold text-brand underline" href={sections.chart.path}>Chart of Accounts</Link> থেকে Salary খাত যোগ করে এখানে খরচ লিখুন।
      </p>}
      {notice && (
        <div role={notice.error ? 'alert' : 'status'} className={'mb-4 flex items-center gap-3 justify-between px-4 py-3 rounded-lg text-sm ' +
          (notice.error ? 'bg-blush text-danger' : 'bg-mint text-brand')}>
          {notice.message}
          <button className="shrink-0 font-semibold" onClick={() => setNotice(null)}>বন্ধ করুন</button>
        </div>
      )}
      {loading ? <PageLoading /> : error ? <LoadError retry={retry} />
        : view === 'chart' ? <div className="panel p-5"><ChartOfAccounts rows={rows} undo={undo} processing={processing} /></div>
        : <Records view={view} rows={rows} undo={undo} processing={processing} />}
      {creating && <EntryDialog kind={view} userId={user.id} self={creating === 'self'} close={() => setCreating(null)} saved={saved} />}
    </>
  );
}

export default function AccountingHub({ view, self = false }) {
  const user = usePortalPage(view === 'income' ? billingRoles : accountingRoles, null, true);
  if (!user) return <PageLoading />;
  return (
    <div className="portal shell pt-6 sm:pt-8">
      {view ? <Section view={view} user={user} self={self} /> : (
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
