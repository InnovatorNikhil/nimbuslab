import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Toaster } from 'sonner';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'NimbusLab — Cloud Infrastructure Management',
  description:
    'Premium miniature IaaS cloud provider platform with host management, Best-Fit/First-Fit placement, live migration, tenant isolation, event-sourced billing, and consolidation.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans min-h-screen bg-[#F5F5F2] text-[#342E1E]">
        {children}
        <Toaster
          position="top-right"
          closeButton
          toastOptions={{
            style: {
              background: '#FFFFFF',
              color: '#342E1E',
              border: '1px solid #E7E5DF',
              borderRadius: '14px',
              boxShadow: '0 10px 30px -10px rgba(52,46,30,0.14)',
              fontFamily: 'var(--font-inter), sans-serif',
              fontSize: '13px',
            },
          }}
        />
      </body>
    </html>
  );
}
