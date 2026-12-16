export type FaseEleicaoMesa = 'preparacao' | 'sorteio' | 'votacao' | 'resultado';

export type TipoVotoEspecial = 'BRANCO' | 'NULO' | 'ABSTENCAO' | 'AUSENTE';

export interface VereadorEleicao {
  id: number;
  nome: string;
  tratamento: string;
  isPresidente: boolean;
  isLicenciado: boolean;
}

export interface ChapaMesa {
  id: string;
  numero: number;
  nome: string;
  cor: string;
  presidente: string;
  vicePresidente: string;
  primeiroSecretario: string;
  segundoSecretario: string;
}

export interface VotoMesaRegistro {
  vereadorId: number;
  voto: string; // ChapaMesa.id ou TipoVotoEspecial
  updatedAt: number;
}

export interface EstadoEleicaoMesa {
  titulo: string;
  bienio: string;
  escrutinio: number; // 1, 2 ou 3 (Art. 25 RI)
  fase: FaseEleicaoMesa;
  chapas: ChapaMesa[];
  // Ordem de votação: mapa vereadorId -> posição (1..N)
  ordemSorteio: Record<string, number>;
  ultimoSorteadoId: number | null;
  // Turno ativo durante a votação aberta
  vereadorVezId: number | null;
  // Votos por vereadorId no escrutínio atual
  votos: Record<string, VotoMesaRegistro>;
  ultimoVotoVereadorId: number | null;
  chapaProclamadaId: string | null;
  atualizadoEm: number;
}

export interface ChapaRanqueada extends ChapaMesa {
  posicaoRanking: number;
  votosCount: number;
  percentual: number;
  votantes: VereadorEleicao[];
  emEmpate: boolean;
  vencedora: boolean;
}

export interface ResumoApuracaoMesa {
  ranking: ChapaRanqueada[];
  totalAptos: number;
  totalSorteados: number;
  totalVotosComputados: number;
  totalVotosValidosChapas: number;
  especiais: {
    brancos: VereadorEleicao[];
    nulos: VereadorEleicao[];
    abstencoes: VereadorEleicao[];
    ausentes: VereadorEleicao[];
  };
  maioriaSimplesMinima: number;
  empateNaLideranca: boolean;
  liderChapaId: string | null;
}

export const CORES_CHAPA_PREDEFINIDAS = [
  { id: '#2563EB', label: 'Azul Institucional' },
  { id: '#059669', label: 'Esmeralda' },
  { id: '#D97706', label: 'Âmbar / Ouro' },
  { id: '#7C3AED', label: 'Violeta' },
  { id: '#DC2626', label: 'Rubi' },
  { id: '#0891B2', label: 'Ciano' },
] as const;

export function criarEstadoInicialEleicao(): EstadoEleicaoMesa {
  return {
    titulo: 'Eleição da Mesa Diretora',
    bienio: '2027–2028',
    escrutinio: 1,
    fase: 'preparacao',
    chapas: [
      {
        id: 'chapa-1',
        numero: 1,
        nome: 'Chapa 01',
        cor: '#2563EB',
        presidente: '',
        vicePresidente: '',
        primeiroSecretario: '',
        segundoSecretario: '',
      },
      {
        id: 'chapa-2',
        numero: 2,
        nome: 'Chapa 02',
        cor: '#059669',
        presidente: '',
        vicePresidente: '',
        primeiroSecretario: '',
        segundoSecretario: '',
      },
    ],
    ordemSorteio: {},
    ultimoSorteadoId: null,
    vereadorVezId: null,
    votos: {},
    ultimoVotoVereadorId: null,
    chapaProclamadaId: null,
    atualizadoEm: Date.now(),
  };
}

export function parseEstadoEleicao(rawJson?: string | null): EstadoEleicaoMesa {
  const padrao = criarEstadoInicialEleicao();
  if (!rawJson) return padrao;
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') return padrao;
    return {
      ...padrao,
      ...parsed,
      chapas: Array.isArray(parsed.chapas) ? parsed.chapas : padrao.chapas,
      ordemSorteio:
        parsed.ordemSorteio && typeof parsed.ordemSorteio === 'object'
          ? parsed.ordemSorteio
          : {},
      votos:
        parsed.votos && typeof parsed.votos === 'object' ? parsed.votos : {},
    };
  } catch {
    return padrao;
  }
}

/**
 * Art. 21 § 5º do Regimento Interno:
 * "O sorteio da ordem de votação far-se-á por chamada, em ordem alfabética,
 * dos nomes dos Vereadores, pelo Presidente em exercício..."
 */
export function ordenarVereadoresAlfabetico<T extends { nome: string }>(
  vereadores: T[]
): T[] {
  return [...vereadores].sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })
  );
}

/**
 * Retorna os vereadores ordenados pela sequência sorteada (1º ao Nº).
 * Quem ainda não foi sorteado vai para o final em ordem alfabética.
 */
export function ordenarVereadoresPorSorteio<T extends { id: number; nome: string }>(
  vereadores: T[],
  ordemSorteio: Record<string, number>
): Array<{ vereador: T; posicaoSorteada: number | null }> {
  const alfabeticos = ordenarVereadoresAlfabetico(vereadores);
  return alfabeticos
    .map((v) => ({
      vereador: v,
      posicaoSorteada: ordemSorteio[String(v.id)] ?? null,
    }))
    .sort((a, b) => {
      if (a.posicaoSorteada !== null && b.posicaoSorteada !== null) {
        return a.posicaoSorteada - b.posicaoSorteada;
      }
      if (a.posicaoSorteada !== null) return -1;
      if (b.posicaoSorteada !== null) return 1;
      return a.vereador.nome.localeCompare(b.vereador.nome, 'pt-BR', {
        sensitivity: 'base',
      });
    });
}

/**
 * Retorna a menor posição livre (1..N) no sorteio da ordem de votação.
 */
export function obterProximaPosicaoLivre(
  vereadores: VereadorEleicao[],
  ordemSorteio: Record<string, number>
): number | null {
  const total = vereadores.length;
  const usadas = new Set(Object.values(ordemSorteio));
  for (let pos = 1; pos <= total; pos++) {
    if (!usadas.has(pos)) return pos;
  }
  return null;
}

/**
 * Determina o próximo vereador que deve votar na sequência sorteada.
 */
export function encontrarProximoAVotar(
  vereadores: VereadorEleicao[],
  ordemSorteio: Record<string, number>,
  votos: Record<string, VotoMesaRegistro>
): number | null {
  const emOrdem = ordenarVereadoresPorSorteio(vereadores, ordemSorteio);
  for (const item of emOrdem) {
    if (!votos[String(item.vereador.id)]) {
      return item.vereador.id;
    }
  }
  return null;
}

/**
 * Calcula automaticamente o ranking das chapas ordenadas da mais votada para a menos votada,
 * respeitando maioria simples (Art. 21 § 4º) e detecção de empate (Art. 25).
 */
export function calcularApuracaoEleicao(
  estado: EstadoEleicaoMesa,
  vereadores: VereadorEleicao[]
): ResumoApuracaoMesa {
  const ativos = ordenarVereadoresAlfabetico(vereadores);
  const verById = new Map<number, VereadorEleicao>();
  for (const v of ativos) verById.set(v.id, v);

  const votosPorChapa = new Map<string, VereadorEleicao[]>();
  for (const c of estado.chapas) {
    votosPorChapa.set(c.id, []);
  }

  const brancos: VereadorEleicao[] = [];
  const nulos: VereadorEleicao[] = [];
  const abstencoes: VereadorEleicao[] = [];
  const ausentes: VereadorEleicao[] = [];

  let totalVotosComputados = 0;
  let totalVotosValidosChapas = 0;

  for (const [verIdStr, reg] of Object.entries(estado.votos)) {
    const v = verById.get(Number(verIdStr));
    if (!v) continue;

    if (reg.voto === 'AUSENTE') {
      ausentes.push(v);
      continue;
    }

    totalVotosComputados++;

    if (reg.voto === 'BRANCO') {
      brancos.push(v);
    } else if (reg.voto === 'NULO') {
      nulos.push(v);
    } else if (reg.voto === 'ABSTENCAO') {
      abstencoes.push(v);
    } else if (votosPorChapa.has(reg.voto)) {
      votosPorChapa.get(reg.voto)!.push(v);
      totalVotosValidosChapas++;
    }
  }

  const basePercentual = Math.max(1, totalVotosValidosChapas);

  const ordenadas = [...estado.chapas]
    .map((c) => {
      const votantes = votosPorChapa.get(c.id) || [];
      const count = votantes.length;
      return {
        ...c,
        votantes,
        votosCount: count,
        percentual:
          totalVotosValidosChapas > 0
            ? Math.round((count / basePercentual) * 100)
            : 0,
      };
    })
    .sort((a, b) => {
      if (b.votosCount !== a.votosCount) {
        return b.votosCount - a.votosCount;
      }
      return a.numero - b.numero;
    });

  const maxVotos = ordenadas[0]?.votosCount ?? 0;
  const empatadasNoTopo =
    maxVotos > 0 &&
    ordenadas.filter((c) => c.votosCount === maxVotos).length > 1;

  const ranking: ChapaRanqueada[] = ordenadas.map((c, idx) => {
    const emEmpate = maxVotos > 0 && c.votosCount === maxVotos && empatadasNoTopo;
    const isLiderUnico = maxVotos > 0 && idx === 0 && !empatadasNoTopo;
    const vencedora =
      estado.chapaProclamadaId === c.id ||
      (estado.fase === 'resultado' && isLiderUnico);

    // Em caso de empate na pontuação, exibe o mesmo nº de classificação
    let posicaoRanking = idx + 1;
    if (idx > 0 && c.votosCount === ordenadas[idx - 1].votosCount) {
      let k = idx - 1;
      while (k > 0 && ordenadas[k - 1].votosCount === c.votosCount) k--;
      posicaoRanking = k + 1;
    }

    return {
      ...c,
      posicaoRanking,
      emEmpate,
      vencedora,
    };
  });

  const votantesPresentes = Math.max(0, ativos.length - ausentes.length);
  const maioriaSimplesMinima =
    totalVotosValidosChapas > 0
      ? Math.floor(totalVotosValidosChapas / 2) + 1
      : Math.floor(votantesPresentes / 2) + 1;

  return {
    ranking,
    totalAptos: ativos.length,
    totalSorteados: Object.keys(estado.ordemSorteio).filter((id) =>
      verById.has(Number(id))
    ).length,
    totalVotosComputados,
    totalVotosValidosChapas,
    especiais: {
      brancos,
      nulos,
      abstencoes,
      ausentes,
    },
    maioriaSimplesMinima,
    empateNaLideranca: empatadasNoTopo,
    liderChapaId:
      maxVotos > 0 && !empatadasNoTopo ? ordenadas[0].id : null,
  };
}
