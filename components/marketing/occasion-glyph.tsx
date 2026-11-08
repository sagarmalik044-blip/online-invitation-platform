import type { OccasionId } from '@/lib/templates';

export function OccasionGlyph({ occasion, className = '' }: { occasion: OccasionId; className?: string }) {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.1,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const
  };
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className} {...common}>
      {occasion === 'wedding' ? (
        <>
          <path d="M12 56V28C12 17 21 8 32 8s20 9 20 20v28" />
          <path d="M20 56V30c0-7 5-12 12-12s12 5 12 12v26" opacity="0.45" />
          <circle cx="27" cy="35" r="5" />
          <circle cx="37" cy="35" r="5" />
          <path d="M32 56v-7" />
          <path d="M8 56h48" opacity="0.5" />
        </>
      ) : null}
      {occasion === 'nikah' ? (
        <>
          <path d="M32 8l6 18 18 6-18 6-6 18-6-18-18-6 18-6z" />
          <path d="M32 19l3 10 10 3-10 3-3 10-3-10-10-3 10-3z" opacity="0.45" />
          <circle cx="32" cy="32" r="3.5" />
          <path d="M8 56h48" opacity="0.35" />
        </>
      ) : null}
      {occasion === 'engagement' ? (
        <>
          <circle cx="26" cy="30" r="13" />
          <circle cx="40" cy="34" r="13" opacity="0.6" />
          <path d="M31 21l5 5 5-5" />
          <path d="M12 56h40" opacity="0.35" />
          <path d="M46 12l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" opacity="0.6" />
        </>
      ) : null}
      {occasion === 'birthday' ? (
        <>
          <path d="M14 34h36v20H14z" />
          <path d="M14 44c5 5 10 5 15 0s10-5 15 0 10 5 6 0" opacity="0.55" />
          <path d="M20 34v-7h24v7" />
          <path d="M32 22v-7" />
          <path d="M32 10c4 3 4 7 0 9-4-2-4-6 0-9z" />
          <path d="M10 54h44" opacity="0.3" />
        </>
      ) : null}
      {occasion === 'anniversary' ? (
        <>
          <path d="M40 15a19 19 0 1 0 0 34 15 15 0 0 1 0-34z" />
          <path d="M49 17l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" opacity="0.65" />
          <circle cx="20" cy="20" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="51" cy="40" r="1.2" fill="currentColor" stroke="none" opacity="0.5" />
          <path d="M12 56h40" opacity="0.3" />
        </>
      ) : null}
      {occasion === 'baby-shower' ? (
        <>
          <path d="M15 38c0-7 6-12 13-12h8c7 0 13 5 13 12v3H15z" />
          <path d="M23 26c0-6 4-10 9-10s9 4 9 10" opacity="0.55" />
          <circle cx="32" cy="42" r="2" />
          <path d="M46 17l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" opacity="0.65" />
          <path d="M12 56h40" opacity="0.3" />
        </>
      ) : null}
      {occasion === 'housewarming' ? (
        <>
          <path d="M16 56V26l16-12 16 12v30" />
          <path d="M25 56V38c0-4 3-7 7-7s7 3 7 7v18" opacity="0.5" />
          <path d="M31 31c2-5 7-7 12-7-1 5-5 8-12 7z" />
          <circle cx="48" cy="16" r="2" fill="currentColor" stroke="none" opacity="0.5" />
          <path d="M8 56h48" opacity="0.35" />
        </>
      ) : null}
      {occasion === 'corporate' ? (
        <>
          <path d="M12 12h40v40H12z" opacity="0.35" />
          <path d="M22 42V30M32 42V20M42 42V34" />
          <circle cx="32" cy="14" r="1.5" fill="currentColor" stroke="none" />
          <path d="M8 8h48v48H8z" opacity="0.18" />
        </>
      ) : null}
    </svg>
  );
}
