'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useList } from '@/lib/useList';
import { useSession } from '@/lib/session';
import { dashboardPath } from '@/lib/constants';
import PageLoading, { LoadError } from '@/components/PageLoading';

export default function DuesPage() {
  const user = useSession();
  const { rows, loading, error, retry } = useList('/users?view=dues');
  if (loading) return <PageLoading />;
  if (error) return <LoadError retry={retry} />;

  const dues = rows.filter(row => row.isApproved && row.dueAmount > 0)
    .sort((a, b) => b.dueAmount - a.dueAmount);
  const total = dues.reduce((sum, row) => sum + Number(row.dueAmount), 0);
  return (
    <div className="portal">
      <div className="shell max-w-3xl py-8">
        <Link className="text-link text-sm mb-5" href={dashboardPath(user?.role)}>
          <ArrowLeft size={16} /> ড্যাশবোর্ড
        </Link>
        <h1>সদস্যদের বকেয়া তালিকা</h1>
        <section className="panel mt-5 overflow-hidden">
          <div className="flex justify-between gap-3 bg-mist p-4 font-semibold">
            <span>বকেয়া চাঁদা · {dues.length.toLocaleString('bn-BD')} জন</span>
            <span className="text-danger">৳ {total.toLocaleString('bn-BD')}</span>
          </div>
          {dues.length === 0 && <p className="py-10 text-muted text-center">কারও চাঁদা বকেয়া নেই।</p>}
          <ul className="divide-y divide-line">
            {dues.map(row => (
              <li key={row.id} className="flex justify-between items-center gap-3 px-4 py-3">
                <span>{row.name}</span>
                <strong className="text-danger shrink-0">৳ {Number(row.dueAmount).toLocaleString('bn-BD')}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
