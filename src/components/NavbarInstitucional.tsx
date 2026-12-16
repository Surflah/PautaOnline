'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CamaraId } from '@/core/tenants';
import { useTenantBranding } from '@/hooks/useTenantBranding';
import {
  LayoutDashboard,
  FileSpreadsheet,
  Users,
  CheckCircle2,
  Mic2,
  LogOut,
  Sparkles,
  Crown,
} from 'lucide-react';

export function NavbarInstitucional({
  initialCamaraId,
}: {
  initialCamaraId?: CamaraId;
} = {}) {
  const pathname = usePathname();
  const router = useRouter();
  const [saindo, setSaindo] = useState(false);
  const branding = useTenantBranding(initialCamaraId);

  async function handleLogout() {
    setSaindo(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } finally {
      setSaindo(false);
    }
  }

  const navItems = [
    { href: '/', label: 'Painel Inicial', icon: LayoutDashboard, saplOnly: false, eleicaoOnly: false },
    { href: '/sessoes', label: 'Sessões & Pauta', icon: FileSpreadsheet, saplOnly: false, eleicaoOnly: false },
    { href: '/sessoes/montar-sapl', label: 'Montar do SAPL', icon: Sparkles, saplOnly: true, eleicaoOnly: false },
    { href: '/eleicao-mesa', label: 'Eleição da Mesa', icon: Crown, saplOnly: false, eleicaoOnly: true },
    { href: '/vereadores', label: 'Vereadores & IA', icon: Users, saplOnly: false, eleicaoOnly: false },
    { href: '/sessoes?modo=deliberar', label: 'Deliberação', icon: CheckCircle2, saplOnly: false, eleicaoOnly: false },
    { href: '/palavra-livre', label: 'Espaço Regimental', icon: Mic2, saplOnly: false, eleicaoOnly: false },
  ].filter((item) => (!item.saplOnly || branding.temSapl) && (!item.eleicaoOnly || branding.temEleicaoMesa));

  const isQuatroMarcos = branding.camaraId === 'quatro-marcos';

  return (
    <header className="no-print sticky top-0 z-40 bg-[#0A2540] text-white shadow-lg border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20 gap-4">
          <Link href="/" className="flex items-center gap-3.5 group shrink-0">
            {isQuatroMarcos ? (
              <div className="h-13 px-3 py-1.5 rounded-xl bg-white shadow-md flex items-center justify-center transition-transform group-hover:scale-[1.02]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={branding.logoHorizontalUrl}
                  alt={`Logo da ${branding.nomeCamara}`}
                  fetchPriority="high"
                  className="h-full w-auto max-w-[190px] object-contain"
                />
              </div>
            ) : (
              <div className="w-12 h-12 rounded-xl bg-white p-1.5 shadow-md flex items-center justify-center transition-transform group-hover:scale-105">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={branding.brasaoUrl}
                  alt={`Brasão da ${branding.nomeCamara}`}
                  fetchPriority="high"
                  className="w-full h-full object-contain"
                />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg tracking-tight text-white">
                  PautaOnline
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/30">
                  v2.0
                </span>
              </div>
              <p className="text-xs text-slate-300 font-medium">
                {branding.subtituloNavbar}
              </p>
            </div>
          </Link>

          <nav className="hidden xl:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href.split('?')[0]) &&
                    item.href !== '/sessoes?modo=deliberar';
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleLogout}
              disabled={saindo}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-200 border border-red-400/25 text-sm font-semibold transition-all cursor-pointer min-h-[44px]"
              title="Encerrar sessão no sistema"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{saindo ? 'Saindo...' : 'Sair'}</span>
            </button>
          </div>
        </div>

        {/* Navegação compacta p/ tablets e telas médias */}
        <div className="flex xl:hidden items-center gap-1.5 overflow-x-auto pb-3 pt-1 scrollbar-none">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'bg-white/5 text-slate-200 hover:bg-white/15'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </header>
  );
}
