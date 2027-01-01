'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { Bell, ChevronDown, LayoutDashboard, LogOut, Menu, UserRound, X } from 'lucide-react';
import { FUND_ROLES, ROLE_LABELS, dashboardPath, canManageProjects } from '@/lib/constants';
import { useSession, useVisiblePoll } from '@/lib/session';
import UserAvatar from './UserAvatar';
import api from '@/lib/api';

function Notifications({ open, toggle, close }) {
  const [items, setItems] = useState([]);
  const unread = items.filter(n => !n.isRead).length;
  useVisiblePoll(async signal => {
    try {
      const res = await api.get('/notifications/my', { signal });
      setItems(res.data);
    } catch (error) {
      if (!signal.aborted) console.error(error);
    }
  }, 30000, true, true);

  async function markRead(clear = false) {
    try {
      await api.patch('/notifications/read-all');
      if (clear) {
        setItems([]);
        close();
      } else {
        setItems(prev => prev.map(n => ({ ...n, isRead: true })));
      }
    } catch (error) {
      console.error(error);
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
          <div className="flex justify-between items-center px-4 py-3 border-b border-line">
            <h2 className="font-bold">নোটিফিকেশন</h2>
            {!!items.length && <button className="text-sm text-brand" onClick={() => markRead(true)}>সব মুছুন</button>}
          </div>
          <div className="overflow-y-auto max-h-[60dvh] text-sm">
            {!items.length && <p className="p-5 text-muted">কোনো নোটিফিকেশন নেই</p>}
            {items.map(n => (
              <button key={n.id} className="block w-full p-4 text-left border-b border-line hover:bg-mist" onClick={async () => {
                if (n.isRead) return;
                await api.patch(`/notifications/${n.id}/read`);
                setItems(prev => prev.map(item => item.id === n.id ? { ...item, isRead: true } : item));
              }}>
                {n.message}
                <span className="block mt-1 text-xs text-muted">{new Date(n.createdAt).toLocaleString('bn-BD')}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function Navbar() {
  const user = useSession();
  const router = useRouter();
  const path = usePathname();
  const [panel, setPanel] = useState(null);
  const nav = useRef(null);
  const close = () => setPanel(null);
  const toggle = key => setPanel(prev => prev === key ? null : key);
  const dashboard = dashboardPath(user?.role);
  const links = user ? [
    [dashboard, 'ড্যাশবোর্ড'],
    ...(user.role === 'member' ? [['/dashboard/member/pay-bill', 'পেমেন্ট করুন']] : []),
    ...(FUND_ROLES.includes(user.role) ? [['/dashboard/member/payment-history', 'পেমেন্ট ইতিহাস']] : []),
    ...(canManageProjects(user.role) ? [['/projects', 'প্রজেক্ট']] : []),
    ['/elections', 'নির্বাচন'],
    ['/members', 'সদস্য'],
  ] : [['/', 'হোম'], ['/#services', 'কার্যক্রম'], ['/members', 'সদস্য তালিকা']];

  useEffect(() => {
    if (!panel) return;
    const outside = e => { if (!nav.current?.contains(e.target)) setPanel(null); };
    const escape = e => { if (e.key === 'Escape') setPanel(null); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [panel]);

  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.dispatchEvent(new Event('userChanged'));
    close();
    router.push('/login');
  }

  return (
    <header className="site-header print:hidden">
      <nav ref={nav} className="shell nav-bar" aria-label="প্রধান নেভিগেশন">
        <Link href={user ? dashboard : '/'} className="brand" onClick={close}>
          <Image src="/ushaan.webp" alt="" width={44} height={44} unoptimized loading="eager" /> ঊষাণ
        </Link>
        <div className={`nav-links ${panel === 'links' ? 'open' : ''}`}>
          {links.map(([url, title]) => (
            <Link key={url} href={url} aria-current={path === url ? 'page' : undefined} onClick={close}>{title}</Link>
          ))}
        </div>
        <div className="flex items-center gap-2 sm:gap-4">
          {user ? (
            <>
              <Notifications key={user.id} open={panel === 'alerts'} toggle={() => toggle('alerts')} close={close} />
              <div className="relative">
                <button className="account" onClick={() => toggle('account')} aria-label="অ্যাকাউন্ট" aria-expanded={panel === 'account'}>
                  <UserAvatar user={user} className="size-9 rounded-full" />
                  <span className="hidden sm:block max-w-32 truncate text-sm font-semibold text-left">{user.name}<span className="block text-xs font-normal text-muted">{ROLE_LABELS[user.role]}</span></span>
                  <ChevronDown size={16} />
                </button>
                {panel === 'account' && (
                  <div className="popover-panel account-panel">
                    <div className="p-3 border-b border-line mb-1">
                      <strong className="block truncate">{user.name}</strong>
                      <p className="text-xs text-muted truncate">{user.email}</p>
                      <p className="text-brand text-xs mt-1">{ROLE_LABELS[user.role]}</p>
                    </div>
                    <Link href={dashboard} onClick={close}><LayoutDashboard size={17} />ড্যাশবোর্ড</Link>
                    <Link href="/profile" onClick={close}><UserRound size={17} />প্রোফাইল</Link>
                    <button onClick={logout} className="text-danger"><LogOut size={17} />লগআউট</button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link href="/login" className="text-link text-sm" onClick={close}>লগইন</Link>
              <Link href="/register" className="action compact" onClick={close}>নিবন্ধন</Link>
            </>
          )}
          <button className="icon-button lg:hidden" aria-label="মেনু" aria-expanded={panel === 'links'} onClick={() => toggle('links')}>
            {panel === 'links' ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </nav>
    </header>
  );
}
