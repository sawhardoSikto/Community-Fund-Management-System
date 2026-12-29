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

export default function AdminDashboard() {
  const [tab, setTab] = useState('overview');
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ show: false, msg: '', success: true });

  const [allUsers, setAllUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [overallStatus, setOverallStatus] = useState(null);
  const [sheets, setSheets] = useState([]);
  const [fines, setFines] = useState([]);
  const [fineForm, setFineForm] = useState({ userId: '', amount: '', reason: '', customReason: '' });

  const [userForm, setUserForm] = useState({ name: '', email: '', phone: '', nid: '', role: 'member', monthlyAmount: '200' });
  const [editingUser, setEditingUser] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [processing, setProcessing] = useState(null);

  const showToast = (msg, success = true) => {
    setToast({ show: true, msg, success });
    setTimeout(() => setToast(t => ({ ...t, show: false })), 3000);
  };

  const fetchAll = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [usersRes, projectsRes, overallRes, sheetsRes, finesRes] = await Promise.all([
        api.get('/users'),
        api.get('/projects?view=summary'),
        api.get('/sheets/overall-status'),
        api.get('/sheets'),
        api.get('/fines'),
      ]);
      setAllUsers(usersRes.data || []);
      setProjects(projectsRes.data.data || []);
      setOverallStatus(overallRes.data.data);
      setSheets(sheetsRes.data.data || []);
      setFines(finesRes.data || []);
    } catch (err) { setLoadError(true); console.error(err); }
    finally { setLoading(false); }
  };

  const handleFineSubmit = async (e) => {
    e.preventDefault();
    if (!fineForm.userId) return showToast('সদস্য সিলেক্ট করুন', false);
    const amountNum = Number(fineForm.amount);
    if (isNaN(amountNum) || amountNum <= 0) return showToast('সদস্যের জন্য সঠিক জরিমানার পরিমাণ লিখুন', false);
    const finalReason = fineForm.reason === 'অন্যান্য' ? fineForm.customReason : fineForm.reason;
    if (!finalReason) return showToast('জরিমানার কারণ লিখুন', false);

    setSubmitting(true);
    try {
      await api.post('/fines', {
        userId: Number(fineForm.userId),
        amount: amountNum,
        reason: finalReason,
      });
      showToast('জরিমানা সফলভাবে ধার্য করা হয়েছে');
      setFineForm({ userId: '', amount: '', reason: '', customReason: '' });
      fetchAll();
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || 'জরিমানা করতে ব্যর্থ হয়েছে', false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFineDelete = async (id) => {
    if (!confirm('আপনি কি নিশ্চিত যে জরিমানাটি বাতিল করতে চান?')) return;
    try {
      await api.delete(`/fines/${id}`);
      showToast('জরিমানা বাতিল করা হয়েছে');
      fetchAll();
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || 'জরিমানা বাতিল করতে ব্যর্থ হয়েছে', false);
    }
  };

  const handleUserUpdate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.patch(`/users/${editingUser.id}`, { ...userForm, monthlyAmount: parseInt(userForm.monthlyAmount) });
      showToast('সদস্য আপডেট হয়েছে!');
      setEditingUser(null);
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'ব্যর্থ হয়েছে', false);
    } finally { setSubmitting(false); }
  };

  const handleUserDelete = async (userId) => {
    if (!confirm('এই সদস্যকে মুছে ফেলবেন?')) return;
    setProcessing(userId);
    try {
      await api.delete(`/users/${userId}`);
      showToast('সদস্য মুছে ফেলা হয়েছে');
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'ব্যর্থ হয়েছে', false);
    } finally { setProcessing(null); }
  };

  const handleUserApprove = async (userId) => {
    if (!confirm('আপনি কি নিশ্চিত যে এই সদস্যকে অনুমোদন করতে চান?')) return;
    setProcessing(userId);
    try {
      await api.patch(`/users/${userId}`, { isApproved: true });
      showToast('সদস্য অনুমোদন করা হয়েছে');
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'ব্যর্থ হয়েছে', false);
    } finally { setProcessing(null); }
  };

  const user = usePortalPage(['admin'], fetchAll);

  if (loadError) return <LoadError retry={fetchAll} />;
  if (loading || !user) return <PageLoading />;

  const pendingMembers = allUsers.filter(u => !u.isApproved);
  const members = allUsers.filter(u => u.role === 'member' && u.isApproved);
  const staffs = allUsers.filter(u => u.role !== 'member' && u.isApproved);

  const TABS = [
    { key: 'overview', label: 'সারসংক্ষেপ' },
    { key: 'members', label: 'সদস্য', count: pendingMembers.length },
    { key: 'my-payment', label: 'আমার পেমেন্ট' },
    { key: 'projects', label: 'প্রজেক্ট' },
    { key: 'fines', label: 'জরিমানা' },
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

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="panel w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-line">
              <h3 className="text-base font-bold text-ink">সদস্য সম্পাদনা</h3>
              <button onClick={() => setEditingUser(null)} className="text-muted hover:text-pine">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <form onSubmit={handleUserUpdate} className="px-6 py-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1.5">নাম</label>
                  <input type="text" value={userForm.name} onChange={e => setUserForm(f => ({ ...f, name: e.target.value }))} required
                    className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1.5">ফোন</label>
                  <input type="tel" value={userForm.phone} onChange={e => setUserForm(f => ({ ...f, phone: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">ভূমিকা</label>
                <select value={userForm.role} onChange={e => setUserForm(f => ({ ...f, role: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors">
                  <option value="member">সদস্য</option>
                  <option value="accountant">হিসাবরক্ষক</option>
                  <option value="general_secretary">সাধারণ সম্পাদক</option>
                  <option value="admin">সভাপতি</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">মাসিক চাঁদা</label>
                <select value={userForm.monthlyAmount} onChange={e => setUserForm(f => ({ ...f, monthlyAmount: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors">
                  <option value="200">২০০ ৳</option>
                  <option value="400">৪০০ ৳ (২X)</option>
                </select>
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setEditingUser(null)}
                  className="flex-1 py-2.5 bg-mist hover:bg-mint text-ink font-semibold rounded-lg text-sm">বাতিল</button>
                <button type="submit" disabled={submitting}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-brand hover:bg-pine text-white font-semibold rounded-lg text-sm disabled:opacity-60">
                  {submitting && <span className="loading loading-spinner loading-xs" />}সংরক্ষণ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="shell py-8">
        <DashboardHeader user={user} />
        <FundSummary data={overallStatus} />
        <div className="flex flex-wrap gap-6 text-sm font-semibold mb-4 text-muted">
          <p>মোট সদস্য <strong className="text-ink ml-1">{allUsers.length}</strong></p>
          <p>প্রজেক্ট <strong className="text-ink ml-1">{projects.length}</strong></p>
        </div>
        <DashboardTabs tabs={TABS} active={tab} onChange={setTab} />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
          <div className="lg:col-span-2 min-w-0 space-y-6">
            {/* Overview */}
            {tab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="panel p-5">
                  <h2 className="text-base font-bold text-ink mb-4">সাম্প্রতিক শিট</h2>
                  {sheets.length === 0 ? <p className="text-muted text-sm py-6 text-center">কোনো শিট নেই</p> : (
                    <div className="space-y-2">
                      {sheets.slice(0, 5).map(sheet => (
                        <div key={sheet.id} className="flex items-center justify-between px-4 py-3 bg-mist rounded-lg">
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
                  )}
                </div>
                <div className="panel p-5">
                  <h2 className="text-base font-bold text-ink mb-4">প্রজেক্ট সারসংক্ষেপ</h2>
                  {projects.length === 0 ? <p className="text-muted text-sm py-6 text-center">কোনো প্রজেক্ট নেই</p> : (
                    <div className="space-y-2">
                      {projects.map(project => (
                        <Link key={project.id} href={`/projects/${project.id}`}
                          className="block px-4 py-3 bg-mist hover:bg-mist border border-line hover:border-line rounded-lg transition-colors">
                          <div className="flex items-center justify-between mb-1">
                            <p className="text-sm font-bold text-ink">{project.name}</p>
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
                          <div className="flex gap-3">
                            <span className="text-xs text-danger">বিনিয়োগ: {Number(project.totalInvested).toFixed(0)} ৳</span>
                            {project.summary && <span className="text-xs text-brand">মুনাফা: {Number(project.summary.totalProfit).toFixed(0)} ৳</span>}
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Members */}
            {tab === 'members' && (
              <div className="space-y-4">
                {pendingMembers.length > 0 && (
                  <div className="bg-white border border-amber-500/20 rounded-2xl p-5">
                    <h2 className="text-sm font-bold text-brand mb-3 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-brand" />
                      অনুমোদনের অপেক্ষায় থাকা সদস্য ({pendingMembers.length})
                    </h2>
                    <div className="space-y-2">
                      {pendingMembers.map(u => (
                        <div key={u.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-sand border border-amber-500/10 rounded-lg">
                          <div className="flex items-center gap-3 min-w-0 w-full">
                            <UserAvatar user={u} className="w-9 h-9 rounded-lg overflow-hidden shrink-0 text-sm" />
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-ink truncate">{u.name}</p>
                              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                <p className="text-xs text-muted truncate">{u.phone || u.email}</p>
                                <span className="text-xs text-brand font-semibold bg-sand px-1.5 py-0.5 rounded-lg shrink-0">{u.monthlyAmount} ৳/মাস</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 justify-end sm:justify-start">
                            <button onClick={() => handleUserApprove(u.id)} disabled={processing === u.id}
                              className="flex-1 sm:flex-initial justify-center px-3 py-1.5 bg-brand hover:bg-pine text-white text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1">
                              {processing === u.id ? <span className="loading loading-spinner loading-xs" /> : "অনুমোদন"}
                            </button>
                            <button onClick={() => handleUserDelete(u.id)} disabled={processing === u.id}
                              className="flex-1 sm:flex-initial justify-center px-3 py-1.5 bg-red-600/20 hover:bg-red-600 text-danger hover:text-white text-xs font-bold border border-red-500/20 rounded-lg transition-colors cursor-pointer disabled:opacity-50">
                              প্রত্যাখ্যান
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="panel p-5">
                  <h2 className="text-sm font-bold text-brand mb-3">পদস্থ সদস্য ({staffs.length})</h2>
                  <div className="space-y-2">
                    {staffs.map(u => (
                      <div key={u.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-mist rounded-lg">
                        <div className="flex items-center gap-3 min-w-0 w-full">
                          <UserAvatar user={u} className="w-9 h-9 rounded-lg overflow-hidden shrink-0 text-sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-ink truncate">{u.name}</p>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              <p className="text-xs text-muted truncate max-w-[140px] sm:max-w-xs">{u.email}</p>
                              <span className="text-xs text-brand font-semibold bg-sand px-1.5 py-0.5 rounded-lg shrink-0">{u.monthlyAmount} ৳/মাস</span>
                            </div>
                            {u.dueAmount > 0 ? (
                              <p className="text-xs font-bold text-danger mt-0.5">বকেয়া: {u.dueAmount} ৳</p>
                            ) : (
                              <p className="text-xs font-bold text-brand mt-0.5">বকেয়া নেই</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto shrink-0 border-t border-line sm:border-0 pt-2 sm:pt-0">
                          <span className="text-xs font-semibold px-2 py-0.5 bg-sand text-brand rounded-lg">{ROLE_LABELS[u.role]}</span>
                          <button onClick={() => { setEditingUser(u); setUserForm({ name: u.name, email: u.email, phone: u.phone || '', nid: u.nid || '', role: u.role, monthlyAmount: u.monthlyAmount?.toString() || '200' }); }}
                            className="p-1.5 rounded-lg text-muted hover:text-brand hover:bg-sand transition-colors">
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" /></svg>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="panel p-5">
                  <h2 className="text-sm font-bold text-ink mb-3">সাধারণ সদস্য ({members.length})</h2>
                  <div className="space-y-2">
                    {members.map(u => (
                      <div key={u.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-mist rounded-lg">
                        <div className="flex items-center gap-3 min-w-0 w-full">
                          <UserAvatar user={u} className="w-9 h-9 rounded-lg overflow-hidden shrink-0 text-sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-ink truncate">{u.name}</p>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              <p className="text-xs text-muted truncate max-w-[140px] sm:max-w-xs">{u.phone || u.email}</p>
                              <span className="text-xs text-brand font-semibold bg-sand px-1.5 py-0.5 rounded-lg shrink-0">{u.monthlyAmount} ৳/মাস</span>
                            </div>
                            {u.dueAmount > 0 ? (
                              <p className="text-xs font-bold text-danger mt-0.5">বকেয়া: {u.dueAmount} ৳</p>
                            ) : (
                              <p className="text-xs font-bold text-brand mt-0.5">বকেয়া নেই</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-1 w-full sm:w-auto shrink-0 border-t border-line sm:border-0 pt-2 sm:pt-0">
                          <button onClick={() => { setEditingUser(u); setUserForm({ name: u.name, email: u.email, phone: u.phone || '', nid: u.nid || '', role: u.role, monthlyAmount: u.monthlyAmount?.toString() || '200' }); }}
                            className="p-1.5 rounded-lg text-muted hover:text-brand hover:bg-sand transition-colors">
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" /></svg>
                          </button>
                          <button onClick={() => handleUserDelete(u.id)} disabled={processing === u.id}
                            className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-red-500/10 transition-colors disabled:opacity-50">
                            {processing === u.id ? <span className="loading loading-spinner loading-xs" /> : <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg>}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* My Payment */}
            {tab === 'my-payment' && (
              <div className="max-w-md">
                <div className="panel p-5">
                  <h2 className="text-base font-bold text-ink mb-4 flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-sand flex items-center justify-center text-brand text-sm">৳</span>
                    আমার মাসিক পেমেন্ট
                  </h2>
                  <PaymentForm user={user} onSuccess={(msg) => showToast(msg)} />
                </div>
              </div>
            )}

            {/* Projects */}
            {tab === 'projects' && (
              <div className="space-y-4 max-w-4xl">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-bold text-ink">সব প্রজেক্ট ({projects.length})</h2>
                </div>
                {projects.length === 0 ? (
                  <p className="text-center text-muted py-12 panel">কোনো প্রজেক্ট নেই</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {projects.map(project => (
                      <div key={project.id} className="panel p-5 hover:border-line transition-colors flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-4 mb-3">
                            <Link href={`/projects/${project.id}`} className="group flex-1">
                              <h3 className="text-base font-bold text-ink group-hover:text-pine transition-colors flex items-center gap-1.5">
                                {project.name}
                                <span className="text-xs font-normal text-brand group-hover:text-brand">→</span>
                              </h3>
                              {project.description && <p className="text-xs text-muted mt-0.5">{project.description}</p>}
                            </Link>
                            {project.status === 'active' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg border bg-emerald-500/10 text-brand border-emerald-500/20 shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                সক্রিয়
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg border bg-mist text-muted border-line shrink-0">
                                সম্পন্ন
                              </span>
                            )}
                          </div>
                          {project.summary && (
                            <Link href={`/projects/${project.id}`} className="grid grid-cols-2 gap-2 mb-3 mt-4 block hover:opacity-90 transition-opacity">
                              {[
                                { label: 'বিনিয়োগ', value: `${Number(project.totalInvested || 0).toFixed(0)} ৳`, color: 'text-danger' },
                                { label: 'মুনাফা', value: `${Number(project.summary.totalProfit).toFixed(0)} ৳`, color: 'text-brand' },
                                { label: 'ফেরত', value: `${Number(project.summary.capitalReturn).toFixed(0)} ৳`, color: 'text-brand' },
                                { label: 'বাইরে', value: `${Number(project.summary.stillOutside).toFixed(0)} ৳`, color: 'text-brand' },
                              ].map((s, i) => (
                                <div key={i} className="bg-mist rounded-lg p-2.5 text-center">
                                  <p className={`text-sm font-bold ${s.color}`}>{s.value}</p>
                                  <p className="text-xs text-muted mt-0.5">{s.label}</p>
                                </div>
                              ))}
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Fines */}
            {tab === 'fines' && (
              <div className="space-y-6 max-w-4xl">
                {/* Create Fine Form */}
                <div className="panel p-5">
                  <h2 className="text-base font-bold text-ink mb-4">নতুন জরিমানা ধার্য করুন</h2>
                  <form onSubmit={handleFineSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-muted mb-1.5">সদস্য নির্বাচন করুন</label>
                        <select
                          value={fineForm.userId}
                          onChange={(e) => setFineForm({ ...fineForm, userId: e.target.value })}
                          className="w-full bg-mist border border-line rounded-lg px-4 py-2.5 text-xs text-ink focus:outline-none focus:border-amber-500"
                        >
                          <option value="">সদস্য সিলেক্ট করুন</option>
                          {allUsers.filter(u => u.isApproved).map(u => (
                            <option key={u.id} value={u.id}>
                              {u.name} — {u.role === 'admin' ? 'এডমিন' : u.role === 'accountant' ? 'হিসাবরক্ষক' : u.role === 'secretary' ? 'সেক্রেটারি' : 'সদস্য'}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-muted mb-1.5">জরিমানার পরিমাণ (৳)</label>
                        <input
                          type="number"
                          placeholder="যেমন: ১০০"
                          value={fineForm.amount}
                          onChange={(e) => setFineForm({ ...fineForm, amount: e.target.value })}
                          className="w-full bg-mist border border-line rounded-lg px-4 py-2.5 text-xs text-ink focus:outline-none focus:border-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-muted mb-1.5">জরিমানার कारण</label>
                        <select
                          value={fineForm.reason}
                          onChange={(e) => setFineForm({ ...fineForm, reason: e.target.value, customReason: '' })}
                          className="w-full bg-mist border border-line rounded-lg px-4 py-2.5 text-xs text-ink focus:outline-none focus:border-amber-500"
                        >
                          <option value="">কারণ সিলেক্ট করুন</option>
                          <option value="মিটিং অনুপস্থিতি">মিটিং অনুপস্থিতি</option>
                          <option value="দেরিতে ফি প্রদান">দেরিতে ফি প্রদান</option>
                          <option value="অন্যান্য">অন্যান্য (নিজে লিখুন)</option>
                        </select>
                      </div>
                    </div>

                    {fineForm.reason === 'অন্যান্য' && (
                      <div>
                        <label className="block text-xs font-semibold text-muted mb-1.5">অন্যান্য কারণ লিখুন</label>
                        <input
                          type="text"
                          placeholder="কারণ লিখুন..."
                          value={fineForm.customReason}
                          onChange={(e) => setFineForm({ ...fineForm, customReason: e.target.value })}
                          className="w-full bg-mist border border-line rounded-lg px-4 py-2.5 text-xs text-ink focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2.5 bg-brand hover:bg-pine disabled:bg-brand/50 text-white font-bold text-xs rounded-lg transition-colors"
                    >
                      {submitting ? 'প্রক্রিয়াধীন...' : 'জরিমানা ধার্য করুন'}
                    </button>
                  </form>
                </div>

                {/* Fines List */}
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
                              <th className="py-3 px-4 text-right">অ্যাকশন</th>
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
                                        <div key={item.id} className="flex items-center gap-1.5 text-xs text-muted">
                                          <span>• {item.reason} ({Number(item.amount).toFixed(0)} ৳)</span>
                                          <button
                                            onClick={() => handleFineDelete(item.id)}
                                            className="text-danger hover:text-danger font-semibold hover:underline"
                                            title="এই জরিমানাটি বাতিল করুন"
                                          >
                                            [বাতিল]
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-danger font-bold">{data.total.toFixed(0)} ৳</td>
                                  <td className="py-3 px-4 text-right">
                                    <button
                                      onClick={() => {
                                        if (confirm(`${data.userName} এর সকল (${data.items.length}টি) বকেয়া জরিমানা বাতিল করতে চান?`)) {
                                          data.items.forEach(item => handleFineDelete(item.id));
                                        }
                                      }}
                                      className="px-2 py-1 bg-red-500/10 hover:bg-danger text-danger hover:text-white rounded border border-red-500/20 transition-colors font-semibold"
                                    >
                                      সব বাতিল
                                    </button>
                                  </td>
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