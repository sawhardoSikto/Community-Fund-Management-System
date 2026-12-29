import Link from 'next/link';
import {
  Banknote, BriefcaseBusiness, ChartNoAxesCombined, CircleDollarSign, ClipboardPenLine,
  FileSpreadsheet, FolderKanban, HandCoins, Landmark, LayoutDashboard, ReceiptText,
  ChevronRight, History, Settings, TrendingUp, UsersRound, Wallet, WalletCards,
} from 'lucide-react';
import NoticeBoard from './NoticeBoard';
import { ROLE_LABELS } from '@/lib/constants';

const metrics = [
  ['totalAsset', 'মোট সম্পদ', Landmark],
  ['cashInHand', 'হাতে আছে', Wallet],
  ['totalInvested', 'বিনিয়োগকৃত', BriefcaseBusiness],
  ['totalProfit', 'নিট লাভ/ক্ষতি', TrendingUp],
];
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export function DashboardHeader({ user }) {
  return (
    <div className="dashboard-heading">
      <div>
        <p className="text-sm font-semibold text-brand mb-1">{ROLE_LABELS[user?.role]} ড্যাশবোর্ড</p>
        <h1>স্বাগতম, {user?.name}</h1>
      </div>
      <div className="report-links">
        <Link href="/dashboard/monthly-sheet"><FileSpreadsheet size={17} />মাসিক শিট</Link>
        <Link href="/dashboard/ledger"><ChartNoAxesCombined size={17} />আয়-ব্যয় রিপোর্ট</Link>
      </div>
    </div>
  );
}

export function FundSummary({ data }) {
  if (!data) return null;
  return (
    <section className="fund-summary" aria-label="সামগ্রিক ফান্ডের অবস্থা">
      {metrics.map(([key, label, Icon]) => (
        <div key={key}>
          <span><Icon size={18} strokeWidth={1.8} />{label}</span>
          <strong className={Number(data[key]) < 0 ? 'negative' : ''}>৳ {number.format(data[key])}</strong>
        </div>
      ))}
    </section>
  );
}

const icons = {
  overview: LayoutDashboard, members: UsersRound, 'my-payment': HandCoins,
  fines: ReceiptText, payments: WalletCards,
  manual: ClipboardPenLine, salary: Banknote,
  expenses: CircleDollarSign, settings: Settings, audit: History,
};

export function DashboardTabs({ tabs, active, onChange }) {
  return (
    <div className="dashboard-tabs" aria-label="ড্যাশবোর্ডের বিভাগ">
      {tabs.map(({ key, label, count }) => {
        const Icon = icons[key];
        return (
          <button key={key} onClick={() => onChange(key)} aria-pressed={active === key}>
            {Icon && <Icon size={17} />} {label}
            {count > 0 && <span>{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function DashboardLinks({ showProjects = true }) {
  const links = [
    ...(showProjects ? [['/projects', 'প্রজেক্টসমূহ', FolderKanban]] : []),
    ['/dashboard/dues', 'বকেয়া তালিকা', ReceiptText],
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
      {links.map(([href, title, Icon]) => (
        <Link key={href} href={href} className="panel p-5 flex items-center gap-3 text-sm font-bold text-ink hover:text-brand">
          <span className="rounded-lg bg-mint text-brand p-2"><Icon size={20} /></span>
          {title}
          <ChevronRight size={18} className="ml-auto text-muted" />
        </Link>
      ))}
    </div>
  );
}

export function DashboardOverview({ user }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-3">
      <div className="lg:col-span-2 min-w-0"><NoticeBoard user={user} /></div>
      <DashboardLinks />
    </div>
  );
}
