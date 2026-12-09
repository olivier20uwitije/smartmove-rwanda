import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, FileText, Lock, Mail, MapPin, Phone, User } from 'lucide-react';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import Textarea from '../../components/common/Textarea';
import PasswordInput from '../../components/common/PasswordInput';
import ErrorMessage from '../../components/common/ErrorMessage';
import AuthLayout from '../../components/layout/AuthLayout';
import useAuth from '../../hooks/useAuth';
import { validateAccountForm } from '../../utils/validators';
import '../../styles/pages/register-company.css';

const INITIAL_FORM = {
  ownerFullName: '',
  ownerEmail: '',
  ownerPhone: '',
  password: '',
  confirmPassword: '',
  companyName: '',
  registrationNumber: '',
  companyEmail: '',
  companyPhone: '',
  companyAddress: '',
  companyDescription: '',
  supportingInformation: '',
  terms: false,
};

function validate(form) {
  const accountErrors = validateAccountForm({
    fullName: form.ownerFullName,
    email: form.ownerEmail,
    phone: form.ownerPhone,
    password: form.password,
    confirmPassword: form.confirmPassword,
    terms: form.terms,
  });

  const errors = { ...accountErrors };

  if (!form.companyName.trim()) {
    errors.companyName = 'Enter your company name.';
  }
  if (!form.registrationNumber.trim()) {
    errors.registrationNumber = 'Enter the registration number.';
  }
  if (!form.companyEmail.trim()) {
    errors.companyEmail = 'Enter the company email address.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.companyEmail.trim())) {
    errors.companyEmail = 'Enter a valid company email address.';
  }
  if (!form.companyPhone.trim()) {
    errors.companyPhone = 'Enter the company phone number.';
  } else if (!/^\+?[0-9\s-]{9,15}$/.test(form.companyPhone.trim())) {
    errors.companyPhone = 'Enter a valid company phone number.';
  }
  if (!form.companyAddress.trim()) {
    errors.companyAddress = 'Enter the company address.';
  } else if (form.companyAddress.trim().length < 5) {
    errors.companyAddress = 'Enter at least 5 characters.';
  }

  return errors;
}

export default function RegisterCompany() {
  const { registerCompany } = useAuth();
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
    const nextErrors = validate(form);

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError('');
    setSubmitting(true);
    try {
      const result = await registerCompany({
        ownerFullName: form.ownerFullName.trim(),
        ownerEmail: form.ownerEmail.trim(),
        ownerPhone: form.ownerPhone.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        companyName: form.companyName.trim(),
        registrationNumber: form.registrationNumber.trim(),
        companyEmail: form.companyEmail.trim(),
        companyPhone: form.companyPhone.trim(),
        companyAddress: form.companyAddress.trim(),
        companyDescription: form.companyDescription.trim(),
        supportingInformation: form.supportingInformation.trim(),
        acceptTerms: form.terms,
      });

      navigate('/register/pending', {
        replace: true,
        state: {
          companyName: result.application?.companyName || form.companyName.trim(),
          ownerEmail: form.ownerEmail.trim(),
        },
      });
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Apply as a transport company"
      subtitle="Submit your company details for SmartMove review. You can sign in and manage operations once approved."
      footer={
        <>
          Already approved?{' '}
          <Link to="/login" className="font-semibold text-secondary-600 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {formError && (
        <ErrorMessage title="Could not submit application" message={formError} className="mb-4" />
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <section className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-primary-400">
            Owner account
          </h2>

          <Input
            label="Owner full name"
            icon={User}
            placeholder="e.g. Eric Mugisha"
            autoComplete="name"
            required
            value={form.ownerFullName}
            onChange={(event) => updateField('ownerFullName', event.target.value)}
            error={errors.fullName}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Owner email"
              type="email"
              icon={Mail}
              placeholder="owner@company.rw"
              autoComplete="email"
              required
              value={form.ownerEmail}
              onChange={(event) => updateField('ownerEmail', event.target.value)}
              error={errors.email}
            />
            <Input
              label="Owner phone"
              type="tel"
              icon={Phone}
              placeholder="+250 7XX XXX XXX"
              autoComplete="tel"
              required
              value={form.ownerPhone}
              onChange={(event) => updateField('ownerPhone', event.target.value)}
              error={errors.phone}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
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
          </div>
        </section>

        <section className="space-y-4 border-t border-primary-100 pt-5">
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-primary-400">
            Company details
          </h2>

          <Input
            label="Company name"
            icon={Building2}
            placeholder="e.g. Kigali Express Ltd"
            required
            value={form.companyName}
            onChange={(event) => updateField('companyName', event.target.value)}
            error={errors.companyName}
          />

          <Input
            label="Company registration number"
            icon={FileText}
            placeholder="RDB registration number"
            required
            value={form.registrationNumber}
            onChange={(event) => updateField('registrationNumber', event.target.value)}
            error={errors.registrationNumber}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Company email"
              type="email"
              icon={Mail}
              placeholder="info@company.rw"
              required
              value={form.companyEmail}
              onChange={(event) => updateField('companyEmail', event.target.value)}
              error={errors.companyEmail}
            />
            <Input
              label="Company phone"
              type="tel"
              icon={Phone}
              placeholder="+250 2XX XXX XXX"
              required
              value={form.companyPhone}
              onChange={(event) => updateField('companyPhone', event.target.value)}
              error={errors.companyPhone}
            />
          </div>

          <Input
            label="Company address"
            icon={MapPin}
            placeholder="Street, sector, district"
            required
            value={form.companyAddress}
            onChange={(event) => updateField('companyAddress', event.target.value)}
            error={errors.companyAddress}
          />

          <Textarea
            label="Company description"
            rows={3}
            placeholder="Tell us about your operations, fleet size and routes."
            value={form.companyDescription}
            onChange={(event) => updateField('companyDescription', event.target.value)}
          />

          <Textarea
            label="Supporting information"
            rows={3}
            placeholder="Reference any RDB certificate, operating licence or documents you can provide."
            value={form.supportingInformation}
            onChange={(event) => updateField('supportingInformation', event.target.value)}
          />
        </section>

        <div>
          <label className="flex cursor-pointer items-start gap-2 text-xs leading-5 text-primary-600">
            <input
              type="checkbox"
              checked={form.terms}
              onChange={(event) => updateField('terms', event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-primary-300 text-secondary-500 focus:ring-secondary-500/30"
            />
            <span>I confirm the information is accurate and agree to the SmartMove terms.</span>
          </label>
          {errors.terms && <p className="mt-1 text-xs font-medium text-red-600">{errors.terms}</p>}
        </div>

        <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
          {submitting ? 'Submitting application...' : 'Submit company application'}
        </Button>
      </form>
    </AuthLayout>
  );
}
