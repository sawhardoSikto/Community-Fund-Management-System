"use client";

import { useEffect, useState } from "react";
import Link from 'next/link';
import { DashboardHeader, FundSummary, DashboardTabs, DashboardLinks, PaymentDueBanner } from '@/components/Dashboard';
import { Landmark, Layers3, ShieldAlert, UsersRound, Vote } from 'lucide-react';
import ActivityLog from './ActivityLog';
import { NotificationManager } from './Notifications';
import MemberManagement from './MemberManagement';
import DangerZone from './DangerZone';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { usePortalPage, useVisiblePoll } from '@/lib/session';
import api from "@/lib/api";
import { MONTH_NAMES, ROLE_LABELS, ROLES } from "@/lib/constants";
import NoticeBoard from "@/components/NoticeBoard";

import ShareSettings from './ShareSettings';
import VoteSettings from './VoteSettings';
import AccountingLinks from './accounting/AccountingLinks';
import EntryDialog from './accounting/EntryDialog';
import { receiptLabel, sections } from '@/lib/accounting';

const PAYMENT_METHOD_LABELS = {
  bkash: "বিকাশ",
  nagad: "নগদ",
  cash: "নগদ অর্থ",
  card: "কার্ড",
  other: "অন্যান্য",
};

const settingOptions = [
  ['shares', 'মাসিক চাঁদা ও শেয়ার', Layers3],
  ['vote', 'ভোট সেটিংস', Vote],
  ['fund', 'তহবিলের প্রারম্ভিক ব্যালেন্স', Landmark],
  ['member', 'সদস্যের প্রারম্ভিক ব্যালেন্স', UsersRound],
  ['reset', 'তথ্য রিসেট', ShieldAlert],
];

export default function FinanceDashboard({ role }) {
  const isSuper = role === ROLES.SUPER_ADMIN;
  const [tab, setTab] = useState(isSuper ? "members" : "overview");
  const [manualPaymentOpen, setManualPaymentOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ show: false, msg: "", success: true });

  // States
  const [pendingPayments, setPendingPayments] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [overallStatus, setOverallStatus] = useState(null);
  const [setting, setSetting] = useState(null);
  const [dues, setDues] = useState(null);

  // Forms
  const [currentSettings, setCurrentSettings] = useState(null);
  const [settingsForm, setSettingsForm] = useState({
    openingCashInHand: "",
    openingTotalInvested: "",
    openingTotalProfit: "",
    openingMonth: new Date().getMonth() + 1,
    openingYear: new Date().getFullYear(),
  });

  const [processing, setProcessing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const showToast = (msg, success = true) => {
    setToast({ show: true, msg, success });
    setTimeout(() => setToast((t) => ({ ...t, show: false })), 3000);
  };

  const [loaded, setLoaded] = useState({});
  const [failedTab, setFailedTab] = useState(null);
  const [loadError, setLoadError] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    setLoadError(false);
    setLoaded({});
    setFailedTab(null);
    try {
      const [users, overall, payments, myDues] = await Promise.all([
        api.get('/users'), api.get('/sheets/overall-status'),
        api.get('/payments/pending'),
        isSuper ? null : api.get('/payments/my/dues'),
      ]);
      setAllUsers(users.data || []);
      setOverallStatus(overall.data.data);
      setPendingPayments(payments.data.data || []);
      setDues(myDues?.data);
    } catch (err) {
      console.error(err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const user = usePortalPage([role], fetchAll, true);
  useVisiblePoll(async signal => {
    try {
      const [pending, overall] = await Promise.all([
        api.get('/payments/pending', { signal }),
        api.get('/sheets/overall-status', { signal }),
      ]);
      setPendingPayments(pending.data.data || []);
      setOverallStatus(overall.data.data);
    } catch (error) {
      if (!signal.aborted) console.error(error);
    }
  }, 30000, !!user && !loading && !loadError);

  const endpoint = tab === 'settings' && setting === 'fund' ? '/settings' : null;
  const waiting = Boolean(endpoint && !loaded[tab]);
  useEffect(() => {
    if (!waiting || loading || failedTab === tab || !user) return;
    const controller = new AbortController();
    api.get(endpoint, { signal: controller.signal }).then(({ data }) => {
      if (tab === 'settings' && data) {
        setCurrentSettings(data);
        setSettingsForm({
          openingCashInHand: Number(data.openingCashInHand) || '',
          openingTotalInvested: Number(data.openingTotalInvested) || '',
          openingTotalProfit: Number(data.openingTotalProfit) || '',
          openingMonth: data.openingMonth || new Date().getMonth() + 1,
          openingYear: data.openingYear || new Date().getFullYear(),
        });
      }
      setLoaded(prev => ({ ...prev, [tab]: true }));
    }).catch(() => {
      if (!controller.signal.aborted) setFailedTab(tab);
    });
    return () => controller.abort();
  }, [endpoint, waiting, tab, failedTab, loading, user]);

  // Payment approve/reject/revert
const handlePaymentStatus = async (id, status) => {
  setProcessing(id);
  try {
    const res = await api.patch(`/payments/${id}/status`, { status });

    // ✅ Warning check করো
    if (res.data.sheetWarning) {
      showToast(res.data.sheetWarning, false); // ! warning toast
    } else {
      if (status === 'approved') {
        showToast('পেমেন্ট অনুমোদিত হয়েছে');
      } else if (status === 'rejected') {
        showToast('পেমেন্ট বাতিল হয়েছে');
      } else if (status === 'pending') {
        showToast('পেমেন্টের অনুমোদন বাতিল করে পেন্ডিং করা হয়েছে');
      } else {
        showToast('পেমেন্ট স্ট্যাটাস আপডেট হয়েছে');
      }
    }
    fetchAll();
  } catch (err) {
    showToast(err.response?.data?.message || 'ব্যর্থ হয়েছে', false);
  } finally { setProcessing(null); }
};

  const handleSettingsSave = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/settings/opening-balance', {
        openingCashInHand: parseFloat(settingsForm.openingCashInHand) || 0,
        openingTotalInvested: 0,
        openingTotalProfit: 0,
        openingMonth: parseInt(settingsForm.openingMonth),
        openingYear: parseInt(settingsForm.openingYear),
      });
      showToast('সেটিংস সংরক্ষিত হয়েছে!');
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'ব্যর্থ হয়েছে', false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpeningBalanceSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData(e.target);
      await api.post('/payments/opening-balance', {
        userId: parseInt(fd.get('userId')),
        totalPaid: parseFloat(fd.get('totalPaid')),
        upToMonth: parseInt(fd.get('upToMonth')),
        upToYear: parseInt(fd.get('upToYear')),
      });
      showToast('পুরনো ব্যালেন্স সেট হয়েছে!');
      e.target.reset();
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'ব্যর্থ হয়েছে', false);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !user) return <PageLoading />;

  if (loadError) return <LoadError retry={fetchAll} />;

  const TABS = [
    { key: "overview", label: "সারসংক্ষেপ" },
    ...(isSuper ? [{ key: 'members', label: 'সদস্য', count: allUsers.filter(u => !u.isApproved).length }] : []),
    { key: "payments", label: "পেমেন্ট অনুমোদন", count: pendingPayments.length },
    ...(role === ROLES.ACCOUNTANT ? [{
      key: 'manual-payment', label: 'ম্যানুয়াল পেমেন্ট', openDialog: () => setManualPaymentOpen(true),
    }] : []),
    { key: 'settings', label: 'সেটিংস' },
    ...(isSuper ? [
      { key: 'notifications', label: 'নোটিফিকেশন' },
      { key: 'audit', label: 'কার্যকলাপ' },
    ] : []),
  ];

  return (
    <div className="portal">
      {toast.show && (
        <div className="toast toast-top toast-center z-50 pt-4">
          <div
            className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-sm font-semibold ${toast.success ? "bg-brand text-white" : "bg-danger text-white"}`}
          >
            {toast.success ? (
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4.5 12.75l6 6 9-13.5"
                />
              </svg>
            ) : (
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            )}
            {toast.msg}
          </div>
        </div>
      )}

      <div className="shell py-8">
        <DashboardHeader user={user} />
        {isSuper && tab === 'members' && <FundSummary data={overallStatus} />}
        <DashboardTabs tabs={TABS} active={tab} onChange={setTab} />
        {manualPaymentOpen && (
          <EntryDialog
            kind="receive"
            userId={user.id}
            close={() => setManualPaymentOpen(false)}
            saved={() => {
              setManualPaymentOpen(false);
              showToast('পেমেন্ট গ্রহণ করা হয়েছে।');
              fetchAll();
            }}
          />
        )}
        {tab === 'overview' && (
          <div className="mt-6 space-y-6">
            <AccountingLinks quick />
            <FundSummary data={overallStatus} />
            {dues && <PaymentDueBanner role={role} months={dues.data} fines={dues.fines} />}
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
          <div className="lg:col-span-2 min-w-0 space-y-6">
            {tab === 'overview' && <NoticeBoard user={user} />}
            {isSuper && tab === 'audit' && <ActivityLog users={[...allUsers, user]} />}
            {isSuper && tab === 'notifications' && <NotificationManager user={user} users={[...allUsers, user]} />}
            {isSuper && tab === 'members' && (
              <MemberManagement allUsers={allUsers} user={user} refresh={fetchAll} showToast={showToast} />
            )}
        {/* ── Payments Tab ── */}
        {tab === "payments" && (
          <div className="panel p-5 space-y-6">
            <div>
              <h2 className="text-base font-bold text-ink mb-4">
                অনুমোদন অপেক্ষায় ({pendingPayments.length})
              </h2>
              {pendingPayments.length === 0 ? (
                <div className="text-center py-12 flex flex-col items-center justify-center bg-mist rounded-lg border border-line">
                  <span className="w-12 h-12 rounded-full bg-emerald-500/10 flex items-center justify-center text-brand mb-3">
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                  <p className="text-muted text-sm">
                    সব পেমেন্ট অনুমোদিত হয়েছে
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingPayments.map((payment) => (
                    <div
                      key={payment.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-mist rounded-lg p-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-sand flex items-center justify-center text-brand font-bold text-sm shrink-0">
                          {payment.user?.name?.[0]?.toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-ink">
                            {payment.user?.name}
                          </p>
                          <p className="text-xs text-muted">
                            {MONTH_NAMES[payment.month - 1]} {payment.year} ·{" "}
                            {payment.amount} ৳
                          </p>
                          <p className="text-xs text-muted mt-0.5">
                            {PAYMENT_METHOD_LABELS[payment.paymentMethod] ||
                              payment.paymentMethod}
                          </p>
                          <p className="text-xs text-brand mt-0.5">{receiptLabel(payment)}</p>
                          {payment.transactionNumber && (
                            <p className="text-xs text-brand mt-0.5 font-medium">
                              নম্বর • {payment.transactionNumber}
                            </p>
                          )}
                          {payment.note && (
                            <p className="text-xs text-muted mt-0.5 italic">
                              “{payment.note}”
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-2 sm:shrink-0">
                        <button
                          onClick={() => {
                            if (confirm('আপনি কি নিশ্চিত যে এই পেমেন্টটি অনুমোদন করতে চান?')) {
                              handlePaymentStatus(payment.id, "approved");
                            }
                          }}
                          disabled={processing === payment.id}
                          className="flex-1 sm:flex-none px-4 py-2 bg-emerald-500/10 hover:bg-brand text-brand hover:text-white border border-emerald-500/20 hover:border-emerald-500 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
                        >
                          {processing === payment.id ? (
                            <span className="loading loading-spinner loading-xs" />
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                              অনুমোদন
                            </span>
                          )}
                        </button>
                        <button
                          onClick={() => {
                            if (confirm('আপনি কি নিশ্চিত যে এই পেমেন্টটি বাতিল করতে চান?')) {
                              handlePaymentStatus(payment.id, "rejected");
                            }
                          }}
                          disabled={processing === payment.id}
                          className="flex-1 sm:flex-none px-4 py-2 bg-red-500/10 hover:bg-danger text-danger hover:text-white border border-red-500/20 hover:border-red-500 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
                        >
                          {processing === payment.id ? (
                            <span className="loading loading-spinner loading-xs" />
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              বাতিল
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Link className="text-link text-sm" href={sections.receive.path}>
              অনুমোদিত পেমেন্টের ইতিহাস দেখুন
            </Link>
          </div>
        )}

        {/* ── Settings Tab ── */}
        {tab === 'settings' && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-2 gap-3" aria-label="সেটিংসের বিভাগ">
              {settingOptions.filter(([key]) => isSuper || ['fund', 'member'].includes(key)).map(([key, label, Icon]) => (
                <button key={key} type="button" aria-expanded={setting === key}
                  onClick={() => setSetting(setting === key ? null : key)}
                  className={'flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold text-left ' +
                    (setting === key ? 'bg-pine text-white border-pine' : 'bg-white border-line hover:border-brand ' +
                      (key === 'reset' ? 'text-danger' : 'text-ink'))}>
                  <Icon size={19} />{label}
                </button>
              ))}
            </div>
            {isSuper && setting === 'shares' && <ShareSettings members={allUsers} showToast={showToast} refresh={fetchAll} />}
            {isSuper && setting === 'vote' && <VoteSettings />}
            {waiting && (failedTab === tab
              ? <button className="text-link" onClick={() => setFailedTab(null)}>তথ্য লোড হয়নি। আবার চেষ্টা করুন</button>
              : <PageLoading />)}
            {!waiting && setting === 'fund' && (
              <div className="panel p-5">
                <h2 className="text-base font-bold text-ink mb-1">তহবিলের প্রারম্ভিক ব্যালেন্স</h2>
                <p className="text-xs text-muted mb-4">ওয়েবসাইট চালু হওয়ার আগের মূল তহবিল হিসাব</p>

                {/* ✅ Settings দেখাও */}
                {currentSettings && Number(currentSettings.openingCashInHand) > 0 && (
                  <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-lg p-3 mb-4">
                    <p className="text-xs text-brand font-semibold flex items-center gap-1">
                      <svg className="w-3.5 h-3.5 text-brand shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      সেটিংস সংরক্ষিত আছে
                    </p>
                    <div className="flex gap-4 mt-2">
                      <span className="text-xs text-muted">নগদ: <span className="text-ink font-semibold">{Number(currentSettings.openingCashInHand).toFixed(0)} ৳</span></span>
                    </div>
                    <p className="text-xs text-muted mt-1">{MONTH_NAMES[(currentSettings.openingMonth || 1) - 1]} {currentSettings.openingYear} থেকে শুরু</p>
                  </div>
                )}

                <form onSubmit={handleSettingsSave} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1.5">হাতে নগদ (৳)</label>
                    <input type="number" value={settingsForm.openingCashInHand}
                      onChange={e => setSettingsForm(f => ({ ...f, openingCashInHand: e.target.value }))}
                      placeholder="যেমন: 21028"
                      className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1.5">থেকে মাস</label>
                      <select value={settingsForm.openingMonth}
                        onChange={e => setSettingsForm(f => ({ ...f, openingMonth: parseInt(e.target.value) }))}
                        className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors">
                        {MONTH_NAMES.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1.5">বছর</label>
                      <input type="number" value={settingsForm.openingYear}
                        onChange={e => setSettingsForm(f => ({ ...f, openingYear: parseInt(e.target.value) }))}
                        className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors" />
                    </div>
                  </div>
                  <button type="submit" disabled={submitting}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-brand hover:bg-pine text-white font-bold rounded-lg transition-colors disabled:opacity-60">
                    {submitting && <span className="loading loading-spinner loading-xs" />}
                    সেটিংস সংরক্ষণ করুন
                  </button>
                </form>
              </div>

            )}
            {setting === 'member' && (
              <div className="panel p-5 h-fit">
                <h2 className="text-base font-bold text-ink mb-1">সদস্যের প্রাক-লঞ্চ পেমেন্ট (Opening Balance)</h2>
                <p className="text-xs text-muted mb-4">ওয়েবসাইট চালুর আগে কোনো সদস্য কত টাকা জমা দিয়েছিলেন</p>
                <form onSubmit={handleOpeningBalanceSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1.5">সদস্য</label>
                    <select name="userId" required
                      className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors">
                      <option value="">সদস্য নির্বাচন করুন</option>
                      {allUsers.filter(u => u.isApproved).map(u => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({ROLE_LABELS[u.role]})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1.5">মোট পরিশোধিত পরিমাণ (৳)</label>
                    <input type="number" name="totalPaid" required placeholder="যেমন: ৪০০০"
                      className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1.5">পর্যন্ত মাস</label>
                      <select name="upToMonth" required
                        className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors">
                        {MONTH_NAMES.map((m, i) => (
                          <option key={i} value={i + 1}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1.5">বছর</label>
                      <input type="number" name="upToYear" defaultValue={new Date().getFullYear()}
                        className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors" />
                    </div>
                  </div>
                  <button type="submit" disabled={submitting}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-brand hover:bg-pine text-white font-bold rounded-lg transition-colors disabled:opacity-60">
                    {submitting && <span className="loading loading-spinner loading-xs" />}
                    ব্যালেন্স সেট করুন
                  </button>
                </form>
              </div>
            )}

            {isSuper && setting === 'reset' && <DangerZone refresh={fetchAll} showToast={showToast} />}
          </div>
        )}
          </div>

          {/* Right Column - Notice Board */}
          <div className="lg:col-span-1 min-w-0 space-y-6">
            <DashboardLinks showProjects={false} />
          </div>
        </div>
      </div>
    </div>
  );
}
