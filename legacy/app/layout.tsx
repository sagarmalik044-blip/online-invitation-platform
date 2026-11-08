import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Vivaah 3D — Cinematic Invitations',
  description: 'Luxury 3D animated invitations: buy, customize, share per-guest links.',
  openGraph: {
    title: 'Vivaah 3D — Cinematic Invitations',
    description: 'A Pixar-grade 3D invitation for your big day.',
    type: 'website'
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#141010" />
      </head>
      <body className="bg-luxury-ink text-luxury-ivory">{children}</body>
    </html>
  );
}
