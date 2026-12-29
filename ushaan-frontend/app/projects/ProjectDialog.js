'use client';

import { useEffect, useRef, useState } from 'react';
import api from '@/lib/api';

const titles = {
  create: 'নতুন প্রজেক্ট তৈরি করুন',
  edit: 'প্রজেক্ট সম্পাদনা',
  transaction: 'লেনদেন যোগ করুন',
  complete: 'প্রজেক্ট সম্পন্ন করুন',
  reopen: 'প্রজেক্ট সক্রিয় করুন',
  delete: 'প্রজেক্ট মুছুন',
};

export default function ProjectDialog({ action, project, onClose, onSaved }) {
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const title = titles[action];
  const editing = action === 'edit';
  const deleting = action === 'delete';

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const url = project && `/projects/${project.id}`;
    setBusy(true);
    setError('');
    try {
      if (editing || action === 'create') {
        const data = {
          name: form.name.trim(), description: form.description.trim(),
          startDate: form.startDate || null, endDate: form.endDate || null,
        };
        if (!data.name) return setError('প্রজেক্টের নাম লিখুন।');
        if (data.startDate && data.endDate && data.startDate > data.endDate) {
          return setError('শেষের তারিখ শুরুর তারিখের আগে হতে পারে না।');
        }
        if (editing) await api.patch(url, data);
        else await api.post('/projects', { ...data, openingInvested: Number(form.openingInvested) });
      } else if (action === 'transaction') {
        await api.post(`${url}/transactions`, { ...form, amount: Number(form.amount) });
      } else if (deleting) {
        await api.delete(url);
      } else {
        await api.patch(url, { status: action === 'complete' ? 'completed' : 'active' });
      }
      onSaved();
    } catch (err) {
      const message = err.response?.data?.message;
      setError(Array.isArray(message) ? message.join(' · ') : message || 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="project-dialog-title"
      onCancel={event => busy ? event.preventDefault() : onClose()}
      className="m-auto w-[92%] max-w-md max-h-[90dvh] rounded-2xl bg-white text-ink p-5 sm:p-6 backdrop:bg-black/50">
      <h2 id="project-dialog-title" className="font-bold text-lg">{title}</h2>
      {project && <p className="text-muted text-sm mt-1">{project.name}</p>}
      <form onSubmit={submit} className="text-sm mt-5">
        <fieldset disabled={busy} className="space-y-4 min-w-0">
          {(action === 'create' || editing) && (
            <>
              <label className="block">প্রজেক্টের নাম
                <input name="name" className="auth-input mt-1" required defaultValue={project?.name} />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label>শুরুর তারিখ
                  <input name="startDate" type="date" className="auth-input mt-1" defaultValue={project?.startDate || ''} />
                </label>
                <label>শেষের তারিখ
                  <input name="endDate" type="date" className="auth-input mt-1" defaultValue={project?.endDate || ''} />
                </label>
              </div>
              {!editing && (
                <label className="block">পুরনো বিনিয়োগ (৳)
                  <input name="openingInvested" type="number" min="0" step="0.01" placeholder="0" className="auth-input mt-1" />
                </label>
              )}
            </>
          )}
          {action === 'transaction' && (
            <>
              <label className="block">লেনদেনের ধরন
                <select name="type" className="auth-input mt-1">
                  <option value="profit">মুনাফা</option>
                  <option value="expense">বিনিয়োগ</option>
                  <option value="capital_return">মূলধন ফেরত</option>
                </select>
              </label>
              <label className="block">পরিমাণ (৳)
                <input name="amount" type="number" required min="0.01" step="0.01" className="auth-input mt-1" />
              </label>
              <label className="block">তারিখ
                <input name="date" type="date" required className="auth-input mt-1"
                  defaultValue={new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Dhaka' })} />
              </label>
            </>
          )}
          {['transaction', 'edit', 'create'].includes(action) && (
            <label className="block">বিবরণ
              <textarea name="description" className="auth-input mt-1" rows={3}
                defaultValue={editing ? project.description : ''} />
            </label>
          )}
          {deleting && <p className="text-danger">প্রজেক্ট ও সব সংশ্লিষ্ট লেনদেন স্থায়ীভাবে মুছে যাবে।</p>}
          {error && <p role="alert" className="text-danger">{error}</p>}
          <div className="flex flex-wrap justify-end items-center gap-4">
            <button type="button" onClick={onClose}>বাতিল</button>
            <button type="submit" className={deleting ? 'bg-danger text-white rounded-lg px-4 py-2' : 'action compact'}>
              {busy ? 'অপেক্ষা করুন…' : editing ? 'সংরক্ষণ' : title}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
