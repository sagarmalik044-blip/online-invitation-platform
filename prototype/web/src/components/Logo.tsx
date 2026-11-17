/**
 * The InvitationHub lockup: a small monogram (an envelope flap with a spark of light above its point; no
 * religious symbol) and the wordmark in the headline font, "Hub" picked out in the accent colour.
 * The 3D opening uses the same split of the name (brand.wordA / brand.wordB in content).
 */
export function Monogram({ size = 30 }: { size?: number }) {
  return (
    <svg className="monogram" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="15" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" />
      <path d="M8.2 12.6 L16 18.6 L23.8 12.6" fill="none" stroke="var(--accent)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.2 12.6 V 21.4 H 23.8 V 12.6" fill="none" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M16 5.6 C16.4 8 17 8.6 19.2 9 C17 9.4 16.4 10 16 12.4 C15.6 10 15 9.4 12.8 9 C15 8.6 15.6 8 16 5.6 Z" fill="var(--accent)" />
    </svg>
  );
}

export function Wordmark({ a, b }: { a: string; b: string }) {
  return (
    <span className="wordmark-text" aria-hidden="true">
      {a}
      <span className="wm-b">{b}</span>
    </span>
  );
}
