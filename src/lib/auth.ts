import { cookies } from 'next/headers';
import { prisma } from './prisma';
import {
  createSessionToken,
  verifySessionToken,
  SESSION_COOKIE_NAME,
  SessionPayload,
} from './jwt';
import { CamaraId, normalizarCamaraId } from '@/core/tenants';

export { createSessionToken, verifySessionToken, SESSION_COOKIE_NAME };
export type { SessionPayload };

export async function getSessionUser(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return await verifySessionToken(token);
}

export async function getSessionCamaraId(): Promise<CamaraId> {
  const sess = await getSessionUser();
  return normalizarCamaraId(sess?.camaraId);
}

export async function verificarSessaoDaCamara(sessaoId: number, camaraId: CamaraId) {
  if (!sessaoId || Number.isNaN(sessaoId)) return null;
  return await prisma.sessao.findFirst({
    where: { id: sessaoId, camaraId },
  });
}

export async function registrarAuditoria(params: {
  usuario?: string;
  camaraId?: CamaraId;
  acao: string;
  entidade: string;
  entidadeId?: string | number;
  detalhes?: string;
}) {
  try {
    const sess = await getSessionUser();
    const camaraId = normalizarCamaraId(params.camaraId || sess?.camaraId);
    await prisma.auditLog.create({
      data: {
        camaraId,
        usuario: params.usuario || sess?.usuario || 'sistema',
        acao: params.acao,
        entidade: params.entidade,
        entidadeId: params.entidadeId != null ? String(params.entidadeId) : null,
        detalhes: params.detalhes || null,
      },
    });
  } catch (err) {
    console.error('Erro ao gravar log de auditoria:', err);
  }
}
