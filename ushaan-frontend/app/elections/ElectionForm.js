import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, Plus, Search, Trash2, X } from 'lucide-react';
import PageLoading, { LoadError } from '@/components/PageLoading';
import UserAvatar from '@/components/UserAvatar';
import { PositionSettings, useElectionPositions } from '@/components/VoteSettings';
import api from '@/lib/api';
import { ROLE_LABELS } from '@/lib/constants';
import { useList } from '@/lib/useList';
import { bn, errorMessage, positionKey } from './shared';

function PositionField({ index, position, members, options, selected, onChange, onRemove }) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const dropdown = useRef(null);
  const trigger = useRef(null);
  const input = useRef(null);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    function outside(event) {
      if (!dropdown.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);

  const term = search.trim().normalize().toLowerCase();
  const visible = members.filter(m => m.name.normalize().toLowerCase().includes(term) ||
    String(m.id).includes(term) || bn(m.id).includes(term));
  const { name, candidateIds } = position;
  const current = positionKey(name);

  function toggle(id) {
    onChange({ candidateIds: candidateIds.includes(id)
      ? candidateIds.filter(value => value !== id) : [...candidateIds, id] });
  }

  return (
    <fieldset className="panel min-w-0 p-6">
      <div className="flex items-center justify-between mb-3">
        <label htmlFor={'position-' + index} className="font-bold">পদ {bn(index + 1)}</label>
        {onRemove && (
          <button type="button" className="text-link text-danger text-xs" onClick={onRemove}>
            <Trash2 size={15} /> পদ বাদ দিন
          </button>
        )}
      </div>
      <select id={'position-' + index} className="auth-input" required
        value={options.find(p => p.key === current)?.name || ''}
        onChange={e => onChange({ name: e.target.value })}>
        <option value="" disabled>পদবি বাছাই করুন</option>
        {options.map(option => (
          <option key={option.id} value={option.name} disabled={selected.has(option.key) && option.key !== current}>
            {option.name}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap items-center justify-between mt-5 mb-2 gap-2">
        <p className="font-semibold text-sm">প্রার্থী বাছাই করুন</p>
        <span className="text-brand text-xs font-semibold">{bn(candidateIds.length)} জন নির্বাচিত</span>
      </div>
      {!!candidateIds.length && (
        <div className="flex flex-wrap gap-2 mb-3">
          {candidateIds.map(id => {
            const candidate = members.find(m => m.id === id);
            return (
              <button key={id} type="button" onClick={() => toggle(id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold ${candidate ? 'bg-mint text-brand' : 'bg-blush text-danger'}`}>
                {candidate?.name || 'অনুপলব্ধ সদস্য'} · #{bn(id)} <X size={14} /><span className="sr-only">বাদ দিন</span>
              </button>
            );
          })}
        </div>
      )}
      <div ref={dropdown} onKeyDown={event => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          setOpen(false);
          trigger.current.focus();
        }
      }}>
        <button type="button" ref={trigger} aria-expanded={open}
          className="auth-input flex items-center justify-between gap-3 text-left"
          onClick={() => { setSearch(''); setOpen(!open); }}>
          {candidateIds.length ? 'প্রার্থী তালিকা পরিবর্তন করুন' : 'প্রার্থী নির্বাচন করুন'}
          <ChevronDown size={18} className={open ? 'rotate-180' : ''} />
        </button>
        {open && <div className="mt-1 rounded-xl border border-line overflow-hidden bg-white shadow-lg">
          <label className="flex items-center gap-2 px-3 border-b border-line text-muted">
            <Search size={17} />
            <input className="w-full text-sm focus-visible:shadow-none!" type="search" ref={input} value={search}
              onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
              placeholder="নাম বা সদস্য নম্বর দিয়ে খুঁজুন" aria-label={'পদ ' + bn(index + 1) + ' এর প্রার্থী খুঁজুন'}
              onChange={e => setSearch(e.target.value)} />
          </label>
          <div className="grid sm:grid-cols-2 max-h-56 overflow-y-auto overscroll-contain">
            {!visible.length && <p className="p-4 text-sm text-muted">কোনো সদস্য পাওয়া যায়নি।</p>}
            {visible.map(member => (
              <label key={member.id} className="flex cursor-pointer gap-3 items-center px-3 py-2.5 hover:bg-mist has-checked:bg-mint/60">
                <input type="checkbox" className="size-4 shrink-0" checked={candidateIds.includes(member.id)}
                  onChange={() => toggle(member.id)} />
                <UserAvatar user={member} />
                <span className="text-sm font-semibold">{member.name}
                  <span className="block text-xs text-muted font-normal">#{bn(member.id)} · {ROLE_LABELS[member.role]}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="flex justify-end p-2 border-t border-line">
            <button type="button" className="text-link text-sm px-3 py-1" onClick={() => {
              setOpen(false);
              trigger.current.focus();
            }}><Check size={16} /> বাছাই শেষ</button>
          </div>
        </div>}
      </div>
    </fieldset>
  );
}

export default function ElectionForm({ draft, onCancel, onSaved }) {
  const { rows: members, loading, error, retry } = useList('/elections/candidates');
  const catalog = useElectionPositions();
  const [title, setTitle] = useState(draft?.title || '');
  const [positions, setPositions] = useState(() => draft?.positions.map((p, key) => ({
    key, name: p.name, candidateIds: p.candidates.map(c => c.id),
  })) || [{ key: 0, name: '', candidateIds: [] }]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const selected = new Set(positions.map(p => positionKey(p.name)));
  const options = catalog.rows.map(row => ({ ...row, key: positionKey(row.name) }));

  async function save(event) {
    event.preventDefault();
    if (!title.trim()) return setProblem('নির্বাচনের নাম লিখুন।');
    const entries = positions.map(p => ({ name: p.name.trim(), candidateIds: p.candidateIds }));
    for (const [index, entry] of entries.entries()) {
      if (!entry.name) return setProblem(`পদ ${bn(index + 1)} এর পদবি বাছাই করুন।`);
      if (!entry.candidateIds.length) return setProblem(`“${entry.name}” পদে অন্তত একজন প্রার্থী বাছাই করুন।`);
      if (entry.candidateIds.some(id => !members.some(m => m.id === id))) {
        return setProblem(`“${entry.name}” পদ থেকে অনুপলব্ধ সদস্যকে বাদ দিন।`);
      }
    }
    setBusy(true);
    setProblem('');
    try {
      const body = { title: title.trim(), positions: entries };
      const { data } = draft ? await api.patch('/elections/' + draft.id, body) : await api.post('/elections', body);
      await onSaved(data.id);
    } catch (error) {
      setProblem(errorMessage(error));
      setBusy(false);
    }
  }

  const pending = loading || catalog.initialLoading;
  const failed = error || catalog.error;
  const ready = !pending && !failed;

  return (
    <div className="max-w-3xl mx-auto">
      <button className="text-link text-sm mb-4" onClick={onCancel} disabled={busy}>
        <ArrowLeft size={16} /> নির্বাচনে ফিরুন
      </button>
      <h1>{draft ? 'খসড়া সম্পাদনা' : 'নতুন নির্বাচন'}</h1>
      <p className="text-sm mt-1 text-muted mb-6">পদ ও প্রার্থী বেছে খসড়া সংরক্ষণ করুন। যাচাই করে ভোট শুরু করলে সদস্যরা ব্যালট দেখতে পাবেন।</p>
      {pending && <PageLoading />}
      {!pending && failed && <LoadError retry={error ? retry : catalog.retry} />}
      {ready && (
        <div className="mb-4">
          <PositionSettings catalog={catalog} initiallyOpen={!catalog.rows.length} />
        </div>
      )}
      {ready && !members.length && (
        <p className="panel p-6">প্রার্থী বাছাই করার জন্য কোনো সক্রিয় সদস্য নেই।</p>
      )}
      {ready && members.length > 0 && options.length > 0 && (
        <form onSubmit={save}>
          <fieldset disabled={busy} className="space-y-4 min-w-0">
            <label className="panel block p-6">
              <span className="font-bold">নির্বাচনের নাম</span>
              <input className="auth-input mt-2" required maxLength={150} placeholder="যেমন, বার্ষিক কমিটি নির্বাচন ২০২৭"
                value={title} onChange={e => setTitle(e.target.value)} />
            </label>
            {positions.map((position, index) => (
              <PositionField key={position.key} {...{ index, position, members, selected, options }}
                onChange={patch => setPositions(positions.map(p => p === position ? { ...p, ...patch } : p))}
                onRemove={positions.length > 1 ? () => setPositions(positions.filter(p => p !== position)) : null} />
            ))}
            {positions.length < Math.min(50, catalog.rows.length) && (
              <button type="button" className="text-link w-full rounded-xl p-3 border border-dashed border-brand/50 hover:bg-mint"
                onClick={() => setPositions([...positions, { key: positions.at(-1).key + 1, name: '', candidateIds: [] }])}>
                <Plus size={18} /> আরেকটি পদ যোগ করুন
              </button>
            )}
            {problem && <p role="alert" className="text-danger text-sm">{problem}</p>}
            <div className="flex justify-end gap-5 items-center py-2">
              <button type="button" className="text-muted" onClick={onCancel}>বাতিল</button>
              <button className="action" type="submit"><Check size={18} /> {busy ? 'সংরক্ষণ হচ্ছে…' : 'খসড়া সংরক্ষণ করুন'}</button>
            </div>
          </fieldset>
        </form>
      )}
    </div>
  );
}
