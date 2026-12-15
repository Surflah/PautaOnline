export interface LinhaBrutaPdf {
  y: number;
  altura: number;
  texto: string;
}

export interface LinhaPdfAncorada {
  numeroLinha: number;
  canvasY: number;
  altura: number;
  texto: string;
  fracInicio: number;
  fracFim: number;
}

interface TokenRoteiro {
  norm: string;
  rawStart: number;
  rawEnd: number;
}

interface TokenPdf {
  norm: string;
  lineIdx: number;
}

const STOPWORDS_CURTAS = new Set([
  'a',
  'o',
  'e',
  'as',
  'os',
  'de',
  'da',
  'do',
  'das',
  'dos',
  'em',
  'no',
  'na',
  'nos',
  'nas',
  'ao',
  'aos',
  'um',
  'uma',
  'uns',
  'umas',
  'por',
  'com',
  'sem',
  'sob',
  'que',
  'se',
  'ou',
  'para',
  'pelo',
  'pela',
]);

const EXPANSOES_ABREV: Record<string, string[]> = {
  art: ['artigo', 'artigos'],
  arts: ['artigos', 'artigo'],
  par: ['paragrafo', 'paragrafos'],
  parag: ['paragrafo', 'paragrafos'],
  inc: ['inciso', 'incisos'],
  cap: ['capitulo', 'capitulos'],
  vers: ['versiculo', 'versiculos'],
  num: ['numero', 'numeros'],
  nro: ['numero', 'numeros'],
  proc: ['processo'],
  ind: ['indicacao', 'indicacoes'],
  req: ['requerimento'],
  proj: ['projeto'],
  ord: ['ordinaria', 'ordinario'],
  compl: ['complementar'],
  mun: ['municipal', 'municipio'],
  est: ['estado', 'estadual'],
  av: ['avenida'],
  dr: ['doutor'],
  dra: ['doutora'],
  sr: ['senhor'],
  sra: ['senhora'],
  ver: ['vereador', 'vereadora'],
};

const NUMEROS_EXTENSO: Record<string, string[]> = {
  '0': ['zero'],
  '1': ['um', 'uma', 'primeiro', 'primeira'],
  '2': ['dois', 'duas', 'segundo', 'segunda'],
  '3': ['tres', 'terceiro', 'terceira'],
  '4': ['quatro', 'quarto', 'quarta'],
  '5': ['cinco', 'quinto', 'quinta'],
  '6': ['seis', 'sexto', 'sexta'],
  '7': ['sete', 'setimo', 'setima'],
  '8': ['oito', 'oitavo', 'oitava'],
  '9': ['nove', 'nono', 'nona'],
  '10': ['dez', 'decimo', 'decima'],
  '11': ['onze', 'undecimo'],
  '12': ['doze', 'duodecimo'],
  '13': ['treze'],
  '14': ['quatorze', 'catorze'],
  '15': ['quinze'],
  '16': ['dezesseis'],
  '17': ['dezessete'],
  '18': ['dezoito'],
  '19': ['dezenove'],
  '20': ['vinte', 'vigesimo'],
  '21': ['vinte'],
  '30': ['trinta', 'trigesimo'],
  '31': ['trinta'],
  '40': ['quarenta'],
  '50': ['cinquenta'],
  '60': ['sessenta'],
  '70': ['setenta'],
  '80': ['oitenta'],
  '90': ['noventa'],
  '100': ['cem', 'cento'],
  '1000': ['mil'],
  '2024': ['dois', 'mil', 'vinte'],
  '2025': ['dois', 'mil', 'vinte'],
  '2026': ['dois', 'mil', 'vinte'],
  '2027': ['dois', 'mil', 'vinte'],
  i: ['primeiro', 'primeira', 'inciso'],
  ii: ['segundo', 'segunda'],
  iii: ['terceiro', 'terceira'],
  iv: ['quarto', 'quarta'],
  v: ['quinto', 'quinta'],
  vi: ['sexto', 'sexta'],
  vii: ['setimo', 'setima'],
  viii: ['oitavo', 'oitava'],
  ix: ['nono', 'nona'],
  x: ['decimo', 'decima'],
};

function normalizarPalavra(s: string): string {
  const base = s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ºª°]/g, '')
    .replace(/[^a-z0-9]/g, '');
  if (/^\d+$/.test(base)) {
    return base.replace(/^0+(?=\d)/, '');
  }
  return base;
}

function isTokenRelevante(norm: string): boolean {
  if (!norm) return false;
  if (/\d/.test(norm)) return true;
  if (/^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/.test(norm)) return true;
  if (STOPWORDS_CURTAS.has(norm)) return false;
  return norm.length >= 2;
}

function extrairTokensRoteiro(textoLimpo: string): TokenRoteiro[] {
  const tokens: TokenRoteiro[] = [];
  const re = /[\p{L}\p{N}ºª°]+/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(textoLimpo)) !== null) {
    const norm = normalizarPalavra(m[0]);
    if (!isTokenRelevante(norm)) continue;
    tokens.push({
      norm,
      rawStart: m.index,
      rawEnd: m.index + m[0].length,
    });
  }
  return tokens;
}

function extrairTokensLinhaPdf(textoLinha: string): string[] {
  const tokens: string[] = [];
  const re = /[\p{L}\p{N}ºª°]+/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(textoLinha)) !== null) {
    const norm = normalizarPalavra(m[0]);
    if (!isTokenRelevante(norm)) continue;
    tokens.push(norm);
  }
  return tokens;
}

function pesoSimilaridade(pdfTok: string, rotTok: string): number {
  if (pdfTok === rotTok) {
    if (pdfTok.length >= 6) return 1.35;
    if (pdfTok.length >= 4) return 1.15;
    return 1.0;
  }

  // Abreviações legislativas ("art" -> "artigo", "cap" -> "capitulo", etc.)
  const exp = EXPANSOES_ABREV[pdfTok];
  if (exp && exp.includes(rotTok)) return 0.95;

  // Números / algarismos romanos convertidos por extenso pela IA ("1" -> "primeiro", "43" -> "quarenta")
  const numLimpo = pdfTok.replace(/^0+(?=\d)/, '');
  const ext = NUMEROS_EXTENSO[numLimpo] || NUMEROS_EXTENSO[pdfTok];
  if (ext && ext.includes(rotTok)) return 0.85;

  // Se for número composto (ex: "43" -> começa na dezena "quarenta", "25" -> "vinte")
  if (/^\d{2}$/.test(numLimpo)) {
    const dezena = `${numLimpo[0]}0`;
    if (NUMEROS_EXTENSO[dezena]?.includes(rotTok)) return 0.8;
  }

  // Prefixo morfológico longo (>= 5 letras iguais e >= 75% do comprimento)
  const minLen = Math.min(pdfTok.length, rotTok.length);
  const maxLen = Math.max(pdfTok.length, rotTok.length);
  if (minLen >= 5 && minLen / maxLen >= 0.75) {
    let pref = 0;
    while (pref < minLen && pdfTok[pref] === rotTok[pref]) pref++;
    if (pref >= 5 && pref / maxLen >= 0.75) return 0.85;
  }

  return 0;
}

/**
 * Alinha as linhas visuais extraídas do PDF com o texto efetivamente falado (após edições do usuário ou IA).
 * - Elimina linhas do PDF que foram apagadas pelo usuário/IA (cabeçalhos, rodapés, trechos removidos).
 * - Calcula fracInicio e fracFim nas coordenadas EXATAS de caracteres de `textoRoteiro.trim()`,
 *   compatíveis 1:1 com as marcas SSML (`charIndex / textoLimpo.length`) do Google Cloud TTS.
 * - Interpola linhas intermediárias apenas quando houver um bloco real de prosa falada entre duas
 *   linhas casadas (ex.: tabelas orçamentárias convertidas em texto corrido pela IA).
 */
export function alinharLinhasPdfAoRoteiro(
  linhasBrutas: LinhaBrutaPdf[],
  textoRoteiro: string
): LinhaPdfAncorada[] {
  const textoLimpo = (textoRoteiro || '').trim();
  if (linhasBrutas.length === 0) return [];

  const totalCharsRoteiro = Math.max(1, textoLimpo.length);
  const rotTokens = extrairTokensRoteiro(textoLimpo);

  const tokensPorLinha: string[][] = linhasBrutas.map((l) =>
    extrairTokensLinhaPdf(l.texto)
  );
  const pdfTokens: TokenPdf[] = [];
  for (let i = 0; i < tokensPorLinha.length; i++) {
    for (const norm of tokensPorLinha[i]) {
      pdfTokens.push({ norm, lineIdx: i });
    }
  }

  // Fallback proporcional caso o texto do roteiro esteja vazio ou sem tokens
  if (rotTokens.length === 0 || pdfTokens.length === 0) {
    return construirFallbackProporcional(linhasBrutas);
  }

  const N = pdfTokens.length;
  const M = rotTokens.length;

  // Programação Dinâmica Monotônica (sequência global ótima de tokens PDF <-> Roteiro)
  // Usa matriz linearizada Float32Array + Uint8Array de direção (1=diag match, 2=pula PDF, 3=pula Roteiro)
  const cols = M + 1;
  const dp = new Float32Array((N + 1) * cols);
  const dir = new Uint8Array((N + 1) * cols);

  for (let i = 1; i <= N; i++) {
    const pTok = pdfTokens[i - 1].norm;
    const rowOffset = i * cols;
    const prevRowOffset = (i - 1) * cols;

    for (let j = 1; j <= M; j++) {
      // Opção A: Pular token do PDF (foi removido pelo usuário/IA)
      let best = dp[prevRowOffset + j];
      let bestDir = 2;

      // Opção B: Pular token do Roteiro (foi inserido pelo usuário/IA)
      const skipRot = dp[rowOffset + (j - 1)];
      if (skipRot > best) {
        best = skipRot;
        bestDir = 3;
      }

      // Opção C: Casar token do PDF com token do Roteiro
      const sim = pesoSimilaridade(pTok, rotTokens[j - 1].norm);
      if (sim > 0) {
        const diag = dp[prevRowOffset + (j - 1)] + sim;
        if (diag >= best) {
          best = diag;
          bestDir = 1;
        }
      }

      dp[rowOffset + j] = best;
      dir[rowOffset + j] = bestDir;
    }
  }

  // Backtracking para recuperar quais tokens de cada linha do PDF casaram no Roteiro
  interface EstatisticaLinha {
    totalTokens: number;
    matchedCount: number;
    somaPesos: number;
    minRawStart: number;
    maxRawEnd: number;
    minRotIdx: number;
    maxRotIdx: number;
  }

  const stats: EstatisticaLinha[] = linhasBrutas.map((_, idx) => ({
    totalTokens: tokensPorLinha[idx].length,
    matchedCount: 0,
    somaPesos: 0,
    minRawStart: Infinity,
    maxRawEnd: -1,
    minRotIdx: Infinity,
    maxRotIdx: -1,
  }));

  let pi = N;
  let rj = M;
  while (pi > 0 && rj > 0) {
    const d = dir[pi * cols + rj];
    if (d === 1) {
      const pItem = pdfTokens[pi - 1];
      const rItem = rotTokens[rj - 1];
      const peso = pesoSimilaridade(pItem.norm, rItem.norm);
      const st = stats[pItem.lineIdx];
      st.matchedCount++;
      st.somaPesos += peso;
      if (rItem.rawStart < st.minRawStart) st.minRawStart = rItem.rawStart;
      if (rItem.rawEnd > st.maxRawEnd) st.maxRawEnd = rItem.rawEnd;
      if (rj - 1 < st.minRotIdx) st.minRotIdx = rj - 1;
      if (rj - 1 > st.maxRotIdx) st.maxRotIdx = rj - 1;
      pi--;
      rj--;
    } else if (d === 2) {
      pi--;
    } else {
      rj--;
    }
  }

  // Decide quais linhas do PDF realmente pertencem ao texto falado (descarta cabeçalhos/rodapés/linhas apagadas)
  const linhaConfirmada: boolean[] = stats.map((st) => {
    if (st.matchedCount === 0 || st.totalTokens === 0) return false;
    const cobertura = st.matchedCount / st.totalTokens;

    // Linha curta (1 ou 2 palavras relevantes, ex: "LEI", "VERSÍCULO BÍBLICO", "Art. 2º")
    if (st.totalTokens <= 2) {
      return st.matchedCount >= 1 && st.somaPesos >= 0.85;
    }

    // Linha média/longa: exige ao menos 2 palavras relevantes casadas OU cobertura >= 40%
    if (st.matchedCount >= 2 && cobertura >= 0.25) {
      // Protege contra "casamento espalhado acidental" (ex: 2 palavras comuns separadas por 300 chars no texto)
      const spanTokensRot = st.maxRotIdx - st.minRotIdx + 1;
      if (spanTokensRot > Math.max(18, st.totalTokens * 4)) {
        return cobertura >= 0.5;
      }
      return true;
    }

    return cobertura >= 0.45;
  });

  const indicesConfirmados: number[] = [];
  for (let i = 0; i < linhaConfirmada.length; i++) {
    if (linhaConfirmada[i]) indicesConfirmados.push(i);
  }

  // Se nenhuma linha do PDF bateu com o texto (ex: texto 100% reescrito livremente), usa todas proporcionalmente
  if (indicesConfirmados.length === 0) {
    return construirFallbackProporcional(linhasBrutas);
  }

  // Constrói a lista apenas com as linhas que de fato são lidas
  // - Tudo antes da 1ª linha confirmada (ex: cabeçalho apagado) é ELIMINADO.
  // - Tudo depois da última linha confirmada (ex: rodapé apagado) é ELIMINADO.
  // - Entre duas linhas confirmadas A e B:
  //   * Se quase não há texto falado sobrando entre A e B (gap <= 45 chars), o usuário apagou essas linhas -> ELIMINADAS!
  //   * Se há bastante texto falado entre A e B (gap > 45 chars, ex: tabela/números lidos por extenso),
  //     inclui as linhas intermediárias interpolando o intervalo [A.maxRawEnd .. B.minRawStart] sobre elas.
  interface LinhaSelecionada {
    pdfIdx: number;
    charStart: number;
    charEnd: number;
  }

  const selecionadas: LinhaSelecionada[] = [];

  for (let k = 0; k < indicesConfirmados.length; k++) {
    const idxAtual = indicesConfirmados[k];
    const stAtual = stats[idxAtual];

    if (k > 0) {
      const idxAnt = indicesConfirmados[k - 1];
      const stAnt = stats[idxAnt];
      const qtdIntermediarias = idxAtual - idxAnt - 1;
      const gapChars = stAtual.minRawStart - stAnt.maxRawEnd;
      const gapTokens = stAtual.minRotIdx - stAnt.maxRotIdx - 1;

      if (qtdIntermediarias > 0 && gapChars > 45 && gapTokens >= 5) {
        // Há conteúdo falado real entre idxAnt e idxAtual (ex.: tabela convertida em prosa pela IA)
        const pesosInter: number[] = [];
        let somaPesosInter = 0;
        for (let m = idxAnt + 1; m < idxAtual; m++) {
          const p = Math.max(4, linhasBrutas[m].texto.length);
          pesosInter.push(p);
          somaPesosInter += p;
        }
        let cursorChar = stAnt.maxRawEnd;
        for (let m = 0; m < qtdIntermediarias; m++) {
          const fatia = (pesosInter[m] / Math.max(1, somaPesosInter)) * gapChars;
          const proxChar = cursorChar + fatia;
          selecionadas.push({
            pdfIdx: idxAnt + 1 + m,
            charStart: cursorChar,
            charEnd: proxChar,
          });
          cursorChar = proxChar;
        }
      }
    }

    selecionadas.push({
      pdfIdx: idxAtual,
      charStart: stAtual.minRawStart,
      charEnd: Math.max(stAtual.minRawStart + 1, stAtual.maxRawEnd),
    });
  }

  // Converte charStart..charEnd em frações monotônicas [0..1] do textoRoteiro.trim()
  const resultado: LinhaPdfAncorada[] = [];
  for (let i = 0; i < selecionadas.length; i++) {
    const sel = selecionadas[i];
    const bruta = linhasBrutas[sel.pdfIdx];

    let fracInicio = i === 0 ? 0 : sel.charStart / totalCharsRoteiro;
    if (i > 0) {
      const ant = resultado[i - 1].fracInicio;
      fracInicio = Math.max(ant + 0.001, Math.min(0.995, fracInicio));
    }

    resultado.push({
      numeroLinha: i + 1,
      canvasY: bruta.y,
      altura: bruta.altura,
      texto: bruta.texto,
      fracInicio,
      fracFim: 1,
    });
  }

  for (let i = 0; i < resultado.length; i++) {
    resultado[i].fracFim =
      i < resultado.length - 1 ? resultado[i + 1].fracInicio : 1.0;
  }

  return resultado;
}

function construirFallbackProporcional(
  linhasBrutas: LinhaBrutaPdf[]
): LinhaPdfAncorada[] {
  const pesos = linhasBrutas.map((l) => Math.max(4, l.texto.length));
  const total = Math.max(
    1,
    pesos.reduce((a, b) => a + b, 0)
  );
  let acum = 0;
  return linhasBrutas.map((l, idx) => {
    const fracInicio = idx === 0 ? 0 : acum / total;
    acum += pesos[idx];
    const fracFim = idx === linhasBrutas.length - 1 ? 1 : acum / total;
    return {
      numeroLinha: idx + 1,
      canvasY: l.y,
      altura: l.altura,
      texto: l.texto,
      fracInicio,
      fracFim,
    };
  });
}
