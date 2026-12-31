'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useList } from '@/lib/useList';
import { useSession } from '@/lib/session';
import { dashboardPath } from '@/lib/constants';
import PageLoading, { LoadError } from '@/components/PageLoading';

const amount = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 });

function Breakdown({ monthly, fines }) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
      <span>চাঁদা ৳ {amount.format(monthly)}</span>
      <span>জরিমানা ৳ {amount.format(fines)}</span>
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
  const monthly = dues.reduce((sum, row) => sum + Number(row.monthlyDueAmount ?? row.dueAmount), 0);
  const fines = dues.reduce((sum, row) => sum + Number(row.fineDueAmount ?? 0), 0);
  return (
    <div className="portal">
      <div className="shell max-w-3xl py-8">
        <Link className="text-link text-sm mb-5" href={dashboardPath(user?.role)}>
          <ArrowLeft size={16} /> ড্যাশবোর্ড
        </Link>
        <h1>সদস্যদের বকেয়া তালিকা</h1>
        <section className="panel mt-5 overflow-hidden">
          <div className="flex items-center justify-between gap-3 bg-mist p-4">
            <div>
              <span className="font-semibold">মোট বকেয়া · {dues.length.toLocaleString('bn-BD')} জন</span>
              {dues.length > 0 && <Breakdown monthly={monthly} fines={fines} />}
            </div>
            <strong className="text-danger shrink-0 text-lg">৳ {amount.format(monthly + fines)}</strong>
          </div>
          {dues.length === 0 && <p className="py-10 text-muted text-center">কারও চাঁদা বা জরিমানা বকেয়া নেই।</p>}
          <ul className="divide-y divide-line">
            {dues.map(row => (
              <li key={row.id} className="flex justify-between items-center gap-3 px-4 py-3">
                <div>
                  <span>{row.name}</span>
                  <Breakdown monthly={row.monthlyDueAmount ?? row.dueAmount} fines={row.fineDueAmount ?? 0} />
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
