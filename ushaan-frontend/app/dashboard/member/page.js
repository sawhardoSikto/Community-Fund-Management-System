'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DashboardHeader, DashboardOverview, FundSummary } from '@/components/Dashboard';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { usePortalPage } from '@/lib/session';
import api from '@/lib/api';
import { MONTH_NAMES } from '@/lib/constants';

export default function MemberDashboard() {
  const router = useRouter();
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [myPayments, setMyPayments] = useState([]);
  const [myDues, setMyDues] = useState([]);
  const [overallStatus, setOverallStatus] = useState(null);
  const [pendingFines, setPendingFines] = useState([]);
  const fetchAll = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [paymentsRes, duesRes, overallRes, totalPaidRes, finesRes] = await Promise.all([
        api.get('/payments/my'),
        api.get('/payments/my/dues'),
        api.get('/sheets/overall-status'),
        api.get('/payments/my/total-paid'),
        api.get('/fines/my/pending'),
      ]);
      setMyPayments(paymentsRes.data.data || []);
      setMyDues(duesRes.data.data || []);
      setOverallStatus(overallRes.data.data);
      setOverview(totalPaidRes.data);
      setPendingFines(finesRes.data || []);
    } catch (err) { setLoadError(true); console.error(err); }
    finally { setLoading(false); }
  };

  const user = usePortalPage(['member'], fetchAll, true);

  if (loadError) return <LoadError retry={fetchAll} />;
  if (loading || !user) return <PageLoading />;

  const paymentCoversMonth = (p, month, year) => {
    const primary = p.month === month && p.year === year;
    if (primary && p.type !== 'fine') return true;
    if (!p.coveredMonths) return false;
    try {
      const covered = typeof p.coveredMonths === 'string'
        ? JSON.parse(p.coveredMonths)
        : p.coveredMonths;
      return Array.isArray(covered) && covered.length > 0 && (primary || covered.some(c => c.month === month && c.year === year));
    } catch {
      return false;
    }
  };

  // ✅ চলতি মাস (Current calendar month) এর payment check
  const currentMonthNum = new Date().getMonth() + 1;
  const currentYearNum = new Date().getFullYear();
  const isCurrentMonthDue = myDues.some(d => d.month === currentMonthNum && d.year === currentYearNum);
  const isCurrentMonthPending = myPayments.some(
    p => p.status === 'pending' && paymentCoversMonth(p, currentMonthNum, currentYearNum)
  );
  const isCurrentMonthPaid = !isCurrentMonthDue && !isCurrentMonthPending;
  const previousDues = myDues.filter(d => d.month !== currentMonthNum || d.year !== currentYearNum);

  return (
    <div className="portal">

      <div className="shell py-8">

        <DashboardHeader user={user} />

        {/* Fines Alert Banner */}
        {pendingFines.length > 0 && (
          <div className="mb-6 bg-sand border border-amber-500/20 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-lg bg-sand flex items-center justify-center text-brand shrink-0 mt-0.5">
                !
              </span>
              <div>
                <h3 className="text-sm font-bold text-ink">আপনার জরিমানা বকেয়া রয়েছে</h3>
                <div className="text-xs text-muted mt-1 space-y-1">
                  <p>
                    আপনার মোট <span className="text-brand font-bold">{pendingFines.length}টি</span> জরিমানা বকেয়া আছে (মোট জরিমানা: <span className="text-danger font-bold">{pendingFines.reduce((acc, curr) => acc + Number(curr.amount), 0)} ৳</span>)।
                  </p>
                  <ul className="list-disc pl-4 mt-1 space-y-1 text-muted">
                    {pendingFines.map(f => (
                      <li key={f.id}>{f.reason}: <span className="text-danger font-semibold">{Number(f.amount).toFixed(0)} ৳</span> ({new Date(f.createdAt).toLocaleDateString('bn-BD')})</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            <button
              onClick={() => {
                router.push('/dashboard/member/pay-bill');
              }}
              className="px-4 py-2 bg-brand hover:bg-pine text-white text-xs font-bold rounded-lg transition-colors shrink-0 self-start sm:self-center font-bold"
            >
              পরিশোধ করুন
            </button>
          </div>
        )}

        <FundSummary data={overallStatus} />

        {/* Stats Cards (Personal focus) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          {[
            {
              label: 'মোট পরিশোধ',
              value: `${overview?.grandTotal || 0} ৳`,
              sub: `ওয়েবসাইট: ${overview?.websiteTotal || 0} ৳`,
              icon: (
                <svg className="w-5 h-5 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ),
              color: 'bg-white border-emerald-500/20',
              textColor: 'text-brand'
            },
            {
              label: 'চলতি মাস',
              value: `${MONTH_NAMES[new Date().getMonth()]}`,
              sub: isCurrentMonthPaid ? 'পরিশোধিত' : isCurrentMonthPending ? 'অপেক্ষমাণ' : 'বকেয়া রয়েছে',
              icon: (
                <svg className={`w-5 h-5 ${isCurrentMonthPaid ? 'text-brand' : isCurrentMonthPending ? 'text-brand' : 'text-muted'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
              ),
              color: isCurrentMonthPaid ? 'bg-white border-emerald-500/20' : isCurrentMonthPending ? 'bg-white border-amber-500/20' : 'bg-white border-line',
              textColor: isCurrentMonthPaid ? 'text-brand' : isCurrentMonthPending ? 'text-brand' : 'text-muted'
            },
          ].map((stat, i) => (
            <div key={i} className={`${stat.color} border rounded-2xl p-4 flex items-center justify-between`}>
              <div>
                <p className="text-xs text-muted">{stat.label}</p>
                <p className={`text-lg sm:text-2xl font-bold mt-1 ${stat.textColor}`}>{stat.value}</p>
                <p className="text-xs text-muted mt-0.5">{stat.sub}</p>
                {i === 1 && previousDues.length > 0 && (
                  <p className="text-xs text-danger mt-1">
                    আগের {previousDues.length} মাসের বকেয়া ৳ {previousDues.reduce((sum, due) => sum + Number(due.amount), 0)}
                  </p>
                )}
              </div>
              <div className="p-2.5 bg-mist rounded-lg shrink-0">
                {stat.icon}
              </div>
            </div>
          ))}
        </div>

        <DashboardOverview user={user} />
      </div>
    </div>
  );
}
