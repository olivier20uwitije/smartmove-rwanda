import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, KeyRound, Lock } from 'lucide-react';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import PasswordInput from '../../components/common/PasswordInput';
import ErrorMessage from '../../components/common/ErrorMessage';
import AuthLayout from '../../components/layout/AuthLayout';
import * as authService from '../../services/auth.service';
import '../../styles/pages/reset-password.css';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({
    token: searchParams.get('token') || '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};

    if (!form.token.trim()) {
      nextErrors.token = 'Enter the reset token from your link.';
    } else if (form.token.trim().length < 32) {
      nextErrors.token = 'This reset token looks incomplete.';
    }

    if (!form.password || form.password.length < 8) {
      nextErrors.password = 'Use at least 8 characters.';
    }

    if (form.password !== form.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError('');
    setSubmitting(true);
    try {
      await authService.resetPassword({
        token: form.token.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      setDone(true);
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <AuthLayout
        title="Password updated"
        subtitle="Your password was changed and existing sessions were signed out."
      >
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <p className="text-sm leading-6 text-emerald-800">
            Sign in with your new password to continue to your workspace.
          </p>
        </div>
        <Button to="/login" variant="primary" className="mt-5 w-full">
          Go to sign in
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Enter and confirm a new password for your SmartMove account."
      footer={
        <>
          Need a new link?{' '}
          <Link to="/forgot-password" className="font-semibold text-secondary-600 hover:underline">
            Request another reset
          </Link>
        </>
      }
    >
      {formError && (
        <ErrorMessage title="Could not reset password" message={formError} className="mb-4" />
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {!searchParams.get('token') && (
          <Input
            label="Reset token"
            icon={KeyRound}
            placeholder="Paste the token from your reset link"
            required
            value={form.token}
            onChange={(event) => updateField('token', event.target.value)}
            error={errors.token}
            hint="The token is the long value after ?token= in your reset link."
          />
        )}

        <PasswordInput
          label="New password"
          icon={Lock}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={(event) => updateField('password', event.target.value)}
          error={errors.password}
        />

        <PasswordInput
          label="Confirm new password"
          icon={Lock}
          placeholder="Re-enter your new password"
          autoComplete="new-password"
          required
          value={form.confirmPassword}
          onChange={(event) => updateField('confirmPassword', event.target.value)}
          error={errors.confirmPassword}
        />

        <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
          {submitting ? 'Updating password...' : 'Update password'}
        </Button>
      </form>
    </AuthLayout>
  );
}
