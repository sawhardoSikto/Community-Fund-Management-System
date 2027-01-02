'use client';

import { useState } from 'react';
import api from '@/lib/api';
import { billLabel } from '@/lib/accounting';
import { MONTH_NAMES } from '@/lib/constants';

export default function PaymentForm({ dues, onSuccess }) {
  const { data: months, fines = [], current } = dues;
  // The API bundles all earlier unpaid months with the selected month.
  const [monthCount, setMonthCount] = useState(months.length);
  const [selectedFineIds, setSelectedFineIds] = useState(() => fines.map(fine => fine.id));
  const [form, setForm] = useState({
    paymentMethod: 'bkash',
    transactionNumber: '',
    note: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!months.length && !fines.length) {
    return <p className="font-semibold text-brand">এই মুহূর্তে আপনার কোনো বকেয়া নেই।</p>;
  }

  const selectedMonth = months[monthCount - 1];
  const monthlyTotal = months.slice(0, monthCount).reduce((sum, due) => sum + Number(due.amount), 0);
  const fineTotal = fines.reduce((sum, fine) => selectedFineIds.includes(fine.id) ? sum + Number(fine.amount) : sum, 0);
  const total = monthlyTotal + fineTotal;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || total <= 0) return;
    const { month, year } = selectedMonth || current;
    setSubmitting(true);
    setError('');
    try {
      await api.post('/payments', {
        ...form,
        expectedAmount: Number(total.toFixed(2)),
        month,
        year,
        type: selectedMonth ? 'monthly' : 'fine',
        fineIds: selectedFineIds,
      });
      onSuccess('পেমেন্ট জমা হয়েছে। পেমেন্ট ইতিহাসে অনুমোদনের অবস্থা দেখতে পারবেন।');
    } catch (err) {
      setError(err.response?.data?.message || 'পেমেন্ট ব্যর্থ হয়েছে');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {months.length > 0 && (
        <div>
          <label className="block text-sm font-semibold mb-1.5" htmlFor="payment-through">
            যে মাস পর্যন্ত চাঁদা দেবেন
          </label>
          <select id="payment-through" value={monthCount}
            onChange={event => setMonthCount(Number(event.target.value))}
            className="w-full px-3 py-2.5 border border-line rounded-lg text-sm">
            {fines.length > 0 && <option value={0}>শুধু অন্য বিল পরিশোধ করব</option>}
            {months.map((due, index) => (
              <option key={due.year + '-' + due.month} value={index + 1}>
                {MONTH_NAMES[due.month - 1]} {due.year} · {(index + 1).toLocaleString('bn-BD')} মাস
              </option>
            ))}
          </select>
          {monthCount > 1 && (
            <p className="mt-2 text-xs text-muted">
              {months.slice(0, monthCount).map(due => MONTH_NAMES[due.month - 1] + ' ' + due.year).join(', ')}
            </p>
          )}
        </div>
      )}

      {fines.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">অন্যান্য বকেয়া বিল{months.length > 0 && ' (ঐচ্ছিক)'}</legend>
          {fines.map(fine => (
            <label key={fine.id} className="flex items-center gap-3 p-3 bg-mist rounded-lg text-sm cursor-pointer">
              <input type="checkbox" checked={selectedFineIds.includes(fine.id)}
                onChange={event => {
                  const checked = event.target.checked;
                  setSelectedFineIds(ids => checked ? [...ids, fine.id] : ids.filter(id => id !== fine.id));
                }} />
              <span className="flex-1">
                {billLabel(fine)}
                <span className="block text-xs text-muted">{new Date(fine.billDate || fine.createdAt).toLocaleDateString('bn-BD')}</span>
              </span>
              <strong className="text-danger">৳ {Number(fine.amount).toLocaleString('bn-BD')}</strong>
            </label>
          ))}
        </fieldset>
      )}

      {/* Payment Method */}
      <div>
        <label className="block text-xs font-semibold text-muted mb-1.5">পেমেন্ট পদ্ধতি</label>
        <div className="grid grid-cols-2 gap-2">
          {[
            {
              value: 'bkash',
              label: 'বিকাশ',
              icon: <span className="w-4 h-4 rounded bg-[#E2136E] text-white flex items-center justify-center text-xs font-bold shrink-0">b</span>
            },
            {
              value: 'nagad',
              label: 'নগদ',
              icon: <span className="w-4 h-4 rounded bg-[#F04923] text-white flex items-center justify-center text-xs font-bold shrink-0">n</span>
            },
            {
              value: 'cash',
              label: 'নগদ অর্থ',
              icon: (
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              )
            },
            {
              value: 'card',
              label: 'কার্ড',
              icon: (
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
              )
            },
          ].map(method => (
            <button key={method.value} type="button" aria-pressed={form.paymentMethod === method.value}
              onClick={() => setForm(f => ({ ...f, paymentMethod: method.value, transactionNumber: '' }))}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-colors border ${form.paymentMethod === method.value ? 'bg-brand text-white border-brand' : 'bg-mist border-line text-ink hover:bg-mint hover:text-pine'}`}>
              {method.icon}
              <span>{method.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Transaction Number */}
      {form.paymentMethod !== 'cash' && (
        <div>
          <label htmlFor="transaction-number" className="block text-xs font-semibold text-muted mb-1.5">
            {form.paymentMethod === 'bkash' ? 'বিকাশ নম্বর' :
             form.paymentMethod === 'nagad' ? 'নগদ নম্বর' : 'ট্রানজেকশন ID'}
          </label>
          <input id="transaction-number" type="text" value={form.transactionNumber}
            onChange={e => setForm(f => ({ ...f, transactionNumber: e.target.value }))}
            placeholder={form.paymentMethod === 'card' ? 'Transaction ID' : '01XXXXXXXXX'}
            className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors" />
        </div>
      )}

      {/* Note */}
      <div>
        <label htmlFor="payment-note" className="block text-xs font-semibold text-muted mb-1.5">নোট (ঐচ্ছিক)</label>
        <input id="payment-note" type="text" value={form.note}
          onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
          placeholder="কোনো তথ্য থাকলে লিখুন"
          className="w-full px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors" />
      </div>

      <div className="space-y-2 rounded-xl bg-sand p-4 text-sm">
        {monthlyTotal > 0 && (
          <div className="flex justify-between gap-2">
            <span>চাঁদা ({monthCount.toLocaleString('bn-BD')} মাস)</span>
            <span>৳ {monthlyTotal.toLocaleString('bn-BD')}</span>
          </div>
        )}
        {fineTotal > 0 && (
          <div className="flex justify-between gap-2">
            <span>নির্বাচিত বিল</span>
            <span>৳ {fineTotal.toLocaleString('bn-BD')}</span>
          </div>
        )}
        <div className="flex justify-between gap-2 border-t border-amber-500/30 pt-2 font-bold">
          <span>সর্বমোট প্রদেয়</span>
          <span className="text-brand">৳ {total.toLocaleString('bn-BD')}</span>
        </div>
        <p className="text-xs text-muted">টাকা পরিশোধের পর ফর্মটি জমা দিন।</p>
      </div>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button type="submit" disabled={submitting || total <= 0} className="action w-full">
        {submitting && <span className="loading loading-spinner loading-xs" />}
        {submitting ? 'জমা হচ্ছে...' : 'পেমেন্ট জমা দিন'}
      </button>
    </form>
  );
}
