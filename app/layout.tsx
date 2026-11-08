import type { Metadata, Viewport } from 'next';
import { Fraunces, IBM_Plex_Mono, Manrope, Tiro_Devanagari_Hindi } from 'next/font/google';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { Providers } from '@/components/providers';
import { SITE } from '@/lib/utils';

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap'
});

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
  display: 'swap'
});

const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap'
});

const devanagari = Tiro_Devanagari_Hindi({
  subsets: ['devanagari', 'latin'],
  weight: '400',
  variable: '--font-devanagari',
  display: 'swap'
});

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || process.env.APP_URL || 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: 'Katha — The living invitation for every celebration',
    template: '%s · Katha'
  },
  description: SITE.description,
  applicationName: 'Katha',
  manifest: '/manifest.webmanifest',
  keywords: [
    'digital invitation',
    'online invitation India',
    'wedding invitation website',
    'RSVP website',
    'nikah invitation',
    'birthday invitation',
    'baby shower invitation',
    'housewarming invitation',
    'event guest management',
    'digital invite India'
  ],
  authors: [{ name: 'Katha' }],
  creator: 'Katha',
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: baseUrl,
    siteName: 'Katha',
    title: 'Katha — The living invitation for every celebration',
    description: SITE.description
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Katha — The living invitation for every celebration',
    description: SITE.description
  },
  robots: {
    index: true,
    follow: true
  },
  referrer: 'origin-when-cross-origin'
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F6F0E4',
  colorScheme: 'light'
};

const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Katha',
  url: baseUrl,
  logo: `${baseUrl}/icon.svg`,
  description: SITE.description,
  email: SITE.email,
  areaServed: 'IN',
  sameAs: [SITE.socials.instagram, SITE.socials.linkedin]
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en-IN"
      className={`${fraunces.variable} ${manrope.variable} ${mono.variable} ${devanagari.variable}`}
    >
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:border focus:border-ink focus:bg-paper-light focus:px-4 focus:py-2 focus:text-sm"
        >
          Skip to content
        </a>
        <Providers>{children}</Providers>
        <Toaster />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
      </body>
    </html>
  );
}
