'use client';

import { useState } from 'react';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { usePortalPage } from '@/lib/session';
import api from '@/lib/api';
import { FUND_ROLES, MONTH_NAMES } from '@/lib/constants';

export default function MemberPaymentHistory() {
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [myPayments, setMyPayments] = useState([]);

  const fetchPaymentHistory = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await api.get('/payments/my');
      setMyPayments(res.data.data || []);
    } catch (err) { setLoadError(true);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const user = usePortalPage(FUND_ROLES, fetchPaymentHistory, true);

  if (loadError) return <LoadError retry={fetchPaymentHistory} />;
  if (loading || !user) return <PageLoading />;

  return (
    <div className="portal py-10 px-4">
      <div className="max-w-xl mx-auto">
        {/* Title */}
        <div className="mb-6 text-center sm:text-left">
          <h1 className="text-2xl font-bold text-ink">পেমেন্ট ইতিহাস </h1>
          <p className="text-muted mt-1 text-sm">ঊষাণ কমিউনিটি ফান্ড</p>
        </div>

        {/* Payment History Card */}
        <div className="panel p-6 md:p-8">
          <h2 className="text-base font-bold text-ink mb-6 flex items-center gap-2 border-b border-line pb-4">
            <span className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center text-brand text-sm">
              <svg className="w-4 h-4 text-brand shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </span>
            আমার সব পেমেন্ট
          </h2>

          {myPayments.length === 0 ? (
            <div className="text-center py-12 text-muted text-sm">কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি</div>
          ) : (
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
              {myPayments.map(payment => (
                <div key={payment.id} className="flex items-start justify-between gap-3 px-4 py-3 bg-mist rounded-lg">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className={`w-2 h-2 rounded-full shrink-0 ${payment.status === 'approved' ? 'bg-emerald-400' : payment.status === 'pending' ? 'bg-brand' : 'bg-red-400'}`} />
                    <div>
                      <p className="text-sm font-semibold text-ink">{payment.head && payment.head.name + ' · '}{payment.type === 'fine' && 'জরিমানা · '}{MONTH_NAMES[payment.month - 1]} {payment.year}</p>
                      <p className="text-xs text-muted">
                        {payment.paymentMethod === 'bkash' ? 'বিকাশ' :
                          payment.paymentMethod === 'nagad' ? 'নগদ' :
                            payment.paymentMethod === 'cash' ? 'নগদ অর্থ' : payment.paymentMethod === 'card' ? 'কার্ড' : 'পেমেন্ট রিসিভ'}
                      </p>
                      {payment.transactionNumber && (
                        <p className="text-xs text-brand font-medium">নম্বর • {payment.transactionNumber}</p>
                      )}
                      {payment.note && (
                        <p className="text-xs text-muted italic">“{payment.note}”</p>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right whitespace-nowrap">
                    <p className="text-sm font-bold text-ink">{Number(payment.amount).toLocaleString('bn-BD')} ৳</p>
                    <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-lg border ${payment.status === 'approved' ? 'bg-emerald-500/10 text-brand border-emerald-500/20' : payment.status === 'pending' ? 'bg-sand text-brand border-amber-500/20' : 'bg-red-500/10 text-danger border-red-500/20'}`}>
                      {payment.status === 'approved' ? (
                        <>
                          <svg className="w-2.5 h-2.5 text-brand shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                          অনুমোদিত
                        </>
                      ) : payment.status === 'pending' ? (
                        <>
                          <span className="w-1 h-1 rounded-full bg-brand animate-ping shrink-0" />
                          অপেক্ষমাণ
                        </>
                      ) : (
                        <>
                          <svg className="w-2.5 h-2.5 text-danger shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                          বাতিল
                        </>
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
