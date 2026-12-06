import { useEffect, useState } from 'react';

/**
 * A QR code (the shagun UPI QR, FR-GIFT-02; a guest's link, FR-INV-07) drawn as an SVG from the dark modules that
 * `qrcode-generator` (MIT, no dependencies, pinned in package.json) computes. The library is loaded on demand, so it
 * never adds to the invitation's first load (NFR-PF-05). Text is encoded as UTF-8; error correction level M; the
 * quiet zone is four modules wide (ISO/IEC 18004).
 */
export async function qrModules(text: string): Promise<{ n: number; d: string }> {
  const { default: qrcode } = await import('qrcode-generator');
  qrcode.stringToBytes = (s: string) => Array.from(new TextEncoder().encode(s));
  const q = qrcode(0, 'M');
  q.addData(text, 'Byte');
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return { n, d };
}

const QUIET = 4;

export function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
  const [qr, setQr] = useState<{ n: number; d: string; text: string } | null>(null);
  useEffect(() => {
    let live = true;
    qrModules(text)
      .then((v) => live && setQr({ ...v, text }))
      .catch(() => live && setQr(null));
    return () => {
      live = false;
    };
  }, [text]);
  const size = (qr?.n ?? 21) + QUIET * 2;
  return (
    <svg className={className} viewBox={`${-QUIET} ${-QUIET} ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" data-qr={qr?.text === text ? 'ready' : 'loading'}>
      <rect x={-QUIET} y={-QUIET} width={size} height={size} fill="#fff" />
      {qr?.text === text && <path d={qr.d} fill="#000" />}
    </svg>
  );
}
