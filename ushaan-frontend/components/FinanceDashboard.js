"use client";

import { useEffect, useState } from "react";
import { DashboardHeader, FundSummary, DashboardTabs, DashboardLinks } from '@/components/Dashboard';
import Fines from './Fines';
import ActivityLog from './ActivityLog';
import { NotificationManager } from './Notifications';
import MemberManagement from './MemberManagement';
import DangerZone from './DangerZone';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { usePortalPage, useVisiblePoll } from '@/lib/session';
import api from "@/lib/api";
import { MONTH_NAMES, ROLE_LABELS, ROLES } from "@/lib/constants";
import NoticeBoard from "@/components/NoticeBoard";

const getCategoryIcon = (category, className = "w-4 h-4 shrink-0") => {
  switch (category) {
    case 'food':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m11.314 11.314l.707-.707M12 5a7 7 0 100 14 7 7 0 000-14z" />
        </svg>
      );
    case 'transport':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
        </svg>
      );
    case 'meeting':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      );
    case 'utility':
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      );
    case 'other':
    default:
      return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
      );
  }
};

const PAYMENT_METHOD_LABELS = {
  bkash: "বিকাশ",
  nagad: "নগদ",
  cash: "নগদ অর্থ",
  card: "কার্ড",
  other: "অন্যান্য",
};

const parseCoveredMonths = (coveredMonths) => {
  if (!coveredMonths) return [];

  try {
    const parsed = typeof coveredMonths === 'string'
      ? JSON.parse(coveredMonths)
      : coveredMonths;

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const formatCoveredMonths = (coveredMonths) =>
  parseCoveredMonths(coveredMonths)
    .map((item) => `${MONTH_NAMES[item.month - 1]} ${item.year}`)
    .join(', ');

const formatPaymentBreakdown = (payment) => {
  const coveredMonths = parseCoveredMonths(payment.coveredMonths);
  const monthlyAmount = payment.user?.monthlyAmount || 200;

  const hasFines = payment.type === 'fine' || payment.fineIds;

  if (hasFines) {
    const monthlyTotal = coveredMonths.length * monthlyAmount;
    const finePart = Number(payment.amount || 0) - monthlyTotal;
    if (finePart > 0) {
      return `মাসিক চাঁদা: ${monthlyTotal} ৳ (${coveredMonths.length} মাস) + জরিমানা: ${finePart} ৳ = ${Number(payment.amount).toFixed(0)} ৳`;
    }
  }

  if (coveredMonths.length <= 1) {
    return `${monthlyAmount} current = ${Number(payment.amount || monthlyAmount).toFixed(0)} ৳`;
  }

  const dueCount = coveredMonths.length - 1;
  return `${monthlyAmount} × ${dueCount} due + ${monthlyAmount} current = ${Number(payment.amount || monthlyAmount * coveredMonths.length).toFixed(0)} ৳`;
};

export default function FinanceDashboard({ role }) {
  const isSuper = role === ROLES.SUPER_ADMIN;
  const [tab, setTab] = useState(isSuper ? "members" : "payments");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ show: false, msg: "", success: true });

  const [expenses, setExpenses] = useState([]);
  const [expenseForm, setExpenseForm] = useState({
    title: '',
    amount: '',
    category: 'other',
    description: '',
    date: new Date().toISOString().split('T')[0],
  });
  // States
  const [pendingPayments, setPendingPayments] = useState([]);
  const [allPayments, setAllPayments] = useState([]); // ✅ অনুমোদিত পেমেন্টের ইতিহাস
  const [allUsers, setAllUsers] = useState([]);
  const [overallStatus, setOverallStatus] = useState(null);
  const [salaries, setSalaries] = useState([]);
  const [fines, setFines] = useState([]);
  const [dues, setDues] = useState(null);

  // Forms
  const [manualPayment, setManualPayment] = useState({
    userId: "",
    paymentMethod: "bkash",
    transactionNumber: "",
    note: "",
    paymentDate: new Date().toISOString().split("T")[0],
  });
  const [salaryForm, setSalaryForm] = useState({
    userId: "",
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    amount: "",
    role: "",
  });
  const [salaryPeriod, setSalaryPeriod] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
  });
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
  const [manualBills, setManualBills] = useState({ dues: [], fines: [], advances: [] });
  const [selectedBills, setSelectedBills] = useState([]);
  const [loadingBills, setLoadingBills] = useState(false);
  const [showBillDropdown, setShowBillDropdown] = useState(false);

  useEffect(() => {
    if (!manualPayment.userId) return;
    const controller = new AbortController();
    api.get(`/payments/bills/${manualPayment.userId}`, { signal: controller.signal })
      .then(res => setManualBills(res.data || { dues: [], fines: [], advances: [] }))
      .catch(err => { if (!controller.signal.aborted) console.error(err); })
      .finally(() => { if (!controller.signal.aborted) setLoadingBills(false); });
    return () => controller.abort();
  }, [manualPayment.userId]);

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
    setSalaries([]);
    setLoaded({});
    setFailedTab(null);
    try {
      const [users, overall, payments, fines, myDues] = await Promise.all([
        api.get('/users'), api.get('/sheets/overall-status'),
        api.get('/payments?view=review'), api.get('/fines'),
        isSuper ? null : api.get('/payments/my/dues'),
      ]);
      const history = payments.data.data || [];
      setAllUsers(users.data || []);
      setOverallStatus(overall.data.data);
      setAllPayments(history.filter(p => p.status === 'approved'));
      setPendingPayments(history.filter(p => p.status === 'pending')
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)));
      setFines(fines.data || []);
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

  const endpoint = {
    expenses: '/expenses', settings: '/settings',
  }[tab];
  const waiting = Boolean(endpoint && !loaded[tab]);
  useEffect(() => {
    if (!waiting || loading || failedTab === tab || !user) return;
    const controller = new AbortController();
    api.get(endpoint, { signal: controller.signal }).then(({ data }) => {
      if (tab === 'expenses') setExpenses(data || []);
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

  const fetchSalaries = async () => {
    try {
      const res = await api.get(
        `/salaries/by-month?month=${salaryPeriod.month}&year=${salaryPeriod.year}`,
      );
      setSalaries(res.data.data || []);
    } catch (err) {
      console.error(err);
    }
  };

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

  // Manual payment
  const handleManualPayment = async (e) => {
    e.preventDefault();
    if (selectedBills.length === 0) {
      showToast("দয়া করে অন্তত একটি বিল নির্বাচন করুন", false);
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        userId: parseInt(manualPayment.userId),
        paymentMethod: manualPayment.paymentMethod,
        transactionNumber: manualPayment.transactionNumber,
        note: manualPayment.note,
        paymentDate: manualPayment.paymentDate,
        months: selectedBills.filter(b => b.type === 'monthly' || b.type === 'advance').map(b => ({ month: b.month, year: b.year })),
        fineIds: selectedBills.filter(b => b.type === 'fine').map(b => b.fineId)
      };

      await api.post("/payments/manual", payload);
      showToast("পেমেন্ট যোগ করা হয়েছে");
      setManualPayment({
        userId: "",
        paymentMethod: "bkash",
        transactionNumber: "",
        note: "",
        paymentDate: new Date().toISOString().split("T")[0],
      });
      setSelectedBills([]);
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || "ব্যর্থ হয়েছে", false);
    } finally {
      setSubmitting(false);
    }
  };

  // Salary add
  const handleSalaryAdd = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const selectedUser = allUsers.find(
        (u) => u.id === parseInt(salaryForm.userId),
      );
      await api.post("/salaries", {
        ...salaryForm,
        userId: parseInt(salaryForm.userId),
        amount: parseInt(salaryForm.amount),
        role: selectedUser?.role || salaryForm.role,
      });
      showToast("বেতন যোগ করা হয়েছে");
      setSalaryForm((f) => ({ ...f, userId: "", amount: "" }));
      fetchSalaries();
    } catch (err) {
      showToast(err.response?.data?.message || "ব্যর্থ হয়েছে", false);
    } finally {
      setSubmitting(false);
    }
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
    ...(isSuper ? [{ key: 'members', label: 'সদস্য', count: allUsers.filter(u => !u.isApproved).length }] : []),
    { key: "payments", label: "পেমেন্ট", count: pendingPayments.length },
    { key: "manual", label: "ম্যানুয়াল" },
    { key: "salary", label: "বেতন" },
    { key: 'fines', label: 'জরিমানা', count: fines.filter(f => f.status === 'pending').length },
    { key: 'expenses', label: 'খরচ' },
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
        <DashboardHeader user={user} dues={dues} />
        <FundSummary data={overallStatus} />
        <DashboardTabs tabs={TABS} active={tab} onChange={setTab} />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
          <div className="lg:col-span-2 min-w-0 space-y-6">
            {isSuper && tab === 'audit' && <ActivityLog users={[...allUsers, user]} />}
            {isSuper && tab === 'notifications' && <NotificationManager user={user} users={[...allUsers, user]} />}
            {isSuper && tab === 'members' && (
              <MemberManagement allUsers={allUsers} user={user} refresh={fetchAll} showToast={showToast} />
            )}
            {waiting && (failedTab === tab
              ? <button className="text-link" onClick={() => setFailedTab(null)}>তথ্য লোড হয়নি। আবার চেষ্টা করুন</button>
              : <PageLoading />)}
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
                          {parseCoveredMonths(payment.coveredMonths).length > 0 && (
                            <p className="text-xs text-brand mt-0.5">
                              {formatPaymentBreakdown(payment)}
                            </p>
                          )}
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

            {/* Approved Payments History */}
            <div className="pt-6 border-t border-line">
              <h2 className="text-base font-bold text-ink mb-4">
                অনুমোদিত পেমেন্টের ইতিহাস
              </h2>
              {allPayments.length === 0 ? (
                <div className="text-center py-8 bg-mist rounded-lg border border-line">
                  <p className="text-muted text-sm">কোনো অনুমোদিত পেমেন্ট নেই</p>
                </div>
              ) : (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {allPayments.map((payment) => (
                      <div
                        key={payment.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-mist rounded-lg p-4 border border-line"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-brand font-bold text-sm shrink-0">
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
                            {parseCoveredMonths(payment.coveredMonths).length > 0 && (
                              <p className="text-xs text-brand mt-0.5">
                                {formatPaymentBreakdown(payment)}
                              </p>
                            )}
                            {payment.capturedInMonth && payment.capturedInYear && (
                              <p className="text-xs text-brand mt-0.5">
                                শিটে যুক্ত: {MONTH_NAMES[payment.capturedInMonth - 1]} {payment.capturedInYear}
                              </p>
                            )}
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
                              if (confirm('আপনি কি নিশ্চিত যে এই পেমেন্টটির অনুমোদন বাতিল করে পেন্ডিং করতে চান? এর ফলে সংশ্লিষ্ট শিটের ব্যালেন্স পুনরায় হিসাব করা হবে।')) {
                                handlePaymentStatus(payment.id, "pending");
                              }
                            }}
                            disabled={processing === payment.id}
                            className="flex-1 sm:flex-none px-4 py-2 bg-sand hover:bg-brand text-brand hover:text-white border border-amber-500/20 hover:border-amber-500 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
                          >
                            {processing === payment.id ? (
                              <span className="loading loading-spinner loading-xs" />
                            ) : (
                              "অনুমোদন বাতিল করুন"
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Manual Payment Tab ── */}
        {tab === "manual" && (
          <div className="max-w-md mx-auto">
            {/* Manual Payment */}
            <div className="panel p-5">
              <h2 className="text-base font-bold text-ink mb-4">
                ম্যানুয়াল পেমেন্ট যোগ করুন
              </h2>
              <form onSubmit={handleManualPayment} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1.5">
                    সদস্য
                  </label>
                  <select
                    value={manualPayment.userId}
                    onChange={e => {
                      const userId = e.target.value;
                      setManualPayment(f => ({ ...f, userId }));
                      setLoadingBills(Boolean(userId));
                      setSelectedBills([]);
                      setManualBills({ dues: [], fines: [], advances: [] });
                    }}
                    required
                    className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors"
                  >
                    <option value="">সদস্য নির্বাচন করুন</option>
                    {allUsers.filter(u => u.isApproved).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}{u.id === user.id ? ' (আমি)' : ''} ({ROLE_LABELS[u.role]} · {u.monthlyAmount} ৳/মাস · বকেয়া: {u.dueAmount || 0} ৳)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted mb-1.5">
                    রিসিভড ডেট <span className="text-danger">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={manualPayment.paymentDate}
                    onChange={(e) =>
                      setManualPayment((f) => ({ ...f, paymentDate: e.target.value }))
                    }
                    className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors"
                  />
                </div>

                <div className="relative">
                  <label className="block text-xs font-semibold text-muted mb-1.5">
                    বকেয়া ও বিল নির্বাচন করুন <span className="text-danger">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowBillDropdown(!showBillDropdown)}
                    disabled={!manualPayment.userId || loadingBills}
                    className="w-full px-3 py-2.5 bg-mist border border-line rounded-lg text-left text-ink text-sm focus:outline-none focus:border-brand transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex justify-between items-center"
                  >
                    <span>
                      {selectedBills.length > 0
                        ? `${selectedBills.length} টি বিল নির্বাচিত (${selectedBills.reduce((acc, curr) => acc + curr.amount, 0)} ৳)`
                        : "বিল নির্বাচন করুন (Ref. Bill No.)"}
                    </span>
                    <svg className={`w-4 h-4 transition-transform ${showBillDropdown ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {showBillDropdown && (
                    <div className="absolute z-10 w-full mt-1 bg-mist border border-line rounded-lg max-h-60 overflow-y-auto p-2 space-y-1">
                      {!(manualBills?.dues?.length) && !(manualBills?.fines?.length) && !(manualBills?.advances?.length) ? (
                        <div className="text-center text-xs text-muted py-3">কোনো বিল পাওয়া যায়নি</div>
                      ) : (
                        <>
                          {[...(manualBills?.dues || []), ...(manualBills?.fines || []), ...(manualBills?.advances || [])].map((bill) => {
                            const isSelected = selectedBills.some((b) => b.id === bill.id);
                            return (
                              <label
                                key={bill.id}
                                className={`flex items-center gap-3 p-2.5 rounded-lg cursor-pointer transition-colors ${isSelected ? 'bg-sand' : 'hover:bg-mist'}`}
                              >
                                <input
                                  type="checkbox"
                                  className="w-4 h-4 rounded border-line bg-white text-brand focus:ring-amber-500 focus:ring-offset-slate-800"
                                  checked={isSelected}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedBills([...selectedBills, bill]);
                                    } else {
                                      setSelectedBills(selectedBills.filter((b) => b.id !== bill.id));
                                    }
                                  }}
                                />
                                <div className="flex-1 min-w-0">
                                  <p className={`text-sm font-medium truncate ${isSelected ? 'text-brand' : 'text-ink'}`}>
                                    {bill.label}
                                  </p>
                                  <p className="text-xs text-muted">
                                    {bill.amount} ৳
                                  </p>
                                </div>
                                <span className={`text-xs px-2 py-0.5 rounded-full font-bold uppercase shrink-0 ${
                                  bill.type === 'monthly' ? 'bg-blue-500/10 text-brand' :
                                  bill.type === 'fine' ? 'bg-red-500/10 text-danger' :
                                  'bg-emerald-500/10 text-brand'
                                }`}>
                                  {bill.type === 'monthly' ? 'Due' : bill.type}
                                </span>
                              </label>
                            );
                          })}
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted mb-1.5">
                    পেমেন্ট পদ্ধতি
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      {
                        value: "bkash",
                        label: "বিকাশ",
                        icon: <span className="w-4 h-4 rounded bg-[#E2136E] text-white flex items-center justify-center text-xs font-bold shrink-0">b</span>
                      },
                      {
                        value: "nagad",
                        label: "নগদ",
                        icon: <span className="w-4 h-4 rounded bg-[#F04923] text-white flex items-center justify-center text-xs font-bold shrink-0">n</span>
                      },
                      {
                        value: "cash",
                        label: "নগদ অর্থ",
                        icon: (
                          <svg className="w-4 h-4 text-brand shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                          </svg>
                        )
                      },
                      {
                        value: "card",
                        label: "কার্ড",
                        icon: (
                          <svg className="w-4 h-4 text-brand shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                          </svg>
                        )
                      },
                    ].map((method) => (
                      <button
                        key={method.value}
                        type="button"
                        onClick={() =>
                          setManualPayment((f) => ({
                            ...f,
                            paymentMethod: method.value,
                            transactionNumber: "",
                          }))
                        }
                        className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-colors border ${manualPayment.paymentMethod === method.value ? "bg-brand text-white border-brand" : "bg-mist border-line text-ink hover:bg-mint hover:text-pine"}`}
                      >
                        {method.icon}
                        <span>{method.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {manualPayment.paymentMethod !== "cash" && (
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1.5">
                      {manualPayment.paymentMethod === "bkash"
                        ? "বিকাশ নম্বর"
                        : manualPayment.paymentMethod === "nagad"
                          ? "নগদ নম্বর"
                          : "ট্রানজেকশন ID"}
                    </label>
                    <input
                      type="text"
                      value={manualPayment.transactionNumber}
                      onChange={(e) =>
                        setManualPayment((f) => ({
                          ...f,
                          transactionNumber: e.target.value,
                        }))
                      }
                      placeholder="01XXXXXXXXX"
                      className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-muted mb-1.5">
                    নোট (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={manualPayment.note}
                    onChange={(e) =>
                      setManualPayment((f) => ({ ...f, note: e.target.value }))
                    }
                    placeholder="কোনো তথ্য থাকলে লিখুন"
                    className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-brand hover:bg-pine text-white font-bold rounded-lg transition-colors disabled:opacity-60"
                >
                  {submitting && (
                    <span className="loading loading-spinner loading-xs" />
                  )}
                  পেমেন্ট যোগ করুন
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ── Salary Tab ── */}
        {tab === "salary" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="panel p-5">
              <h2 className="text-base font-bold text-ink mb-4">
                বেতন যোগ করুন
              </h2>
              <form onSubmit={handleSalaryAdd} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1.5">
                    সদস্য
                  </label>
                  <select
                    value={salaryForm.userId}
                    onChange={(e) => {
                      const selectedUser = allUsers.find(
                        (u) => u.id === parseInt(e.target.value),
                      );
                      const defaultAmounts = {
                        admin: 30,
                        general_secretary: 20,
                        accountant: 50,
                      };
                      setSalaryForm((f) => ({
                        ...f,
                        userId: e.target.value,
                        role: selectedUser?.role || "",
                        amount: defaultAmounts[selectedUser?.role] || "",
                      }));
                    }}
                    required
                    className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors"
                  >
                    <option value="">সদস্য নির্বাচন করুন</option>
                    {allUsers
                      .filter((u) =>
                        ["admin", "general_secretary", "accountant"].includes(
                          u.role,
                        ),
                      )
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({ROLE_LABELS[u.role]})
                        </option>
                      ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1.5">
                      মাস
                    </label>
                    <select
                      value={salaryForm.month}
                      onChange={(e) =>
                        setSalaryForm((f) => ({
                          ...f,
                          month: parseInt(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors"
                    >
                      {MONTH_NAMES.map((m, i) => (
                        <option key={i} value={i + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1.5">
                      বছর
                    </label>
                    <input
                      type="number"
                      value={salaryForm.year}
                      onChange={(e) =>
                        setSalaryForm((f) => ({
                          ...f,
                          year: parseInt(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1.5">
                    পরিমাণ (৳)
                  </label>
                  <input
                    type="number"
                    value={salaryForm.amount}
                    onChange={(e) =>
                      setSalaryForm((f) => ({ ...f, amount: e.target.value }))
                    }
                    placeholder="0"
                    required
                    className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors"
                  />
                  <p className="text-xs text-muted mt-1">
                    সভাপতি: ৩০৳, সম্পাদক: ২০৳, হিসাবরক্ষক: ৫০৳
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-brand hover:bg-pine text-white font-bold rounded-lg transition-colors disabled:opacity-60"
                >
                  {submitting && (
                    <span className="loading loading-spinner loading-xs" />
                  )}
                  বেতন যোগ করুন
                </button>
              </form>
            </div>

            {/* Salary List */}
            <div className="panel p-5">
              <div className="flex items-center gap-3 mb-4">
                <select
                  value={salaryPeriod.month}
                  onChange={(e) =>
                    setSalaryPeriod((f) => ({
                      ...f,
                      month: parseInt(e.target.value),
                    }))
                  }
                  className="flex-1 px-3 py-2 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors"
                >
                  {MONTH_NAMES.map((m, i) => (
                    <option key={i} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={salaryPeriod.year}
                  onChange={(e) =>
                    setSalaryPeriod((f) => ({
                      ...f,
                      year: parseInt(e.target.value),
                    }))
                  }
                  className="w-24 px-3 py-2 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors"
                />
                <button
                  onClick={fetchSalaries}
                  className="px-3 py-2 bg-sand border border-amber-500/20 text-brand rounded-lg text-sm hover:bg-sand transition-colors"
                >
                  দেখুন
                </button>
              </div>
              {salaries.length === 0 ? (
                <p className="text-center text-muted text-sm py-8">
                  কোনো বেতন নেই
                </p>
              ) : (
                <div className="space-y-2">
                  {salaries.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between px-4 py-3 bg-mist rounded-lg"
                    >
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {s.user?.name}
                        </p>
                        <p className="text-xs text-muted">{ROLE_LABELS[s.role] || s.role}</p>
                      </div>
                      <p className="text-sm font-bold text-brand">
                        {s.amount} ৳
                      </p>
                    </div>
                  ))}
                  <div className="flex justify-between px-4 py-2 border-t border-line">
                    <span className="text-xs font-bold text-muted">
                      মোট
                    </span>
                    <span className="text-sm font-bold text-ink">
                      {salaries.reduce((sum, s) => sum + Number(s.amount), 0)} ৳
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
        {!waiting && tab === 'expenses' && (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
    {/* Add Expense Form */}
    <div className="panel p-5">
      <h2 className="text-base font-bold text-ink mb-4">নতুন খরচ যোগ করুন</h2>
      <form onSubmit={async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
          await api.post('/expenses', {
            ...expenseForm,
            amount: parseFloat(expenseForm.amount),
          });
          showToast('খরচ যোগ হয়েছে!');
          setExpenseForm(f => ({ ...f, title: '', amount: '', description: '' }));
          fetchAll();
        } catch (err) {
          showToast(err.response?.data?.message || 'ব্যর্থ হয়েছে', false);
        } finally { setSubmitting(false); }
      }} className="space-y-3">

        <div>
          <label className="block text-xs font-semibold text-muted mb-1.5">খরচের নাম</label>
          <input type="text" value={expenseForm.title}
            onChange={e => setExpenseForm(f => ({ ...f, title: e.target.value }))}
            placeholder="যেমন: মিটিং খরচ" required
            className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-muted mb-1.5">পরিমাণ (৳)</label>
            <input type="number" value={expenseForm.amount}
              onChange={e => setExpenseForm(f => ({ ...f, amount: e.target.value }))}
              placeholder="0" required
              className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted mb-1.5">তারিখ</label>
            <input type="date" value={expenseForm.date}
              onChange={e => setExpenseForm(f => ({ ...f, date: e.target.value }))}
              className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-muted mb-1.5">ক্যাটাগরি</label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { value: 'food', label: 'খাবার' },
              { value: 'transport', label: 'যাতায়াত' },
              { value: 'meeting', label: 'মিটিং' },
              { value: 'utility', label: 'ইউটিলিটি' },
              { value: 'other', label: 'অন্যান্য' },
            ].map(cat => (
              <button key={cat.value} type="button"
                onClick={() => setExpenseForm(f => ({ ...f, category: cat.value }))}
                className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-semibold transition-colors border ${expenseForm.category === cat.value ? 'bg-brand text-white border-brand' : 'bg-mist border-line text-muted hover:bg-mint hover:text-pine'}`}>
                {getCategoryIcon(cat.value, `w-3.5 h-3.5 ${expenseForm.category === cat.value ? 'text-white' : 'text-muted'}`)}
                <span>{cat.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-muted mb-1.5">বিবরণ (ঐচ্ছিক)</label>
          <input type="text" value={expenseForm.description}
            onChange={e => setExpenseForm(f => ({ ...f, description: e.target.value }))}
            placeholder="খরচের বিবরণ"
            className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors" />
        </div>

        <button type="submit" disabled={submitting}
          className="w-full flex items-center justify-center gap-2 py-3 bg-brand hover:bg-pine text-white font-bold rounded-lg transition-colors disabled:opacity-60">
          {submitting && <span className="loading loading-spinner loading-xs" />}
          খরচ যোগ করুন
        </button>
      </form>
    </div>

    {/* Expense List */}
    <div className="panel p-5">
      <h2 className="text-base font-bold text-ink mb-4">
        খরচের তালিকা
        <span className="ml-2 text-sm font-normal text-muted">
          মোট: {expenses.reduce((sum, e) => sum + Number(e.amount), 0).toFixed(0)} ৳
        </span>
      </h2>
      {expenses.length === 0 ? (
        <p className="text-center text-muted text-sm py-8">কোনো খরচ নেই</p>
      ) : (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {expenses.map(expense => (
            <div key={expense.id} className="flex items-center justify-between px-4 py-3 bg-mist rounded-lg">
              <div>
                <p className="text-sm font-semibold text-ink">{expense.title}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="inline-flex items-center gap-1 text-xs text-muted bg-mist px-2 py-0.5 rounded-md border border-line">
                    {getCategoryIcon(expense.category, "w-3 h-3 text-muted")}
                    <span>{new Date(expense.date).toLocaleDateString('bn-BD')}</span>
                  </span>
                </div>
                {expense.description && <p className="text-xs text-muted italic mt-0.5">“{expense.description}”</p>}
              </div>
              <div className="flex items-center gap-3">
                <p className="text-sm font-bold text-danger">-{Number(expense.amount).toFixed(0)} ৳</p>
                <button onClick={async () => {
                  if (!confirm('এই খরচ মুছে ফেলবেন?')) return;
                  await api.delete(`/expenses/${expense.id}`);
                  showToast('খরচ মুছে ফেলা হয়েছে');
                  fetchAll();
                }} className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-red-500/10 transition-colors">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  </div>
)}

        {tab === 'fines' && (
          <Fines allUsers={allUsers} fines={fines} showToast={showToast} refresh={fetchAll} canManage={isSuper} />
        )}

        {/* ── Settings Tab ── */}
        {!waiting && tab === 'settings' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Opening Balance Form */}
              <div className="panel p-5">
                <h2 className="text-base font-bold text-ink mb-1">প্রারম্ভিক ব্যালেন্স (হাতে নগদ/বিনিয়োগ)</h2>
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

              {/* Member pre-launch Opening Balance Form */}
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
            </div>

            {isSuper && <DangerZone refresh={fetchAll} showToast={showToast} />}
          </div>
        )}
          </div>

          {/* Right Column - Notice Board */}
          <div className="lg:col-span-1 min-w-0 space-y-6">
            <DashboardLinks showProjects={false} />
            <NoticeBoard user={user} />
          </div>
        </div>
      </div>
    </div>
  );
}
