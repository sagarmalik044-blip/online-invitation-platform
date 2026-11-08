import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/utils';

export default function robots(): MetadataRoute.Robots {
  const origin = new URL(absoluteUrl('/')).origin;

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/dashboard/',
          '/studio/',
          '/checkin/',
          '/i/',
          '/login',
          '/signup'
        ]
      }
    ],
    sitemap: absoluteUrl('/sitemap.xml'),
    host: origin
  };
}
