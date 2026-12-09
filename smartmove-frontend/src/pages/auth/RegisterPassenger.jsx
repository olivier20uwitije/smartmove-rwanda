import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, Phone, User } from 'lucide-react';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import PasswordInput from '../../components/common/PasswordInput';
import ErrorMessage from '../../components/common/ErrorMessage';
import AuthLayout from '../../components/layout/AuthLayout';
import useAuth from '../../hooks/useAuth';
import { validateAccountForm } from '../../utils/validators';
import '../../styles/pages/register-passenger.css';

const INITIAL_FORM = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
  terms: false,
};

export default function RegisterPassenger() {
  const { registerPassenger } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validateAccountForm(form);

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError('');
    setSubmitting(true);
    try {
      const session = await registerPassenger({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        acceptTerms: form.terms,
      });
      navigate(session.redirectTo || '/dashboard', { replace: true });
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your passenger account"
      subtitle="Book intercity trips and keep every ticket and payment in one place."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-secondary-600 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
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
          label="Email address"
          type="email"
          icon={Mail}
          placeholder="you@example.com"
          autoComplete="email"
          required
          value={form.email}
          onChange={(event) => updateField('email', event.target.value)}
          error={errors.email}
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
          {submitting ? 'Creating account...' : 'Create passenger account'}
        </Button>
      </form>

      <p className="mt-4 text-center text-xs text-primary-400">
        Need a staff or company account?{' '}
        <Link to="/register" className="font-semibold text-secondary-600 hover:underline">
          Choose another account type
        </Link>
        .
      </p>
    </AuthLayout>
  );
}
