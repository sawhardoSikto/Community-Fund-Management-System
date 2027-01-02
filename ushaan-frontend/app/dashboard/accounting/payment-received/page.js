import AccountingHub from '@/components/accounting/AccountingHub';

export const metadata = { title: 'Payment Received' };

export default function Page() {
  return <AccountingHub view="receive" />;
}
