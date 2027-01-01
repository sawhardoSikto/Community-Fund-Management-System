import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight, Banknote, BriefcaseBusiness, ChartNoAxesCombined, CheckCircle2, CircleDollarSign, ClipboardPenLine,
  FileSpreadsheet, FolderKanban, HandCoins, Landmark, LayoutDashboard, ReceiptText,
  ChevronRight, History, Settings, TrendingUp, UsersRound, Vote, Wallet, WalletCards,
} from 'lucide-react';
import NoticeBoard from './NoticeBoard';
import api from '@/lib/api';
import { FUND_ROLES, ROLE_LABELS } from '@/lib/constants';
import { bn, when } from '@/app/elections/shared';

const metrics = [
  ['totalAsset', 'মোট সম্পদ', Landmark],
  ['cashInHand', 'হাতে আছে', Wallet],
  ['totalInvested', 'বিনিয়োগকৃত', BriefcaseBusiness],
  ['totalProfit', 'নিট লাভ/ক্ষতি', TrendingUp],
];
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const period = new Intl.DateTimeFormat('bn-BD', { month: 'long', year: 'numeric' });

function ActiveElections({ user }) {
  const { data, isError } = useQuery({
    queryKey: [user.id, user.role, '/elections/active'],
    queryFn: async ({ signal }) => (await api.get('/elections/active', { signal })).data,
    refetchInterval: 30000,
    retry: false, gcTime: 0, networkMode: 'always',
  });
  if (isError || !data?.length) return null;

  return (
    <section aria-label="চলমান নির্বাচন" className="mb-6 rounded-2xl border border-brand/20 bg-mint divide-y divide-brand/15">
      {data.map(({ id, title, endsAt, eligible, hasVoted }) => {
        const canVote = eligible && !hasVoted && FUND_ROLES.includes(user.role);
        return (
          <div key={id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-white p-2.5 text-brand"><Vote size={22} /></span>
              <div>
                <p className="text-xs text-brand font-semibold">ভোট চলছে · নির্বাচন #{bn(id)}</p>
                <h2 className="text-lg font-bold">{title}</h2>
                {endsAt && <p className="text-sm text-muted">শেষ হবে {when(endsAt)} (বাংলাদেশ সময়)</p>}
                {hasVoted && <p className="flex items-center gap-1.5 text-sm text-brand mt-1"><CheckCircle2 size={16} />আপনার ভোট জমা হয়েছে।</p>}
              </div>
            </div>
            <Link href={`/elections?id=${id}`} className={canVote ? 'action shrink-0' : 'text-link shrink-0 text-sm'}>
              {canVote ? 'ভোট দিন' : 'নির্বাচন দেখুন'} <ArrowRight size={18} />
            </Link>
          </div>
        );
      })}
    </section>
  );
}

function PaymentDueBanner({ months, fines = [] }) {
  const monthly = months.reduce((sum, due) => sum + Number(due.amount), 0);
  const penalties = fines.reduce((sum, fine) => sum + Number(fine.amount), 0);
  if (monthly + penalties <= 0) return null;

  const monthLabel = months.length === 1
    ? `${period.format(new Date(months[0].year, months[0].month - 1))}-এর`
    : `${months.length.toLocaleString('bn-BD')} মাসের`;

  return (
    <section aria-label="আপনার বকেয়া" className="mb-6 flex flex-col gap-4 rounded-2xl border border-amber-500/30 bg-sand p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-white p-2.5 text-danger"><ReceiptText size={22} /></span>
        <div>
          <h2 className="text-lg font-bold">
            আপনার বকেয়া <span className="text-danger">৳ {(monthly + penalties).toLocaleString('bn-BD')}</span>
          </h2>
          <div className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
            {monthly > 0 && <span>{monthLabel} চাঁদা{penalties > 0 && ` ৳ ${monthly.toLocaleString('bn-BD')}`}</span>}
            {penalties > 0 && <span>{fines.length.toLocaleString('bn-BD')}টি জরিমানা{monthly > 0 && ` ৳ ${penalties.toLocaleString('bn-BD')}`}</span>}
          </div>
          {fines.length > 0 && (
            <details className="mt-1 text-xs text-muted">
              <summary className="cursor-pointer font-semibold">জরিমানার বিবরণ</summary>
              <ul className="mt-1 space-y-1">
                {fines.map(fine => (
                  <li key={fine.id}>{fine.reason} · ৳ {Number(fine.amount).toLocaleString('bn-BD')} ({new Date(fine.createdAt).toLocaleDateString('bn-BD')})</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
      <Link className="action shrink-0" href="/dashboard/member/pay-bill" lang="en">
        Pay Now <ArrowRight size={18} />
      </Link>
    </section>
  );
}

export function DashboardHeader({ user, dues }) {
  return (
    <>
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
      <ActiveElections user={user} />
      {dues && <PaymentDueBanner months={dues.data} fines={dues.fines} />}
    </>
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
    ['/elections', 'কমিটি নির্বাচন', Vote],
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
