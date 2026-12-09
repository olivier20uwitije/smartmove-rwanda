import useAuth from '../../hooks/useAuth';
import SuperAdminDashboard from '../superadmin/SuperAdminDashboard';
import AdminDashboard from '../admin/AdminDashboard';
import CompanyDashboard from '../company/CompanyDashboard';
import BookingAgentDashboard from '../agents/BookingAgentDashboard';
import TicketAgentDashboard from '../agents/TicketAgentDashboard';
import DriverDashboard from '../driver/DriverDashboard';
import ConductorDashboard from '../conductor/ConductorDashboard';
import PassengerDashboard from '../passenger/PassengerDashboard';
import FinanceDashboard from '../finance/FinanceDashboard';
import SupportDashboard from '../support/SupportDashboard';
import AuditorDashboard from '../auditor/AuditorDashboard';
import DashboardOverview from '../../components/dashboard/DashboardOverview';
import '../../styles/pages/role-landing.css';

const DASHBOARDS = {
  SUPER_ADMIN: SuperAdminDashboard,
  ADMIN: AdminDashboard,
  TRANSPORT_COMPANY_OWNER: CompanyDashboard,
  COMPANY_MANAGER: CompanyDashboard,
  BOOKING_AGENT: BookingAgentDashboard,
  TICKET_AGENT: TicketAgentDashboard,
  DRIVER: DriverDashboard,
  CONDUCTOR: ConductorDashboard,
  PASSENGER: PassengerDashboard,
  FINANCE_OFFICER: FinanceDashboard,
  CUSTOMER_SUPPORT: SupportDashboard,
  SYSTEM_AUDITOR: AuditorDashboard,
};

export default function RoleLanding() {
  const { user } = useAuth();
  const Dashboard = DASHBOARDS[user?.role?.key] || DashboardOverview;
  return <Dashboard />;
}
