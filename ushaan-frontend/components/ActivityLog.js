'use client';

import { RefreshCw } from 'lucide-react';
import { ROLE_LABELS } from '@/lib/constants';
import { useList } from '@/lib/useList';
import PageLoading, { LoadError } from './PageLoading';

const actions = {
  approve: 'সদস্য অনুমোদন',
  suspend: 'লগইন বন্ধ',
  restore: 'লগইন চালু',
  'change-role': 'ভূমিকা পরিবর্তন',
  'PATCH /users/:id': 'সদস্যের তথ্য পরিবর্তন',
  'DELETE /users/:id': 'সদস্য মুছে ফেলা',
  'POST /payments/manual': 'পেমেন্ট গ্রহণ',
  'POST /settings/shares': 'শেয়ারপ্রতি মাসিক চাঁদা পরিবর্তন',
  'DELETE /account-heads/:id': 'হিসাবের খাত মুছে ফেলা',
  'POST /income-bills': 'আয়ের বিল তৈরি',
  'DELETE /income-bills/:id': 'আয়ের বিল বাতিল',
  'POST /account-heads': 'হিসাবের খাত তৈরি',
  'PATCH /payments/:id/status': 'পেমেন্টের অবস্থা পরিবর্তন',
  'POST /payments/opening-balance': 'সদস্যের প্রারম্ভিক ব্যালেন্স পরিবর্তন',
  'POST /settings/opening-balance': 'তহবিলের প্রারম্ভিক ব্যালেন্স পরিবর্তন',
  'POST /projects': 'প্রজেক্ট তৈরি',
  'PATCH /projects/:id': 'প্রজেক্ট পরিবর্তন',
  'DELETE /projects/:id': 'প্রজেক্ট মুছে ফেলা',
  'POST /projects/:id/transactions': 'প্রজেক্টে লেনদেন যোগ',
  'POST /notices': 'নোটিশ প্রকাশ',
  'PATCH /notices/:id': 'নোটিশ পরিবর্তন',
  'DELETE /notices/:id': 'নোটিশ মুছে ফেলা',
  'POST /elections': 'নির্বাচনের খসড়া তৈরি',
  'POST /elections/positions': 'নির্বাচনের পদবি তৈরি',
  'PATCH /elections/:id': 'নির্বাচনের খসড়া সম্পাদনা',
  'DELETE /elections/:id': 'নির্বাচন মুছে ফেলা',
  'DELETE /elections/:id/notifications': 'নির্বাচনের নোটিফিকেশন মুছে ফেলা',
  'DELETE /notifications/all/:id': 'একটি নোটিফিকেশন মুছে ফেলা',
  'DELETE /notifications/all': 'সবার নোটিফিকেশন মুছে ফেলা',
  'POST /elections/:id/open': 'ভোট গ্রহণ শুরু',
  'POST /elections/:id/close': 'ভোট গ্রহণ শেষ',
  'POST /fines': 'জরিমানা ধার্য',
  'DELETE /fines/:id': 'জরিমানা বাতিল',
  'POST /salaries': 'বেতন যোগ',
  'DELETE /salaries/:id': 'বেতন মুছে ফেলা',
  'POST /expenses': 'খরচ যোগ',
  'DELETE /expenses/:id': 'খরচ মুছে ফেলা',
  'POST /sheets/generate': 'মাসিক শিট তৈরি বা আপডেট',
  'PATCH /sheets/:id/publish': 'শিট প্রকাশ',
  'DELETE /sheets/:id': 'শিট মুছে ফেলা',
  'DELETE /sheets/reset': 'সব শিট রিসেট',
  'DELETE /salaries/reset': 'সব বেতন রিসেট',
  'DELETE /payments/reset': 'সব পেমেন্ট রিসেট',
  'DELETE /payments/opening-balances/reset': 'সদস্যদের সব প্রারম্ভিক ব্যালেন্স রিসেট',
  'DELETE /settings/reset': 'প্রারম্ভিক ব্যালেন্স রিসেট',
  'DELETE /expenses/reset/all': 'সব সাধারণ খরচ রিসেট',
};

export default function ActivityLog({ users }) {
  const { rows, loading, error, retry } = useList('/audit');
  if (loading) return <PageLoading />;
  if (error) return <LoadError retry={retry} />;
  const names = new Map(users.map(user => [user.id, user.name]));
  return (
    <section className="panel p-5">
      <div className="flex flex-wrap gap-2 justify-between items-center mb-4">
        <h2 className="font-bold">সাম্প্রতিক পরিবর্তন</h2>
        <button className="text-link text-xs" onClick={retry}><RefreshCw size={14} /> হালনাগাদ করুন</button>
      </div>
      {rows.length === 0 && <p className="text-sm text-muted">এখনও কোনো পরিবর্তন রেকর্ড হয়নি।</p>}
      <ol className="divide-y divide-line">
        {rows.map(entry => (
          <li key={entry.id} className="flex items-start flex-wrap justify-between gap-2 py-3 text-xs text-muted">
            <div>
              <strong className={entry.action.includes('/reset') ? 'text-danger' : 'text-ink'}>
                {actions[entry.action] || entry.action}{entry.targetId && ' · #' + entry.targetId}
              </strong>
              <p className="mt-1">{names.get(entry.actorId) || 'সাবেক ব্যবহারকারী'} (#{entry.actorId}) · {ROLE_LABELS[entry.role]}</p>
            </div>
            <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString('bn-BD')}</time>
          </li>
        ))}
      </ol>
    </section>
  );
}
