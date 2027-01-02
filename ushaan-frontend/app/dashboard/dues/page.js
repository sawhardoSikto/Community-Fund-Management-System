'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useList } from '@/lib/useList';
import { useSession } from '@/lib/session';
import { dashboardPath } from '@/lib/constants';
import PageLoading, { LoadError } from '@/components/PageLoading';

const amount = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 });

function hasBreakdown(row) {
  return row.monthlyDueAmount != null && row.fineDueAmount != null;
}

function Breakdown({ monthly, fines }) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted">
      <span>চাঁদা ৳ {amount.format(monthly)}</span>
      {fines > 0 && (
        <span className="font-semibold text-danger">+ বকেয়া অন্যান্য বিল ৳ {amount.format(fines)}</span>
      )}
    </div>
  );
}

function DuesSummary({ dues, retry }) {
  if (!dues.every(hasBreakdown)) {
    return (
      <div className="bg-sand p-4 text-sm" role="alert">
        <p>বিলের তথ্য অসম্পূর্ণ। নিচের অঙ্কে অন্যান্য বিল বাদ থাকতে পারে।</p>
        <Link className="text-link mt-2" href="/dashboard/monthly-sheet">মাসিক শিট দেখুন</Link>
        <button className="text-link ml-4" onClick={retry}>আবার চেষ্টা করুন</button>
      </div>
    );
  }

  const monthly = dues.reduce((sum, row) => sum + Number(row.monthlyDueAmount), 0);
  const fines = dues.reduce((sum, row) => sum + Number(row.fineDueAmount), 0);
  return (
    <div className="flex items-center justify-between gap-3 bg-mist p-4">
      <div>
        <span className="font-semibold">মোট বকেয়া · {dues.length.toLocaleString('bn-BD')} জন</span>
        {dues.length > 0 && <Breakdown monthly={monthly} fines={fines} />}
      </div>
      <strong className="text-danger shrink-0 text-lg">৳ {amount.format(monthly + fines)}</strong>
    </div>
  );
}

export default function DuesPage() {
  const user = useSession();
  const { rows, loading, error, retry } = useList('/users?view=dues');
  if (loading) return <PageLoading />;
  if (error) return <LoadError retry={retry} />;

  const dues = rows.filter(row => row.isApproved && row.dueAmount > 0)
    .sort((a, b) => b.dueAmount - a.dueAmount);
  return (
    <div className="portal">
      <div className="shell max-w-3xl py-8">
        <Link className="text-link text-sm mb-5" href={dashboardPath(user?.role)}>
          <ArrowLeft size={16} /> ড্যাশবোর্ড
        </Link>
        <h1>সদস্যদের বকেয়া তালিকা</h1>
        <section className="panel mt-5 overflow-hidden">
          <DuesSummary dues={dues} retry={retry} />
          {dues.length === 0 && <p className="py-10 text-muted text-center">কারও চাঁদা বা অন্যান্য বিল বকেয়া নেই।</p>}
          <ul className="divide-y divide-line">
            {dues.map(row => (
              <li key={row.id} className="flex justify-between items-center gap-3 px-4 py-3">
                <div>
                  <span>{row.name}</span>
                  {hasBreakdown(row) && <Breakdown monthly={row.monthlyDueAmount} fines={row.fineDueAmount} />}
                </div>
                <strong className="text-danger shrink-0">৳ {amount.format(row.dueAmount)}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
