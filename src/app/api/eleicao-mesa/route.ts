import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionCamaraId, registrarAuditoria } from '@/lib/auth';
import { CamaraId, getTenantBranding } from '@/core/tenants';
import {
  calcularApuracaoEleicao,
  ChapaMesa,
  CORES_CHAPA_PREDEFINIDAS,
  criarEstadoInicialEleicao,
  encontrarProximoAVotar,
  EstadoEleicaoMesa,
  FaseEleicaoMesa,
  obterProximaPosicaoLivre,
  ordenarVereadoresAlfabetico,
  parseEstadoEleicao,
  VereadorEleicao,
} from '@/core/eleicao-mesa';

async function carregarEleicaoEVereadores(camaraId: CamaraId) {
  const [registro, vereadoresRaw] = await Promise.all([
    prisma.eleicaoMesa.findUnique({ where: { camaraId } }),
    prisma.vereador.findMany({
      where: { camaraId, isLicenciado: false },
    }),
  ]);

  const vereadores = ordenarVereadoresAlfabetico(vereadoresRaw) as VereadorEleicao[];

  if (!registro) {
    const inicial = criarEstadoInicialEleicao();
    const criado = await prisma.eleicaoMesa.create({
      data: {
        camaraId,
        titulo: inicial.titulo,
        bienio: inicial.bienio,
        escrutinio: inicial.escrutinio,
        fase: inicial.fase,
        estadoJson: JSON.stringify(inicial),
      },
    });
    return { registro: criado, estado: inicial, vereadores };
  }

  return {
    registro,
    estado: parseEstadoEleicao(registro.estadoJson),
    vereadores,
  };
}

async function salvarEstadoEleicao(camaraId: CamaraId, estado: EstadoEleicaoMesa) {
  estado.atualizadoEm = Date.now();
  return prisma.eleicaoMesa.upsert({
    where: { camaraId },
    update: {
      titulo: estado.titulo,
      bienio: estado.bienio,
      escrutinio: estado.escrutinio,
      fase: estado.fase,
      estadoJson: JSON.stringify(estado),
    },
    create: {
      camaraId,
      titulo: estado.titulo,
      bienio: estado.bienio,
      escrutinio: estado.escrutinio,
      fase: estado.fase,
      estadoJson: JSON.stringify(estado),
    },
  });
}

export async function GET() {
  try {
    const camaraId = await getSessionCamaraId();
    const branding = getTenantBranding(camaraId);
    if (!branding.temEleicaoMesa) {
      return NextResponse.json({ error: 'Recurso não habilitado.' }, { status: 403 });
    }

    const { estado, vereadores } = await carregarEleicaoEVereadores(camaraId);
    const apuracao = calcularApuracaoEleicao(estado, vereadores);

    return NextResponse.json({
      estado,
      vereadores,
      apuracao,
      branding,
      serverTime: Date.now(),
    });
  } catch (err) {
    console.error('Erro em GET /api/eleicao-mesa:', err);
    return NextResponse.json(
      { error: 'Erro ao carregar painel da Eleição da Mesa.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const camaraId = await getSessionCamaraId();
    const branding = getTenantBranding(camaraId);
    if (!branding.temEleicaoMesa) {
      return NextResponse.json({ error: 'Recurso não habilitado.' }, { status: 403 });
    }

    const body = await req.json();
    const acao = String(body.acao || '');

    const { estado, vereadores } = await carregarEleicaoEVereadores(camaraId);
    const idsValidos = new Set(vereadores.map((v) => v.id));

    if (acao === 'configurar_eleicao') {
      const titulo = String(body.titulo || estado.titulo).trim();
      const bienio = String(body.bienio || estado.bienio).trim();
      const escrutinio = Math.min(3, Math.max(1, Number(body.escrutinio || estado.escrutinio)));
      if (titulo) estado.titulo = titulo;
      if (bienio) estado.bienio = bienio;
      estado.escrutinio = escrutinio;

      await salvarEstadoEleicao(camaraId, estado);
      await registrarAuditoria({
        camaraId,
        acao: 'CONFIGURAR_ELEICAO_MESA',
        entidade: 'EleicaoMesa',
        detalhes: `${estado.titulo} (${estado.bienio}) - ${estado.escrutinio}º Escrutínio`,
      });
    } else if (acao === 'adicionar_chapa' || acao === 'salvar_chapa') {
      const chapaId = body.id ? String(body.id) : '';
      const existenteIdx = chapaId
        ? estado.chapas.findIndex((c) => c.id === chapaId)
        : -1;

      const numeroPadrao =
        estado.chapas.reduce((max, c) => Math.max(max, c.numero), 0) + 1;
      const numero = Math.max(1, Number(body.numero || numeroPadrao));
      const nome =
        String(body.nome || '').trim() ||
        `Chapa ${String(numero).padStart(2, '0')}`;
      const cor = String(
        body.cor ||
          CORES_CHAPA_PREDEFINIDAS[(numero - 1) % CORES_CHAPA_PREDEFINIDAS.length].id
      );

      const novaChapa: ChapaMesa = {
        id: chapaId || `chapa-${Date.now()}`,
        numero,
        nome,
        cor,
        presidente: String(body.presidente || '').trim(),
        vicePresidente: String(body.vicePresidente || '').trim(),
        primeiroSecretario: String(body.primeiroSecretario || '').trim(),
        segundoSecretario: String(body.segundoSecretario || '').trim(),
      };

      if (existenteIdx >= 0) {
        estado.chapas[existenteIdx] = novaChapa;
      } else {
        estado.chapas.push(novaChapa);
      }
      estado.chapas.sort((a, b) => a.numero - b.numero);

      await salvarEstadoEleicao(camaraId, estado);
      await registrarAuditoria({
        camaraId,
        acao: 'SALVAR_CHAPA_MESA',
        entidade: 'EleicaoMesa',
        entidadeId: novaChapa.id,
        detalhes: `${novaChapa.nome} (Pres.: ${novaChapa.presidente || 'a definir'})`,
      });
    } else if (acao === 'excluir_chapa') {
      const chapaId = String(body.id || '');
      estado.chapas = estado.chapas.filter((c) => c.id !== chapaId);
      for (const [k, reg] of Object.entries(estado.votos)) {
        if (reg.voto === chapaId) delete estado.votos[k];
      }
      if (estado.chapaProclamadaId === chapaId) {
        estado.chapaProclamadaId = null;
      }
      await salvarEstadoEleicao(camaraId, estado);
      await registrarAuditoria({
        camaraId,
        acao: 'EXCLUIR_CHAPA_MESA',
        entidade: 'EleicaoMesa',
        entidadeId: chapaId,
      });
    } else if (acao === 'mudar_fase') {
      const fase = String(body.fase || 'preparacao') as FaseEleicaoMesa;
      if (['preparacao', 'sorteio', 'votacao', 'resultado'].includes(fase)) {
        estado.fase = fase;
        if (fase === 'votacao') {
          if (!estado.vereadorVezId || estado.votos[String(estado.vereadorVezId)]) {
            estado.vereadorVezId = encontrarProximoAVotar(
              vereadores,
              estado.ordemSorteio,
              estado.votos
            );
          }
        }
        if (fase !== 'resultado') {
          estado.chapaProclamadaId = null;
        }
        await salvarEstadoEleicao(camaraId, estado);
        await registrarAuditoria({
          camaraId,
          acao: 'MUDAR_FASE_ELEICAO_MESA',
          entidade: 'EleicaoMesa',
          detalhes: `Fase: ${fase}`,
        });
      }
    } else if (acao === 'atribuir_posicao_sorteio') {
      // Sorteio mecânico em plenário (Art. 21 § 5º): operador clica no número tirado pelo vereador
      const vereadorId = Number(body.vereadorId);
      if (!idsValidos.has(vereadorId)) {
        return NextResponse.json({ error: 'Vereador inválido.' }, { status: 400 });
      }

      const posicaoRaw = body.posicao;
      if (posicaoRaw === null || posicaoRaw === 0 || posicaoRaw === '') {
        delete estado.ordemSorteio[String(vereadorId)];
        if (estado.ultimoSorteadoId === vereadorId) {
          estado.ultimoSorteadoId = null;
        }
      } else {
        const posicaoAlvo = Math.min(vereadores.length, Math.max(1, Number(posicaoRaw)));
        const posAnteriorDoVereador = estado.ordemSorteio[String(vereadorId)] ?? null;

        // Se outro vereador já estava naquela posição, troca de lugar ou libera a vaga
        for (const [vidStr, pos] of Object.entries(estado.ordemSorteio)) {
          if (Number(vidStr) !== vereadorId && pos === posicaoAlvo) {
            if (posAnteriorDoVereador !== null) {
              estado.ordemSorteio[vidStr] = posAnteriorDoVereador;
            } else {
              delete estado.ordemSorteio[vidStr];
            }
          }
        }
        estado.ordemSorteio[String(vereadorId)] = posicaoAlvo;
        estado.ultimoSorteadoId = vereadorId;
      }

      estado.fase = 'sorteio';
      await salvarEstadoEleicao(camaraId, estado);
    } else if (acao === 'atribuir_proxima_posicao') {
      // Atribui a próxima vaga livre (1º, 2º, 3º...) ou remove se já sorteado
      const vereadorId = Number(body.vereadorId);
      if (!idsValidos.has(vereadorId)) {
        return NextResponse.json({ error: 'Vereador inválido.' }, { status: 400 });
      }

      if (estado.ordemSorteio[String(vereadorId)]) {
        delete estado.ordemSorteio[String(vereadorId)];
        if (estado.ultimoSorteadoId === vereadorId) {
          estado.ultimoSorteadoId = null;
        }
      } else {
        const prox = obterProximaPosicaoLivre(vereadores, estado.ordemSorteio);
        if (prox !== null) {
          estado.ordemSorteio[String(vereadorId)] = prox;
          estado.ultimoSorteadoId = vereadorId;
        }
      }
      estado.fase = 'sorteio';
      await salvarEstadoEleicao(camaraId, estado);
    } else if (acao === 'sortear_proximo_aleatorio') {
      // Sorteio eletrônico do próximo vereador da fila alfabética (ou específico) para a próxima posição livre
      const faltantes = vereadores.filter(
        (v) => !estado.ordemSorteio[String(v.id)]
      );
      if (faltantes.length > 0) {
        const posLivre = obterProximaPosicaoLivre(vereadores, estado.ordemSorteio);
        const escolhidoId = Number(body.vereadorId || 0);
        const alvo =
          escolhidoId && faltantes.some((f) => f.id === escolhidoId)
            ? faltantes.find((f) => f.id === escolhidoId)!
            : faltantes[Math.floor(Math.random() * faltantes.length)];
        if (posLivre !== null && alvo) {
          estado.ordemSorteio[String(alvo.id)] = posLivre;
          estado.ultimoSorteadoId = alvo.id;
        }
      }
      estado.fase = 'sorteio';
      await salvarEstadoEleicao(camaraId, estado);
    } else if (acao === 'sortear_todos_aleatorio') {
      // Fisher-Yates completo para todos os vereadores ativos ainda não sorteados (ou completo)
      const reiniciar = Boolean(body.reiniciar);
      if (reiniciar) {
        estado.ordemSorteio = {};
      }
      const faltantes = vereadores.filter(
        (v) => !estado.ordemSorteio[String(v.id)]
      );
      const usadas = new Set(Object.values(estado.ordemSorteio));
      const vagas: number[] = [];
      for (let i = 1; i <= vereadores.length; i++) {
        if (!usadas.has(i)) vagas.push(i);
      }
      for (let i = vagas.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [vagas[i], vagas[j]] = [vagas[j], vagas[i]];
      }
      faltantes.forEach((v, idx) => {
        estado.ordemSorteio[String(v.id)] = vagas[idx];
        estado.ultimoSorteadoId = v.id;
      });
      estado.fase = 'sorteio';
      await salvarEstadoEleicao(camaraId, estado);
      await registrarAuditoria({
        camaraId,
        acao: 'SORTEAR_ORDEM_ELEICAO_MESA',
        entidade: 'EleicaoMesa',
        detalhes: `Ordem de votação sorteada para ${vereadores.length} vereadores`,
      });
    } else if (acao === 'limpar_sorteio') {
      estado.ordemSorteio = {};
      estado.ultimoSorteadoId = null;
      estado.vereadorVezId = null;
      await salvarEstadoEleicao(camaraId, estado);
    } else if (acao === 'iniciar_votacao') {
      // Se algum vereador não foi sorteado ainda, coloca nas vagas finais em ordem alfabética
      const faltantes = vereadores.filter((v) => !estado.ordemSorteio[String(v.id)]);
      for (const f of faltantes) {
        const prox = obterProximaPosicaoLivre(vereadores, estado.ordemSorteio);
        if (prox !== null) estado.ordemSorteio[String(f.id)] = prox;
      }
      estado.fase = 'votacao';
      estado.chapaProclamadaId = null;
      estado.vereadorVezId = encontrarProximoAVotar(
        vereadores,
        estado.ordemSorteio,
        estado.votos
      );
      await salvarEstadoEleicao(camaraId, estado);
      await registrarAuditoria({
        camaraId,
        acao: 'INICIAR_VOTACAO_MESA',
        entidade: 'EleicaoMesa',
        detalhes: `${estado.escrutinio}º Escrutínio iniciado`,
      });
    } else if (acao === 'definir_vez_votar') {
      const vereadorId = Number(body.vereadorId);
      if (idsValidos.has(vereadorId)) {
        estado.vereadorVezId = vereadorId;
        await salvarEstadoEleicao(camaraId, estado);
      }
    } else if (acao === 'registrar_voto') {
      const vereadorId = Number(body.vereadorId);
      const voto = String(body.voto || '').trim();
      if (!idsValidos.has(vereadorId)) {
        return NextResponse.json({ error: 'Vereador inválido.' }, { status: 400 });
      }

      if (!voto) {
        delete estado.votos[String(vereadorId)];
        estado.vereadorVezId = vereadorId;
      } else {
        const votoValido =
          ['BRANCO', 'NULO', 'ABSTENCAO', 'AUSENTE'].includes(voto) ||
          estado.chapas.some((c) => c.id === voto);
        if (!votoValido) {
          return NextResponse.json({ error: 'Opção de voto inválida.' }, { status: 400 });
        }
        estado.votos[String(vereadorId)] = {
          vereadorId,
          voto,
          updatedAt: Date.now(),
        };
        estado.ultimoVotoVereadorId = vereadorId;
        estado.vereadorVezId = encontrarProximoAVotar(
          vereadores,
          estado.ordemSorteio,
          estado.votos
        );
      }

      if (estado.fase !== 'resultado') {
        estado.fase = 'votacao';
      }

      await salvarEstadoEleicao(camaraId, estado);

      const verNome = vereadores.find((v) => v.id === vereadorId)?.nome || vereadorId;
      const votoLabel =
        estado.chapas.find((c) => c.id === voto)?.nome || voto || 'Removido';
      await registrarAuditoria({
        camaraId,
        acao: 'REGISTRAR_VOTO_MESA',
        entidade: 'EleicaoMesa',
        entidadeId: vereadorId,
        detalhes: `${verNome} -> ${votoLabel} (${estado.escrutinio}º Escrutínio)`,
      });
    } else if (acao === 'proclamar_resultado') {
      const apuracaoTemp = calcularApuracaoEleicao(estado, vereadores);
      const chapaId = String(body.chapaId || apuracaoTemp.liderChapaId || '');
      estado.fase = 'resultado';
      estado.chapaProclamadaId = chapaId || null;
      await salvarEstadoEleicao(camaraId, estado);
      await registrarAuditoria({
        camaraId,
        acao: 'PROCLAMAR_ELEICAO_MESA',
        entidade: 'EleicaoMesa',
        entidadeId: chapaId,
        detalhes: `Resultado proclamado no ${estado.escrutinio}º Escrutínio`,
      });
    } else if (acao === 'novo_escrutinio') {
      // Art. 25 RI: 2º e 3º escrutínios em caso de empate
      estado.escrutinio = Math.min(3, estado.escrutinio + 1);
      estado.votos = {};
      estado.ultimoVotoVereadorId = null;
      estado.chapaProclamadaId = null;
      estado.fase = 'votacao';
      estado.vereadorVezId = encontrarProximoAVotar(
        vereadores,
        estado.ordemSorteio,
        estado.votos
      );
      await salvarEstadoEleicao(camaraId, estado);
      await registrarAuditoria({
        camaraId,
        acao: 'NOVO_ESCRUTINIO_MESA',
        entidade: 'EleicaoMesa',
        detalhes: `Aberto ${estado.escrutinio}º Escrutínio por empate (Art. 25 RI)`,
      });
    } else if (acao === 'limpar_votos') {
      estado.votos = {};
      estado.ultimoVotoVereadorId = null;
      estado.chapaProclamadaId = null;
      estado.fase = 'votacao';
      estado.vereadorVezId = encontrarProximoAVotar(
        vereadores,
        estado.ordemSorteio,
        estado.votos
      );
      await salvarEstadoEleicao(camaraId, estado);
    } else if (acao === 'zerar_tudo') {
      const novo = criarEstadoInicialEleicao();
      await salvarEstadoEleicao(camaraId, novo);
      const apuracao = calcularApuracaoEleicao(novo, vereadores);
      return NextResponse.json({
        ok: true,
        estado: novo,
        vereadores,
        apuracao,
        serverTime: Date.now(),
      });
    } else {
      return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
    }

    const apuracao = calcularApuracaoEleicao(estado, vereadores);
    return NextResponse.json({
      ok: true,
      estado,
      vereadores,
      apuracao,
      serverTime: Date.now(),
    });
  } catch (err) {
    console.error('Erro em POST /api/eleicao-mesa:', err);
    return NextResponse.json(
      { error: 'Erro ao atualizar Eleição da Mesa.' },
      { status: 500 }
    );
  }
}
