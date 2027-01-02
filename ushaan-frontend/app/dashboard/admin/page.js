'use client';

import { useState } from 'react';
import { DashboardHeader, FundSummary, DashboardTabs, DashboardOverview } from '@/components/Dashboard';
import AccountingLinks from '@/components/accounting/AccountingLinks';
import ShareEstimate from '@/components/ShareEstimate';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { usePortalPage } from '@/lib/session';
import api from '@/lib/api';
import MemberManagement from '@/components/MemberManagement';
import PaymentForm from '@/components/PaymentForm';

export default function AdminDashboard() {
  const [tab, setTab] = useState('overview');
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ show: false, msg: '', success: true });

  const [allUsers, setAllUsers] = useState([]);
  const [overallStatus, setOverallStatus] = useState(null);
  const [dues, setDues] = useState(null);

  const showToast = (msg, success = true) => {
    setToast({ show: true, msg, success });
    setTimeout(() => setToast(t => ({ ...t, show: false })), 3000);
  };

  const fetchAll = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [usersRes, overallRes, duesRes] = await Promise.all([
        api.get('/users'),
        api.get('/sheets/overall-status'),
        api.get('/payments/my/dues'),
      ]);
      setAllUsers(usersRes.data || []);
      setOverallStatus(overallRes.data.data);
      setDues(duesRes.data);
    } catch (err) { setLoadError(true); console.error(err); }
    finally { setLoading(false); }
  };

  const user = usePortalPage(['admin'], fetchAll);

  if (loadError) return <LoadError retry={fetchAll} />;
  if (loading || !user) return <PageLoading />;

  const pendingMembers = allUsers.filter(u => !u.isApproved);
  const TABS = [
    { key: 'overview', label: 'সারসংক্ষেপ' },
    { key: 'members', label: 'সদস্য', count: pendingMembers.length },
    { key: 'my-payment', label: 'আমার পেমেন্ট' },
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
          {tab === 'overview' && (
            <div className="space-y-5">
              <AccountingLinks quick incomeOnly />
              <ShareEstimate members={allUsers} assets={overallStatus?.totalAsset} />
              <DashboardOverview user={user} />
            </div>
          )}
          {tab === 'members' && (
            <MemberManagement allUsers={allUsers} user={user} showToast={showToast} refresh={fetchAll} />
          )}
          {tab === 'my-payment' && (
            <div className="panel p-5 max-w-md">
              <h2 className="text-base font-bold text-ink mb-4">আমার পেমেন্ট</h2>
              <PaymentForm dues={dues} onSuccess={(msg) => { showToast(msg); fetchAll(); }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
