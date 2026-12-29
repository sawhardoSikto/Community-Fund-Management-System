import FinanceDashboard from '@/components/FinanceDashboard';
import { ROLES } from '@/lib/constants';

export default function SuperAdminDashboard() {
  return <FinanceDashboard role={ROLES.SUPER_ADMIN} />;
}
