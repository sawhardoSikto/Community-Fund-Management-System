'use client';

import { useState } from 'react';
import { DashboardHeader, FundSummary, DashboardTabs } from '@/components/Dashboard';
import Link from 'next/link';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { usePortalPage } from '@/lib/session';
import api from '@/lib/api';
import { MONTH_NAMES, ROLE_LABELS } from '@/lib/constants';
import UserAvatar from '@/components/UserAvatar';
import PaymentForm from '@/components/PaymentForm';
import NoticeBoard from '@/components/NoticeBoard';

export default function SecretaryDashboard() {
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');
  const [toast, setToast] = useState({ show: false, msg: '', success: true });
  const [overallStatus, setOverallStatus] = useState(null);
  const [projects, setProjects] = useState([]);
  const [sheets, setSheets] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [myPayments, setMyPayments] = useState([]);
  const [fines, setFines] = useState([]);

  const showToast = (msg, success = true) => {
    setToast({ show: true, msg, success });
    setTimeout(() => setToast(t => ({ ...t, show: false })), 3000);
  };

  const fetchAll = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [overallRes, projectsRes, sheetsRes, usersRes, paymentsRes, finesRes] = await Promise.all([
        api.get('/sheets/overall-status'),
        api.get('/projects?view=summary'),
        api.get('/sheets'),
        api.get('/users'),
        api.get('/payments/my'),
        api.get('/fines'),
      ]);
      setOverallStatus(overallRes.data.data);
      setProjects(projectsRes.data.data || []);
      setSheets(sheetsRes.data.data || []);
      setAllUsers(usersRes.data || []);
      setMyPayments(paymentsRes.data.data || []);
      setFines(finesRes.data || []);
    } catch (err) { setLoadError(true); console.error(err); }
    finally { setLoading(false); }
  };

  const user = usePortalPage(['general_secretary'], fetchAll);

  if (loadError) return <LoadError retry={fetchAll} />;
  if (loading || !user) return <PageLoading />;

  const TABS = [
    { key: 'overview', label: 'সারসংক্ষেপ' },
    { key: 'my-payment', label: 'আমার পেমেন্ট' },
    { key: 'members', label: 'সদস্য' },
    { key: 'projects', label: 'প্রজেক্ট' },
    { key: 'sheets', label: 'শিট' },
    { key: 'fines', label: 'জরিমানা', count: fines.filter(f => f.status === 'pending').length },
  ];

  return (
    <div className="portal">
      {toast.show && (
        <div className="toast toast-top toast-center z-50 pt-4">
          <div className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-sm font-semibold ${toast.success ? 'bg-brand text-white' : 'bg-danger text-white'}`}>
            {toast.success
              ? <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
              : <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>}
            {toast.msg}
          </div>
        </div>
      )}

      <div className="shell py-8">
        <DashboardHeader user={user} />
        <FundSummary data={overallStatus} />
        <DashboardTabs tabs={TABS} active={tab} onChange={setTab} />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
          <div className="lg:col-span-2 min-w-0 space-y-6">
            {/* Overview */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="panel p-5">
              <h2 className="text-base font-bold text-ink mb-4">সাম্প্রতিক শিট</h2>
              {sheets.slice(0, 5).map(sheet => (
                <div key={sheet.id} className="flex items-center justify-between px-4 py-3 bg-mist rounded-lg mb-2">
                  <div>
                    <p className="text-sm font-bold text-ink">{MONTH_NAMES[sheet.month - 1]} {sheet.year}</p>
                    <p className="text-xs text-muted">হাতে: {Number(sheet.cashInHand).toFixed(0)} ৳</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link href={`/sheets/${sheet.id}`} className="px-2.5 py-1 bg-mint hover:bg-mint text-ink text-xs rounded-lg transition-colors">দেখুন</Link>
                  </div>
                </div>
              ))}
            </div>

            <div className="panel p-5">
              <h2 className="text-base font-bold text-ink mb-4">প্রজেক্ট সারসংক্ষেপ</h2>
              {projects.map(project => (
                <Link key={project.id} href={`/projects/${project.id}`}
                  className="flex items-center justify-between px-4 py-3 bg-mist hover:bg-mist border border-line hover:border-line rounded-lg mb-2 transition-colors">
                  <div>
                    <p className="text-sm font-bold text-ink">{project.name}</p>
                    <p className="text-xs text-muted">বিনিয়োগ: {Number(project.totalInvested).toFixed(0)} ৳</p>
                  </div>
                  {project.status === 'active' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-lg border bg-emerald-500/10 text-brand border-emerald-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      সক্রিয়
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-lg border bg-mist text-muted border-line">
                      <svg className="w-3 h-3 text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      সম্পন্ন
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* My Payment */}
        {tab === 'my-payment' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="panel p-5">
              <h2 className="text-base font-bold text-ink mb-4">আমার মাসিক পেমেন্ট</h2>
              <PaymentForm user={user} onSuccess={(msg) => { showToast(msg); fetchAll(); }} />
            </div>
            <div className="panel p-5">
              <h2 className="text-base font-bold text-ink mb-4">পেমেন্ট ইতিহাস</h2>
              {myPayments.length === 0 ? (
                <p className="text-center text-muted text-sm py-8">কোনো পেমেন্ট নেই</p>
              ) : (
                <div className="space-y-2">
                  {myPayments.map(p => (
                    <div key={p.id} className="flex items-center justify-between px-4 py-3 bg-mist rounded-lg">
                      <div>
                        <p className="text-sm font-semibold text-ink">{MONTH_NAMES[p.month - 1]} {p.year}</p>
                        <p className="text-xs text-muted">{p.paymentMethod}</p>
                        {p.transactionNumber && <p className="text-xs text-brand">নম্বর • {p.transactionNumber}</p>}
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-ink">{Number(p.amount).toFixed(0)} ৳</p>
                        <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-lg border ${p.status === 'approved' ? 'bg-emerald-500/10 text-brand border-emerald-500/20' : p.status === 'pending' ? 'bg-sand text-brand border-amber-500/20' : 'bg-red-500/10 text-danger border-red-500/20'}`}>
                          {p.status === 'approved' ? 'পরিশোধিত' : p.status === 'pending' ? 'অপেক্ষমাণ' : 'বাতিল'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Members */}
        {tab === 'members' && (
          <div className="space-y-3">
              {allUsers.filter(u => u.isApproved).map(u => (
                <div key={u.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-mist rounded-lg">
                  <div className="flex items-center gap-3 min-w-0 w-full">
                    <UserAvatar user={u} className="w-9 h-9 rounded-lg overflow-hidden shrink-0 text-sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink truncate">{u.name}</p>
                      <p className="text-xs text-muted truncate max-w-[150px] sm:max-w-xs">{u.phone || u.email}</p>
                      {u.dueAmount > 0 ? (
                        <p className="text-xs font-bold text-danger mt-0.5">বকেয়া: {u.dueAmount} ৳</p>
                      ) : (
                        <p className="text-xs font-bold text-brand mt-0.5">বকেয়া নেই</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between sm:justify-start sm:flex-col sm:items-end gap-2 w-full sm:w-auto shrink-0 border-t border-line sm:border-0 pt-2 sm:pt-0">
                    <span className="text-xs font-semibold px-2 py-0.5 bg-sand text-brand rounded-lg">{ROLE_LABELS[u.role]}</span>
                    <p className="text-xs text-muted">{u.monthlyAmount} ৳/মাস</p>
                  </div>
                </div>
              ))}
          </div>
        )}

        {/* Projects */}
        {tab === 'projects' && (
          <div className="space-y-4">
            {projects.length === 0 ? (
              <div className="text-center py-12 text-muted">কোনো প্রজেক্ট নেই</div>
            ) : projects.map(project => (
              <Link key={project.id} href={`/projects/${project.id}`}
                className="block bg-white border border-line hover:border-line hover:bg-white rounded-2xl p-5 transition-colors group">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-base font-bold text-ink group-hover:text-pine transition-colors">{project.name}</h3>
                    {project.description && <p className="text-xs text-muted mt-0.5">{project.description}</p>}
                  </div>
                  {project.status === 'active' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-lg border bg-emerald-500/10 text-brand border-emerald-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      সক্রিয়
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-lg border bg-mist text-muted border-line">
                      <svg className="w-3 h-3 text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      সম্পন্ন
                    </span>
                  )}
                </div>
                {project.summary && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { label: 'বিনিয়োগ', value: `${Number(project.totalInvested || 0).toFixed(0)} ৳`, color: 'text-danger' },
                      { label: 'মুনাফা', value: `${Number(project.summary.totalProfit).toFixed(0)} ৳`, color: 'text-brand' },
                      { label: 'ফেরত', value: `${Number(project.summary.capitalReturn).toFixed(0)} ৳`, color: 'text-brand' },
                      { label: 'বাইরে', value: `${Number(project.summary.stillOutside).toFixed(0)} ৳`, color: 'text-brand' },
                    ].map((s, i) => (
                      <div key={i} className="bg-mist rounded-lg p-3 text-center">
                        <p className={`text-sm font-bold ${s.color}`}>{s.value}</p>
                        <p className="text-xs text-muted mt-0.5">{s.label}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Link>
            ))}
          </div>
        )}

        {/* Sheets */}
        {tab === 'sheets' && (
          <div className="space-y-3">
            {sheets.length === 0 ? (
              <div className="text-center py-12 text-muted">কোনো শিট নেই</div>
            ) : sheets.map(sheet => (
              <div key={sheet.id} className="flex items-center justify-between panel p-4">
                <div>
                  <p className="text-sm font-bold text-ink">{MONTH_NAMES[sheet.month - 1]} {sheet.year}</p>
                  <div className="flex gap-3 mt-1">
                    <span className="text-xs text-brand">আয়: {(Number(sheet.totalMemberIncome) + Number(sheet.totalProjectIncome)).toFixed(0)} ৳</span>
                    <span className="text-xs text-danger">ব্যয়: {Number(sheet.totalSalary).toFixed(0)} ৳</span>
                    <span className="text-xs text-brand">হাতে: {Number(sheet.cashInHand).toFixed(0)} ৳</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link href={`/sheets/${sheet.id}`} className="px-3 py-1.5 bg-mint hover:bg-mint text-ink text-xs font-semibold rounded-lg transition-colors">
                    দেখুন
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Fines */}
        {tab === 'fines' && (
          <div className="space-y-6">
            {/* Total Pending Fines Card */}
            {fines.filter(f => f.status === 'pending').length > 0 && (
              <div className="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-danger">মোট বকেয়া জরিমানা</p>
                  <h3 className="text-2xl font-bold text-ink mt-1">
                    {fines.filter(f => f.status === 'pending').reduce((sum, f) => sum + Number(f.amount), 0).toFixed(0)} ৳
                  </h3>
                </div>
                <div className="text-3xl">!</div>
              </div>
            )}

            {/* Pending Fines Table */}
            <div className="panel p-5">
              <h2 className="text-base font-bold text-ink mb-4">
                বকেয়া জরিমানা তালিকা ({fines.filter(f => f.status === 'pending').length})
              </h2>
              {fines.filter(f => f.status === 'pending').length === 0 ? (
                <p className="text-center text-muted py-6 text-sm">কোনো বকেয়া জরিমানা নেই</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-line text-muted font-semibold">
                        <th className="py-3 px-4">সদস্য</th>
                        <th className="py-3 px-4">জরিমানার সংখ্যা</th>
                        <th className="py-3 px-4">কারণসমূহ</th>
                        <th className="py-3 px-4">মোট বকেয়া</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const pending = fines.filter(f => f.status === 'pending');
                        const grouped = pending.reduce((acc, f) => {
                          const uid = f.userId;
                          if (!acc[uid]) {
                            acc[uid] = {
                              userName: f.user?.name || `সদস্য আইডি: ${uid}`,
                              total: 0,
                              items: []
                            };
                          }
                          acc[uid].total += Number(f.amount);
                          acc[uid].items.push(f);
                          return acc;
                        }, {});

                        return Object.entries(grouped).map(([uid, data]) => (
                          <tr key={uid} className="border-b border-line hover:bg-mist transition-colors">
                            <td className="py-3 px-4 text-ink font-medium">{data.userName}</td>
                            <td className="py-3 px-4 text-muted font-bold">{data.items.length}টি</td>
                            <td className="py-3 px-4 text-ink">
                              <div className="space-y-1">
                                {data.items.map((item) => (
                                  <div key={item.id} className="text-xs text-muted">
                                    • {item.reason} ({Number(item.amount).toFixed(0)} ৳)
                                  </div>
                                ))}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-danger font-bold">{data.total.toFixed(0)} ৳</td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Paid Fines Table */}
            <div className="panel p-5">
              <h2 className="text-base font-bold text-ink mb-4">
                পরিশোধিত জরিমানা তালিকা ({fines.filter(f => f.status === 'paid').length})
              </h2>
              {fines.filter(f => f.status === 'paid').length === 0 ? (
                <p className="text-center text-muted py-6 text-sm">কোনো পরিশোধিত জরিমানা নেই</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-line text-muted font-semibold">
                        <th className="py-3 px-4">সদস্য</th>
                        <th className="py-3 px-4">অ্যামাউন্ট</th>
                        <th className="py-3 px-4">কারণ</th>
                        <th className="py-3 px-4">তারিখ</th>
                        <th className="py-3 px-4">স্ট্যাটাস</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fines.filter(f => f.status === 'paid').map((fine) => (
                        <tr key={fine.id} className="border-b border-line hover:bg-mist transition-colors">
                          <td className="py-3 px-4 text-ink font-medium">{fine.user?.name || `User ID: ${fine.userId}`}</td>
                          <td className="py-3 px-4 text-brand font-bold">{Number(fine.amount).toFixed(0)} ৳</td>
                          <td className="py-3 px-4 text-ink">{fine.reason}</td>
                          <td className="py-3 px-4 text-muted">{new Date(fine.createdAt).toLocaleDateString('bn-BD')}</td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-brand border border-emerald-500/20 font-semibold">
                              পরিশোধিত
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
          </div>

          {/* Right Column - Notice Board */}
          <div className="lg:col-span-1 space-y-6">
            {/* সদস্যদের বকেয়া তালিকা */}
            <div className="panel p-5">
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
                    <div key={u.id} className="flex items-center justify-between p-3 bg-mist rounded-lg border border-line">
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
            <NoticeBoard user={user} />
          </div>
        </div>
      </div>
    </div>
  );
}