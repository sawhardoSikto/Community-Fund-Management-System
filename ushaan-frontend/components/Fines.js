'use client';

import { useState } from 'react';
import api from '@/lib/api';
import { ROLE_LABELS } from '@/lib/constants';

export default function Fines({ allUsers, fines, showToast, refresh, canManage = false }) {
  const [submitting, setSubmitting] = useState(false);
  const [fineForm, setFineForm] = useState({ userId: '', amount: '', reason: '', customReason: '' });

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
      refresh();
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || 'জরিমানা করতে ব্যর্থ হয়েছে', false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFineDelete = async (items) => {
    if (!confirm(`${items.length}টি জরিমানা বাতিল করবেন?`)) return;
    setSubmitting(true);
    try {
      const results = await Promise.allSettled(items.map(item => api.delete(`/fines/${item.id}`)));
      const failed = results.some(result => result.status === 'rejected');
      showToast(failed ? 'কিছু জরিমানা বাতিল করা যায়নি।' : 'জরিমানা বাতিল করা হয়েছে।', !failed);
      await refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {canManage && (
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
                      {u.name} — {ROLE_LABELS[u.role]}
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
                <label className="block text-xs font-semibold text-muted mb-1.5">জরিমানার কারণ</label>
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
      )}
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
                  {canManage && <th className="py-3 px-4 text-right">অ্যাকশন</th>}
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
                              {canManage && (<button
                                disabled={submitting} onClick={() => handleFineDelete([item])}
                                className="text-danger hover:text-danger font-semibold hover:underline"
                                title="এই জরিমানাটি বাতিল করুন"
                              >
                                [বাতিল]
                              </button>)}
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-danger font-bold">{data.total.toFixed(0)} ৳</td>
                      {canManage && (<td className="py-3 px-4 text-right">
                        <button
                          disabled={submitting} onClick={() => handleFineDelete(data.items)}
                          className="px-2 py-1 bg-red-500/10 hover:bg-danger text-danger hover:text-white rounded border border-red-500/20 transition-colors font-semibold"
                        >
                          সব বাতিল
                        </button>
                      </td>)}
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
  );
}
