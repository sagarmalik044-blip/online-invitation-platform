import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Katha — Every celebration has a story',
    short_name: 'Katha',
    description:
      'One living invitation link for the invitation, RSVP, guest list, wishes, gifting and check-in. Built for every Indian celebration.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F6F0E4',
    theme_color: '#B83A2B',
    lang: 'en-IN',
    categories: ['events', 'lifestyle', 'productivity'],
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any'
      }
    ]
  };
}
