'use client';

import { useState } from 'react';
import { DashboardHeader, DashboardOverview, FundSummary } from '@/components/Dashboard';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { usePortalPage } from '@/lib/session';
import api from '@/lib/api';
import { MONTH_NAMES } from '@/lib/constants';

export default function MemberDashboard() {
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [dues, setDues] = useState(null);
  const [overallStatus, setOverallStatus] = useState(null);
  const fetchAll = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [duesRes, overallRes, totalPaidRes] = await Promise.all([
        api.get('/payments/my/dues'),
        api.get('/sheets/overall-status'),
        api.get('/payments/my/total-paid'),
      ]);
      setDues(duesRes.data);
      setOverallStatus(overallRes.data.data);
      setOverview(totalPaidRes.data);
    } catch (err) { setLoadError(true); console.error(err); }
    finally { setLoading(false); }
  };

  const user = usePortalPage(['member'], fetchAll, true);

  if (loadError) return <LoadError retry={fetchAll} />;
  if (loading || !user) return <PageLoading />;

  const { month, status } = dues.current;
  const isCurrentMonthPending = status === 'pending';
  const isCurrentMonthDue = status === 'due';

  return (
    <div className="portal">
      <div className="shell py-8">
        <DashboardHeader user={user} dues={dues} />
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
              value: MONTH_NAMES[month - 1],
              sub: isCurrentMonthDue ? 'বকেয়া রয়েছে' : isCurrentMonthPending ? 'জমা হয়েছে' : 'পরিশোধিত',
              icon: (
                <svg className={`w-5 h-5 ${isCurrentMonthDue ? 'text-muted' : 'text-brand'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
              ),
              color: isCurrentMonthDue ? 'bg-white border-line' : isCurrentMonthPending ? 'bg-white border-amber-500/20' : 'bg-white border-emerald-500/20',
              textColor: isCurrentMonthDue ? 'text-muted' : 'text-brand'
            },
          ].map((stat, i) => (
            <div key={i} className={`${stat.color} border rounded-2xl p-4 flex items-center justify-between`}>
              <div>
                <p className="text-xs text-muted">{stat.label}</p>
                <p className={`text-lg sm:text-2xl font-bold mt-1 ${stat.textColor}`}>{stat.value}</p>
                <p className="text-xs text-muted mt-0.5">{stat.sub}</p>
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
