import { getDocumentProxy } from 'unpdf';

interface FragmentoPdf {
  x: number;
  y: number;
  width: number;
  fontH: number;
  str: string;
}

interface LinhaVisualPdf {
  y: number;
  xLeft: number;
  xRight: number;
  fontH: number;
  texto: string;
}

const PALAVRAS_CONTINUACAO_FIM =
  /(?<![\p{L}\p{N}])(?:de|da|do|das|dos|em|no|na|nos|nas|ao|aos|à|às|e|ou|que|com|por|para|pelo|pela|pelos|pelas|um|uma|uns|umas|o|a|os|as|sob|sobre|entre|contra|perante|mediante|conforme|segundo|após|até)\s*$/iu;

const PALAVRAS_CONTINUACAO_INICIO =
  /^(?:de|da|do|das|dos|em|no|na|nos|nas|ao|aos|à|às|e|ou|que|com|por|para|pelo|pela|pelos|pelas|sob|sobre|entre|contra|conforme)(?![\p{L}\p{N}])/iu;

const PADRAO_NOVO_BLOCO_DESTACADO =
  /^(?:PROJETO\s+DE\s+|INDICAÇÃO\b|REQUERIMENTO\b|MOÇÃO\b|PARECER\b|MENSAGEM\b|PROCESSO\b|EMENDA\b|SUBEMENDA\b|DECRETO\b|PORTARIA\b|ATA\b|OFÍCIO\b|EDITAL\b|C\.?M\.?\s*(?:Nº|N\.|N°|\d)|AUTOR(?:IA)?\s*:|RELATOR(?:IA)?\s*:?|ASSUNTO\s*:?|EMENTA\s*:?|CONCLUSÃO\b|REDAÇÃO\s+FINAL\b|JUSTIFICATIVA\b|EXPOSIÇÃO\s+DE\s+MOTIVOS\b|PAÇO\s+MUNICIPAL\b|SALA\s+DAS\s+(?:SESSÕES|COMISSÕES)\b|PLENÁRIO\b|AOS\s+\d+\s+DIAS\b|Vereador(?:a)?\b|Presidente\b|Vice-Presidente\b|Relator(?:a)?\b|[12][ºª]\s*Secretári[oa]\b)/i;

const PADRAO_ASSINATURA_DIGITAL =
  /assinado\s+digitalmente|documento\s+assinado|icp[-\s]?brasil|autenticidade\s+e\s+integridade|código\s+verificador|chave\s+de\s+validação/i;

function mediana(valores: number[], padrao: number): number {
  if (valores.length === 0) return padrao;
  const ord = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ord.length / 2);
  return ord.length % 2 !== 0 ? ord[meio] : (ord[meio - 1] + ord[meio]) / 2;
}

function percentil(valores: number[], p: number, padrao: number): number {
  if (valores.length === 0) return padrao;
  const ord = [...valores].sort((a, b) => a - b);
  const idx = Math.min(
    ord.length - 1,
    Math.max(0, Math.floor((ord.length - 1) * p))
  );
  return ord[idx];
}

function unirFragmentosDaLinha(frags: FragmentoPdf[]): string {
  if (frags.length === 0) return '';
  const ordenados = [...frags].sort((a, b) => a.x - b.x);

  let resultado = ordenados[0].str;
  let prevEnd = ordenados[0].x + ordenados[0].width;
  let prevFontH = ordenados[0].fontH;

  for (let i = 1; i < ordenados.length; i++) {
    const atual = ordenados[i];
    const gap = atual.x - prevEnd;
    const refH = Math.max(prevFontH, atual.fontH, 8);

    const prevTemEspaco = /\s$/.test(resultado);
    const atualTemEspaco = /^\s/.test(atual.str);

    if (prevTemEspaco || atualTemEspaco) {
      resultado = `${resultado.trimEnd()} ${atual.str.trimStart()}`;
    } else if (ordenados[i - 1].width > 0 && gap < refH * 0.14) {
      // Ajuste fino de kerning dentro da mesma palavra (ex.: "PU" + "GER" -> "PUGER", "Proce" + "sso" -> "Processo")
      resultado += atual.str;
    } else if (/^[.,;:!?)\]}”"]/.test(atual.str) && gap < refH * 0.35) {
      resultado += atual.str;
    } else if (/[“"(\[]$/.test(resultado) && gap < refH * 0.35) {
      resultado += atual.str;
    } else {
      resultado += ` ${atual.str}`;
    }

    prevEnd = Math.max(prevEnd, atual.x + atual.width);
    prevFontH = atual.fontH;
  }

  // Remove espaço espúrio ao redor de hífen de ênclise/composição ("manifesta - se" -> "manifesta-se")
  return resultado
    .replace(/([a-zà-ú])\s+-\s+(se|lhe|lhes|me|te|nos|vos|o|a|os|as|lo|la|los|las)\b/gi, '$1-$2')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function saldoAspasDuplas(s: string): number {
  const aberturas = (s.match(/“/g) || []).length;
  const fechamentos = (s.match(/”/g) || []).length;
  if (aberturas !== 0 || fechamentos !== 0) {
    return aberturas - fechamentos;
  }
  const retas = (s.match(/"/g) || []).length;
  return retas % 2;
}

/**
 * Extrai o texto de cada página do PDF preservando quebras reais de parágrafos e adicionando
 * ponto final (".") automaticamente em títulos, subtítulos, linhas de identificação e fechos/assinaturas,
 * sem quebrar frases contínuas embrulhadas em múltiplas linhas.
 */
export async function extrairPaginasEstruturadasDoPdf(
  buf: Uint8Array
): Promise<Array<{ textoBruto: string; textoEstruturado: string }>> {
  const pdf = await getDocumentProxy(buf);
  const paginas: Array<{ textoBruto: string; textoEstruturado: string }> = [];

  for (let numPag = 1; numPag <= pdf.numPages; numPag++) {
    const page = await pdf.getPage(numPag);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const pageHeight = vp.height || 842;

    const fragmentos: FragmentoPdf[] = [];
    const textosBrutos: string[] = [];

    for (const rawItem of tc.items as Array<Record<string, unknown>>) {
      const str = String(rawItem.str ?? '');
      if (!str.trim()) continue;
      textosBrutos.push(str);

      const tx = rawItem.transform as number[] | undefined;
      if (!tx || tx.length < 6) continue;
      // Descarta marcas d'água verticais na margem lateral
      if (Math.abs(tx[1]) > Math.abs(tx[0])) continue;

      const fontH = Math.max(8, Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 11);
      const x = Number(tx[4] || 0);
      const y = pageHeight - Number(tx[5] || 0);
      const width = Math.max(0, Number(rawItem.width || 0));

      fragmentos.push({ x, y, width, fontH, str });
    }

    if (fragmentos.length === 0) {
      paginas.push({
        textoBruto: textosBrutos.join(' '),
        textoEstruturado: textosBrutos.join(' '),
      });
      continue;
    }

    fragmentos.sort((a, b) => {
      const tol = Math.max(4, Math.min(a.fontH, b.fontH) * 0.45);
      if (Math.abs(a.y - b.y) <= tol) return a.x - b.x;
      return a.y - b.y;
    });

    const gruposLinhas: { y: number; fontH: number; frags: FragmentoPdf[] }[] = [];
    for (const f of fragmentos) {
      const ult = gruposLinhas[gruposLinhas.length - 1];
      const tol = ult ? Math.max(4.5, Math.min(ult.fontH, f.fontH) * 0.48) : 5;
      if (ult && Math.abs(f.y - ult.y) <= tol) {
        ult.frags.push(f);
        ult.fontH = Math.max(ult.fontH, f.fontH);
      } else {
        gruposLinhas.push({ y: f.y, fontH: f.fontH, frags: [f] });
      }
    }

    let linhas: LinhaVisualPdf[] = gruposLinhas
      .map((g) => {
        const texto = unirFragmentosDaLinha(g.frags);
        const xLeft = Math.min(...g.frags.map((x) => x.x));
        const xRight = Math.max(...g.frags.map((x) => x.x + x.width));
        return { y: g.y, xLeft, xRight, fontH: g.fontH, texto };
      })
      .filter((l) => Boolean(l.texto));

    // Corta rodapé de assinatura digital ICP-Brasil se presente
    const idxAssinatura = linhas.findIndex((l) =>
      PADRAO_ASSINATURA_DIGITAL.test(l.texto)
    );
    if (idxAssinatura > 0) {
      linhas = linhas.slice(0, idxAssinatura);
    }

    // Remove numeração isolada de página no topo ou rodapé
    while (linhas.length > 1 && /^\d{1,3}$/.test(linhas[0].texto)) {
      linhas.shift();
    }
    while (
      linhas.length > 1 &&
      /^\d{1,3}$/.test(linhas[linhas.length - 1].texto)
    ) {
      linhas.pop();
    }

    if (linhas.length === 0) {
      paginas.push({ textoBruto: textosBrutos.join(' '), textoEstruturado: '' });
      continue;
    }

    const linhasCorpo = linhas.filter((l) => l.texto.length >= 25);
    const baseRef = linhasCorpo.length >= 2 ? linhasCorpo : linhas;
    const bodyLeft = percentil(
      baseRef.map((l) => l.xLeft),
      0.15,
      Math.min(...linhas.map((l) => l.xLeft))
    );
    const bodyRight = percentil(
      baseRef.map((l) => l.xRight),
      0.85,
      Math.max(...linhas.map((l) => l.xRight))
    );
    const bodyWidth = Math.max(120, bodyRight - bodyLeft);

    const dysCurto: number[] = [];
    for (let i = 0; i < linhas.length - 1; i++) {
      const dy = linhas[i + 1].y - linhas[i].y;
      if (dy > 2 && dy <= linhas[i].fontH * 2.3) {
        dysCurto.push(dy);
      }
    }
    const normalDy = mediana(dysCurto, 15);

    let textoSaida = '';
    let aspasAbertas = 0;

    for (let i = 0; i < linhas.length; i++) {
      const curr = linhas[i];
      const next = i < linhas.length - 1 ? linhas[i + 1] : null;
      const t = curr.texto.trim();

      // Remove sobrescrito inicial de versículo colado no início da linha (ex.: "³¹ Qual dos dois" -> "Qual dos dois")
      const tLimpo = t.replace(/^[¹²³⁴⁵⁶⁷⁸⁹⁰]+\s+(?=[A-ZÀ-Ú])/u, '');

      const deltaAspas = saldoAspasDuplas(tLimpo);
      if (tLimpo.includes('“') || tLimpo.includes('”')) {
        aspasAbertas = Math.max(0, aspasAbertas + deltaAspas);
      } else if (deltaAspas !== 0) {
        aspasAbertas = aspasAbertas === 0 ? 1 : 0;
      }

      const jaTemPontoFinal = /[.!?]["”')\]}]*$/.test(tLimpo);
      const jaTemDoisPontosOuPontoVirgula = /[:;]$/.test(tLimpo);
      const terminaComVirgulaOuTraco = /[,\-–—/]$/.test(tLimpo);
      const terminaComContinuacao =
        terminaComVirgulaOuTraco ||
        /[“"(\[]$/.test(tLimpo) ||
        PALAVRAS_CONTINUACAO_FIM.test(tLimpo);

      const encostouMargemDireita =
        curr.xRight >= bodyRight - Math.max(20, bodyWidth * 0.065);

      if (!next) {
        // Última linha da página
        const pareceTituloOuFechoCurto =
          !encostouMargemDireita &&
          !jaTemPontoFinal &&
          !jaTemDoisPontosOuPontoVirgula &&
          !terminaComContinuacao;
        textoSaida += pareceTituloOuFechoCurto ? `${tLimpo}.` : tLimpo;
        break;
      }

      const dy = next.y - curr.y;
      const proxTemRecuoParagrafo = next.xLeft > bodyLeft + 18 && next.xLeft > curr.xLeft + 14;
      const proxIniciaNovoBloco = PADRAO_NOVO_BLOCO_DESTACADO.test(next.texto);
      const proxComecaMinuscula = /^[a-zà-ú]/.test(next.texto) && !/^Vereador/i.test(next.texto);

      // 1. Linha já termina com '.', '!' ou '?'
      if (jaTemPontoFinal) {
        if (
          dy > normalDy * 1.24 ||
          !encostouMargemDireita ||
          proxTemRecuoParagrafo ||
          proxIniciaNovoBloco
        ) {
          textoSaida += `${tLimpo}\n\n`;
        } else {
          textoSaida += `${tLimpo} `;
        }
        continue;
      }

      // 2. Linha termina com ':' ou ';'
      if (jaTemDoisPontosOuPontoVirgula) {
        if (!encostouMargemDireita || dy > normalDy * 1.25 || proxIniciaNovoBloco) {
          textoSaida += `${tLimpo}\n`;
        } else {
          textoSaida += `${tLimpo} `;
        }
        continue;
      }

      // 3. Linha sem pontuação final: verificar se continua na linha de baixo
      if (
        terminaComContinuacao ||
        aspasAbertas > 0 ||
        proxComecaMinuscula
      ) {
        textoSaida += `${tLimpo} `;
        continue;
      }

      // Se alcançou a margem direita em espaçamento simples de parágrafo e a próxima não é um novo metadado
      if (encostouMargemDireita && dy <= normalDy * 1.3 && !proxIniciaNovoBloco) {
        textoSaida += `${tLimpo} `;
        continue;
      }

      // Se ambas são linhas centralizadas do MESMO título longo quebrado em 2 linhas (ex.: próxima começa com preposição)
      const ambasCentralizadas =
        curr.xLeft > bodyLeft + 20 &&
        curr.xRight < bodyRight - 20 &&
        next.xLeft > bodyLeft + 20 &&
        next.xRight < bodyRight - 20;
      if (
        ambasCentralizadas &&
        dy <= normalDy * 1.22 &&
        Math.abs(curr.fontH - next.fontH) <= 1 &&
        PALAVRAS_CONTINUACAO_INICIO.test(next.texto) &&
        !proxIniciaNovoBloco
      ) {
        textoSaida += `${tLimpo} `;
        continue;
      }

      // Caso contrário, é um TÍTULO, SUBTÍTULO, METADADO ou LINHA DE FECHO/ASSINATURA independente -> ganha ponto final!
      const separador = dy > normalDy * 1.45 ? '\n\n' : '\n';
      textoSaida += `${tLimpo}.${separador}`;
    }

    paginas.push({
      textoBruto: textosBrutos.join(' '),
      textoEstruturado: textoSaida.replace(/\n{3,}/g, '\n\n').trim(),
    });
  }

  return paginas;
}
