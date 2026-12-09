import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import ErrorMessage from '../../components/common/ErrorMessage';
import AuthLayout from '../../components/layout/AuthLayout';
import * as authService from '../../services/auth.service';
import '../../styles/pages/forgot-password.css';

export default function ForgotPassword() {
  const [identifier, setIdentifier] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();

    if (!identifier.trim()) {
      setFieldError('Enter your email address or phone number.');
      return;
    }

    setFieldError('');
    setFormError('');
    setSubmitting(true);
    try {
      const data = await authService.forgotPassword({ identifier: identifier.trim() });
      setResult(data);
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter the email address or phone number linked to your SmartMove account."
      footer={
        <>
          Remembered your password?{' '}
          <Link to="/login" className="font-semibold text-secondary-600 hover:underline">
            Back to sign in
          </Link>
        </>
      }
    >
      {formError && <ErrorMessage title="Request failed" message={formError} className="mb-4" />}

      {result ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            <p className="text-sm leading-6 text-emerald-800">
              If an active account matches those details, a reset link has been generated. In
              production it is delivered by email or SMS.
            </p>
          </div>

          {result.resetPath ? (
            <div className="rounded-2xl border border-primary-100 bg-surface-muted p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-primary-400">
                Development reset link
              </p>
              <p className="mt-2 break-all rounded-lg bg-white px-3 py-2 text-xs text-primary-500 ring-1 ring-primary-100">
                {result.resetPath}
              </p>
              <Button to={result.resetPath} variant="primary" className="mt-3 w-full">
                Continue to reset form
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <p className="text-sm leading-6 text-primary-500">
              Check your inbox for the reset link. It expires shortly, so use it soon.
            </p>
          )}

          <Button variant="outline" className="w-full" onClick={() => setResult(null)}>
            Send another request
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Email or phone"
            icon={Mail}
            placeholder="you@example.com or 07XX XXX XXX"
            autoComplete="username"
            required
            value={identifier}
            onChange={(event) => {
              setIdentifier(event.target.value);
              setFieldError('');
              setFormError('');
            }}
            error={fieldError}
          />

          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            {submitting ? 'Generating reset link...' : 'Send reset link'}
          </Button>
        </form>
      )}

      <p className="mt-5 text-center text-xs leading-5 text-primary-400">
        For security, we never reveal whether an account exists.
      </p>
    </AuthLayout>
  );
}
