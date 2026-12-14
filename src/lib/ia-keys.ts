import { prisma } from './prisma';
import { CamaraId, chaveConfigTenant } from '@/core/tenants';

export async function obterChavesIaDaCamara(camaraId: CamaraId) {
  const [geminiPropria, openaiPropria, geminiItapoa] = await Promise.all([
    prisma.configuracao.findUnique({ where: { chave: chaveConfigTenant('gemini_key', camaraId) } }),
    prisma.configuracao.findUnique({ where: { chave: chaveConfigTenant('openai_key', camaraId) } }),
    camaraId !== 'itapoa'
      ? prisma.configuracao.findUnique({ where: { chave: 'gemini_key' } })
      : Promise.resolve(null),
  ]);

  const geminiPropriaValor = (geminiPropria?.valor || '').trim();
  const geminiFallbackValor = (geminiItapoa?.valor || process.env.GEMINI_API_KEY || '').trim();
  const geminiKey = geminiPropriaValor || geminiFallbackValor;
  const geminiCompartilhada = !geminiPropriaValor && Boolean(geminiKey) && camaraId !== 'itapoa';

  const openaiKey = (
    openaiPropria?.valor ||
    (camaraId === 'itapoa' ? process.env.OPENAI_API_KEY : '') ||
    ''
  ).trim();

  return {
    geminiKey,
    geminiCompartilhada,
    openaiKey,
  };
}
