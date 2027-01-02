'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, CircleCheck, RotateCcw, Search, Trash2 } from 'lucide-react';
import { MONTH_NAMES } from '@/lib/constants';
import { money } from '@/lib/accounting';

const pageSize = 10;
const number = n => n.toLocaleString('bn-BD');
const monthLabel = new Intl.DateTimeFormat('bn-BD', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateLabel = new Intl.DateTimeFormat('bn-BD', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

function receiptLabel(row) {
  if (row.head) return row.head.name;
  if (row.type === 'fine') return 'জরিমানা';
  let periods = [];
  try { periods = JSON.parse(row.coveredMonths || '[]'); } catch { /* Legacy receipt */ }
  if (!Array.isArray(periods) || !periods.length) periods = [row];
  return 'চাঁদা · ' + periods.map(m => MONTH_NAMES[m.month - 1] + ' ' + m.year).join(', ')
    + (Number(row.fineAmount) > 0 ? ' + জরিমানা ' + money(row.fineAmount) : '');
}

function record(row, expenses) {
  const date = (row.date || row.paymentDate || row.approvedAt || row.createdAt).slice(0, 10);
  const name = expenses ? row.title : row.user?.name;
  const label = expenses ? row.head?.name || row.category : receiptLabel(row);
  const detail = expenses ? row.description : row.note;
  return { row, date, name, label, detail };
}

export default function Records({ rows, expenses, processing, undo }) {
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState('');
  const [page, setPage] = useState(0);
  const query = search.trim().normalize().toLowerCase();
  const records = rows
    .filter(row => expenses || row.status === 'approved')
    .map(row => record(row, expenses))
    .sort((a, b) => b.date.localeCompare(a.date) || b.row.id - a.row.id);
  const months = [...new Set(records.map(({ date }) => date.slice(0, 7)))];
  const entries = records.filter(({ row, date, name, label, detail }) => date.startsWith(month) &&
    [name, label, detail, row.transactionNumber, '#' + row.id].join(' ').normalize().toLowerCase().includes(query));
  const total = entries.reduce((sum, { row }) => sum + Math.round(Number(row.amount) * 100), 0) / 100;
  const start = page * pageSize;
  const visible = entries.slice(start, start + pageSize);
  const action = expenses ? 'বিল মুছুন' : 'অনুমোদন বাতিল করুন';
  const item = expenses ? 'বিল' : 'রসিদ';

  return (
    <section className="panel overflow-hidden max-md:!p-0">
      <div className="flex flex-wrap items-center gap-3 p-4 border-b border-line">
        <label className="relative flex-1 min-w-48 sm:max-w-sm">
          <Search className="absolute top-1/2 -translate-y-1/2 left-3 text-muted" size={18} />
          <input type="search" aria-label="লেনদেন খুঁজুন" className="auth-input pl-10" value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
            placeholder={expenses ? 'বিল নম্বর, খরচ বা খাত খুঁজুন' : 'সদস্য, খাত বা ভাউচার খুঁজুন'} />
        </label>
        <select aria-label="মাস অনুযায়ী দেখুন" value={month} className="auth-input sm:ml-auto sm:w-52"
          onChange={e => { setMonth(e.target.value); setPage(0); }}>
          <option value="">সব মাস</option>
          {months.map(key => <option key={key} value={key}>{monthLabel.format(new Date(key + '-01'))}</option>)}
        </select>
      </div>
      <table aria-label={expenses ? 'খরচের বিল' : 'পেমেন্টের রসিদ'} className="w-full text-left text-sm max-md:block">
        <thead className="bg-mist text-muted max-md:sr-only">
          <tr className="*:font-semibold *:px-2 lg:*:px-4 *:py-3 whitespace-nowrap">
            <th scope="col">{item} নং</th>
            <th scope="col">{expenses ? 'বিলের তারিখ' : 'প্রাপ্তির তারিখ'}</th>
            <th scope="col">{expenses ? 'খরচের নাম' : 'সদস্য'}</th>
            {!expenses && <th scope="col">ভাউচার</th>}
            <th scope="col">{expenses ? 'খরচের খাত' : 'আয়ের খাত'}</th>
            {!expenses && <th scope="col">স্ট্যাটাস</th>}
            <th scope="col" className="text-right">পরিমাণ</th>
            <th scope="col" className="w-14"><span className="sr-only">পদক্ষেপ</span></th>
          </tr>
        </thead>
        <tbody className="max-md:block">
          {!visible.length && <tr className="max-md:block">
            <td colSpan={expenses ? 6 : 8} className="py-12 text-center text-muted max-md:block">
              {search || month ? 'কোনো লেনদেন পাওয়া যায়নি।' : expenses ? 'এখনও কোনো খরচের বিল তৈরি হয়নি।' : 'এখনও কোনো পেমেন্ট গ্রহণ করা হয়নি।'}
            </td>
          </tr>}
          {visible.map(({ row, name, date, label, detail }) => (
            <tr key={row.id} className="border-t border-line hover:bg-mist/60 md:*:px-2 lg:*:px-4 md:*:py-3 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:p-4">
              <td className="text-muted whitespace-nowrap max-md:text-xs">
                <span className="md:hidden">{item} </span>#{row.id}
              </td>
              <td className="text-muted whitespace-nowrap max-md:text-right max-md:text-xs">
                <time dateTime={date}>{dateLabel.format(new Date(date))}</time>
              </td>
              <td className="font-semibold md:max-w-60">
                {name || '—'}
                {detail && <p className="text-xs text-muted font-normal mt-1">{detail}</p>}
              </td>
              {!expenses && <td className="text-muted max-md:col-start-1 max-md:text-xs md:max-w-36">
                <span className="md:hidden">ভাউচার · </span>{row.transactionNumber || '—'}
              </td>}
              <td className="md:max-w-64 max-md:col-start-1 max-md:text-muted">{label}</td>
              {!expenses && <td className="max-md:col-start-1">
                <span className="inline-flex items-center gap-1 text-xs text-brand whitespace-nowrap">
                  <CircleCheck size={14} />অনুমোদিত
                </span>
              </td>}
              <td className={'font-bold text-right whitespace-nowrap max-md:row-start-2 max-md:col-start-2 ' +
                (expenses ? 'text-danger' : 'text-brand')}>{money(row.amount)}</td>
              <td className="text-right md:!py-1 max-md:col-start-2 max-md:row-start-3 max-md:row-span-2">
                <button disabled={processing !== null} className="p-2.5 text-muted hover:text-danger rounded-lg hover:bg-blush"
                  title={action} aria-label={name + ' ' + action} onClick={() => undo(row.id)}>
                  {processing === row.id ? <span className="loading loading-spinner loading-xs" />
                    : expenses ? <Trash2 size={16} /> : <RotateCcw size={16} />}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-mint text-pine font-bold border-t border-line max-md:block">
          <tr className="max-md:flex max-md:justify-between *:px-4 md:max-lg:*:px-2 *:py-4">
            <th scope="row" colSpan={expenses ? 4 : 6}>মোট {number(entries.length)}টি {item}</th>
            <td className="text-right whitespace-nowrap">{money(total)}</td>
            <td className="max-md:hidden" />
          </tr>
        </tfoot>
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
