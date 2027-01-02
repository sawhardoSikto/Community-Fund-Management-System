'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FilePlus2, FolderTree, HandCoins, ReceiptText, X } from 'lucide-react';
import { useSession } from '@/lib/session';
import { useList } from '@/lib/useList';
import { MONTH_NAMES } from '@/lib/constants';
import api from '@/lib/api';
import { accountingRoles, money } from '@/lib/accounting';

const dialogs = {
  chart: ['Create Account Head', FolderTree, 'খাত তৈরি করুন', '/account-heads'],
  income: ['Create Income Bill', FilePlus2, 'বিল তৈরি করুন', '/income-bills'],
  receive: ['Payment Receive', HandCoins, 'পেমেন্ট গ্রহণ করুন', '/payments/manual'],
  expense: ['Create Expense Bill', ReceiptText, 'বিল সংরক্ষণ', '/expenses'],
};

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());

function Field({ label, children }) {
  return <label className="block min-w-0"><span className="block text-sm font-semibold mb-1.5">{label}</span>{children}</label>;
}

function Amount() {
  return (
    <Field label="পরিমাণ (৳)">
      <input name="amount" type="number" inputMode="decimal" required min="0.01" max="99999999.99" step="0.01" className="auth-input" placeholder="0.00" />
    </Field>
  );
}

function HeadFields({ initialType }) {
  const [type, setType] = useState(initialType || 'expense');
  return (
    <>
      <Field label="খাতের ধরন">
        <select className="auth-input" name="type" required value={type} onChange={e => setType(e.target.value)}>
          {initialType !== 'income' && <option value="expense">খরচ · Expense</option>}
          {initialType !== 'expense' && <option value="income">আয় · Income</option>}
        </select>
      </Field>
      <Field label="খাতের নাম">
        <input name="name" className="auth-input" required maxLength="100" pattern=".*\S.*" placeholder={type === 'income' ? 'যেমন, জরিমানা' : 'যেমন, Salary বা বেতন'} />
      </Field>
    </>
  );
}

function HeadSelect({ heads, income = false }) {
  return (
    <Field label={income ? 'আয়ের খাত' : 'খরচের খাত'}>
      <select className="auth-input" name="headId" required defaultValue="">
        <option value="" disabled>খাত নির্বাচন করুন</option>
        {heads.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
      </select>
    </Field>
  );
}

function MemberSelect({ members, userId, ...props }) {
  return (
    <Field label="সদস্য">
      <select name="userId" className="auth-input" required {...props}>
        <option value="">সদস্য নির্বাচন করুন</option>
        {members.filter(u => u.isApproved).map(u => (
          <option key={u.id} value={u.id}>{u.name}{userId === u.id && ' (আমি)'} · #{u.id}</option>
        ))}
      </select>
    </Field>
  );
}

function IncomeFields({ heads, members, userId }) {
  const date = today();
  const [year, month] = date.split('-').map(Number);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="max-sm:col-span-2">
          <Field label="বিলের তারিখ">
            <input type="date" name="billDate" className="auth-input" required defaultValue={date} />
          </Field>
        </div>
        <Field label="বিলের মাস">
          <select name="month" className="auth-input" required defaultValue={month}>
            {MONTH_NAMES.map((m, index) => <option key={m} value={index + 1}>{m}</option>)}
          </select>
        </Field>
        <Field label="বিলের বছর">
          <input type="number" name="year" required min="1" max="9999" className="auth-input" defaultValue={year} />
        </Field>
      </div>
      <MemberSelect members={members} userId={userId} defaultValue="" />
      <div className="grid sm:grid-cols-2 gap-4">
        <HeadSelect heads={heads} income />
        <Amount />
      </div>
      <Field label="নোট (ঐচ্ছিক)">
        <textarea name="note" rows={2} maxLength={500} className="auth-input" placeholder="বিলের কারণ বা বিবরণ" />
      </Field>
    </>
  );
}

function ExpenseFields({ heads }) {
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="বিলের তারিখ">
          <input type="date" name="date" className="auth-input" required defaultValue={today()} />
        </Field>
        <HeadSelect heads={heads} />
      </div>
      <div className="grid sm:grid-cols-[3fr_2fr] gap-4">
        <Field label="খরচের নাম">
          <input name="title" className="auth-input" required pattern=".*\S.*" placeholder="বিলের নাম লিখুন" />
        </Field>
        <Amount />
      </div>
      <Field label="বিবরণ (ঐচ্ছিক)">
        <textarea name="description" rows={2} className="auth-input" />
      </Field>
    </>
  );
}

function BillList({ memberId }) {
  const [selected, setSelected] = useState([]);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['bills', memberId],
    queryFn: async ({ signal }) => (await api.get('/payments/bills/' + memberId, { signal })).data,
    retry: false, gcTime: 0, refetchOnWindowFocus: false,
  });
  if (isPending) return <p role="status">বিল লোড হচ্ছে…</p>;
  if (isError) return <button type="button" className="text-link" onClick={() => refetch()}>বিল লোড হয়নি। আবার চেষ্টা করুন</button>;
  const outstanding = [...data.dues, ...data.fines];
  const bills = [...outstanding, ...data.advances];
  const chosen = bills.filter(b => selected.includes(b.id));
  const sum = items => items.reduce((total, b) => total + Number(b.amount), 0);
  return (
    <div>
      <div className="flex gap-2 justify-between flex-wrap mb-2 font-semibold">
        <span>রেফারেন্স বিল</span>
        <span className="text-danger">বকেয়া {money(sum(outstanding))}</span>
      </div>
      <div className="border border-line rounded-xl overflow-y-auto max-h-40 divide-y divide-line">
        {bills.map(b => (
          <label key={b.id} className="flex gap-2.5 items-center p-3 cursor-pointer hover:bg-mist has-checked:bg-mint">
            <input type="checkbox" name="bills" className="size-4 shrink-0" value={b.type === 'fine' ? 'fine-' + b.fineId : b.month + '-' + b.year}
              checked={selected.includes(b.id)} onChange={e => setSelected(e.target.checked ? [...selected, b.id] : selected.filter(id => id !== b.id))} />
            <span className="flex-1 break-words min-w-0">{b.type === 'fine'
              ? b.label + (b.month ? ' · ' + MONTH_NAMES[b.month - 1] + ' ' + b.year : '')
              : (b.type === 'advance' ? 'অগ্রিম' : 'চাঁদা') + ' · ' + MONTH_NAMES[b.month - 1] + ' ' + b.year}</span>
            <strong>{money(b.amount)}</strong>
          </label>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 p-3 mt-2 rounded-lg bg-mint text-pine" aria-live="polite">
        <span>{chosen.length.toLocaleString('bn-BD')}টি বিল নির্বাচিত</span>
        <strong className="text-lg">{money(sum(chosen))}</strong>
        <input type="hidden" name="amount" value={sum(chosen).toFixed(2)} />
      </div>
    </div>
  );
}

function ReceiptFields({ members, userId, self }) {
  const [memberId, setMemberId] = useState(self ? String(userId) : '');
  const member = members.find(u => u.id === Number(memberId));
  return (
    <>
      <div className="grid min-[370px]:grid-cols-2 gap-3">
        <Field label="প্রাপ্তির তারিখ">
          <input type="date" name="paymentDate" className="auth-input px-2" required defaultValue={today()} />
        </Field>
        <Field label="ভাউচার (ঐচ্ছিক)">
          <input name="transactionNumber" className="auth-input" />
        </Field>
      </div>
      <MemberSelect members={members} userId={userId} value={memberId} onChange={e => setMemberId(e.target.value)} />
      {member && <p className="text-sm text-muted -mt-2">{member.shareCount}x শেয়ার · {money(member.monthlyAmount)} / মাস</p>}
      {member && <BillList key={memberId} memberId={memberId} />}
      <Field label="নোট (ঐচ্ছিক)">
        <input name="note" className="auth-input" />
      </Field>
    </>
  );
}

function payload(kind, form) {
  const fields = Object.fromEntries(form);
  if (kind === 'chart') return { type: fields.type, name: fields.name.trim() };
  const amount = Number(fields.amount);
  if (kind === 'expense') return { ...fields, amount, headId: Number(fields.headId) };
  if (kind === 'income') return {
    ...fields, amount, headId: Number(fields.headId), userId: Number(fields.userId),
    month: Number(fields.month), year: Number(fields.year), note: fields.note.trim(),
  };
  const receipt = {
    userId: Number(fields.userId), amount, paymentDate: fields.paymentDate,
    transactionNumber: fields.transactionNumber.trim(), note: fields.note.trim(),
  };
  const bills = form.getAll('bills').map(value => value.split('-'));
  if (!bills.length) return null;
  return {
    ...receipt,
    months: bills.filter(([m]) => m !== 'fine').map(([m, y]) => ({ month: Number(m), year: Number(y) })),
    fineIds: bills.filter(([m]) => m === 'fine').map(([, id]) => Number(id)),
  };
}

export default function EntryDialog({ kind, userId, self, close, saved }) {
  const ref = useRef(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const user = useSession();
  const needsHead = kind === 'expense' || kind === 'income';
  const accounts = useList('/account-heads', needsHead);
  const members = useList('/users?view=directory', kind === 'receive' || kind === 'income');
  const loading = accounts.initialLoading || members.initialLoading;
  const failed = accounts.error || members.error;
  const heads = accounts.rows.filter(h => h.type === kind);
  const firstHead = needsHead && !loading && !failed && !heads.length;
  const mode = firstHead ? 'chart' : kind;
  const [title, Icon, submit, url] = dialogs[mode];

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function save(event) {
    event.preventDefault();
    const data = payload(mode, new FormData(event.currentTarget));
    if (!data) return setError('অন্তত একটি বিল নির্বাচন করুন।');
    setBusy(true);
    setError('');
    try {
      await api.post(url, data);
      if (firstHead) {
        await accounts.retry();
        setBusy(false);
      } else {
        saved(mode);
      }
    } catch (err) {
      const message = err.response?.data?.message;
      setError(Array.isArray(message) ? message.join(' ') : message || 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} aria-labelledby="entry-title" onCancel={e => busy ? e.preventDefault() : close()}
      className="m-auto open:flex flex-col overflow-hidden max-h-[92dvh] w-[92%] max-w-xl rounded-2xl bg-white text-ink backdrop:bg-black/50">
      <div className="shrink-0 bg-pine text-white flex items-center gap-3 px-5 py-4">
        <Icon size={22} className="text-mint" />
        <h2 id="entry-title" className="text-lg font-bold" lang="en">{title}</h2>
        <button aria-label="বন্ধ করুন" className="ml-auto p-1.5 rounded-lg hover:bg-white/10" onClick={close} disabled={busy}><X size={20} /></button>
      </div>
      {failed ? <button className="text-link p-6" onClick={accounts.error ? accounts.retry : members.retry}>তথ্য লোড হয়নি। আবার চেষ্টা করুন</button>
        : loading ? <p role="status" className="p-6">লোড হচ্ছে…</p>
        : firstHead && !accountingRoles.includes(user?.role)
        ? <p className="p-6">আয়ের খাত নেই। হিসাবরক্ষককে Chart of Accounts থেকে একটি খাত যোগ করতে বলুন।</p>
        : <form onSubmit={save} className="text-sm min-h-0 flex flex-col">
          <div className="overflow-y-auto overscroll-contain">
            <fieldset className="p-5 sm:p-6 min-w-0 space-y-4" disabled={busy}>
              {firstHead && <p className="bg-sand rounded-lg p-3">প্রথম বিলের জন্য Chart of Accounts-এ একটি {kind === 'income' ? 'আয়ের' : 'খরচের'} খাত তৈরি করুন। এরপর বিলের তথ্য দিতে পারবেন।</p>}
              {mode === 'chart' && <HeadFields initialType={firstHead ? kind : null} />}
              {mode === 'income' && <IncomeFields heads={heads} members={members.rows} userId={userId} />}
              {mode === 'expense' && <ExpenseFields heads={heads} />}
              {mode === 'receive' && <ReceiptFields members={members.rows} userId={userId} self={self} />}
            </fieldset>
          </div>
          {error && <p role="alert" className="text-danger px-5 py-2">{error}</p>}
          <div className="shrink-0 flex gap-5 justify-end items-center bg-mist border-t border-line px-5 py-4">
            <button type="button" onClick={close} disabled={busy}>বাতিল</button>
            <button type="submit" className="action compact" disabled={busy}>{busy ? 'অপেক্ষা করুন…' : submit}</button>
          </div>
        </form>}
    </dialog>
  );
}
