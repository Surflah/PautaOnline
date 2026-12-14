import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { getSessionCamaraId } from '@/lib/auth';
import { getTenantBranding } from '@/core/tenants';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const camaraId = await getSessionCamaraId();
  const branding = getTenantBranding(camaraId);

  return {
    title: `PautaOnline — ${branding.nomeCamara}`,
    description: `Sistema Institucional de Gestão de Pautas, Deliberação em Plenário e Leitura Automatizada com IA — ${branding.nomeCamara}`,
    manifest: '/manifest.json',
    icons: {
      icon: branding.brasaoUrl,
      apple: branding.brasaoUrl,
    },
  };
}

export const viewport: Viewport = {
  themeColor: '#0A2540',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body className={`${jakarta.className} min-h-screen flex flex-col bg-slate-50 text-slate-900`}>
        {children}
      </body>
    </html>
  );
}
