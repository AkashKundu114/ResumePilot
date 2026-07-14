import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { ClerkProvider } from '@clerk/nextjs';
import './globals.css';

// globals.css referenced 'JetBrains Mono' by name for .mono-score, but
// nothing ever loaded it — it was silently falling back to the browser's
// default ui-monospace. next/font both loads it and self-hosts it (no
// render-blocking Google Fonts request, no layout shift on swap).
const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-mono',
  display: 'swap',
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://resumepilot.app';
const description =
  'Upload your resume and a job description to get an instant match score, ATS compatibility check, and actionable feedback.';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: 'ResumePilot — Optimize your resume for any job in minutes',
    template: '%s — ResumePilot',
  },
  description,
  openGraph: {
    title: 'ResumePilot — Optimize your resume for any job in minutes',
    description,
    url: appUrl,
    siteName: 'ResumePilot',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ResumePilot — Optimize your resume for any job in minutes',
    description,
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider>
      <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
        <body className="min-h-screen font-sans antialiased">{children}</body>
      </html>
    </ClerkProvider>
  );
}
