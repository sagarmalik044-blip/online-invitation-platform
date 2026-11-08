'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label, FieldError } from '@/components/ui/field';
import { toast } from 'sonner';

export function LoginForm({ callbackUrl = '/dashboard' }: { callbackUrl?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await signIn('credentials', {
        email,
        password,
        redirect: false,
        callbackUrl
      });
      if (!result || result.error) {
        setError('That email and password did not match. Check the details and try again.');
        setLoading(false);
        return;
      }
      toast.success('Welcome back.');
      router.push(callbackUrl);
      router.refresh();
    } catch {
      setError('We could not sign you in just now. Please try again.');
      setLoading(false);
    }
  }

  function useDemo() {
    setEmail('demo@katha.events');
    setPassword('demo1234');
    setError('');
  }

  return (
    <form onSubmit={submit} className="space-y-5">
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
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="password" hint={<Link href="mailto:hello@katha.events?subject=Password%20help" className="hover:text-vermilion">Forgot password?</Link>}>
          Password
        </Label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            className="input pr-12"
            placeholder="At least 8 characters"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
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
      </div>

      <FieldError>{error}</FieldError>

      <Button type="submit" variant="vermilion" size="lg" className="w-full" loading={loading}>
        {loading ? 'Signing in…' : 'Enter the studio'}
        {!loading ? <ArrowRight className="h-4 w-4" /> : null}
      </Button>

      {loading ? (
        <p className="flex items-center justify-center gap-2 font-mono text-[8px] uppercase tracking-[0.12em] text-ink-faint">
          <Loader2 className="h-3 w-3 animate-spin" /> Opening your events
        </p>
      ) : null}

      <button
        type="button"
        onClick={useDemo}
        className="w-full border border-dashed border-line px-4 py-3 text-left transition-colors hover:border-ink/40 hover:bg-paper-deep/40"
      >
        <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-vermilion">Try the demo studio</span>
        <span className="mt-1 block text-[11px] leading-relaxed text-ink-soft">
          Fill in the demo account — a wedding, a corporate dinner and a draft birthday are already waiting.
        </span>
      </button>

      <p className="font-mono text-[8px] leading-relaxed tracking-[0.08em] text-ink-faint">
        Demo: demo@katha.events · demo1234
      </p>
    </form>
  );
}
