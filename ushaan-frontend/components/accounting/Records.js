'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, CircleCheck, RotateCcw, Search, Trash2 } from 'lucide-react';
import { money, receiptLabel } from '@/lib/accounting';

const pageSize = 10;
const idOrder = new Intl.Collator('en', { numeric: true });
const number = n => n.toLocaleString('bn-BD');
const monthLabel = new Intl.DateTimeFormat('bn-BD', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateLabel = new Intl.DateTimeFormat('bn-BD', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

const statuses = {
  unpaid: ['বকেয়া', 'bg-blush text-danger'],
  pending: ['অনুমোদনের অপেক্ষায়', 'bg-sand text-amber-900'],
  paid: ['পরিশোধিত', 'bg-mint text-brand'],
};

function record(row, view) {
  const date = (row.date || row.paymentDate || row.approvedAt || row.createdAt).slice(0, 10);
  const income = view === 'income';
  const name = view === 'expense' ? row.title : row.user?.name;
  const label = income ? row.name : view === 'expense' ? row.head?.name || row.category : receiptLabel(row);
  const detail = view === 'expense' ? row.description : row.note;
  const period = income ? String(row.year).padStart(4, '0') + '-' + String(row.month).padStart(2, '0') : date.slice(0, 7);
  return { row, date, name, label, detail, period };
}

export default function Records({ rows, view, processing, undo }) {
  const income = view === 'income';
  const expenses = view === 'expense';
  const receipts = view === 'receive';
  const [head, setHead] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState('');
  const [page, setPage] = useState(0);
  const query = search.trim().normalize().toLowerCase();
  const records = rows
    .filter(row => !receipts || row.status === 'approved')
    .map(row => record(row, view))
    .sort((a, b) => b.date.localeCompare(a.date) || Number(!!a.row.automatic) - Number(!!b.row.automatic)
      || idOrder.compare(b.row.id, a.row.id));
  const months = [...new Set(records.map(r => r.period))].sort().reverse();
  const heads = receipts ? [] : [...new Set(records.map(r => r.label))].sort((a, b) => a.localeCompare(b, 'bn'));
  const entries = records.filter(({ row, period, name, label, detail }) =>
    (!month || period === month) && (!head || head === label) && (!status || status === row.status) &&
    [name, label, detail, row.transactionNumber, '#' + row.id, row.user?.id && '#' + row.user.id].join(' ').normalize().toLowerCase().includes(query));
  const total = entries.reduce((sum, { row }) => sum + Math.round(Number(row.amount) * 100), 0) / 100;
  const start = page * pageSize;
  const visible = entries.slice(start, start + pageSize);
  const action = receipts ? 'অনুমোদন বাতিল করুন' : 'বিল মুছুন';
  const item = receipts ? 'রসিদ' : 'বিল';

  return (
    <section className="panel overflow-hidden max-md:!p-0">
      <div className="flex flex-wrap items-center gap-3 p-4 border-b border-line">
        <label className="relative flex-1 min-w-48 sm:max-w-sm">
          <Search className="absolute top-1/2 -translate-y-1/2 left-3 text-muted" size={18} />
          <input type="search" aria-label="লেনদেন খুঁজুন" className="auth-input pl-10" value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
            placeholder={expenses ? 'বিল নম্বর, খরচ বা খাত খুঁজুন' : income ? 'সদস্য, বিল বা খাত খুঁজুন' : 'সদস্য, বিল বা ভাউচার খুঁজুন'} />
        </label>
        {!receipts && (
          <select aria-label={income ? 'আয়ের খাত' : 'খরচের খাত'} value={head} className="auth-input sm:!w-48"
            onChange={e => { setHead(e.target.value); setPage(0); }}>
            <option value="">{income ? 'সব আয়ের খাত' : 'সব খরচের খাত'}</option>
            {heads.map(label => <option key={label} value={label}>{label}</option>)}
          </select>
        )}
        {income && (
          <select aria-label="বিলের অবস্থা" value={status} className="auth-input sm:!w-44"
            onChange={e => { setStatus(e.target.value); setPage(0); }}>
            <option value="">সব অবস্থা</option>
            {Object.entries(statuses).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
          </select>
        )}
        <select aria-label="মাস অনুযায়ী দেখুন" value={month} className="auth-input sm:!w-48"
          onChange={e => { setMonth(e.target.value); setPage(0); }}>
          <option value="">সব মাস</option>
          {months.map(key => <option key={key} value={key}>{monthLabel.format(new Date(key + '-01'))}</option>)}
        </select>
      </div>
      <div className="bg-mint text-pine flex items-center justify-between gap-2 text-sm px-4 py-3" aria-live="polite">
        <span className="break-all">{head && head + ' · '}মোট {number(entries.length)}টি {item}</span>
        <strong className="text-base whitespace-nowrap">{money(total)}</strong>
      </div>
      <table aria-label={expenses ? 'খরচের বিল' : income ? 'আয়ের বিল' : 'পেমেন্টের রসিদ'} className="w-full text-left text-sm max-md:block [overflow-wrap:anywhere]">
        <thead className="bg-mist text-muted max-md:sr-only">
          <tr className="*:font-semibold *:px-2 lg:*:px-4 *:py-3 whitespace-nowrap">
            <th scope="col">{income ? 'উৎস' : item + ' নং'}</th>
            <th scope="col">{receipts ? 'প্রাপ্তির তারিখ' : 'বিলের তারিখ'}</th>
            <th scope="col">{expenses ? 'বিবরণ' : 'সদস্য'}</th>
            {!expenses && <th scope="col">{income ? 'বিলের মাস' : 'ভাউচার'}</th>}
            <th scope="col">{expenses ? 'খরচের খাত' : income ? 'আয়ের খাত' : 'বিলের বিবরণ'}</th>
            {!expenses && <th scope="col">স্ট্যাটাস</th>}
            <th scope="col" className="text-right">পরিমাণ</th>
            <th scope="col" className="w-14"><span className="sr-only">পদক্ষেপ</span></th>
          </tr>
        </thead>
        <tbody className="max-md:block">
          {!visible.length && <tr className="max-md:block">
            <td colSpan={expenses ? 6 : 8} className="py-12 text-center text-muted max-md:block">
              {search || month || head || status ? 'কোনো লেনদেন পাওয়া যায়নি।' : !receipts ? 'এখনও কোনো বিল তৈরি হয়নি।' : 'এখনও কোনো পেমেন্ট গ্রহণ করা হয়নি।'}
            </td>
          </tr>}
          {visible.map(({ row, name, date, label, detail, period }) => (
            <tr key={row.id} className="border-t border-line hover:bg-mist/60 md:*:px-2 lg:*:px-4 md:*:py-3 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:p-4">
              <td className="text-muted whitespace-nowrap max-md:text-xs">
                {row.automatic ? 'স্বয়ংক্রিয়' : <><span className="md:hidden">{item} </span>#{row.id}</>}
              </td>
              <td className="text-muted whitespace-nowrap max-md:text-right max-md:text-xs">
                <time dateTime={date}>{dateLabel.format(new Date(date))}</time>
              </td>
              <td className="font-semibold md:max-w-60">
                {expenses && name === label ? detail || '—' : <>
                  {name || '—'}
                  {detail && <p className="text-xs text-muted font-normal mt-1">{detail}</p>}
                </>}
              </td>
              {!expenses && <td className="text-muted max-md:col-start-1 max-md:text-xs md:max-w-36">
                {income ? monthLabel.format(new Date(period + '-01')) : row.transactionNumber || '—'}
              </td>}
              <td className="md:max-w-64 max-md:col-start-1 max-md:text-muted">{label}</td>
              {!expenses && <td className="max-md:col-start-1">
                {income ? <span className={'inline-block rounded-full px-2 py-1 text-xs font-semibold ' + statuses[row.status][1]}>
                  {statuses[row.status][0]}
                </span> : <span className="inline-flex items-center gap-1 text-xs text-brand whitespace-nowrap">
                  <CircleCheck size={14} />অনুমোদিত
                </span>}
              </td>}
              <td className={'font-bold text-right whitespace-nowrap max-md:row-start-2 max-md:col-start-2 ' +
                (expenses ? 'text-danger' : 'text-brand')}>{money(row.amount)}</td>
              <td className="text-right md:!py-1 max-md:col-start-2 max-md:row-start-3 max-md:row-span-2">
                {undo && !row.historical && !row.automatic && (!income || row.status === 'unpaid') &&
                <button disabled={processing !== null} className="p-2.5 text-muted hover:text-danger rounded-lg hover:bg-blush"
                  title={action} aria-label={name + ' ' + action} onClick={() => undo(row.id)}>
                  {processing === row.id ? <span className="loading loading-spinner loading-xs" />
                    : !receipts ? <Trash2 size={16} /> : <RotateCcw size={16} />}
                </button>}
              </td>
            </tr>
          ))}
        </tbody>
        </table>
      {entries.length > pageSize && (
        <div className="flex items-center justify-end gap-3 p-3 text-sm text-muted">
          <span aria-live="polite">{number(start + 1)}–{number(start + visible.length)} / {number(entries.length)}</span>
          <button className="icon-button border border-line disabled:opacity-40" aria-label="আগের পাতা" disabled={!page}
            onClick={() => setPage(page - 1)}><ChevronLeft size={17} /></button>
          <button className="icon-button border border-line disabled:opacity-40" aria-label="পরের পাতা" disabled={start + pageSize >= entries.length}
            onClick={() => setPage(page + 1)}><ChevronRight size={17} /></button>
        </div>
      )}
    </section>
  );
}
