'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DashboardHeader, FundSummary } from '@/components/Dashboard';
import Link from 'next/link';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { usePortalPage } from '@/lib/session';
import api from '@/lib/api';
import { MONTH_NAMES } from '@/lib/constants';
import NoticeBoard from '@/components/NoticeBoard';

export default function MemberDashboard() {
  const router = useRouter();
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [myPayments, setMyPayments] = useState([]);
  const [myDues, setMyDues] = useState([]);
  const [projects, setProjects] = useState([]);
  const [overallStatus, setOverallStatus] = useState(null);
  const [allUsers, setAllUsers] = useState([]);
  const [pendingFines, setPendingFines] = useState([]);
  const fetchAll = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [paymentsRes, duesRes, projectsRes, overallRes, totalPaidRes, usersRes, finesRes] = await Promise.all([
        api.get('/payments/my'),
        api.get('/payments/my/dues'),
        api.get('/projects?view=summary'),
        api.get('/sheets/overall-status'),
        api.get('/payments/my/total-paid'),
        api.get('/users?view=dues'),
        api.get('/fines/my/pending'),
      ]);
      setMyPayments(paymentsRes.data.data || []);
      setMyDues(duesRes.data.data || []);
      setProjects(projectsRes.data.data || []);
      setOverallStatus(overallRes.data.data);
      setOverview(totalPaidRes.data);
      setAllUsers(usersRes.data || []);
      setPendingFines(finesRes.data || []);
    } catch (err) { setLoadError(true); console.error(err); }
    finally { setLoading(false); }
  };

  const user = usePortalPage(['member'], fetchAll, true);

  if (loadError) return <LoadError retry={fetchAll} />;
  if (loading || !user) return <PageLoading />;

  const paymentCoversMonth = (p, month, year) => {
    if (p.month === month && p.year === year) return true;
    if (!p.coveredMonths) return false;
    try {
      const covered = typeof p.coveredMonths === 'string'
        ? JSON.parse(p.coveredMonths)
        : p.coveredMonths;
      return Array.isArray(covered) && covered.some(c => c.month === month && c.year === year);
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

  return (
    <div className="portal">

      <div className="shell py-8">

        <DashboardHeader user={user} />

        {/* Personal Status Alert Banner (HCI Visual Hierarchy) */}
        {myDues.length > 0 ? (
          <div className="mb-6 bg-blush border border-red-500/20 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center text-danger shrink-0 mt-0.5">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </span>
              <div>
                <h3 className="text-sm font-bold text-ink">আপনার চাঁদা বকেয়া রয়েছে</h3>
                <p className="text-xs text-muted mt-1">
                  আপনার মোট <span className="text-danger font-bold">{myDues.length} মাসের</span> চাঁদা বকেয়া আছে (মোট বকেয়া: <span className="text-brand font-bold">{myDues.reduce((acc, curr) => acc + Number(curr.amount), 0)} ৳</span>)। অনুগ্রহ করে দ্রুত পরিশোধ করুন।
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                router.push('/dashboard/member/pay-bill');
              }}
              className="px-4 py-2 bg-danger hover:bg-red-600 text-white text-xs font-bold rounded-lg transition-colors shrink-0 self-start sm:self-center"
            >
              এখনই পরিশোধ করুন
            </button>
          </div>
        ) : myPayments.some(p => p.status === 'pending') ? (
          <div className="mb-6 bg-sand border border-amber-500/20 rounded-2xl p-5 flex items-center gap-3">
            <span className="w-10 h-10 rounded-lg bg-sand flex items-center justify-center text-brand shrink-0">
              <svg className="w-5 h-5 animate-spin-slow" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
            <div>
              <h3 className="text-sm font-bold text-ink">আপনার পেমেন্ট অপেক্ষমাণ রয়েছে </h3>
              <p className="text-xs text-muted mt-0.5">অ্যাকাউন্ট্যান্টের অনুমোদনের পর এটি আপনার প্রোফাইলে যুক্ত হবে। অনুগ্রহ করে অপেক্ষা করুন।</p>
            </div>
          </div>
        ) : (
          <div className="mb-6 bg-mint border border-emerald-500/20 rounded-2xl p-5 flex items-center gap-3">
            <span className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-brand shrink-0">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </span>
            <div>
              <h3 className="text-sm font-bold text-ink">আপনার কোনো বকেয়া নেই!</h3>
              <p className="text-xs text-muted mt-0.5">সব পরিশোধিত করার জন্য আপনাকে ধন্যবাদ।  চলতি মাসের সকল চাঁদা পরিশোধিত রয়েছে।</p>
            </div>
          </div>
        )}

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
              </div>
              <div className="p-2.5 bg-mist rounded-lg shrink-0">
                {stat.icon}
              </div>
            </div>
          ))}
        </div>

        {/* Grid Layout (HCI Column structure) */}
        <div className="space-y-6">
          <NoticeBoard user={user} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* সদস্যদের বকেয়া তালিকা */}
            <div className="panel p-6">
              <h2 className="text-base font-bold text-ink mb-4 flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-red-500/10 flex items-center justify-center text-danger text-sm">
                  !
                </span>
                সদস্যদের বকেয়া তালিকা
              </h2>
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {allUsers
                  .filter(u => u.isApproved && u.dueAmount > 0)
                  .sort((a, b) => b.dueAmount - a.dueAmount)
                  .map(u => (
                    <div key={u.id} className="flex items-center justify-between p-3.5 bg-mist hover:bg-mint rounded-lg transition-colors">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-md bg-rose-500/10 flex items-center justify-center text-danger text-xs font-bold shrink-0">
                          {u.name ? u.name[0] : '—'}
                        </div>
                        <span className="text-xs font-bold text-ink">{u.name}</span>
                      </div>
                      <span className="text-xs font-bold text-danger">{u.dueAmount} ৳</span>
                    </div>
                  ))}
                {allUsers.filter(u => u.isApproved && u.dueAmount > 0).length === 0 && (
                  <p className="text-xs text-muted text-center py-4">কারো কোনো বকেয়া নেই! </p>
                )}
              </div>
            </div>

            {/* Projects List */}
            <div className="panel p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-ink flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center text-brand text-sm">
                    <svg className="w-4 h-4 text-brand shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                    </svg>
                  </span>
                  প্রজেক্টসমূহ
                </h2>
                <Link href="/projects" className="text-xs text-brand hover:text-brand font-semibold flex items-center gap-0.5">
                  সব দেখুন
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </div>
              {projects.length === 0 ? (
                <div className="text-center py-8 text-muted text-sm">কোনো প্রজেক্ট নেই</div>
              ) : (
                <div className="space-y-3">
                  {projects.slice(0, 3).map(project => (
                    <Link key={project.id} href={`/projects/${project.id}`}
                      className="flex items-center justify-between px-4 py-3.5 bg-mist hover:bg-mist border border-line hover:border-line rounded-2xl transition-colors shadow-sm group">
                      <div>
                        <p className="text-sm font-semibold text-ink">{project.name}</p>
                        <p className="text-xs text-muted mt-0.5">বিনিয়োগ: {Number(project.totalInvested).toFixed(0)} ৳</p>
                      </div>
                      <div className="text-right">
                        {project.status === 'active' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-lg border bg-emerald-500/10 text-brand border-emerald-500/20">
                            <span className="w-1.5 h-1.5 bg-emerald-400" />
                            সক্রিয়
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-lg border bg-mist text-muted border-line">
                            <svg className="w-2.5 h-2.5 text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                            সম্পন্ন
                          </span>
                        )}
                        {project.summary && (
                          <p className="text-xs text-brand mt-1">মুনাফা: {Number(project.summary.totalProfit).toFixed(0)} ৳</p>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}