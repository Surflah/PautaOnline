export type CamaraId = 'itapoa' | 'quatro-marcos';

export const CAMARA_COOKIE_UI = 'pauta_camara_id';

export interface TenantBranding {
  camaraId: CamaraId;
  nomeCamara: string;
  cidadeUf: string;
  estadoTitulo: string;
  subtituloNavbar: string;
  brasaoUrl: string;
  logoHorizontalUrl: string;
  temSapl: boolean;
  temEleicaoMesa: boolean;
}

export const TENANTS_MAP: Record<CamaraId, TenantBranding> = {
  itapoa: {
    camaraId: 'itapoa',
    nomeCamara: 'Câmara Municipal de Itapoá',
    cidadeUf: 'Itapoá — SC',
    estadoTitulo: 'Estado de Santa Catarina — Poder Legislativo',
    subtituloNavbar: 'Câmara Municipal de Itapoá — Poder Legislativo',
    brasaoUrl: '/logo.png',
    logoHorizontalUrl: '/logo.png',
    temSapl: true,
    temEleicaoMesa: true,
  },
  'quatro-marcos': {
    camaraId: 'quatro-marcos',
    nomeCamara: 'Câmara Municipal de São José dos Quatro Marcos',
    cidadeUf: 'São José dos Quatro Marcos — MT',
    estadoTitulo: 'Estado de Mato Grosso — Poder Legislativo',
    subtituloNavbar: 'Câmara Municipal de São José dos Quatro Marcos — MT',
    brasaoUrl: '/brasao-quatro-marcos.png',
    logoHorizontalUrl: '/logo-quatro-marcos.png',
    temSapl: false,
    temEleicaoMesa: false,
  },
};

export function normalizarCamaraId(valor?: string | null): CamaraId {
  if (valor === 'quatro-marcos') return 'quatro-marcos';
  return 'itapoa';
}

export function getTenantBranding(camaraId?: string | null): TenantBranding {
  return TENANTS_MAP[normalizarCamaraId(camaraId)];
}

export function chaveConfigTenant(
  chaveBase: 'gemini_key' | 'openai_key',
  camaraId: CamaraId
): string {
  return camaraId === 'itapoa' ? chaveBase : `${camaraId}:${chaveBase}`;
}
