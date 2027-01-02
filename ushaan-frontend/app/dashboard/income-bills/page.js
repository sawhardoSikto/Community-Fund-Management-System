import AccountingHub from '@/components/accounting/AccountingHub';

export const metadata = { title: 'Income Bills' };

export default function Page() {
  return <AccountingHub view="income" />;
}
