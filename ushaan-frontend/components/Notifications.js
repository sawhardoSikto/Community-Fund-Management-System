'use client';

import { useState } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, RefreshCw, Trash2, X } from 'lucide-react';
import api from '@/lib/api';

const dateTime = new Intl.DateTimeFormat('bn-BD', { dateStyle: 'medium', timeStyle: 'short' });

function useNotifications(user, scope) {
  const key = [user.id, user.role, 'notifications'];
  const queryKey = [...key, scope];
  const url = '/notifications/' + scope;
  const mine = scope === 'my';
  const query = useInfiniteQuery({
    queryKey,
    initialPageParam: undefined,
    queryFn: async ({ signal, pageParam }) => {
      const { data } = await api.get(url, { signal, params: { before: pageParam } });
      return mine ? { items: data } : data;
    },
    getNextPageParam: page => page.next,
    refetchInterval: mine ? 30000 : false,
    refetchOnWindowFocus: mine,
    gcTime: 0, retry: false, networkMode: 'always',
  });
  const items = query.data?.pages.flatMap(page => page.items) ?? [];

  return { key, query, items };
}

function NotificationList({ inbox, names, close, markRead, remove, busy, error }) {
  const { query, items } = inbox;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-line">
        <h2 className="font-bold">{names ? 'সবার নোটিফিকেশন' : 'নোটিফিকেশন'}</h2>
        <div className="flex items-center gap-2">
          {remove && items.length > 0 && (
            <button className="text-link text-xs text-danger" disabled={busy} onClick={() => remove()}>
              <Trash2 size={15} /> সব মুছুন
            </button>
          )}
          {close ? (
            <button className="icon-button" aria-label="নোটিফিকেশন বন্ধ করুন" onClick={close}><X size={17} /></button>
          ) : (
            <button className="icon-button text-brand" aria-label="নোটিফিকেশন হালনাগাদ করুন"
              disabled={busy || query.isFetching} onClick={() => query.refetch()}>
              <RefreshCw size={17} className={query.isFetching ? 'animate-spin' : ''} />
            </button>
          )}
        </div>
      </div>
      {names && <p className="bg-sand text-sm px-4 py-3">প্রতিটি নোটিফিকেশন তার প্রাপকের ইনবক্স থেকে মুছতে পারবেন। “সব মুছুন” চাপলে সবার ইনবক্স থেকে সব নোটিফিকেশন মুছে যাবে।</p>}
      {(error || query.isError) && (
        <p role="alert" className="bg-blush text-sm px-4 py-2 text-danger">
          {error || 'নোটিফিকেশন লোড করা যায়নি।'}
          {query.isError && <button className="text-link ml-2" onClick={() => query.refetch()}>আবার চেষ্টা করুন</button>}
        </p>
      )}
      <div className={names ? 'text-sm' : 'overflow-y-auto max-h-[60dvh] text-sm'}>
        {query.isPending && <p role="status" className="p-4 text-muted">লোড হচ্ছে…</p>}
        {query.isSuccess && !items.length && <p role="status" className="p-5 text-muted">কোনো নোটিফিকেশন নেই</p>}
        <ul className="divide-y divide-line">
          {items.map(item => {
            const recipient = names && `${names.get(item.userId) || 'সাবেক ব্যবহারকারী'} (#${item.userId})`;
            const content = (
              <>
                {recipient && <span className="block text-xs font-semibold text-brand mb-1">{recipient}</span>}
                {item.message}
                <time dateTime={item.createdAt} className="block mt-1 text-xs text-muted">{dateTime.format(new Date(item.createdAt))}</time>
              </>
            );
            return (
              <li key={item.id} className="flex items-center gap-2 pl-4 pr-2 py-3 hover:bg-mist">
                {markRead && !item.isRead ? (
                  <button className="flex-1 text-left font-semibold wrap-anywhere" onClick={() => markRead(item.id)}>{content}</button>
                ) : <p className="flex-1 wrap-anywhere">{content}</p>}
                {remove && (
                  <button className="icon-button shrink-0 text-danger" disabled={busy} onClick={() => remove(item, recipient)}
                    aria-label={`নোটিফিকেশন মুছুন · ${recipient} · ${item.message}`} title="মুছুন">
                    <Trash2 size={17} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {query.hasNextPage && (
          <button className="text-link w-full py-4" disabled={busy || query.isFetching} onClick={() => query.fetchNextPage()}>
            {query.isFetchingNextPage ? 'লোড হচ্ছে…' : 'আরও দেখুন'}
          </button>
        )}
      </div>
    </>
  );
}

export function NotificationBell({ user, open, toggle, close }) {
  const inbox = useNotifications(user, 'my');
  const [error, setError] = useState('');
  const unread = inbox.items.filter(n => !n.isRead).length;

  async function markRead(id) {
    setError('');
    try {
      await api.patch(id ? `/notifications/${id}/read` : '/notifications/read-all');
      await inbox.query.refetch();
    } catch (err) {
      if (err.response?.status === 404) await inbox.query.refetch();
      else setError('পঠিত হিসেবে চিহ্নিত করা যায়নি।');
    }
  }

  return (
    <div className="relative">
      <button aria-label={`নোটিফিকেশন, ${unread}টি অপঠিত`} aria-expanded={open} className="icon-button" onClick={() => {
        toggle();
        if (!open && unread) markRead();
      }}>
        <Bell size={20} />
        {unread > 0 && <span className="counter">{unread}</span>}
      </button>
      {open && (
        <section className="popover-panel alerts-panel">
          <NotificationList inbox={inbox} close={close} markRead={markRead} error={error} />
        </section>
      )}
    </div>
  );
}

export function NotificationManager({ user, users }) {
  const inbox = useNotifications(user, 'all');
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const throughId = inbox.items[0]?.id;

  async function remove(item, recipient) {
    if (busy || throughId == null) return;
    const owner = recipient ? recipient + '-এর' : 'সবার';
    const description = item ? `এই নোটিফিকেশনটি মুছবেন?\n\n${item.message}` : 'সব নোটিফিকেশন মুছবেন?';
    if (!window.confirm(`${owner} ইনবক্স থেকে ${description}\n\nএকবার মুছলে আর ফিরিয়ে আনা যাবে না।`)) return;
    setBusy(true);
    setError('');
    try {
      if (item) await api.delete(`/notifications/all/${item.id}`);
      else await api.delete('/notifications/all', { params: { throughId } });
    } catch (err) {
      if (err.response?.status !== 404) {
        setError('নোটিফিকেশন মুছে ফেলা যায়নি। আবার চেষ্টা করুন।');
        setBusy(false);
        return;
      }
    }
    // Keep both inboxes consistent even if the following refresh fails.
    const keep = row => item ? row.id !== item.id : row.id > throughId;
    await client.cancelQueries({ queryKey: inbox.key });
    client.setQueriesData({ queryKey: inbox.key }, data => data && ({
      ...data,
      pages: data.pages.map(page => ({ ...page, items: page.items.filter(keep) })),
    }));
    setBusy(false);
    await client.invalidateQueries({ queryKey: inbox.key });
  }

  return (
    <section className="panel overflow-hidden">
      <NotificationList inbox={inbox} remove={remove} busy={busy} error={error}
        names={new Map(users.map(u => [u.id, u.name]))} />
    </section>
  );
}
