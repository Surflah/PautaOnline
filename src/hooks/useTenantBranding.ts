'use client';

import { useEffect, useState } from 'react';
import {
  CAMARA_COOKIE_UI,
  CamaraId,
  TenantBranding,
  getTenantBranding,
  normalizarCamaraId,
} from '@/core/tenants';

function lerCamaraCookieClient(): CamaraId {
  if (typeof document === 'undefined') return 'itapoa';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${CAMARA_COOKIE_UI}=`));
  if (!match) return 'itapoa';
  const valor = decodeURIComponent(match.split('=')[1] || '');
  return normalizarCamaraId(valor);
}

export function useTenantBranding(initialCamaraId?: CamaraId): TenantBranding {
  const [camaraId, setCamaraId] = useState<CamaraId>(initialCamaraId || 'itapoa');

  useEffect(() => {
    const detectado = lerCamaraCookieClient();
    setCamaraId(detectado);
  }, [initialCamaraId]);

  return getTenantBranding(camaraId);
}
