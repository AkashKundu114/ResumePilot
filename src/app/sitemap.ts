import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://resumepilot.app';
  return [
    { url: `${appUrl}/`, changeFrequency: 'monthly', priority: 1 },
    { url: `${appUrl}/pricing`, changeFrequency: 'monthly', priority: 0.8 },
  ];
}
