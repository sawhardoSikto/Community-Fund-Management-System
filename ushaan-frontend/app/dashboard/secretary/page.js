'use client';

import { useState } from 'react';
import { DashboardHeader, FundSummary, DashboardTabs, DashboardOverview } from '@/components/Dashboard';
import Fines from '@/components/Fines';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { usePortalPage } from '@/lib/session';
import api from '@/lib/api';
import { MONTH_NAMES, ROLE_LABELS } from '@/lib/constants';
import UserAvatar from '@/components/UserAvatar';
import PaymentForm from '@/components/PaymentForm';

export default function SecretaryDashboard() {
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');
  const [toast, setToast] = useState({ show: false, msg: '', success: true });
  const [overallStatus, setOverallStatus] = useState(null);
  const [allUsers, setAllUsers] = useState([]);
  const [myPayments, setMyPayments] = useState([]);
  const [fines, setFines] = useState([]);
  const [dues, setDues] = useState(null);

  const showToast = (msg, success = true) => {
    setToast({ show: true, msg, success });
    setTimeout(() => setToast(t => ({ ...t, show: false })), 3000);
  };

  const fetchAll = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [overallRes, usersRes, paymentsRes, finesRes, duesRes] = await Promise.all([
        api.get('/sheets/overall-status'),
        api.get('/users'),
        api.get('/payments/my'),
        api.get('/fines'),
        api.get('/payments/my/dues'),
      ]);
      setOverallStatus(overallRes.data.data);
      setAllUsers(usersRes.data || []);
      setMyPayments(paymentsRes.data.data || []);
      setFines(finesRes.data || []);
      setDues(duesRes.data);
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
        <DashboardHeader user={user} dues={tab !== 'my-payment' && dues} />
        <FundSummary data={overallStatus} />
        <DashboardTabs tabs={TABS} active={tab} onChange={setTab} />
        <div className="mt-6">
          {tab === 'overview' && <DashboardOverview user={user} />}
          {/* My Payment */}
          {tab === 'my-payment' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="panel p-5">
                <h2 className="text-base font-bold text-ink mb-4">আমার পেমেন্ট</h2>
                <PaymentForm dues={dues} onSuccess={(msg) => { showToast(msg); fetchAll(); }} />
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
                          <p className="text-xs text-muted">{p.head?.name || (p.paymentMethod === 'other' ? 'পেমেন্ট রিসিভ' : p.paymentMethod)}</p>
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
                      <p className="text-xs text-muted">{u.shareCount}x · {u.monthlyAmount} ৳/মাস</p>
                    </div>
                  </div>
                ))}
            </div>
          )}
          {tab === 'fines' && (
            <Fines allUsers={allUsers} fines={fines} showToast={showToast} refresh={fetchAll} />
          )}
        </div>
      </div>
    </div>
  );
}
