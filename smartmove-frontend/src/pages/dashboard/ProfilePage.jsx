import { useState } from 'react';
import { LockKeyhole, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import * as dashboardService from '../../services/dashboard.service';
import * as authService from '../../services/auth.service';
import { formatDate, getInitials } from '../../utils/format';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import ErrorMessage from '../../components/common/ErrorMessage';
import '../../styles/pages/profile-page.css';

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [profile, setProfile] = useState({
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileNotice, setProfileNotice] = useState('');

  const [password, setPassword] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordNotice, setPasswordNotice] = useState('');

  async function saveProfile(event) {
    event.preventDefault();
    setProfileSaving(true);
    setProfileError('');
    setProfileNotice('');
    try {
      const result = await dashboardService.performAction('profile.update', profile);
      updateUser(result.user);
      setProfile((current) => ({ ...current, ...result.user }));
      setProfileNotice('Your profile has been updated.');
    } catch (requestError) {
      setProfileError(requestError.message);
    } finally {
      setProfileSaving(false);
    }
  }

  async function savePassword(event) {
    event.preventDefault();
    setPasswordError('');
    setPasswordNotice('');

    if (password.newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (password.newPassword !== password.confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setPasswordSaving(true);
    try {
      await authService.changePassword({
        currentPassword: password.currentPassword,
        newPassword: password.newPassword,
      });
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordNotice('Your password has been changed.');
    } catch (requestError) {
      setPasswordError(requestError.message);
    } finally {
      setPasswordSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">
          My profile
        </h1>
        <p className="mt-1 text-sm text-primary-500">
          Keep your contact details and password up to date.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1.4fr]">
        <section className="rounded-2xl border border-primary-100 bg-white p-5 shadow-card">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-900 font-display text-xl font-extrabold text-white">
              {getInitials(user?.fullName)}
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-bold text-primary-900">
                {user?.fullName}
              </h2>
              <p className="truncate text-sm text-primary-500">{user?.email}</p>
              <span className="mt-2 inline-flex rounded-full bg-secondary-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-secondary-700 ring-1 ring-inset ring-secondary-100">
                {user?.role?.label}
              </span>
            </div>
          </div>

          <dl className="mt-6 space-y-4 border-t border-primary-100 pt-5">
            <div className="flex items-start gap-3">
              <UserRound className="mt-0.5 h-4 w-4 text-primary-400" />
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-wide text-primary-400">
                  Account role
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-primary-800">
                  {user?.role?.label}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 text-primary-400" />
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-wide text-primary-400">
                  Email
                </dt>
                <dd className="mt-0.5 break-all text-sm font-semibold text-primary-800">
                  {user?.email}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 h-4 w-4 text-primary-400" />
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-wide text-primary-400">
                  Phone
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-primary-800">
                  {user?.phone || 'Not provided'}
                </dd>
              </div>
            </div>
            {user?.company?.name && (
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 text-primary-400" />
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-wide text-primary-400">
                    Company
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-primary-800">
                    {user.company.name}
                  </dd>
                </div>
              </div>
            )}
            {user?.createdAt && (
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 text-primary-400" />
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-wide text-primary-400">
                    Member since
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-primary-800">
                    {formatDate(user.createdAt)}
                  </dd>
                </div>
              </div>
            )}
          </dl>
        </section>

        <div className="space-y-5">
          <section className="rounded-2xl border border-primary-100 bg-white p-5 shadow-card">
            <h2 className="font-display text-base font-bold text-primary-900">Contact details</h2>
            <form onSubmit={saveProfile} className="mt-4 space-y-4">
              {profileError && <ErrorMessage title="Could not update profile" message={profileError} />}
              {profileNotice && (
                <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                  {profileNotice}
                </p>
              )}
              <Input
                label="Full name"
                value={profile.fullName}
                onChange={(event) => setProfile((current) => ({ ...current, fullName: event.target.value }))}
                required
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Email"
                  type="email"
                  value={profile.email}
                  onChange={(event) => setProfile((current) => ({ ...current, email: event.target.value }))}
                  required
                />
                <Input
                  label="Phone"
                  type="tel"
                  value={profile.phone}
                  onChange={(event) => setProfile((current) => ({ ...current, phone: event.target.value }))}
                />
              </div>
              <Button type="submit" disabled={profileSaving}>
                {profileSaving ? 'Saving...' : 'Save changes'}
              </Button>
            </form>
          </section>

          <section className="rounded-2xl border border-primary-100 bg-white p-5 shadow-card">
            <div className="flex items-center gap-2">
              <LockKeyhole className="h-4 w-4 text-primary-400" />
              <h2 className="font-display text-base font-bold text-primary-900">Change password</h2>
            </div>
            <form onSubmit={savePassword} className="mt-4 space-y-4">
              {passwordError && <ErrorMessage title="Could not change password" message={passwordError} />}
              {passwordNotice && (
                <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                  {passwordNotice}
                </p>
              )}
              <Input
                label="Current password"
                type="password"
                value={password.currentPassword}
                onChange={(event) =>
                  setPassword((current) => ({ ...current, currentPassword: event.target.value }))
                }
                required
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="New password"
                  type="password"
                  value={password.newPassword}
                  onChange={(event) =>
                    setPassword((current) => ({ ...current, newPassword: event.target.value }))
                  }
                  minLength={8}
                  required
                />
                <Input
                  label="Confirm new password"
                  type="password"
                  value={password.confirmPassword}
                  onChange={(event) =>
                    setPassword((current) => ({ ...current, confirmPassword: event.target.value }))
                  }
                  minLength={8}
                  required
                />
              </div>
              <Button type="submit" variant="outline" disabled={passwordSaving}>
                {passwordSaving ? 'Updating...' : 'Update password'}
              </Button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
