import AccountingHub from '@/components/accounting/AccountingHub';

export const metadata = { title: 'Payment Receive' };

export default async function Page({ searchParams }) {
  return <AccountingHub view="receive" self={(await searchParams).self === '1'} />;
}
