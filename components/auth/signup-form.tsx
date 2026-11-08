'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label, FieldError, FieldHint } from '@/components/ui/field';
import { toast } from 'sonner';

type Errors = Record<string, string[] | undefined>;

export function SignupForm({
  template,
  eventType,
  plan,
  callbackUrl
}: {
  template?: string;
  eventType?: string;
  plan?: string;
  callbackUrl?: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [generalError, setGeneralError] = useState('');

  function update(field: keyof typeof form) {
    return (event: React.ChangeEvent<HTMLInputElement>) => {
      setForm((value) => ({ ...value, [field]: event.target.value }));
      setErrors((value) => ({ ...value, [field]: undefined }));
    };
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setErrors({});
    setGeneralError('');

    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (data?.details && typeof data.details === 'object') {
          setErrors(data.details as Errors);
        }
        setGeneralError(data?.error || 'We could not create the account. Please check the details.');
        setLoading(false);
        return;
      }

      const result = await signIn('credentials', {
        email: form.email,
        password: form.password,
        redirect: false
      });
      if (!result || result.error) {
        toast.success('Account created. Please sign in.');
        router.push('/login?callbackUrl=' + encodeURIComponent(callbackUrl ?? '/dashboard'));
        return;
      }

      toast.success('Your studio is ready.');
      const destination =
        callbackUrl ||
        `/dashboard/events/new${template ? `?template=${encodeURIComponent(template)}` : ''}${
          eventType ? `${template ? '&' : '?'}type=${encodeURIComponent(eventType)}` : ''
        }${plan ? `${template || eventType ? '&' : '?'}plan=${encodeURIComponent(plan)}` : ''}`;
      router.push(destination);
      router.refresh();
    } catch {
      setGeneralError('Something went wrong on the way. Please try again.');
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <Label htmlFor="name">Your name</Label>
        <input
          id="name"
          name="name"
          autoComplete="name"
          required
          className="input"
          placeholder="Meher Kapoor"
          value={form.name}
          onChange={update('name')}
        />
        <FieldError>{errors.name?.[0]}</FieldError>
      </div>

      <div>
        <Label htmlFor="email">Email address</Label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="input"
          placeholder="you@yourdomain.com"
          value={form.email}
          onChange={update('email')}
        />
        <FieldError>{errors.email?.[0]}</FieldError>
      </div>

      <div>
        <Label htmlFor="phone" hint="Optional">Phone number</Label>
        <input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          className="input"
          placeholder="+91 98765 43210"
          value={form.phone}
          onChange={update('phone')}
        />
        <FieldError>{errors.phone?.[0]}</FieldError>
        <FieldHint>Only used for support and, if you choose, event notifications.</FieldHint>
      </div>

      <div>
        <Label htmlFor="password" hint="8+ characters, one number">Password</Label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            minLength={8}
            className="input pr-12"
            placeholder="Make it a good one"
            value={form.password}
            onChange={update('password')}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center text-ink-faint hover:text-ink"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <FieldError>{errors.password?.[0]}</FieldError>
      </div>

      <FieldError>{generalError}</FieldError>

      <Button type="submit" variant="vermilion" size="lg" className="w-full" loading={loading}>
        {loading ? 'Making your studio…' : 'Create my studio'}
        {!loading ? <ArrowRight className="h-4 w-4" /> : null}
      </Button>

      <div className="flex flex-wrap gap-x-4 gap-y-1.5 font-mono text-[8px] uppercase leading-relaxed tracking-[0.09em] text-ink-faint">
        {['No card needed', '25 guests free', 'Your data is yours'].map((item) => (
          <span key={item} className="flex items-center gap-1.5">
            <Check className="h-2.5 w-2.5 text-sage" /> {item}
          </span>
        ))}
      </div>

      <p className="text-[10px] leading-relaxed text-ink-faint">
        By creating an account you agree to our{' '}
        <Link href="/legal/terms" className="underline decoration-line underline-offset-2 hover:text-ink">terms</Link>{' '}
        and{' '}
        <Link href="/legal/privacy" className="underline decoration-line underline-offset-2 hover:text-ink">privacy note</Link>.
      </p>
    </form>
  );
}
