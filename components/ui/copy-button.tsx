'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './button';

export function CopyButton({
  value,
  label = 'Copy link',
  copiedLabel = 'Copied',
  variant = 'outline',
  size = 'sm',
  className
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  variant?: 'solid' | 'vermilion' | 'outline' | 'paper' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      toast.success('Copied to clipboard');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.error('Could not copy. Select the link and copy manually.');
    }
  }

  return (
    <Button type="button" onClick={copy} variant={variant} size={size} className={className}>
      {copied ? <Check aria-hidden className="h-3.5 w-3.5" /> : <Copy aria-hidden className="h-3.5 w-3.5" />}
      {copied ? copiedLabel : label}
    </Button>
  );
}
