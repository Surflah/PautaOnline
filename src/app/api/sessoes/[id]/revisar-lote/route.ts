import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { isElegivelParaRevisaoIA } from '@/core/regimento';
import {
  extrairPaginasDoPdfLocal,
  revisarDocumentoPdfComIA,
} from '@/services/ia-leitura.service';
import { getSessionCamaraId, registrarAuditoria, verificarSessaoDaCamara } from '@/lib/auth';
import { chaveConfigTenant } from '@/core/tenants';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const camaraId = await getSessionCamaraId();
    const { id } = await context.params;
    const sessaoId = Number(id);

    const [sessao, geminiCfg, openaiCfg] = await Promise.all([
      prisma.sessao.findFirst({
        where: { id: sessaoId, camaraId },
        include: {
          itens: {
            orderBy: { numero: 'asc' },
          },
        },
      }),
      prisma.configuracao.findUnique({ where: { chave: chaveConfigTenant('gemini_key', camaraId) } }),
      prisma.configuracao.findUnique({ where: { chave: chaveConfigTenant('openai_key', camaraId) } }),
    ]);

    if (!sessao) {
      return NextResponse.json({ error: 'Sessão não encontrada.' }, { status: 404 });
    }

    const itensMapeados = sessao.itens.map((it) => {
      const elegivelBase = isElegivelParaRevisaoIA(it);
      const elegivel = elegivelBase && !it.jaRevisado;

      let motivo = 'Entra na fila de revisão com IA';
      if (it.jaRevisado) {
        motivo = '✓ Leitura já revisada';
      } else if (!it.votavel) {
        motivo = 'Item não-votável (Rito / Expediente / Indicações)';
      } else if (!it.pdfUrl) {
        motivo = 'Sem arquivo PDF anexado';
      } else if (it.votacaoEtapa === 'Segunda Votação') {
        motivo = 'Em Segunda Votação (já foi lido na 1ª votação)';
      }

      return {
        id: it.id,
        numero: it.numero,
        titulo: it.titulo,
        votacaoEtapa: it.votacaoEtapa,
        votavel: it.votavel,
        pdfUrl: it.pdfUrl,
        jaRevisado: it.jaRevisado,
        elegivel,
        elegivelForcado: Boolean(it.pdfUrl),
        motivo,
      };
    });

    const geminiKey = (
      geminiCfg?.valor ||
      (camaraId === 'itapoa' ? process.env.GEMINI_API_KEY : '') ||
      ''
    ).trim();
    const openaiKey = (
      openaiCfg?.valor ||
      (camaraId === 'itapoa' ? process.env.OPENAI_API_KEY : '') ||
      ''
    ).trim();

    return NextResponse.json({
      sessao: { id: sessao.id, nome: sessao.nome },
      itens: itensMapeados,
      iaStatus: {
        geminiAtivo: Boolean(geminiKey),
        openaiAtivo: Boolean(openaiKey),
      },
    });
  } catch (err) {
    console.error('Erro em GET /api/sessoes/[id]/revisar-lote:', err);
    return NextResponse.json({ error: 'Erro ao listar fila de revisão.' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const camaraId = await getSessionCamaraId();
    const { id } = await context.params;
    const sessaoId = Number(id);
    const sessao = await verificarSessaoDaCamara(sessaoId, camaraId);
    if (!sessao) {
      return NextResponse.json({ error: 'Sessão não encontrada.' }, { status: 404 });
    }

    const body = await req.json();
    const pautaId = Number(body.pautaId);

    const [item, geminiCfg, openaiCfg] = await Promise.all([
      prisma.pautaItem.findFirst({ where: { id: pautaId, sessaoId } }),
      prisma.configuracao.findUnique({ where: { chave: chaveConfigTenant('gemini_key', camaraId) } }),
      prisma.configuracao.findUnique({ where: { chave: chaveConfigTenant('openai_key', camaraId) } }),
    ]);

    if (!item) {
      return NextResponse.json({ error: 'Item não encontrado na sessão.' }, { status: 404 });
    }

    if (!item.pdfUrl) {
      return NextResponse.json({ error: 'Este item não possui PDF anexado.' }, { status: 400 });
    }

    const paginasExtraidas = await extrairPaginasDoPdfLocal(item.pdfUrl);
    const geminiKey = (
      geminiCfg?.valor ||
      (camaraId === 'itapoa' ? process.env.GEMINI_API_KEY : '') ||
      ''
    ).trim();
    const openaiKey = (
      openaiCfg?.valor ||
      (camaraId === 'itapoa' ? process.env.OPENAI_API_KEY : '') ||
      ''
    ).trim();

    const { paginas: paginasRevisadas, provedorIa } = await revisarDocumentoPdfComIA({
      paginasAtuais: paginasExtraidas,
      pdfUrl: item.pdfUrl,
      geminiKey,
      openaiKey,
    });

    await prisma.pautaItem.update({
      where: { id: pautaId },
      data: {
        paginasRevisadasJson: JSON.stringify(paginasRevisadas),
        jaRevisado: true,
      },
    });

    await registrarAuditoria({
      camaraId,
      acao: 'REVISAR_LEITURA_IA',
      entidade: 'PautaItem',
      entidadeId: pautaId,
      detalhes: `Revisão em lote (${provedorIa}): ${item.titulo} (${paginasRevisadas.length} pág.)`,
    });

    return NextResponse.json({
      ok: true,
      paginasProcessadas: paginasRevisadas.length,
      provedorIa,
    });
  } catch (err) {
    console.error('Erro em POST /api/sessoes/[id]/revisar-lote:', err);
    return NextResponse.json(
      { error: 'Falha ao revisar documento com IA.' },
      { status: 500 }
    );
  }
}
