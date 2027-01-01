export const MONTH_NAMES = [
  'January', 'February', 'March', 'April',
  'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'
];

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  ACCOUNTANT: 'accountant',
  GENERAL_SECRETARY: 'general_secretary',
  MEMBER: 'member',
};

export const FUND_ROLES = [ROLES.MEMBER, ROLES.ADMIN, ROLES.GENERAL_SECRETARY, ROLES.ACCOUNTANT];

export const ROLE_LABELS = {
  super_admin: 'সুপার অ্যাডমিন',
  admin: 'সভাপতি',
  accountant: 'হিসাবরক্ষক',
  general_secretary: 'সাধারণ সম্পাদক',
  member: 'সদস্য',
};

export const API_URL = process.env.NEXT_PUBLIC_API_URL;
export function dashboardPath(role) {
  if (role === ROLES.SUPER_ADMIN) return '/dashboard/super-admin';
  if (role === 'general_secretary') return '/dashboard/secretary';
  if (role === 'admin' || role === 'accountant') return '/dashboard/' + role;
  return '/dashboard/member';
}

export function canManageProjects(role) {
  return [ROLES.ACCOUNTANT, ROLES.SUPER_ADMIN].includes(role);
}
