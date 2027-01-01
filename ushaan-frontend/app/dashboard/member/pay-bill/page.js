'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CircleCheck, History } from 'lucide-react';
import PageLoading, { LoadError } from '@/components/PageLoading';
import PaymentForm from '@/components/PaymentForm';
import { usePortalPage } from '@/lib/session';
import api from '@/lib/api';
import { dashboardPath, FUND_ROLES } from '@/lib/constants';

export default function MemberPayBill() {
  const [loadError, setLoadError] = useState(false);
  const [dues, setDues] = useState(null);
  const [success, setSuccess] = useState('');

  const fetchPaymentData = async () => {
    setDues(null);
    setLoadError(false);
    try {
      const response = await api.get('/payments/my/dues');
      setDues(response.data);
    } catch (err) {
      setLoadError(true);
      console.error(err);
    }
  };

  const user = usePortalPage(FUND_ROLES, fetchPaymentData, true);

  if (!user) return <PageLoading />;

  return (
    <div className="portal py-8 px-4">
      <div className="max-w-xl mx-auto">
        <Link className="text-link text-sm mb-5" href={dashboardPath(user.role)}>
          <ArrowLeft size={16} /> ড্যাশবোর্ড
        </Link>
        <h1 className="mb-5">পেমেন্ট করুন</h1>
        {success && (
          <p role="status" className="flex items-center gap-2 rounded-xl bg-mint text-brand font-semibold p-4 mb-4">
            <CircleCheck size={20} className="shrink-0" /> {success}
          </p>
        )}
        <div className="panel p-6 md:p-8">
          {loadError ? <LoadError retry={fetchPaymentData} /> : !dues ? <PageLoading /> : (
            <PaymentForm dues={dues} onSuccess={(message) => {
              setSuccess(message);
              fetchPaymentData();
            }} />
          )}
          <Link href="/dashboard/member/payment-history" className="text-link text-sm mt-5">
            <History size={17} /> পেমেন্ট ইতিহাস দেখুন
          </Link>
        </div>
      </div>
    </div>
  );
}
