import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ordenarVereadoresRegimental } from '@/core/regimento';
import { getSessionCamaraId, registrarAuditoria } from '@/lib/auth';
import { chaveConfigTenant } from '@/core/tenants';

function mascararChave(chave: string): string {
  if (chave.length > 10) {
    return `${chave.slice(0, 7)}...${chave.slice(-4)}`;
  }
  return chave ? 'Configurada' : '';
}

export async function GET() {
  try {
    const camaraId = await getSessionCamaraId();
    const chaveOpenaiNome = chaveConfigTenant('openai_key', camaraId);
    const chaveGeminiNome = chaveConfigTenant('gemini_key', camaraId);

    const [vereadoresRaw, openaiCfg, geminiCfg] = await Promise.all([
      prisma.vereador.findMany({ where: { camaraId } }),
      prisma.configuracao.findUnique({ where: { chave: chaveOpenaiNome } }),
      prisma.configuracao.findUnique({ where: { chave: chaveGeminiNome } }),
    ]);

    const vereadores = ordenarVereadoresRegimental(vereadoresRaw);
    const chaveOpenai = (
      openaiCfg?.valor ||
      (camaraId === 'itapoa' ? process.env.OPENAI_API_KEY : '') ||
      ''
    ).trim();
    const chaveGemini = (
      geminiCfg?.valor ||
      (camaraId === 'itapoa' ? process.env.GEMINI_API_KEY : '') ||
      ''
    ).trim();

    return NextResponse.json({
      vereadores,
      openaiConfigurada: Boolean(chaveOpenai),
      openaiMascarada: mascararChave(chaveOpenai),
      geminiConfigurada: Boolean(chaveGemini),
      geminiMascarada: mascararChave(chaveGemini),
    });
  } catch (err) {
    console.error('Erro ao listar vereadores:', err);
    return NextResponse.json({ error: 'Erro ao carregar vereadores.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const camaraId = await getSessionCamaraId();
    const body = await req.json();
    const acao = String(body.acao || 'adicionar');

    if (acao === 'adicionar') {
      const nome = String(body.nome || '').trim();
      const tratamento = body.tratamento === 'Vereadora' ? 'Vereadora' : 'Vereador';
      if (!nome) {
        return NextResponse.json({ error: 'Informe o nome do vereador.' }, { status: 400 });
      }

      const novo = await prisma.vereador.create({
        data: { camaraId, nome, tratamento },
      });

      await registrarAuditoria({
        camaraId,
        acao: 'CRIAR_VEREADOR',
        entidade: 'Vereador',
        entidadeId: novo.id,
        detalhes: `${tratamento} ${nome}`,
      });

      return NextResponse.json({ ok: true, vereador: novo });
    }

    if (acao === 'definir_presidente') {
      const id = Number(body.id);
      const alvo = await prisma.vereador.findFirst({ where: { id, camaraId } });
      if (!alvo) {
        return NextResponse.json({ error: 'Vereador não encontrado.' }, { status: 404 });
      }

      await prisma.$transaction([
        prisma.vereador.updateMany({
          where: { camaraId },
          data: { isPresidente: false },
        }),
        prisma.vereador.update({
          where: { id },
          data: { isPresidente: true, isLicenciado: false },
        }),
      ]);

      await registrarAuditoria({
        camaraId,
        acao: 'DEFINIR_PRESIDENTE',
        entidade: 'Vereador',
        entidadeId: id,
      });

      return NextResponse.json({ ok: true });
    }

    if (acao === 'alternar_licenca') {
      const id = Number(body.id);
      const atual = await prisma.vereador.findFirst({ where: { id, camaraId } });
      if (!atual) {
        return NextResponse.json({ error: 'Vereador não encontrado.' }, { status: 404 });
      }

      const atualizado = await prisma.vereador.update({
        where: { id },
        data: { isLicenciado: !atual.isLicenciado },
      });

      await registrarAuditoria({
        camaraId,
        acao: 'ALTERNAR_LICENCA',
        entidade: 'Vereador',
        entidadeId: id,
        detalhes: `Licenciado: ${atualizado.isLicenciado}`,
      });

      return NextResponse.json({ ok: true, vereador: atualizado });
    }

    if (acao === 'editar') {
      const id = Number(body.id);
      const atual = await prisma.vereador.findFirst({ where: { id, camaraId } });
      if (!atual) {
        return NextResponse.json({ error: 'Vereador não encontrado.' }, { status: 404 });
      }
      const nome = String(body.nome || '').trim();
      const tratamento = body.tratamento === 'Vereadora' ? 'Vereadora' : 'Vereador';
      const atualizado = await prisma.vereador.update({
        where: { id },
        data: { nome, tratamento },
      });
      return NextResponse.json({ ok: true, vereador: atualizado });
    }

    if (acao === 'excluir') {
      const id = Number(body.id);
      const atual = await prisma.vereador.findFirst({ where: { id, camaraId } });
      if (!atual) {
        return NextResponse.json({ error: 'Vereador não encontrado.' }, { status: 404 });
      }
      await prisma.vereador.delete({ where: { id } });
      await registrarAuditoria({
        camaraId,
        acao: 'EXCLUIR_VEREADOR',
        entidade: 'Vereador',
        entidadeId: id,
      });
      return NextResponse.json({ ok: true });
    }

    if (acao === 'salvar_gemini') {
      const chave = String(body.chave || '').trim();
      const chaveNome = chaveConfigTenant('gemini_key', camaraId);
      await prisma.configuracao.upsert({
        where: { chave: chaveNome },
        update: { valor: chave },
        create: { chave: chaveNome, valor: chave },
      });
      await registrarAuditoria({
        camaraId,
        acao: 'ATUALIZAR_CHAVE_GEMINI',
        entidade: 'Configuracao',
        entidadeId: chaveNome,
      });
      return NextResponse.json({ ok: true });
    }

    if (acao === 'testar_gemini') {
      const chaveNome = chaveConfigTenant('gemini_key', camaraId);
      const cfg = await prisma.configuracao.findUnique({ where: { chave: chaveNome } });
      const chave = String(
        body.chave ||
          cfg?.valor ||
          (camaraId === 'itapoa' ? process.env.GEMINI_API_KEY : '') ||
          ''
      ).trim();
      if (!chave) {
        return NextResponse.json(
          { ok: false, error: 'Nenhuma chave do Google Gemini informada.' },
          { status: 400 }
        );
      }

      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models',
        {
          headers: { 'x-goog-api-key': chave },
        }
      );

      if (!res.ok) {
        let detalheErro = '';
        try {
          const errJson = await res.json();
          detalheErro = errJson?.error?.message || '';
        } catch {
          // Ignora
        }
        return NextResponse.json(
          {
            ok: false,
            error: `Chave rejeitada pelo Google Gemini (HTTP ${res.status})${
              detalheErro ? `: ${detalheErro}` : '. Verifique se copiou a chave completa.'
            }`,
          },
          { status: 400 }
        );
      }

      return NextResponse.json({
        ok: true,
        message:
          'Chave Google Gemini validada com sucesso! Leitura visual de PDFs, tabelas e textos tachados ativa.',
      });
    }

    if (acao === 'salvar_openai') {
      const chave = String(body.chave || '').trim();
      const chaveNome = chaveConfigTenant('openai_key', camaraId);
      await prisma.configuracao.upsert({
        where: { chave: chaveNome },
        update: { valor: chave },
        create: { chave: chaveNome, valor: chave },
      });
      await registrarAuditoria({
        camaraId,
        acao: 'ATUALIZAR_CHAVE_OPENAI',
        entidade: 'Configuracao',
        entidadeId: chaveNome,
      });
      return NextResponse.json({ ok: true });
    }

    if (acao === 'testar_openai') {
      const chaveNome = chaveConfigTenant('openai_key', camaraId);
      const cfg = await prisma.configuracao.findUnique({ where: { chave: chaveNome } });
      const chave = String(
        body.chave ||
          cfg?.valor ||
          (camaraId === 'itapoa' ? process.env.OPENAI_API_KEY : '') ||
          ''
      ).trim();
      if (!chave) {
        return NextResponse.json(
          { ok: false, error: 'Nenhuma chave da OpenAI informada.' },
          { status: 400 }
        );
      }

      const res = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${chave}` },
      });
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: `Chave rejeitada pela OpenAI (HTTP ${res.status}).` },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        message: 'Conexão com a OpenAI validada com sucesso (GPT + TTS ativos)!',
      });
    }

    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
  } catch (err) {
    console.error('Erro em POST /api/vereadores:', err);
    return NextResponse.json({ error: 'Erro interno.' }, { status: 500 });
  }
}
