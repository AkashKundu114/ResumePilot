import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://resumepilot.app';
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/dashboard', '/history', '/billing', '/settings', '/api'],
    },
    sitemap: `${appUrl}/sitemap.xml`,
  };
}
