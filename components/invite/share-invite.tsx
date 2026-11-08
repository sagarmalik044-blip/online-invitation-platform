'use client';

import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { toast } from 'sonner';

export function ShareInvite({
  url,
  message,
  className = '',
  label = 'Share the invite',
  iconOnly = false
}: {
  url: string;
  message: string;
  className?: string;
  label?: string;
  iconOnly?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const shareData = { title: 'A living invitation from Katha', text: message, url };
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share(shareData);
        return;
      }
    } catch {
      // user dismissed — fall through to copy
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Invitation link copied');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.error('Could not copy the link');
    }
  }

  return (
    <button type="button" onClick={share} className={className} aria-label={label}>
      {copied ? <Check aria-hidden className="h-4 w-4" /> : <Share2 aria-hidden className="h-4 w-4" />}
      {iconOnly ? null : <span>{copied ? 'Link copied' : label}</span>}
    </button>
  );
}
