'use client';

import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import UserAvatar from './UserAvatar';
import api from '@/lib/api';
import { useInvalidateMemberLists } from '@/lib/useList';
import { ROLES, ROLE_LABELS } from '@/lib/constants';

export default function MemberManagement({ allUsers, user, showToast, refresh }) {
  const invalidateMemberLists = useInvalidateMemberLists();
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const isSuper = user.role === ROLES.SUPER_ADMIN;
  const groups = [
    ['অনুমোদনের অপেক্ষায়', allUsers.filter(u => !u.isApproved)],
    ['পদস্থ সদস্য', allUsers.filter(u => u.isApproved && u.role !== ROLES.MEMBER)],
    ['সাধারণ সদস্য', allUsers.filter(u => u.isApproved && u.role === ROLES.MEMBER)],
  ];

  async function change(id, data, message) {
    setBusy(true);
    try {
      if (data) await api.patch(`/users/${id}`, data);
      else await api.delete(`/users/${id}`);
      invalidateMemberLists();
      setEditing(null);
      showToast(message);
      await refresh();
    } catch (error) {
      showToast(error.response?.data?.message || 'পরিবর্তন সংরক্ষণ করা যায়নি।', false);
    } finally {
      setBusy(false);
    }
  }

  function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const role = form.get('role');
    change(editing.id, {
      name: form.get('name').trim(),
      phone: form.get('phone').trim(),
      ...(role && role !== editing.role ? { role } : {}),
      monthlyAmount: Number(form.get('monthlyAmount')),
    }, 'সদস্যের তথ্য সংরক্ষিত হয়েছে।');
  }

  return (
    <div className="space-y-4">
      {groups.map(([heading, accounts]) => accounts.length > 0 && (
        <section key={heading} className="panel p-5">
          <h2 className="text-sm font-bold text-brand mb-3">{heading} ({accounts.length})</h2>
          <ul className="divide-y divide-line">
            {accounts.map(u => {
              const protectedAccount = u.role === ROLES.SUPER_ADMIN;
              const self = user.id === u.id;
              return (
                <li key={u.id} className="flex items-center flex-wrap gap-3 py-3">
                  <UserAvatar user={u} className="size-10 rounded-lg shrink-0" />
                  <div className="flex-1 min-w-36 text-xs text-muted">
                    <strong className="text-sm text-ink">{u.name}</strong> · {ROLE_LABELS[u.role]}
                    <p>{u.email} {u.phone && '· ' + u.phone}</p>
                    {u.isSuspended && <strong className="text-danger mr-2">লগইন বন্ধ</strong>}
                    <span>{u.monthlyAmount} ৳/মাস</span>
                    {u.dueAmount > 0 && <span className="text-danger"> · বকেয়া {u.dueAmount} ৳</span>}
                  </div>
                  {!protectedAccount && (
                    <div className="ml-auto flex flex-wrap gap-2 items-center text-xs font-semibold">
                      {!u.isApproved ? (
                        <button disabled={busy} className="action compact"
                          onClick={() => change(u.id, { isApproved: true }, 'সদস্য অনুমোদিত হয়েছেন।')}>
                          অনুমোদন
                        </button>
                      ) : (
                        <button className="text-link py-2" disabled={busy} aria-label={u.name + ' সম্পাদনা'}
                          onClick={() => setEditing(u)}>
                          <Pencil size={15} /> সম্পাদনা
                        </button>
                      )}
                      {isSuper && u.isApproved && !self && (
                        <button className="text-link p-2" disabled={busy} onClick={() => {
                          const action = u.isSuspended ? 'চালু' : 'বন্ধ';
                          if (confirm(`${u.name}-এর লগইন ${action} করবেন? চাঁদা ও হিসাব অপরিবর্তিত থাকবে।`)) {
                            change(u.id, { isSuspended: !u.isSuspended }, `লগইন ${action} করা হয়েছে।`);
                          }
                        }}>{u.isSuspended ? 'লগইন চালু করুন' : 'লগইন বন্ধ করুন'}</button>
                      )}
                      {!self && (!u.isApproved || u.role === ROLES.MEMBER || isSuper) && (
                        <button className="text-danger p-2 flex items-center gap-2" disabled={busy}
                          aria-label={u.name + ' মুছুন'} onClick={() => {
                            if (confirm(`${u.name}-এর অ্যাকাউন্ট স্থায়ীভাবে মুছবেন? সংশ্লিষ্ট লেনদেনও মুছে যেতে পারে।`)) {
                              change(u.id, null, 'অ্যাকাউন্ট মুছে ফেলা হয়েছে।');
                            }
                          }}>
                          <Trash2 size={16} />{!u.isApproved && 'প্রত্যাখ্যান'}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <form onSubmit={save} className="panel p-6 w-full max-w-md space-y-4 text-sm" role="dialog" aria-modal="true" aria-label="সদস্য সম্পাদনা">
            <h2 className="font-bold text-base">সদস্য সম্পাদনা</h2>
            <label className="block">নাম<input className="auth-input mt-1" name="name" defaultValue={editing.name} required /></label>
            <label className="block">ফোন<input className="auth-input mt-1" name="phone" type="tel" defaultValue={editing.phone || ''} /></label>
            <label className="block">ভূমিকা
              <select name="role" defaultValue={editing.role} disabled={editing.id === user.id} className="auth-input mt-1">
                {[ROLES.MEMBER, ROLES.ACCOUNTANT, ROLES.GENERAL_SECRETARY, ROLES.ADMIN].map(role => (
                  <option key={role} value={role}>{ROLE_LABELS[role]}</option>
                ))}
              </select>
            </label>
            <label className="block">মাসিক চাঁদা
              <select name="monthlyAmount" defaultValue={editing.monthlyAmount} className="auth-input mt-1">
                <option value="200">২০০ ৳</option>
                <option value="400">৪০০ ৳</option>
              </select>
            </label>
            <div className="flex gap-4 justify-end">
              <button type="button" disabled={busy} onClick={() => setEditing(null)}>বাতিল</button>
              <button className="action compact" disabled={busy}>সংরক্ষণ</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
