import Link from 'next/link';
import { cn } from '@/lib/utils';

type Variant = 'solid' | 'vermilion' | 'outline' | 'paper' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

const variantClass: Record<Variant, string> = {
  solid: '',
  vermilion: 'btn-vermilion',
  outline: 'btn-outline',
  paper: 'btn-paper',
  ghost: 'btn-ghost'
};

const sizeClass: Record<Size, string> = {
  sm: 'btn-sm',
  md: '',
  lg: 'btn-lg'
};

export function buttonClass(variant: Variant = 'solid', size: Size = 'md', className?: string) {
  return cn('btn', variantClass[variant], sizeClass[size], className);
}

export function BrandLink({
  href,
  children,
  variant = 'solid',
  size = 'md',
  className,
  target,
  rel
}: {
  href: string;
  children: React.ReactNode;
  variant?: Variant;
  size?: Size;
  className?: string;
  target?: string;
  rel?: string;
}) {
  return (
    <Link
      href={href}
      target={target}
      rel={rel ?? (target === '_blank' ? 'noreferrer' : undefined)}
      className={buttonClass(variant, size, className)}
    >
      {children}
    </Link>
  );
}

// A clearer name for the same link-styled-as-button primitive.
export const ButtonLink = BrandLink;
