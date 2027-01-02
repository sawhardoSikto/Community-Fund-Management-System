import { MONTH_NAMES, ROLES } from './constants';

export const accountingRoles = [ROLES.ACCOUNTANT, ROLES.SUPER_ADMIN];
export const billingRoles = [...accountingRoles, ROLES.ADMIN];
export const hubPath = '/dashboard/accounting';
export const sections = {
  chart: {
    path: hubPath + '/chart-of-accounts', url: '/account-heads',
    title: 'Chart of Accounts', action: 'Create Account Head',
    detail: 'আয় ও খরচের খাত তৈরি করুন',
  },
  income: {
    path: '/dashboard/income-bills', url: '/income-bills',
    title: 'Income Bills', action: 'Create Bill',
    detail: 'সদস্যের বিল তৈরি করুন ও বকেয়া দেখুন',
  },
  receive: {
    path: hubPath + '/payment-received', url: '/payments?view=review',
    title: 'Payment Receive', action: 'Record Payment',
    detail: 'রসিদ দেখুন ও নতুন পেমেন্ট গ্রহণ করুন',
  },
  expense: {
    path: hubPath + '/expense-bills', url: '/expenses/bills',
    title: 'Expense Bills', action: 'Create Bill',
    detail: 'খরচের তালিকা দেখুন ও নতুন বিল তৈরি করুন',
  },
};

const amount = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 });
export const money = value => '৳ ' + amount.format(value);

export function billLabel(bill) {
  return [bill.head?.name || 'জরিমানা', bill.month && MONTH_NAMES[bill.month - 1] + ' ' + bill.year, bill.reason].filter(Boolean).join(' · ');
}

export function receiptLabel(row) {
  if (row.head) return row.head.name;
  const labels = [];
  if (row.type === 'monthly') {
    let periods;
    try { periods = JSON.parse(row.coveredMonths || '[]'); } catch { /* Legacy receipt */ }
    if (!Array.isArray(periods) || !periods.length) periods = [row];
    labels.push('চাঁদা · ' + periods.map(m => MONTH_NAMES[m.month - 1] + ' ' + m.year).join(', '));
  }
  if (Number(row.fineAmount) > 0 || row.type === 'fine') labels.push('জরিমানা ' + money(row.fineAmount ?? row.amount));
  for (const item of row.billItems || []) {
    labels.push(item.name + ' · ' + MONTH_NAMES[item.month - 1] + ' ' + item.year + ' ' + money(item.amount));
  }
  return labels.join(' + ') || 'অন্যান্য আয়';
}
