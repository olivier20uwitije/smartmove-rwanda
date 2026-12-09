import { Link } from 'react-router-dom';
import { ArrowRight, Building2, ShieldCheck, UserPlus, Users } from 'lucide-react';
import AuthLayout from '../../components/layout/AuthLayout';
import '../../styles/pages/register.css';

const OPTIONS = [
  {
    title: 'Passenger',
    description: 'Book trips, pay fares and keep your tickets in one place.',
    to: '/register/passenger',
    icon: Users,
    tone: 'bg-secondary-50 text-secondary-700',
    action: 'Create passenger account',
    requiresInvitation: false,
  },
  {
    title: 'Transport company',
    description: 'Register your bus company and apply for SmartMove approval.',
    to: '/register/company',
    icon: Building2,
    tone: 'bg-emerald-50 text-emerald-700',
    action: 'Apply as a company',
    requiresInvitation: false,
  },
  {
    title: 'Company staff',
    description: 'Managers, agents, drivers and conductors join through an invitation.',
    to: '/register/staff-invitation',
    icon: UserPlus,
    tone: 'bg-amber-50 text-amber-700',
    action: 'Continue with invitation',
    requiresInvitation: true,
  },
  {
    title: 'Platform administration',
    description: 'Administrator accounts are provisioned by the Super Administrator only.',
    to: '/register/administration',
    icon: ShieldCheck,
    tone: 'bg-violet-50 text-violet-700',
    action: 'Continue with invitation',
    requiresInvitation: true,
  },
];

export default function Register() {
  return (
    <AuthLayout
      title="Create your SmartMove account"
      subtitle="Choose the account type that matches who you are. Every workspace is protected by role-based access."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-secondary-600 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <div className="space-y-3">
        {OPTIONS.map((option) => {
          const Icon = option.icon;
          return (
            <Link
              key={option.title}
              to={option.to}
              className="group flex items-start gap-3.5 rounded-2xl border border-primary-100 bg-white p-4 transition hover:border-secondary-300 hover:shadow-card"
            >
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${option.tone}`}
              >
                <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-primary-900">{option.title}</span>
                  {option.requiresInvitation && (
                    <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-500">
                      Invite only
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-xs leading-5 text-primary-500">
                  {option.description}
                </span>
                <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-secondary-600 group-hover:underline">
                  {option.action}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </span>
            </Link>
          );
        })}
      </div>

      <p className="mt-5 text-center text-xs leading-5 text-primary-400">
        By creating an account you agree to the SmartMove terms of service and privacy policy.
      </p>
    </AuthLayout>
  );
}
