import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getTenantBranding, normalizarCamaraId } from '@/core/tenants';
import {
  calcularApuracaoEleicao,
  criarEstadoInicialEleicao,
  ordenarVereadoresAlfabetico,
  parseEstadoEleicao,
  VereadorEleicao,
} from '@/core/eleicao-mesa';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const camaraId = normalizarCamaraId(searchParams.get('camara') || 'itapoa');
    const branding = getTenantBranding(camaraId);

    if (!branding.temEleicaoMesa) {
      return NextResponse.json({ error: 'Recurso não habilitado.' }, { status: 403 });
    }

    const [registro, vereadoresRaw] = await Promise.all([
      prisma.eleicaoMesa.findUnique({ where: { camaraId } }),
      prisma.vereador.findMany({
        where: { camaraId, isLicenciado: false },
      }),
    ]);

    const vereadores = ordenarVereadoresAlfabetico(vereadoresRaw) as VereadorEleicao[];
    const estado = registro
      ? parseEstadoEleicao(registro.estadoJson)
      : criarEstadoInicialEleicao();
    const apuracao = calcularApuracaoEleicao(estado, vereadores);

    return NextResponse.json({
      estado,
      vereadores,
      apuracao,
      branding,
      serverTime: Date.now(),
    });
  } catch (err) {
    console.error('Erro em GET /api/eleicao-mesa/telao:', err);
    return NextResponse.json(
      { error: 'Erro ao sincronizar Telão da Eleição.' },
      { status: 500 }
    );
  }
}
