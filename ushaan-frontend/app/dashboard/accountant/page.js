import FinanceDashboard from '@/components/FinanceDashboard';
import { ROLES } from '@/lib/constants';

export default function AccountantDashboard() {
  return <FinanceDashboard role={ROLES.ACCOUNTANT} />;
}
