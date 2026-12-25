import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: '매체연기 어드민',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#f8f5f4' };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
