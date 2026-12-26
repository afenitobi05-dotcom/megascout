import type { Metadata, Viewport } from 'next';
import { Toaster } from 'sonner';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'MegaScout — Every reply. Every account. One clear view.',
    template: '%s · MegaScout',
  },
  description:
    'MegaScout is a multi-account email outreach, campaign management, and reply-tracking platform. Connect up to 20 inboxes and manage every conversation from one dashboard.',
};

export const viewport: Viewport = {
  themeColor: '#0b1736',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f5f7fb] font-sans text-slate-900">
        {children}
        <Toaster
          position="top-right"
          closeButton
          richColors
          toastOptions={{
            style: { borderRadius: '14px', fontFamily: 'inherit', fontSize: '13px' },
          }}
        />
      </body>
    </html>
  );
}
