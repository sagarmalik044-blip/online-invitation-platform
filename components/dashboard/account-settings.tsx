'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Mail,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { FieldError, FieldHint, Label } from '@/components/ui/field';
import { PageHeader } from '@/components/dashboard/page-header';
import { Panel } from '@/components/dashboard/panel';
import { cn, initials } from '@/lib/utils';

type AccountUser = {
  name: string;
  email: string;
  phone: string | null;
  role: string;
  createdAt: string;
};

type Stats = {
  events: number;
  guests: number;
  wishes: number;
  paidEvents: number;
};

function passwordScore(value: string) {
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/[0-9]/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  return Math.min(score, 4);
}

export function AccountSettings({ user, stats }: { user: AccountUser; stats: Stats }) {
  const router = useRouter();
  const { update } = useSession();

  const [profile, setProfile] = useState({
    name: user.name,
    phone: user.phone ?? ''
  });
  const [profileErrors, setProfileErrors] = useState<Record<string, string[] | undefined>>({});
  const [profileBusy, setProfileBusy] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string[] | undefined>>({});
  const [passwordBusy, setPasswordBusy] = useState(false);
  const strength = passwordScore(passwords.newPassword);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileErrors({});
    setProfileBusy(true);
    try {
      const response = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profile.name,
          phone: profile.phone.trim() ? profile.phone.trim() : null
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (payload?.details) setProfileErrors(payload.details);
        throw new Error(payload?.error || 'Could not save your profile.');
      }
      await update?.({ name: payload.user.name });
      router.refresh();
      toast.success('Profile updated.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save your profile.');
    } finally {
      setProfileBusy(false);
    }
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordErrors({});

    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordErrors({ confirmPassword: ['The two passwords do not match.'] });
      return;
    }

    setPasswordBusy(true);
    try {
      const response = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (payload?.details) setPasswordErrors(payload.details);
        throw new Error(payload?.error || 'Could not change your password.');
      }
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password changed.', {
        description: 'Use your new password the next time you sign in.'
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not change your password.');
    } finally {
      setPasswordBusy(false);
    }
  }

  return (
    <div className="pb-16">
      <PageHeader
        eyebrow="Your account"
        title="Account settings"
        description="The person behind the celebrations. Keep your details current, and your password something only you know."
        actions={
          <ButtonLink href="/dashboard/billing" variant="outline">
            <CreditCard className="h-3.5 w-3.5" /> Billing
          </ButtonLink>
        }
      />

      <div className="grid items-start gap-5 px-4 py-6 md:px-7 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Panel eyebrow="Profile" title="How we know you">
            <form onSubmit={saveProfile} className="space-y-4">
              <div className="flex items-center gap-3 border-b border-line pb-4">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-ink font-mono text-sm text-paper-light">
                  {initials(profile.name || user.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-xl leading-tight tracking-[-0.03em]">
                    {profile.name || user.name}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[8px] uppercase tracking-[0.1em] text-ink-faint">
                    {user.role === 'ADMIN' ? 'Katha admin' : 'Host'} · joined {new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(user.createdAt))}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="account-name">Full name</Label>
                  <input
                    id="account-name"
                    value={profile.name}
                    onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))}
                    className="input"
                    autoComplete="name"
                    required
                  />
                  <FieldError>{profileErrors.name?.[0]}</FieldError>
                </div>
                <div>
                  <Label htmlFor="account-phone" hint="For WhatsApp updates">
                    Phone
                  </Label>
                  <input
                    id="account-phone"
                    value={profile.phone}
                    onChange={(event) => setProfile((current) => ({ ...current, phone: event.target.value }))}
                    className="input"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+91 98765 43210"
                  />
                  <FieldError>{profileErrors.phone?.[0]}</FieldError>
                </div>
              </div>

              <div>
                <Label htmlFor="account-email" hint="Contact us to change this">
                  Email
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                  <input
                    id="account-email"
                    value={user.email}
                    readOnly
                    className="input cursor-not-allowed bg-paper-deep/50 pl-10 text-ink-faint"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <p className="max-w-sm text-[10.5px] leading-relaxed text-ink-faint">
                  Your name appears on invitations and check-in records. Your phone is never shown publicly.
                </p>
                <Button type="submit" variant="vermilion" loading={profileBusy}>
                  Save profile
                </Button>
              </div>
            </form>
          </Panel>

          <Panel eyebrow="Security" title="Change your password">
            <form onSubmit={changePassword} className="space-y-4">
              <div>
                <Label htmlFor="current-password">Current password</Label>
                <input
                  id="current-password"
                  type="password"
                  value={passwords.currentPassword}
                  onChange={(event) =>
                    setPasswords((current) => ({ ...current, currentPassword: event.target.value }))
                  }
                  className="input"
                  autoComplete="current-password"
                  required
                />
                <FieldError>{passwordErrors.currentPassword?.[0]}</FieldError>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="new-password">New password</Label>
                  <input
                    id="new-password"
                    type="password"
                    value={passwords.newPassword}
                    onChange={(event) =>
                      setPasswords((current) => ({ ...current, newPassword: event.target.value }))
                    }
                    className="input"
                    autoComplete="new-password"
                    required
                  />
                  <div className="mt-2 flex gap-1" aria-hidden>
                    {[0, 1, 2, 3].map((index) => (
                      <span
                        key={index}
                        className={cn(
                          'h-1 flex-1',
                          strength > index
                            ? strength >= 3
                              ? 'bg-sage'
                              : 'bg-marigold'
                            : 'bg-paper-deep'
                        )}
                      />
                    ))}
                  </div>
                  <FieldHint>
                    {passwords.newPassword
                      ? strength >= 3
                        ? 'Good — a long password with numbers and symbols is hard to guess.'
                        : 'Use 12+ characters, a number and a symbol for a stronger password.'
                      : 'At least 8 characters, with a letter and a number.'}
                  </FieldHint>
                  <FieldError>{passwordErrors.newPassword?.[0]}</FieldError>
                </div>
                <div>
                  <Label htmlFor="confirm-password">Repeat new password</Label>
                  <input
                    id="confirm-password"
                    type="password"
                    value={passwords.confirmPassword}
                    onChange={(event) =>
                      setPasswords((current) => ({ ...current, confirmPassword: event.target.value }))
                    }
                    className="input"
                    autoComplete="new-password"
                    required
                  />
                  {passwords.confirmPassword && passwords.confirmPassword === passwords.newPassword ? (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] text-[#53604A]">
                      <CheckCircle2 className="h-3 w-3" /> Passwords match
                    </p>
                  ) : null}
                  <FieldError>{passwordErrors.confirmPassword?.[0]}</FieldError>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <p className="inline-flex max-w-sm items-center gap-1.5 text-[10.5px] leading-relaxed text-ink-faint">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-sage" />
                  Passwords are hashed with scrypt. We can never see your password.
                </p>
                <Button type="submit" variant="solid" loading={passwordBusy}>
                  <KeyRound className="h-3.5 w-3.5" /> Update password
                </Button>
              </div>
            </form>
          </Panel>
        </div>

        <aside className="space-y-4">
          <section className="border border-line bg-ink p-5 text-paper-light">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-paper/50">Your studio</p>
                <p className="mt-2 font-display text-2xl leading-tight tracking-[-0.03em]">
                  {stats.events} {stats.events === 1 ? 'event' : 'events'}
                </p>
              </div>
              <Sparkles className="h-4 w-4 text-marigold" />
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-paper/15 pt-4">
              <div>
                <p className="font-display text-xl tabular-nums leading-none">{stats.guests}</p>
                <p className="mt-1 font-mono text-[6.5px] uppercase tracking-[0.1em] text-paper/45">Guests</p>
              </div>
              <div>
                <p className="font-display text-xl tabular-nums leading-none">{stats.wishes}</p>
                <p className="mt-1 font-mono text-[6.5px] uppercase tracking-[0.1em] text-paper/45">Wishes</p>
              </div>
              <div>
                <p className="font-display text-xl tabular-nums leading-none">{stats.paidEvents}</p>
                <p className="mt-1 font-mono text-[6.5px] uppercase tracking-[0.1em] text-paper/45">Paid</p>
              </div>
            </div>
            <ButtonLink href="/dashboard/events/new" variant="paper" size="sm" className="mt-4 w-full">
              Start a new celebration
            </ButtonLink>
          </section>

          <Panel eyebrow="Shortcuts" title="Your Katha">
            <ul className="space-y-1">
              <li>
                <Link href="/dashboard/events" className="flex items-center gap-2.5 border-b border-line py-2.5 text-[11.5px] transition-colors hover:text-vermilion">
                  <CalendarDays className="h-3.5 w-3.5 text-ink-faint" /> All events
                  <ArrowUpRight className="ml-auto h-3 w-3 text-ink-faint" />
                </Link>
              </li>
              <li>
                <Link href="/dashboard/billing" className="flex items-center gap-2.5 border-b border-line py-2.5 text-[11.5px] transition-colors hover:text-vermilion">
                  <CreditCard className="h-3.5 w-3.5 text-ink-faint" /> Plans & invoices
                  <ArrowUpRight className="ml-auto h-3 w-3 text-ink-faint" />
                </Link>
              </li>
              <li>
                <Link href="/faq" className="flex items-center gap-2.5 border-b border-line py-2.5 text-[11.5px] transition-colors hover:text-vermilion">
                  <UserRound className="h-3.5 w-3.5 text-ink-faint" /> Help & FAQ
                  <ArrowUpRight className="ml-auto h-3 w-3 text-ink-faint" />
                </Link>
              </li>
              <li>
                <a href="mailto:hello@katha.events" className="flex items-center gap-2.5 py-2.5 text-[11.5px] transition-colors hover:text-vermilion">
                  <Mail className="h-3.5 w-3.5 text-ink-faint" /> hello@katha.events
                  <ArrowUpRight className="ml-auto h-3 w-3 text-ink-faint" />
                </a>
              </li>
            </ul>
            <p className="mt-3 flex items-center gap-1.5 border-t border-line pt-3 font-mono text-[7px] uppercase tracking-[0.1em] text-ink-faint">
              <Users className="h-3 w-3" /> Reply within one working day
            </p>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
