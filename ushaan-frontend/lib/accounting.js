import { ROLES } from './constants';

export const accountingRoles = [ROLES.ACCOUNTANT, ROLES.SUPER_ADMIN];
export const hubPath = '/dashboard/accounting';
export const sections = {
  chart: {
    path: hubPath + '/chart-of-accounts', url: '/account-heads',
    title: 'Chart of Accounts', action: 'Create Account Head',
    detail: 'আয় ও খরচের খাত তৈরি করুন',
  },
  receive: {
    path: hubPath + '/payment-received', url: '/payments?view=review',
    title: 'Payment Received', action: 'Record Payment',
    detail: 'রসিদ দেখুন ও নতুন পেমেন্ট গ্রহণ করুন',
  },
  expense: {
    path: hubPath + '/expense-bills', url: '/expenses',
    title: 'Expense Bills', action: 'Create Bill',
    detail: 'খরচের তালিকা দেখুন ও নতুন বিল তৈরি করুন',
  },
};

const amount = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 });
export const money = value => '৳ ' + amount.format(value);
