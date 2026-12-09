import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BadgeCheck, Building2, Lock, Mail, Phone, User } from 'lucide-react';
import Button from '../common/Button';
import Input from '../common/Input';
import PasswordInput from '../common/PasswordInput';
import ErrorMessage from '../common/ErrorMessage';
import LoadingSpinner from '../common/LoadingSpinner';
import AuthLayout from '../layout/AuthLayout';
import useAuth from '../../hooks/useAuth';
import * as authService from '../../services/auth.service';

const INITIAL_FORM = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
  terms: false,
};

function validate(form) {
  const errors = {};

  if (!form.fullName.trim() || form.fullName.trim().length < 2) {
    errors.fullName = 'Enter your full name.';
  }
  if (!form.email.trim()) {
    errors.email = 'Enter the invited email address.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }
  if (!form.phone.trim()) {
    errors.phone = 'Enter your phone number.';
  } else if (!/^\+?[0-9\s-]{9,15}$/.test(form.phone.trim())) {
    errors.phone = 'Enter a valid phone number.';
  }
  if (!form.password || form.password.length < 8) {
    errors.password = 'Use at least 8 characters.';
  }
  if (form.password !== form.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  if (!form.terms) {
    errors.terms = 'Accept the terms to continue.';
  }

  return errors;
}

export default function InvitationRegistrationForm({ mode = 'staff' }) {
  const { registerStaff, registerAdmin, redirectTo } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const isAdministration = mode === 'admin';

  const [verifying, setVerifying] = useState(Boolean(token));
  const [invitation, setInvitation] = useState(null);
  const [verifyError, setVerifyError] = useState('');
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState(null);

  const verify = useCallback(async () => {
    if (!token) {
      setVerifying(false);
      return;
    }
    setVerifying(true);
    setVerifyError('');
    try {
      const result = await authService.verifyInvitation(token);
      const wrongMode = isAdministration ? !result.administration : result.administration;
      if (wrongMode) {
        setVerifyError(
          isAdministration
            ? 'This invitation is for a company staff role. Use the staff invitation page instead.'
            : 'This invitation is for a platform administrator. Use the administration page instead.',
        );
        setInvitation(result);
      } else {
        setInvitation(result);
      }
    } catch (requestError) {
      setVerifyError(requestError.message);
    } finally {
      setVerifying(false);
    }
  }, [token, isAdministration]);

  useEffect(() => {
    verify();
  }, [verify]);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validate(form);

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError('');
    setSubmitting(true);
    try {
      const payload = {
        invitationToken: token,
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        acceptTerms: form.terms,
      };
      const session = isAdministration
        ? await registerAdmin(payload)
        : await registerStaff(payload);
      if (session.sessionPreserved) {
        setCreated({
          email: form.email.trim(),
          roleLabel: invitation?.roleLabel || (isAdministration ? 'Administrator' : 'Staff'),
          companyName: invitation?.companyName || '',
        });
        return;
      }
      navigate(session.redirectTo || '/dashboard', { replace: true });
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  const title = isAdministration ? 'Administrator registration' : 'Join your company workspace';
  const subtitle = isAdministration
    ? 'Complete your administrator account using the invitation from the Super Administrator.'
    : 'Complete your staff account using the invitation from your transport company or SmartMove.';

  if (!token) {
    return (
      <AuthLayout
        title={title}
        subtitle="An invitation link is required before this account can be created."
        footer={
          <>
            Need a passenger account?{' '}
            <Link to="/register/passenger" className="font-semibold text-secondary-600 hover:underline">
              Register as a passenger
            </Link>
          </>
        }
      >
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800">
          <p className="font-semibold">This page needs an invitation link.</p>
          <p className="mt-1">
            Open the invite link you received, or ask your company manager or a SmartMove
            administrator to resend the invitation.
          </p>
        </div>
        <Button to="/register" variant="outline" className="mt-5 w-full">
          Back to account options
        </Button>
      </AuthLayout>
    );
  }

  if (verifying) {
    return (
      <AuthLayout title={title} subtitle={subtitle}>
        <LoadingSpinner label="Validating your invitation..." />
      </AuthLayout>
    );
  }

  if (verifyError) {
    return (
      <AuthLayout
        title={title}
        subtitle="We could not validate this invitation link."
        footer={
          <>
            Need help?{' '}
            <Link to="/contact" className="font-semibold text-secondary-600 hover:underline">
              Contact SmartMove support
            </Link>
          </>
        }
      >
        <ErrorMessage title="Invitation not valid" message={verifyError} />
        <div className="mt-5 flex flex-col gap-2">
          <Button to={isAdministration ? '/register/administration' : '/register/staff-invitation'} variant="outline" className="w-full">
            Try another invitation link
          </Button>
          <Button to="/register" variant="ghost" className="w-full">
            Back to account options
          </Button>
        </div>
      </AuthLayout>
    );
  }

  if (created) {
    return (
      <AuthLayout
        title="Account created"
        subtitle="The invited team member can now sign in on their own device with the new credentials."
      >
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-800">
          <p className="font-semibold">{created.roleLabel} account created</p>
          <p className="mt-1">
            {created.email}
            {created.companyName ? ` - ${created.companyName}` : ''}
          </p>
          <p className="mt-2 text-emerald-700">
            You are still signed in as your current account. Share the invitation with the new
            member so they can sign in on their own device.
          </p>
        </div>
        <div className="mt-5 flex flex-col gap-2">
          <Button to={redirectTo || '/dashboard'} variant="primary" className="w-full">
            Back to dashboard
          </Button>
          <Button to="/login" variant="outline" className="w-full">
            Go to sign in
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={title}
      subtitle={subtitle}
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-secondary-600 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {invitation && (
        <div className="mb-5 rounded-2xl border border-secondary-100 bg-secondary-50/70 p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-secondary-600 shadow-sm">
              <BadgeCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-primary-900">{invitation.roleLabel}</p>
              {invitation.companyName && (
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-primary-500">
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {invitation.companyName}
                </p>
              )}
              <p className="mt-1 text-xs text-primary-500">
                Invitation for <span className="font-semibold">{invitation.invitedEmail}</span>
                {invitation.emailDomain ? ` (…@${invitation.emailDomain})` : ''}
              </p>
            </div>
          </div>
        </div>
      )}

      {formError && (
        <ErrorMessage title="Could not create account" message={formError} className="mb-4" />
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="Full name"
          icon={User}
          placeholder="e.g. Aline Uwase"
          autoComplete="name"
          required
          value={form.fullName}
          onChange={(event) => updateField('fullName', event.target.value)}
          error={errors.fullName}
        />

        <Input
          label="Invited email address"
          type="email"
          icon={Mail}
          placeholder="The email that received the invitation"
          autoComplete="email"
          required
          value={form.email}
          onChange={(event) => updateField('email', event.target.value)}
          error={errors.email}
          hint="It must match the email address the invitation was issued to."
        />

        <Input
          label="Phone number"
          type="tel"
          icon={Phone}
          placeholder="+250 7XX XXX XXX"
          autoComplete="tel"
          required
          value={form.phone}
          onChange={(event) => updateField('phone', event.target.value)}
          error={errors.phone}
        />

        <PasswordInput
          label="Password"
          icon={Lock}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={(event) => updateField('password', event.target.value)}
          error={errors.password}
        />

        <PasswordInput
          label="Confirm password"
          icon={Lock}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          required
          value={form.confirmPassword}
          onChange={(event) => updateField('confirmPassword', event.target.value)}
          error={errors.confirmPassword}
        />

        <div>
          <label className="flex cursor-pointer items-start gap-2 text-xs leading-5 text-primary-600">
            <input
              type="checkbox"
              checked={form.terms}
              onChange={(event) => updateField('terms', event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-primary-300 text-secondary-500 focus:ring-secondary-500/30"
            />
            <span>I agree to the SmartMove terms of service and privacy policy.</span>
          </label>
          {errors.terms && <p className="mt-1 text-xs font-medium text-red-600">{errors.terms}</p>}
        </div>

        <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  );
}
