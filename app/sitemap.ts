import type { MetadataRoute } from 'next';
import { OCCASIONS, TEMPLATES } from '@/lib/templates';
import { absoluteUrl } from '@/lib/utils';

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  const pages: MetadataRoute.Sitemap = [
    { url: absoluteUrl('/'), lastModified, changeFrequency: 'weekly', priority: 1 },
    { url: absoluteUrl('/templates'), lastModified, changeFrequency: 'monthly', priority: 0.9 },
    { url: absoluteUrl('/occasions'), lastModified, changeFrequency: 'monthly', priority: 0.9 },
    { url: absoluteUrl('/pricing'), lastModified, changeFrequency: 'monthly', priority: 0.9 },
    { url: absoluteUrl('/about'), lastModified, changeFrequency: 'yearly', priority: 0.7 },
    { url: absoluteUrl('/faq'), lastModified, changeFrequency: 'monthly', priority: 0.7 },
    { url: absoluteUrl('/legal/privacy'), lastModified, changeFrequency: 'yearly', priority: 0.3 },
    { url: absoluteUrl('/legal/terms'), lastModified, changeFrequency: 'yearly', priority: 0.3 },
    { url: absoluteUrl('/legal/refunds'), lastModified, changeFrequency: 'yearly', priority: 0.3 },
    { url: absoluteUrl('/legal/cookies'), lastModified, changeFrequency: 'yearly', priority: 0.3 }
  ];

  const templates: MetadataRoute.Sitemap = TEMPLATES.map((template) => ({
    url: absoluteUrl(`/templates/${template.slug}`),
    lastModified,
    changeFrequency: 'monthly',
    priority: 0.8
  }));

  const occasions: MetadataRoute.Sitemap = OCCASIONS.map((occasion) => ({
    url: absoluteUrl(`/occasions/${occasion.slug}`),
    lastModified,
    changeFrequency: 'monthly',
    priority: 0.8
  }));

  return [...pages, ...templates, ...occasions];
}
