'use client';

import { useState } from 'react';
import PageLoading, { LoadError } from '@/components/PageLoading';
import { useList } from '@/lib/useList';
import { ROLES, ROLE_LABELS } from '@/lib/constants';
import UserAvatar from '@/components/UserAvatar';

export default function MembersPage() {
  const { rows, loading, error, retry } = useList('/users?view=directory');
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('all');
  const [filterShares, setFilterShares] = useState('all');

  if (loading) return <PageLoading />;
  if (error) return <LoadError retry={retry} />;

  const users = rows.filter(u => u.isApproved && u.role !== ROLES.SUPER_ADMIN);
  const amounts = new Map(users.map(u => [u.shareCount, u.monthlyAmount]));
  const query = search.toLowerCase();
  const filtered = users.filter(u => {
    const matchSearch = u.name?.toLowerCase().includes(query) ||
      u.email?.toLowerCase().includes(query) ||
      u.phone?.includes(search);
    const matchRole = filterRole === 'all' || u.role === filterRole;
    const matchAmount = filterShares === 'all' || String(u.shareCount) === filterShares;
    return matchSearch && matchRole && matchAmount;
  });


  return (
    <div className="portal">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">

        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-ink">সদস্য তালিকা</h1>
          <p className="text-muted text-sm mt-1">ঊষাণের সকল সদস্য</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {[
            { label: 'মোট', value: users.length, color: 'text-ink' },
            { label: 'সদস্য', value: users.filter(u => u.role === 'member').length, color: 'text-brand' },
            { label: 'পদস্থ', value: users.filter(u => u.role !== 'member').length, color: 'text-brand' },
            { label: 'যাচাইকৃত', value: users.filter(u => u.isVerified).length, color: 'text-brand' },
          ].map((s, i) => (
            <div key={i} className="panel p-4 text-center">
              <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
              <p className="text-xs text-muted mt-1">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Search + Filter */}
        <div className="flex flex-col sm:flex-row gap-3 mb-5">
          <div className="flex-1 relative">
            <svg className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <input
              type="text" aria-label="সদস্য খুঁজুন"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="নাম, ইমেইল বা ফোন দিয়ে খুঁজুন..."
              className="w-full pl-9 pr-4 py-2.5 bg-white border border-line rounded-lg text-ink text-sm placeholder:text-muted focus:outline-none focus:border-brand transition-colors"
            />
          </div>
          <select aria-label="ভূমিকা" value={filterRole} onChange={e => setFilterRole(e.target.value)}
            className="px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors w-full sm:w-auto">
            <option value="all">সব ভূমিকা</option>
            <option value="member">সদস্য</option>
            <option value="admin">সভাপতি</option>
            <option value="general_secretary">সাধারণ সম্পাদক</option>
            <option value="accountant">হিসাবরক্ষক</option>
          </select>
          <select aria-label="মাসিক চাঁদা" value={filterShares} onChange={e => setFilterShares(e.target.value)}
            className="px-3 py-2.5 bg-white border border-line rounded-lg text-ink text-sm focus:outline-none focus:border-brand transition-colors w-full sm:w-auto">
            <option value="all">সব শেয়ার</option>
            {[...amounts.keys()].sort((a, b) => a - b).map(n => (
              <option key={n} value={n}>{n}x ({amounts.get(n)} ৳)</option>
            ))}
          </select>
        </div>

        {/* List */}
        {filtered.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-4xl mb-3">—</p>
            <p className="text-muted text-sm">কোনো সদস্য পাওয়া যায়নি</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map(u => (
              <div key={u.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 panel directory-row p-4 sm:p-5 hover:border-line transition-colors">
                <div className="flex items-start sm:items-center gap-3 w-full sm:w-auto">
                  <UserAvatar user={u} className="w-12 h-12 rounded-lg overflow-hidden shrink-0 text-lg font-bold" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <p className="text-sm sm:text-base font-bold text-ink break-words">{u.name}</p>
                      {!u.isVerified && (
                        <span className="text-xs px-1.5 py-0.5 bg-red-500/10 text-danger rounded border border-red-500/20 shrink-0">অযাচাইকৃত</span>
                      )}
                    </div>

                    <p className="text-xs text-muted break-all mb-1.5 leading-relaxed">{u.email}</p>

                    {u.phone && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-ink font-mono">{u.phone}</span>
                        <a aria-label={`${u.name} কে কল করুন`} href={`tel:${u.phone}`} className="inline-flex items-center justify-center p-1.5 bg-emerald-500/10 text-brand hover:bg-emerald-500/20 rounded-lg transition-colors">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                          </svg>
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end sm:flex-col sm:items-end gap-2 w-full sm:w-auto shrink-0 border-t border-line sm:border-0 pt-3 sm:pt-0 mt-1 sm:mt-0">
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                    u.role === 'admin' ? 'bg-sand text-brand border border-amber-500/20' :
                    u.role === 'accountant' ? 'bg-blue-500/10 text-brand border border-blue-500/20' :
                    u.role === 'general_secretary' ? 'bg-purple-500/10 text-brand border border-purple-500/20' :
                    'bg-mint text-ink border border-slate-600/50'
                  }`}>
                    {ROLE_LABELS[u.role]}
                  </span>
                  <p className="text-xs text-muted font-mono">{u.shareCount}x · {u.monthlyAmount} ৳/মাস</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
