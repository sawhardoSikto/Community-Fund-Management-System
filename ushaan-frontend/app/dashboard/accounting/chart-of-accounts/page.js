import AccountingHub from '@/components/accounting/AccountingHub';

export const metadata = { title: 'Chart of Accounts' };

export default function Page() {
  return <AccountingHub view="chart" />;
}
