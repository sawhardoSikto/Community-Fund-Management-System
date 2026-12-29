import Link from 'next/link';
import {
  Banknote, BriefcaseBusiness, ChartNoAxesCombined, CircleDollarSign, ClipboardPenLine,
  FileSpreadsheet, FolderKanban, HandCoins, Landmark, LayoutDashboard, ReceiptText,
  ScrollText, Settings, TrendingUp, UsersRound, Wallet, WalletCards,
} from 'lucide-react';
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
  projects: FolderKanban, fines: ReceiptText, payments: WalletCards,
  manual: ClipboardPenLine, salary: Banknote, sheets: ScrollText,
  expenses: CircleDollarSign, settings: Settings,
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
