import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Info, Lock, Mail } from 'lucide-react';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import PasswordInput from '../../components/common/PasswordInput';
import ErrorMessage from '../../components/common/ErrorMessage';
import AuthLayout from '../../components/layout/AuthLayout';
import useAuth from '../../hooks/useAuth';
import '../../styles/pages/login.css';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({ identifier: '', password: '', remember: true });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const notice = location.state?.notice || '';

  const nextParam = searchParams.get('next');
  const safeNext = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
    ? nextParam
    : null;

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};

    if (!form.identifier.trim()) {
      nextErrors.identifier = 'Enter your email address or phone number.';
    }

    if (!form.password) {
      nextErrors.password = 'Enter your password.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError('');
    setSubmitting(true);
    try {
      const session = await login({
        identifier: form.identifier.trim(),
        password: form.password,
        remember: form.remember,
      });
      const target = location.state?.from || safeNext || session.redirectTo || '/dashboard';
      navigate(target, { replace: true });
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to manage your trips, tickets and role-based workspace."
      footer={
        <>
          New to SmartMove?{' '}
          <Link to="/register" className="font-semibold text-secondary-600 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {notice && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{notice}</p>
        </div>
      )}

      {formError && (
        <ErrorMessage title="Sign in failed" message={formError} className="mb-4" />
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="Email or phone"
          type="text"
          icon={Mail}
          placeholder="you@example.com or 07XX XXX XXX"
          autoComplete="username"
          required
          value={form.identifier}
          onChange={(event) => updateField('identifier', event.target.value)}
          error={errors.identifier}
        />

        <PasswordInput
          label="Password"
          icon={Lock}
          placeholder="Enter your password"
          required
          value={form.password}
          onChange={(event) => updateField('password', event.target.value)}
          error={errors.password}
        />

        <div className="flex items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-primary-600">
            <input
              type="checkbox"
              checked={form.remember}
              onChange={(event) => updateField('remember', event.target.checked)}
              className="h-4 w-4 rounded border-primary-300 text-secondary-500 focus:ring-secondary-500/30"
            />
            Remember me
          </label>
          <Link
            to="/forgot-password"
            className="text-sm font-semibold text-secondary-600 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-5 text-center text-xs leading-5 text-primary-400">
        Staff and company accounts are created through authorised invitations only.
      </p>
    </AuthLayout>
  );
}
