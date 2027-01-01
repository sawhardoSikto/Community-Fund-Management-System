'use client';

import { useEffect, useState, useRef } from 'react';
import Image from 'next/image';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { usePortalPage } from '@/lib/session';
import { useInvalidateMemberLists } from '@/lib/useList';
import api from '@/lib/api';
import { MONTH_NAMES, ROLES, ROLE_LABELS } from '@/lib/constants';
import UserAvatar from '@/components/UserAvatar';

export default function ProfilePage() {
  const invalidateMemberLists = useInvalidateMemberLists();
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', nid: '' });
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState({ show: false, msg: '', success: true });
  const [totalPaid, setTotalPaid] = useState(null);
  const [myDues, setMyDues] = useState([]);
  const [pendingFines, setPendingFines] = useState([]);

  const showToast = (msg, success = true) => {
    setToast({ show: true, msg, success });
    setTimeout(() => setToast(t => ({ ...t, show: false })), 3000);
  };

  const [overallStatus, setOverallStatus] = useState(null);
  const [allUsers, setAllUsers] = useState([]);

  const fetchAll = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [profileRes, totalPaidRes, duesRes, overallRes, usersRes] = await Promise.all([
        api.get('/auth/me'),
        ...(user.role === ROLES.SUPER_ADMIN ? [] : [
          api.get('/payments/my/total-paid'),
          api.get('/payments/my/dues'),
          api.get('/sheets/overall-status'),
          api.get('/users?view=shares'),
        ]),
      ]);
      const profileData = profileRes.data.data;
      setProfile(profileData);
      setForm({ name: profileData.name, phone: profileData.phone || '', nid: profileData.nid || '' });
      setTotalPaid(totalPaidRes?.data ?? null);
      setMyDues(duesRes?.data.data || []);
      setPendingFines(duesRes?.data.fines ?? []);
      setOverallStatus(overallRes?.data.data ?? null);
      setAllUsers(usersRes?.data || []);
    } catch (err) { setLoadError(true); console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => () => { if (photoPreview) URL.revokeObjectURL(photoPreview); }, [photoPreview]);

  const handlePhotoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('name', form.name);
      formData.append('phone', form.phone);
      formData.append('nid', form.nid);
      if (photoFile) {
        formData.append('photo', photoFile);
      }

      const res = await api.patch('/users/profile', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      const updatedProfile = res.data.data;
      invalidateMemberLists();
      const updatedUser = { 
        ...user, 
        name: updatedProfile.name,
        photoUrl: updatedProfile.photoUrl
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      window.dispatchEvent(new Event('userChanged'));

      showToast('প্রোফাইল আপডেট হয়েছে!');
      setEditing(false);
      setPhotoFile(null);
      setPhotoPreview(null);
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'আপডেট ব্যর্থ হয়েছে', false);
    } finally { setSaving(false); }
  };

  const user = usePortalPage(null, fetchAll);

  if (loadError) return <LoadError retry={fetchAll} />;
  if (loading || !user) return <PageLoading />;

  const monthlyDue = myDues.reduce((sum, due) => sum + Number(due.amount), 0);
  const fineDue = pendingFines.reduce((sum, fine) => sum + Number(fine.amount), 0);
  const totalDue = monthlyDue + fineDue;

  // ✅ Share & Entitlement calculations (Fixed at 200 = 1x, 400 = 2x)
  const BASE_SHARE_AMOUNT = 200;
  const validUsers = allUsers.filter(u => u.isApproved);

  const totalShares = validUsers.reduce((sum, u) => {
    const amount = Number(u.monthlyAmount) || BASE_SHARE_AMOUNT;
    return sum + (amount / BASE_SHARE_AMOUNT);
  }, 0);

  const myAmount = Number(profile?.monthlyAmount) || BASE_SHARE_AMOUNT;
  const myShares = myAmount / BASE_SHARE_AMOUNT;

  const totalAsset = overallStatus?.totalAsset ? Number(overallStatus.totalAsset) : 0;
  const valuePerShare = totalShares > 0 ? totalAsset / totalShares : 0;

  const myEntitlement = myShares * valuePerShare;
  const myDeposit = totalPaid?.grandTotal ? Number(totalPaid.grandTotal) : 0;

  const maxAmount = Math.max(myDeposit, myEntitlement, 1);
  const entitlementPercent = (myEntitlement / maxAmount) * 100;
  const depositPercent = (myDeposit / maxAmount) * 100;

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

      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6">

        {/* Profile Card */}
        <div className="panel p-6 sm:p-8 mb-6 relative overflow-hidden">

          <div className="flex flex-wrap gap-3 items-start justify-between mb-6 relative z-10">
            <div className="flex items-center gap-3">
              <UserAvatar user={profile} className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 text-xl" />
              <div>
                <h1 className="text-xl font-bold text-ink">{profile?.name}</h1>
                <p className="text-muted text-sm">{profile?.email}</p>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-lg ${
                    profile?.role === 'admin' ? 'bg-sand text-brand' :
                    profile?.role === 'accountant' ? 'bg-blue-500/10 text-brand' :
                    profile?.role === 'general_secretary' ? 'bg-purple-500/10 text-brand' :
                    'bg-mint text-ink'
                  }`}>
                    {ROLE_LABELS[profile?.role]}
                  </span>
                  {profile?.isVerified && (
                    <span className="text-xs text-brand flex items-center gap-1">
                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
                      যাচাইকৃত
                    </span>
                  )}
                </div>
              </div>
            </div>
            {!editing && (
              <button onClick={() => setEditing(true)}
                className="px-3 py-2 bg-mist hover:bg-mint text-ink text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" /></svg>
                সম্পাদনা
              </button>
            )}
          </div>

          {editing ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">প্রোফাইল ছবি</label>
                <div className="flex items-center gap-4 p-3 bg-mist rounded-lg border border-line">
                  {photoPreview ? (
                    <Image width={64} height={64} unoptimized src={photoPreview} alt="Preview" className="w-16 h-16 rounded-2xl object-cover" />
                  ) : (
                    <UserAvatar user={profile} className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 text-xl" />
                  )}
                  <input type="file" accept="image/*" onChange={handlePhotoChange}
                    className="block w-full text-xs text-muted file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-mist file:text-ink hover:file:bg-mint cursor-pointer" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">নাম</label>
                <input type="text" value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">ফোন নম্বর</label>
                <input type="tel" value={form.phone}
                  onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1.5">জাতীয় পরিচয়পত্র নম্বর</label>
                <input type="text" value={form.nid}
                  onChange={e => setForm(f => ({ ...f, nid: e.target.value }))}
                  placeholder="NID নম্বর"
                  className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors" />
              </div>
              <div className="flex gap-2 pt-1">
                <button onClick={() => { setEditing(false); setPhotoFile(null); setPhotoPreview(null); }}
                  className="flex-1 py-2.5 bg-mist hover:bg-mint text-ink text-sm font-semibold rounded-lg transition-colors">
                  বাতিল
                </button>
                <button onClick={handleSave} disabled={saving}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-brand hover:bg-pine text-white text-sm font-bold rounded-lg transition-colors disabled:opacity-60">
                  {saving && <span className="loading loading-spinner loading-xs" />}
                  সংরক্ষণ করুন
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'ফোন', value: profile?.phone || '—' },
                { label: 'NID', value: profile?.nid || '—' },
                ...(user.role === ROLES.SUPER_ADMIN ? [] : [{ label: 'মাসিক চাঁদা', value: `${profile?.monthlyAmount} ৳` }]),
                { label: 'যোগদান', value: profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString('bn-BD') : '—' },
              ].map((item, i) => (
               <div key={i} className="bg-mist border border-line rounded-2xl px-5 py-4">
                  <p className="text-xs text-muted mb-1 font-medium">{item.label}</p>
                  <p className="text-base font-bold text-ink">{item.value}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Share & Asset Overview */}
        {overallStatus && profile && (
          <div className="mb-6 panel p-6 sm:p-8 overflow-hidden relative">

            <div className="flex flex-col sm:flex-row justify-between gap-6 relative z-10 mb-8">
              {/* Left Area: Title and Shares */}
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-mist border border-line text-ink text-xs font-bold mb-4">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  আমার ফান্ড স্ট্যাটাস
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-ink mb-1.5">
                  আপনার শেয়ার: <span className="text-brand">{myShares} টি</span>
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                  <p>মোট ফান্ড শেয়ার: <span className="text-ink font-semibold">{totalShares} টি</span></p>
                  <span className="hidden sm:inline text-slate-700">•</span>
                  <p>শেয়ার মূল্য: <span className="text-brand font-bold">{Number(valuePerShare).toFixed(0)} ৳</span></p>
                </div>
              </div>

              {/* Right Area: Deposit & Entitlement Numbers */}
              <div className="flex items-center gap-3 sm:gap-6 bg-mist p-4 rounded-2xl border border-line self-start w-full sm:w-auto">
                <div className="flex flex-col">
                  <span className="text-xs text-muted mb-1 font-medium">মোট জমা</span>
                  <span className="text-lg font-bold text-ink">{Number(myDeposit).toFixed(0)} ৳</span>
                </div>
                <div className="w-px h-10 bg-mint" />
                <div className="flex flex-col">
                  <span className="text-xs text-brand mb-1 font-medium">বর্তমান পাওনা</span>
                  <span className="text-lg font-bold text-brand">{Number(myEntitlement).toFixed(0)} ৳</span>
                </div>
              </div>
            </div>

            {/* Visual Indicator of Deposit vs Entitlement */}
            <div className="relative z-10 bg-white p-6 rounded-2xl border border-line mt-4">

              {[
                ['আপনার জমা', myDeposit, depositPercent, 'bg-pine'],
                ['বর্তমান পাওনা', myEntitlement, entitlementPercent, 'bg-amber-500'],
              ].map(([label, amount, percent, color]) => (
                <div className="mb-4" key={label}>
                  <div className="flex justify-between text-sm font-semibold mb-2">
                    <span>{label}</span>
                    <span>{amount.toFixed(0)} ৳</span>
                  </div>
                  <div className="h-2 rounded-full bg-mist">
                    <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(0, percent)}%` }} />
                  </div>
                </div>
              ))}
              <div className="pt-4 border-t border-line flex gap-2 flex-wrap items-center justify-between">
                <span className="text-xs font-medium text-muted">
                  {myDeposit > 0 ? (
                    ((myEntitlement / myDeposit) * 100).toFixed(1) + '% রিটার্ন'
                  ) : (
                    'কোনো জমা নেই'
                  )}
                </span>
                {myEntitlement > myDeposit && (
                  <span className="text-xs text-brand bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg font-bold flex items-center gap-1">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                    </svg>
                    +{Number(myEntitlement - myDeposit).toFixed(0)} ৳ বৃদ্ধি
                  </span>
                )}
                {myEntitlement < myDeposit && myDeposit > 0 && (
                  <span className="text-xs text-danger bg-rose-500/10 border border-rose-500/20 px-2.5 py-1 rounded-lg font-bold flex items-center gap-1">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" />
                    </svg>
                    {Number(myDeposit - myEntitlement).toFixed(0)} ৳ হ্রাস
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Payment Stats */}
        {totalPaid && (
          <div className="panel p-6 sm:p-8 mb-6 relative overflow-hidden">

            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-mist border border-line text-ink text-xs font-bold mb-6">
                <span className="w-2 h-2 rounded-full bg-brand" />
                পেমেন্ট সারসংক্ষেপ
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { label: 'পুরনো পরিশোধ', value: `${totalPaid.openingTotal || 0} ৳`, color: 'text-ink', bg: 'bg-mist' },
                  { label: 'ওয়েবসাইটে', value: `${totalPaid.websiteTotal || 0} ৳`, color: 'text-brand', bg: 'bg-blue-900/10 border-blue-500/10' },
                  { label: 'সর্বমোট', value: `${totalPaid.grandTotal || 0} ৳`, color: 'text-brand', bg: 'bg-emerald-900/10 border-emerald-500/10' },
                ].map((s, i) => (
                  <div key={i} className={`flex flex-col items-center justify-center rounded-2xl p-5 border border-line ${s.bg}`}>
                    <p className="text-xs text-muted mb-1.5 font-medium">{s.label}</p>
                    <p className={`text-xl sm:text-2xl font-bold ${s.color}`}>{s.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Dues */}
        {totalDue > 0 && (
          <div className="panel p-6 sm:p-8 relative overflow-hidden">

            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blush border border-rose-300/50 text-danger text-xs font-bold mb-6">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                বকেয়া তালিকা
                {myDues.length > 0 && <span>· {myDues.length.toLocaleString('bn-BD')} মাসের চাঁদা</span>}
              </div>

              <div className="space-y-3 max-h-64 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-rose-900/50 scrollbar-track-transparent">
                {fineDue > 0 && (
                  <div className="flex items-center justify-between gap-3 px-5 py-4 bg-blush border border-rose-300/30 rounded-2xl">
                    <span className="text-sm font-medium text-ink">জরিমানা ({pendingFines.length.toLocaleString('bn-BD')}টি)</span>
                    <span className="text-lg font-bold text-danger">৳ {fineDue.toLocaleString('bn-BD')}</span>
                  </div>
                )}
                {myDues.map(due => (
                  <div key={`${due.year}-${due.month}`} className="flex items-center justify-between gap-3 px-5 py-4 bg-blush border border-rose-300/30 rounded-2xl hover:bg-red-50 transition-colors">
                    <span className="text-sm font-medium text-ink">{MONTH_NAMES[due.month - 1]} {due.year}</span>
                    <span className="text-lg font-bold text-danger">৳ {Number(due.amount).toLocaleString('bn-BD')}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex justify-between gap-3 border-t border-line pt-4 font-bold">
                <span>মোট বকেয়া</span>
                <span className="text-danger">৳ {totalDue.toLocaleString('bn-BD')}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
