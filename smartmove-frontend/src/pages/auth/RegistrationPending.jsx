import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Clock3, Mail, ShieldCheck } from 'lucide-react';
import Button from '../../components/common/Button';
import AuthLayout from '../../components/layout/AuthLayout';
import '../../styles/pages/registration-pending.css';

const STEPS = [
  {
    title: 'Application received',
    description: 'Your owner account and company details are now in the review queue.',
  },
  {
    title: 'Administrator review',
    description: 'A SmartMove administrator verifies your registration details and documents.',
  },
  {
    title: 'Access granted',
    description: 'Once approved you can sign in and start managing your company workspace.',
  },
];

export default function RegistrationPending() {
  const location = useLocation();
  const companyName = location.state?.companyName;
  const ownerEmail = location.state?.ownerEmail;

  return (
    <AuthLayout
      title="Application submitted"
      subtitle="Your transport company is awaiting SmartMove administrator approval."
      footer={
        <>
          Already approved?{' '}
          <Link to="/login" className="font-semibold text-secondary-600 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <div className="flex items-start gap-3">
          <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-amber-900">
              {companyName ? `${companyName} is pending review` : 'Your application is pending review'}
            </p>
            {ownerEmail && (
              <p className="mt-1 flex items-center gap-1.5 break-all text-xs text-amber-800">
                <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {ownerEmail}
              </p>
            )}
            <p className="mt-2 text-xs leading-5 text-amber-800">
              You will not be able to sign in until an administrator approves the company. We
              will notify the owner email above once a decision is made.
            </p>
          </div>
        </div>
      </div>

      <ol className="mt-5 space-y-4">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex items-start gap-3">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                index === 0
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-primary-50 text-primary-500'
              }`}
            >
              {index === 0 ? <ShieldCheck className="h-4 w-4" /> : index + 1}
            </span>
            <div>
              <p className="text-sm font-semibold text-primary-900">{step.title}</p>
              <p className="mt-0.5 text-xs leading-5 text-primary-500">{step.description}</p>
            </div>
          </li>
        ))}
      </ol>

      <Button to="/login" variant="primary" className="mt-6 w-full">
        Back to sign in
        <ArrowRight className="h-4 w-4" />
      </Button>

      <p className="mt-4 text-center text-xs leading-5 text-primary-400">
        Have questions about your application?{' '}
        <Link to="/contact" className="font-semibold text-secondary-600 hover:underline">
          Contact support
        </Link>
        .
      </p>
    </AuthLayout>
  );
}
