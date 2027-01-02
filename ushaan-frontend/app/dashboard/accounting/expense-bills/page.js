import AccountingHub from '@/components/accounting/AccountingHub';

export const metadata = { title: 'Expense Bills' };

export default function Page() {
  return <AccountingHub view="expense" />;
}
