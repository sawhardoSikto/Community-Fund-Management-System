'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BellOff, CheckCircle2, LockKeyhole, Pencil, Play, Plus, RefreshCw, Square, Trash2, Vote,
} from 'lucide-react';
import PageLoading, { LoadError } from '@/components/PageLoading';
import api from '@/lib/api';
import { ROLES } from '@/lib/constants';
import { usePortalPage } from '@/lib/session';
import Ballot from './Ballot';
import ConfirmDialog from './ConfirmDialog';
import ElectionForm from './ElectionForm';
import ElectionHeader from './ElectionHeader';
import { bn, labels, liveInterval } from './shared';

const order = { open: 0, draft: 1, closed: 2 };

function ElectionDetail({ election, manager, onEdit, onSaved }) {
  const [action, setAction] = useState(null);
  const { status, hasVoted, eligible } = election;
  return (
    <div className="min-w-0 space-y-5">
      <ElectionHeader election={election} />
      {manager && status === 'draft' && (
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <button className="action compact" onClick={() => setAction('open')}><Play size={16} /> ভোট শুরু করুন</button>
          <div className="flex gap-4 text-sm">
            <button className="text-link" onClick={onEdit}><Pencil size={16} /> সম্পাদনা</button>
            <button className="text-link text-danger" onClick={() => setAction('delete')}><Trash2 size={16} /> মুছুন</button>
          </div>
        </div>
      )}
      {status === 'open' && manager && (
        <div className="flex items-center justify-between flex-wrap gap-3">
          <p className="text-sm text-muted">ভোট শেষ হলে প্রার্থীদের ভোটসংখ্যা দেখা যাবে।</p>
          <button className="text-link text-sm text-danger" onClick={() => setAction('close')}>
            <Square size={15} /> ভোট শেষ করুন
          </button>
        </div>
      )}
      {status === 'closed' && manager && (
        <div className="flex items-center justify-between flex-wrap gap-4 text-sm">
          {election.hasNotifications ? (
            <button className="text-link text-danger" onClick={() => setAction('deleteNotifications')}>
              <BellOff size={16} /> নোটিফিকেশন মুছুন
            </button>
          ) : (
            <p role="status" className="text-muted">এই নির্বাচনের কোনো নোটিফিকেশন নেই।</p>
          )}
          <button className="text-link text-danger" onClick={() => setAction('delete')}>
            <Trash2 size={16} /> নির্বাচন মুছুন
          </button>
        </div>
      )}
      {status === 'open' && hasVoted && (
        <div role="status" className="rounded-xl p-4 bg-mint text-brand flex items-start gap-3">
          <CheckCircle2 size={21} className="shrink-0" />
          <div><p className="font-bold">আপনার ভোট জমা হয়েছে।</p>
            <p className="text-sm mt-1">ভোট গ্রহণ শেষ হলে এখানেই ফলাফল দেখতে পাবেন।</p>
          </div>
        </div>
      )}
      {status === 'open' && !manager && !eligible && (
        <p className="rounded-xl p-4 bg-sand text-sm">ভোট শুরুর সময় আপনার নাম ভোটার তালিকায় ছিল না। ভোট শেষে ফলাফল দেখতে পারবেন।</p>
      )}
      <Ballot key={String(hasVoted)} election={election} onSaved={onSaved} />
      {manager && action && (
        <ConfirmDialog election={election} action={action} onCancel={() => setAction(null)}
          onSaved={async saved => { setAction(null); await onSaved(saved); }} />
      )}
    </div>
  );
}

function ElectionPortal({ user }) {
  const queryKey = [user.id, user.role, '/elections'];
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const { data } = await api.get('/elections', { signal });
      return data.sort((a, b) => order[a.status] - order[b.status]);
    },
    refetchInterval: query => liveInterval(query.state.data?.[0]?.status === 'open'),
    retry: false, gcTime: 0, networkMode: 'always',
  });

  if (!query.data) return query.isError ? <LoadError retry={() => query.refetch()} /> : <PageLoading />;
  return (
    <Suspense fallback={<PageLoading />}>
      <ElectionList query={query} queryKey={queryKey} manager={user.role === ROLES.SUPER_ADMIN} />
    </Suspense>
  );
}

function selectElection(id) {
  window.history.replaceState(null, '', id ? `/elections?id=${id}` : '/elections');
}

function ElectionList({ query, queryKey, manager }) {
  const { data: elections, isError, isFetching, refetch } = query;
  const client = useQueryClient();
  const [editor, setEditor] = useState(null);
  // A newly opened election must not replace the ballot being filled in.
  const [initialId] = useState(elections[0]?.id);
  const requested = useSearchParams().get('id');
  const current = requested
    ? elections.find(row => String(row.id) === requested)
    : elections.find(row => row.id === initialId) || elections[0];

  async function refresh(id, action) {
    if (action === 'vote' || action === 'delete' || action === 'deleteNotifications') {
      // Keep a confirmed change visible even if refreshing the list fails.
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, rows => {
        if (action === 'delete') return rows.filter(row => row.id !== id);
        const change = action === 'vote' ? { hasVoted: true } : { hasNotifications: false };
        return rows.map(row => row.id === id ? { ...row, ...change } : row);
      });
    }
    const { data } = await refetch();
    selectElection(action === 'delete' ? data?.[0]?.id : id);
    setEditor(null);
    window.scrollTo(0, 0);
  }

  return (
    <div className="portal shell py-7 sm:py-9">
      {manager && editor ? (
        <ElectionForm draft={editor.draft} onCancel={() => setEditor(null)} onSaved={id => refresh(id)} />
      ) : (
        <div className={elections.length > 1 ? '' : 'max-w-4xl mx-auto'}>
          <div className="dashboard-heading">
            <div>
              <p className="flex items-center gap-2 text-brand text-sm font-semibold mb-1"><LockKeyhole size={15} /> গোপন ব্যালট</p>
              <h1>কমিটি নির্বাচন</h1>
            </div>
            <div className="flex gap-3 items-center">
              <button className="icon-button text-brand" disabled={isFetching} aria-label="তালিকা হালনাগাদ করুন" onClick={() => refetch()}>
                <RefreshCw size={18} className={isFetching ? 'animate-spin' : ''} />
              </button>
              {manager && <button className="action compact" onClick={() => setEditor({})}><Plus size={17} /> নতুন নির্বাচন</button>}
            </div>
          </div>
          {isError && <p role="alert" className="rounded-lg p-3 mb-4 text-sm bg-blush text-danger">তালিকা হালনাগাদ করা যায়নি। আবার চেষ্টা করুন।</p>}
          {requested && !current ? (
            <section className="panel p-6 text-center">
              <p role="status">এই নির্বাচনটি পাওয়া যায়নি।</p>
              <button className="text-link mt-3" onClick={() => selectElection()}>সব নির্বাচন দেখুন</button>
            </section>
          ) : !current ? (
            <section className="panel flex flex-col items-center justify-center min-h-72 text-center px-5">
              <span className="rounded-full bg-mint text-brand p-4 mb-4"><Vote size={32} /></span>
              <h2 className="text-lg font-bold">এখনও কোনো নির্বাচন নেই</h2>
              <p className="text-sm mt-2 text-muted">{manager ? 'নতুন নির্বাচন তৈরি করে পদ ও প্রার্থী বাছাই করুন।' : 'নির্বাচন শুরু হলে নোটিফিকেশন পাবেন। এখানেই ভোট দিতে পারবেন।'}</p>
            </section>
          ) : (
            <div className={elections.length > 1 ? 'grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] items-start' : ''}>
              {elections.length > 1 && (
                <aside className="min-w-0">
                  <select className="auth-input lg:hidden" aria-label="নির্বাচন বাছাই করুন" value={current.id} onChange={e => selectElection(Number(e.target.value))}>
                    {elections.map(item => <option value={item.id} key={item.id}>#{bn(item.id)} · {labels[item.status]} · {item.title}</option>)}
                  </select>
                  <div className="panel hidden lg:block p-2">
                    <h2 className="text-sm font-bold px-3 py-2">সব নির্বাচন ({bn(elections.length)})</h2>
                    {elections.map(item => (
                      <button key={item.id} className="block w-full text-left p-3 rounded-lg hover:bg-mist aria-pressed:bg-mint aria-pressed:text-brand"
                        aria-pressed={current.id === item.id} onClick={() => selectElection(item.id)}>
                        <span className="text-xs text-muted">#{bn(item.id)} · {labels[item.status]} · {bn(item.positions.length)}টি পদ</span>
                        <span className="block text-sm font-bold mt-1">{item.title}</span>
                      </button>
                    ))}
                  </div>
                </aside>
              )}
              <ElectionDetail key={current.id + current.status} election={current} manager={manager}
                onEdit={() => setEditor({ draft: current })} onSaved={action => refresh(current.id, action)} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ElectionsPage() {
  const user = usePortalPage();
  return user ? <ElectionPortal key={user.id + user.role} user={user} /> : <PageLoading />;
}
