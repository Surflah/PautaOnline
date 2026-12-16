'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { NavbarInstitucional } from '@/components/NavbarInstitucional';
import {
  ChapaMesa,
  CORES_CHAPA_PREDEFINIDAS,
  EstadoEleicaoMesa,
  FaseEleicaoMesa,
  obterProximaPosicaoLivre,
  ordenarVereadoresAlfabetico,
  ordenarVereadoresPorSorteio,
  ResumoApuracaoMesa,
  VereadorEleicao,
} from '@/core/eleicao-mesa';
import {
  Award,
  CheckCircle2,
  Crown,
  Dices,
  Edit3,
  ExternalLink,
  ListOrdered,
  Plus,
  RotateCcw,
  Scale,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Tv,
  Users,
  Vote,
  X,
} from 'lucide-react';

function aplicarViewTransition(fn: () => void) {
  if (
    typeof document !== 'undefined' &&
    'startViewTransition' in document &&
    typeof (document as Document & { startViewTransition?: (cb: () => void) => void })
      .startViewTransition === 'function'
  ) {
    (document as Document & { startViewTransition: (cb: () => void) => void }).startViewTransition(
      fn
    );
  } else {
    fn();
  }
}

export default function EleicaoMesaControlePage() {
  const [estado, setEstado] = useState<EstadoEleicaoMesa | null>(null);
  const [vereadores, setVereadores] = useState<VereadorEleicao[]>([]);
  const [apuracao, setApuracao] = useState<ResumoApuracaoMesa | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [anuncioSr, setAnuncioSr] = useState('');
  const [toast, setToast] = useState('');

  // Campos de configuração da eleição
  const [tituloInput, setTituloInput] = useState('Eleição da Mesa Diretora');
  const [bienioInput, setBienioInput] = useState('2027–2028');

  // Modal de cadastro/edição de chapa (<dialog>)
  const dialogChapaRef = useRef<HTMLDialogElement | null>(null);
  const [chapaEditId, setChapaEditId] = useState<string>('');
  const [chapaNumero, setChapaNumero] = useState<number>(1);
  const [chapaNome, setChapaNome] = useState<string>('');
  const [chapaCor, setChapaCor] = useState<string>(CORES_CHAPA_PREDEFINIDAS[0].id);
  const [chapaPresidente, setChapaPresidente] = useState<string>('');
  const [chapaVice, setChapaVice] = useState<string>('');
  const [chapaPrimSec, setChapaPrimSec] = useState<string>('');
  const [chapaSegSec, setChapaSegSec] = useState<string>('');

  const bcRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      bcRef.current = new BroadcastChannel('eleicao_mesa_sync');
    }
    return () => {
      bcRef.current?.close();
    };
  }, []);

  const carregarDados = useCallback(async (silencioso = false) => {
    if (!silencioso) setCarregando(true);
    try {
      const res = await fetch('/api/eleicao-mesa', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.estado) {
        setEstado(data.estado);
        setVereadores(data.vereadores || []);
        setApuracao(data.apuracao || null);
        setTituloInput(data.estado.titulo || 'Eleição da Mesa Diretora');
        setBienioInput(data.estado.bienio || '2027–2028');
      }
    } finally {
      if (!silencioso) setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const executarAcao = useCallback(
    async (payload: Record<string, unknown>, msgFeedback?: string) => {
      setOcupado(true);
      try {
        const res = await fetch('/api/eleicao-mesa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (res.ok && data.estado) {
          aplicarViewTransition(() => {
            setEstado(data.estado);
            setVereadores(data.vereadores || []);
            setApuracao(data.apuracao || null);
          });
          bcRef.current?.postMessage({
            estado: data.estado,
            vereadores: data.vereadores,
            apuracao: data.apuracao,
            serverTime: data.serverTime,
          });
          if (msgFeedback) {
            setToast(msgFeedback);
            setAnuncioSr(msgFeedback);
          }
        } else if (data.error) {
          setToast(`⚠️ ${data.error}`);
        }
      } finally {
        setOcupado(false);
      }
    },
    []
  );

  function abrirModalChapa(chapa?: ChapaMesa) {
    if (chapa) {
      setChapaEditId(chapa.id);
      setChapaNumero(chapa.numero);
      setChapaNome(chapa.nome);
      setChapaCor(chapa.cor);
      setChapaPresidente(chapa.presidente);
      setChapaVice(chapa.vicePresidente);
      setChapaPrimSec(chapa.primeiroSecretario);
      setChapaSegSec(chapa.segundoSecretario);
    } else {
      const proxNum =
        (estado?.chapas.reduce((max, c) => Math.max(max, c.numero), 0) || 0) + 1;
      setChapaEditId('');
      setChapaNumero(proxNum);
      setChapaNome(`Chapa ${String(proxNum).padStart(2, '0')}`);
      setChapaCor(
        CORES_CHAPA_PREDEFINIDAS[(proxNum - 1) % CORES_CHAPA_PREDEFINIDAS.length].id
      );
      setChapaPresidente('');
      setChapaVice('');
      setChapaPrimSec('');
      setChapaSegSec('');
    }
    dialogChapaRef.current?.showModal();
  }

  async function salvarChapaSubmit(e: React.FormEvent) {
    e.preventDefault();
    await executarAcao(
      {
        acao: 'salvar_chapa',
        id: chapaEditId || undefined,
        numero: chapaNumero,
        nome: chapaNome,
        cor: chapaCor,
        presidente: chapaPresidente,
        vicePresidente: chapaVice,
        primeiroSecretario: chapaPrimSec,
        segundoSecretario: chapaSegSec,
      },
      `Chapa "${chapaNome}" salva com sucesso!`
    );
    dialogChapaRef.current?.close();
  }

  const vereadoresAlfabeticos = useMemo(
    () => ordenarVereadoresAlfabetico(vereadores),
    [vereadores]
  );

  const vereadoresOrdenadosSorteio = useMemo(
    () =>
      estado
        ? ordenarVereadoresPorSorteio(vereadores, estado.ordemSorteio)
        : [],
    [vereadores, estado]
  );

  const proximaPosicaoSorteio = useMemo(
    () =>
      estado
        ? obterProximaPosicaoLivre(vereadores, estado.ordemSorteio)
        : null,
    [vereadores, estado]
  );

  const vereadorVez = useMemo(
    () =>
      vereadores.find((v) => v.id === estado?.vereadorVezId) || null,
    [vereadores, estado?.vereadorVezId]
  );

  const fases: Array<{ id: FaseEleicaoMesa; label: string; desc: string }> = [
    { id: 'preparacao', label: '1. Chapas Inscritas', desc: 'Art. 21 § 3º' },
    { id: 'sorteio', label: '2. Sorteio da Ordem', desc: 'Art. 21 § 5º' },
    { id: 'votacao', label: '3. Votação Aberta', desc: 'Art. 21 § 4º' },
    { id: 'resultado', label: '4. Proclamação', desc: 'Art. 25' },
  ];

  const faseAtual = estado?.fase || 'preparacao';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <NavbarInstitucional />

      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {anuncioSr}
      </div>

      <datalist id="lista-vereadores-itapoa">
        {vereadoresAlfabeticos.map((v) => (
          <option key={v.id} value={v.nome} />
        ))}
      </datalist>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Cabeçalho + Ações Broadcast */}
        <section className="rounded-3xl bg-gradient-to-r from-[#0A2540] via-[#0F2942] to-[#1E3A8A] text-white p-6 shadow-xl">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-200 text-xs font-extrabold uppercase tracking-wider">
                <Crown className="w-3.5 h-3.5" />
                <span>
                  Regimento Interno — Arts. 19 a 25 • {estado?.escrutinio || 1}º Escrutínio
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {estado?.titulo || 'Eleição da Mesa Diretora'}{' '}
                <span className="text-amber-300">({estado?.bienio || '2027–2028'})</span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-200">
                Voto aberto, maioria simples, voto assegurado a todos os vereadores inclusive
                candidatos (Art. 21 § 4º) e sorteio da ordem a partir da chamada alfabética (Art. 21 § 5º).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="/eleicao-mesa/telao"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm shadow-lg shadow-amber-400/20 transition-all"
                title="Abre o Telão OBS 16:9 com quadro fixo permanente para sobrepor a câmera do Plenário"
              >
                <Tv className="w-5 h-5" />
                <span>Abrir Telão / OBS (c/ Câmera 16:9)</span>
                <ExternalLink className="w-4 h-4" />
              </a>

              <a
                href="/eleicao-mesa/telao?camera=vazado"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-amber-200 border border-amber-300/30 text-xs sm:text-sm font-bold transition-all"
                title="Abre o Telão com janela 16:9 transparente (vazado) caso queira deixar a câmera por trás da Fonte de Navegador no OBS"
              >
                <span>Telão OBS Vazado</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <button
                type="button"
                disabled={ocupado}
                onClick={() => {
                  if (
                    window.confirm(
                      'Deseja reiniciar toda a eleição (sorteio, votos e escrutínio)?'
                    )
                  ) {
                    executarAcao({ acao: 'zerar_tudo' }, 'Eleição reiniciada.');
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs sm:text-sm font-bold cursor-pointer transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Zerar Tudo</span>
              </button>
            </div>
          </div>

          {/* Stepper de Fases da Sessão */}
          <nav
            aria-label="Fases da Eleição da Mesa Diretora"
            className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-2.5"
          >
            {fases.map((f) => {
              const ativo = faseAtual === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  disabled={ocupado}
                  onClick={() =>
                    executarAcao(
                      { acao: 'mudar_fase', fase: f.id },
                      `Fase alterada para ${f.label}`
                    )
                  }
                  className={`text-left px-4 py-3 rounded-2xl border transition-all cursor-pointer min-h-[54px] ${
                    ativo
                      ? 'bg-white text-slate-900 border-white shadow-lg'
                      : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/15'
                  }`}
                >
                  <div className="text-xs sm:text-sm font-extrabold">{f.label}</div>
                  <div
                    className={`text-[11px] font-semibold ${
                      ativo ? 'text-blue-700' : 'text-blue-200/80'
                    }`}
                  >
                    {f.desc}
                  </div>
                </button>
              );
            })}
          </nav>
        </section>

        {toast && (
          <div className="px-5 py-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{toast}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast('')}
              className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
              aria-label="Fechar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {carregando || !estado || !apuracao ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-500 font-semibold">
            Carregando painel da Eleição da Mesa Diretora...
          </div>
        ) : (
          <>
            {/* FASE 1: PREPARAÇÃO E CHAPAS INSCRITAS */}
            {faseAtual === 'preparacao' && (
              <div className="space-y-6">
                <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                  <h2 className="text-base font-extrabold text-slate-900 mb-4 flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-blue-600" />
                    <span>Identificação da Eleição</span>
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                    <div>
                      <label
                        htmlFor="titulo-eleicao"
                        className="block text-xs font-bold uppercase text-slate-600 mb-1.5"
                      >
                        Título no Telão
                      </label>
                      <input
                        id="titulo-eleicao"
                        type="text"
                        value={tituloInput}
                        onChange={(e) => setTituloInput(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="bienio-eleicao"
                        className="block text-xs font-bold uppercase text-slate-600 mb-1.5"
                      >
                        Biênio / Mandato da Mesa
                      </label>
                      <input
                        id="bienio-eleicao"
                        type="text"
                        value={bienioInput}
                        onChange={(e) => setBienioInput(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() =>
                        executarAcao(
                          {
                            acao: 'configurar_eleicao',
                            titulo: tituloInput,
                            bienio: bienioInput,
                          },
                          'Dados da eleição atualizados no Telão!'
                        )
                      }
                      className="min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer transition-all"
                    >
                      Salvar Identificação
                    </button>
                  </div>
                </section>

                <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                        <Users className="w-5 h-5 text-blue-600" />
                        <span>Chapas Inscritas (Art. 21 § 3º do Regimento Interno)</span>
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Cadastre as chapas protocoladas com os 4 cargos: Presidente,
                        Vice-Presidente, 1º Secretário e 2º Secretário.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => abrirModalChapa()}
                      className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer shadow-sm"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Nova Chapa</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {estado.chapas.map((chapa) => (
                      <article
                        key={chapa.id}
                        className="rounded-2xl border border-slate-200 p-5 bg-slate-50/60 space-y-4 relative overflow-hidden"
                      >
                        <div
                          className="absolute left-0 top-0 bottom-0 w-2"
                          style={{ backgroundColor: chapa.cor }}
                        />
                        <div className="flex items-start justify-between gap-3 pl-2">
                          <div>
                            <span
                              className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-black text-white uppercase tracking-wider mb-1"
                              style={{ backgroundColor: chapa.cor }}
                            >
                              Nº {String(chapa.numero).padStart(2, '0')}
                            </span>
                            <h3 className="text-lg font-extrabold text-slate-900">
                              {chapa.nome}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => abrirModalChapa(chapa)}
                              className="p-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                              title="Editar Chapa"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Remover "${chapa.nome}"?`)) {
                                  executarAcao(
                                    { acao: 'excluir_chapa', id: chapa.id },
                                    'Chapa removida.'
                                  );
                                }
                              }}
                              className="p-2.5 rounded-xl bg-white border border-red-200 hover:bg-red-50 text-red-600 cursor-pointer"
                              title="Excluir Chapa"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pl-2 text-xs">
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                            <dt className="text-slate-500 font-bold uppercase text-[10px]">
                              Presidente
                            </dt>
                            <dd className="font-extrabold text-slate-900 mt-0.5">
                              {chapa.presidente || 'A definir'}
                            </dd>
                          </div>
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                            <dt className="text-slate-500 font-bold uppercase text-[10px]">
                              Vice-Presidente
                            </dt>
                            <dd className="font-bold text-slate-800 mt-0.5">
                              {chapa.vicePresidente || 'A definir'}
                            </dd>
                          </div>
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                            <dt className="text-slate-500 font-bold uppercase text-[10px]">
                              1º Secretário
                            </dt>
                            <dd className="font-bold text-slate-800 mt-0.5">
                              {chapa.primeiroSecretario || 'A definir'}
                            </dd>
                          </div>
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200/80">
                            <dt className="text-slate-500 font-bold uppercase text-[10px]">
                              2º Secretário
                            </dt>
                            <dd className="font-bold text-slate-800 mt-0.5">
                              {chapa.segundoSecretario || 'A definir'}
                            </dd>
                          </div>
                        </dl>
                      </article>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex justify-end">
                    <button
                      type="button"
                      disabled={ocupado || estado.chapas.length === 0}
                      onClick={() =>
                        executarAcao(
                          { acao: 'mudar_fase', fase: 'sorteio' },
                          'Fase de Sorteio da Ordem iniciada no Telão!'
                        )
                      }
                      className="min-h-[52px] inline-flex items-center gap-2.5 px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-sm shadow-md cursor-pointer transition-all"
                    >
                      <ListOrdered className="w-5 h-5" />
                      <span>Avançar para Sorteio da Ordem de Votação →</span>
                    </button>
                  </div>
                </section>
              </div>
            )}

            {/* FASE 2: SORTEIO DA ORDEM DE VOTAÇÃO (ART. 21 § 5º) */}
            {faseAtual === 'sorteio' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Coluna Esquerda: Chamada Alfabética para o Sorteio Mecânico */}
                <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                        <Dices className="w-5 h-5 text-blue-600" />
                        <span>Chamada Alfabética — Sorteio (Art. 21 § 5º)</span>
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Ao chamar o vereador em ordem alfabética e retirar o número da urna
                        mecânica, clique no número sorteado (ou em &ldquo;Próxima Vaga&rdquo;)
                        para posicioná-lo ao vivo no Telão.
                      </p>
                    </div>
                  </div>

                  {/* Ações rápidas de sorteio */}
                  <div className="flex flex-wrap items-center gap-2.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                    <button
                      type="button"
                      disabled={ocupado || apuracao.totalSorteados >= vereadores.length}
                      onClick={() =>
                        executarAcao(
                          { acao: 'sortear_proximo_aleatorio' },
                          'Próxima posição sorteada eletronicamente!'
                        )
                      }
                      className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer transition-all"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Sortear 1 Aleatório</span>
                    </button>

                    <button
                      type="button"
                      disabled={ocupado || vereadores.length === 0}
                      onClick={() =>
                        executarAcao(
                          { acao: 'sortear_todos_aleatorio', reiniciar: false },
                          'Ordem completa sorteada eletronicamente!'
                        )
                      }
                      className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer transition-all"
                    >
                      <Shuffle className="w-4 h-4" />
                      <span>Sortear Restantes Automaticamente</span>
                    </button>

                    <button
                      type="button"
                      disabled={ocupado || apuracao.totalSorteados === 0}
                      onClick={() =>
                        executarAcao({ acao: 'limpar_sorteio' }, 'Sorteio zerado.')
                      }
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-40 text-slate-700 text-xs font-bold cursor-pointer transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Limpar Sorteio</span>
                    </button>
                  </div>

                  {/* Lista Alfabética */}
                  <div className="space-y-3">
                    {vereadoresAlfabeticos.map((v, idxAlf) => {
                      const posAtual = estado.ordemSorteio[String(v.id)] ?? null;
                      const recemSorteado = estado.ultimoSorteadoId === v.id;

                      return (
                        <div
                          key={v.id}
                          className={`rounded-2xl border p-4 transition-all ${
                            recemSorteado
                              ? 'border-amber-400 bg-amber-50/70 shadow-sm'
                              : posAtual !== null
                              ? 'border-emerald-200 bg-emerald-50/40'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 text-xs font-black flex items-center justify-center tabular-nums shrink-0">
                                {idxAlf + 1}
                              </span>
                              <div>
                                <p className="text-sm font-extrabold text-slate-900">
                                  {v.tratamento} {v.nome}
                                </p>
                                <p className="text-[11px] font-semibold text-slate-500">
                                  {posAtual !== null
                                    ? `Sorteado para votar na ${posAtual}ª posição`
                                    : 'Aguardando retirada do número'}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {posAtual === null && proximaPosicaoSorteio !== null && (
                                <button
                                  type="button"
                                  disabled={ocupado}
                                  onClick={() =>
                                    executarAcao(
                                      {
                                        acao: 'atribuir_proxima_posicao',
                                        vereadorId: v.id,
                                      },
                                      `${v.nome} posicionado(a) em ${proximaPosicaoSorteio}º lugar!`
                                    )
                                  }
                                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer transition-all"
                                >
                                  Colocar em {proximaPosicaoSorteio}º
                                </button>
                              )}

                              {posAtual !== null && (
                                <button
                                  type="button"
                                  disabled={ocupado}
                                  onClick={() =>
                                    executarAcao(
                                      {
                                        acao: 'atribuir_posicao_sorteio',
                                        vereadorId: v.id,
                                        posicao: null,
                                      },
                                      `${v.nome} removido(a) da posição ${posAtual}º.`
                                    )
                                  }
                                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer flex items-center gap-1.5"
                                  title="Clique para limpar a posição"
                                >
                                  <span>{posAtual}º Lugar</span>
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Grade numérica direta para digitar o número exato tirado da urna mecânica */}
                          <div className="mt-3 pt-3 border-t border-slate-200/70 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold text-slate-500 mr-1">
                              Nº da Urna:
                            </span>
                            {Array.from({ length: vereadores.length }, (_, i) => i + 1).map(
                              (num) => {
                                const ocupadoPorOutro = Object.entries(
                                  estado.ordemSorteio
                                ).some(
                                  ([vid, p]) => p === num && Number(vid) !== v.id
                                );
                                const selecionadoAqui = posAtual === num;
                                return (
                                  <button
                                    key={num}
                                    type="button"
                                    disabled={ocupado}
                                    onClick={() =>
                                      executarAcao(
                                        {
                                          acao: 'atribuir_posicao_sorteio',
                                          vereadorId: v.id,
                                          posicao: selecionadoAqui ? null : num,
                                        },
                                        selecionadoAqui
                                          ? `Posição ${num}º liberada.`
                                          : `${v.nome} sorteado(a) para ${num}º lugar!`
                                      )
                                    }
                                    className={`w-9 h-9 rounded-lg text-xs font-black tabular-nums transition-all cursor-pointer ${
                                      selecionadoAqui
                                        ? 'bg-emerald-600 text-white ring-2 ring-emerald-300 shadow-sm'
                                        : ocupadoPorOutro
                                        ? 'bg-slate-100 text-slate-400 hover:bg-amber-100 hover:text-amber-800'
                                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-blue-50 hover:border-blue-400'
                                    }`}
                                    title={
                                      ocupadoPorOutro
                                        ? `Posição ${num}º já ocupada (clique para trocar)`
                                        : `Definir ${num}º na ordem`
                                    }
                                  >
                                    {num}º
                                  </button>
                                );
                              }
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Coluna Direita: Sequência Oficial Formada Ao Vivo */}
                <section className="lg:col-span-5 bg-[#0A2540] text-white rounded-2xl p-6 shadow-xl space-y-5 sticky top-24">
                  <div className="flex items-center justify-between border-b border-white/15 pb-4">
                    <div>
                      <h2 className="text-lg font-extrabold flex items-center gap-2">
                        <ListOrdered className="w-5 h-5 text-amber-400" />
                        <span>Ordem Oficial de Votação</span>
                      </h2>
                      <p className="text-xs text-blue-200 mt-0.5 tabular-nums">
                        {apuracao.totalSorteados} de {vereadores.length} vereadores
                        posicionados
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {Array.from({ length: vereadores.length }, (_, i) => i + 1).map(
                      (pos) => {
                        const encontrado = vereadoresOrdenadosSorteio.find(
                          (x) => x.posicaoSorteada === pos
                        );
                        const recem =
                          encontrado &&
                          estado.ultimoSorteadoId === encontrado.vereador.id;

                        return (
                          <div
                            key={pos}
                            style={{ viewTransitionName: `sort-slot-${pos}` }}
                            className={`eleicao-sort-item flex items-center justify-between gap-3 px-4 py-3 rounded-xl border transition-all ${
                              recem
                                ? 'bg-amber-400/20 border-amber-300 text-white shadow-md'
                                : encontrado
                                ? 'bg-white/10 border-white/20 text-white'
                                : 'bg-white/5 border-dashed border-white/15 text-slate-400'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black tabular-nums shrink-0 ${
                                  encontrado
                                    ? 'bg-emerald-500 text-slate-950'
                                    : 'bg-white/10 text-slate-300'
                                }`}
                              >
                                {pos}º
                              </span>
                              <span className="font-bold text-sm truncate">
                                {encontrado
                                  ? `${encontrado.vereador.tratamento} ${encontrado.vereador.nome}`
                                  : 'Aguardando sorteio da urna...'}
                              </span>
                            </div>
                            {recem && (
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 shrink-0">
                                Novo
                              </span>
                            )}
                          </div>
                        );
                      }
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={ocupado || estado.chapas.length === 0}
                    onClick={() =>
                      executarAcao(
                        { acao: 'iniciar_votacao' },
                        'Votação Aberta iniciada conforme ordem sorteada!'
                      )
                    }
                    className="w-full min-h-[56px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-base flex items-center justify-center gap-2.5 shadow-lg cursor-pointer transition-all"
                  >
                    <Vote className="w-5 h-5" />
                    <span>Iniciar Votação Aberta (1º ao {vereadores.length}º) →</span>
                  </button>
                </section>
              </div>
            )}

            {/* FASE 3 & 4: VOTAÇÃO ABERTA E APURAÇÃO AUTOMÁTICA */}
            {(faseAtual === 'votacao' || faseAtual === 'resultado') && (
              <div className="space-y-6">
                {/* Painel do Vereador da Vez (para Registro Instantâneo do Voto Aberto) */}
                {faseAtual === 'votacao' && (
                  <section className="bg-white rounded-3xl border-2 border-blue-500 p-6 shadow-lg space-y-5">
                    {vereadorVez ? (
                      <>
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
                          <div>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-black uppercase tracking-wider">
                              🗣️ Chamada em Votação Aberta (Art. 21 § 4º)
                            </span>
                            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5">
                              {estado.ordemSorteio[String(vereadorVez.id)]
                                ? `${estado.ordemSorteio[String(vereadorVez.id)]}º a votar — `
                                : ''}
                              {vereadorVez.tratamento} {vereadorVez.nome}
                            </h2>
                          </div>
                          <div className="text-right text-xs font-bold text-slate-500 tabular-nums">
                            {apuracao.totalVotosComputados} de {apuracao.totalAptos} votos
                            registrados
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                          {estado.chapas.map((chapa) => {
                            const jaVotouNessa =
                              estado.votos[String(vereadorVez.id)]?.voto === chapa.id;
                            return (
                              <button
                                key={chapa.id}
                                type="button"
                                disabled={ocupado}
                                onClick={() =>
                                  executarAcao(
                                    {
                                      acao: 'registrar_voto',
                                      vereadorId: vereadorVez.id,
                                      voto: chapa.id,
                                    },
                                    `Voto registrado: ${vereadorVez.nome} → ${chapa.nome}`
                                  )
                                }
                                style={{
                                  borderColor: jaVotouNessa ? chapa.cor : undefined,
                                }}
                                className={`min-h-[84px] text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                                  jaVotouNessa
                                    ? 'bg-blue-50 shadow-md'
                                    : 'bg-slate-50 hover:bg-white border-slate-200 hover:border-blue-400 hover:shadow-md'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className="px-2.5 py-0.5 rounded-full text-[11px] font-black text-white"
                                    style={{ backgroundColor: chapa.cor }}
                                  >
                                    Votar {chapa.nome}
                                  </span>
                                  <span className="text-xs font-black text-slate-400 tabular-nums">
                                    Nº {String(chapa.numero).padStart(2, '0')}
                                  </span>
                                </div>
                                <p className="text-sm font-extrabold text-slate-900">
                                  Pres.: {chapa.presidente || 'A definir'}
                                </p>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 pt-2">
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() =>
                              executarAcao(
                                {
                                  acao: 'registrar_voto',
                                  vereadorId: vereadorVez.id,
                                  voto: 'ABSTENCAO',
                                },
                                `${vereadorVez.nome}: Abstenção`
                              )
                            }
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-extrabold cursor-pointer"
                          >
                            Abstenção
                          </button>
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() =>
                              executarAcao(
                                {
                                  acao: 'registrar_voto',
                                  vereadorId: vereadorVez.id,
                                  voto: 'BRANCO',
                                },
                                `${vereadorVez.nome}: Em Branco`
                              )
                            }
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-extrabold cursor-pointer"
                          >
                            Em Branco
                          </button>
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() =>
                              executarAcao(
                                {
                                  acao: 'registrar_voto',
                                  vereadorId: vereadorVez.id,
                                  voto: 'NULO',
                                },
                                `${vereadorVez.nome}: Voto Nulo`
                              )
                            }
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-extrabold cursor-pointer"
                          >
                            Voto Nulo
                          </button>
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() =>
                              executarAcao(
                                {
                                  acao: 'registrar_voto',
                                  vereadorId: vereadorVez.id,
                                  voto: 'AUSENTE',
                                },
                                `${vereadorVez.nome}: Ausente`
                              )
                            }
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-100 hover:bg-red-200 text-red-900 text-xs font-extrabold cursor-pointer"
                          >
                            Ausente
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                          <h2 className="text-xl font-extrabold text-emerald-800 flex items-center gap-2">
                            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                            <span>Todos os vereadores já votaram neste escrutínio!</span>
                          </h2>
                          <p className="text-xs text-slate-600 mt-1">
                            Clique em qualquer vereador na lista abaixo para retificar o voto
                            (Art. 208) ou proclame o resultado oficial.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2.5">
                          {apuracao.empateNaLideranca && estado.escrutinio < 3 ? (
                            <button
                              type="button"
                              disabled={ocupado}
                              onClick={() =>
                                executarAcao(
                                  { acao: 'novo_escrutinio' },
                                  `${estado.escrutinio + 1}º Escrutínio aberto (Art. 25)!`
                                )
                              }
                              className="min-h-[50px] px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm flex items-center gap-2 cursor-pointer shadow-md"
                            >
                              <Scale className="w-5 h-5" />
                              <span>
                                Empate! Abrir {estado.escrutinio + 1}º Escrutínio (Art. 25)
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={ocupado || !apuracao.liderChapaId}
                              onClick={() =>
                                executarAcao(
                                  {
                                    acao: 'proclamar_resultado',
                                    chapaId: apuracao.liderChapaId,
                                  },
                                  'Resultado oficial proclamado no Telão!'
                                )
                              }
                              className="min-h-[50px] px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-black text-sm flex items-center gap-2 cursor-pointer shadow-md"
                            >
                              <Trophy className="w-5 h-5" />
                              <span>Proclamar Chapa Eleita</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {faseAtual === 'resultado' && (
                  <section className="rounded-3xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-6 shadow-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 shadow-lg">
                        <Trophy className="w-8 h-8" />
                      </div>
                      <div>
                        <p className="text-xs font-black uppercase tracking-widest text-emerald-100">
                          Resultado Proclamado — {estado.escrutinio}º Escrutínio
                        </p>
                        <h2 className="text-2xl font-black">
                          {apuracao.ranking.find((r) => r.vencedora)?.nome ||
                            apuracao.ranking[0]?.nome}{' '}
                          Eleita!
                        </h2>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() =>
                        executarAcao(
                          { acao: 'mudar_fase', fase: 'votacao' },
                          'Retornando à fase de votação.'
                        )
                      }
                      className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
                    >
                      Voltar para Votação
                    </button>
                  </section>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Esquerda: Ordem Sorteada e Votos Abertos */}
                  <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                      <h2 className="text-base font-extrabold text-slate-900">
                        Ordem Sorteada de Votação
                      </h2>
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => {
                          if (window.confirm('Limpar os votos deste escrutínio?')) {
                            executarAcao(
                              { acao: 'limpar_votos' },
                              'Votos do escrutínio reiniciados.'
                            );
                          }
                        }}
                        className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                      >
                        Zerar Votos
                      </button>
                    </div>

                    <div className="space-y-2">
                      {vereadoresOrdenadosSorteio.map(({ vereador, posicaoSorteada }) => {
                        const reg = estado.votos[String(vereador.id)];
                        const chapaVotada = reg
                          ? estado.chapas.find((c) => c.id === reg.voto)
                          : null;
                        const isVez =
                          faseAtual === 'votacao' &&
                          estado.vereadorVezId === vereador.id;

                        return (
                          <button
                            key={vereador.id}
                            type="button"
                            disabled={ocupado || faseAtual === 'resultado'}
                            onClick={() =>
                              executarAcao({
                                acao: 'definir_vez_votar',
                                vereadorId: vereador.id,
                              })
                            }
                            className={`w-full text-left flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border transition-all cursor-pointer ${
                              isVez
                                ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-200'
                                : reg
                                ? 'bg-slate-50 border-slate-200 hover:border-blue-300'
                                : 'bg-white border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center tabular-nums shrink-0 ${
                                  isVez
                                    ? 'bg-blue-600 text-white'
                                    : reg
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {posicaoSorteada ? `${posicaoSorteada}º` : '–'}
                              </span>
                              <span className="text-sm font-bold text-slate-900 truncate">
                                {vereador.nome}
                              </span>
                            </div>

                            <div className="shrink-0 flex items-center gap-1.5">
                              {chapaVotada ? (
                                <span
                                  className="px-2.5 py-1 rounded-full text-[11px] font-black text-white"
                                  style={{ backgroundColor: chapaVotada.cor }}
                                >
                                  {chapaVotada.nome}
                                </span>
                              ) : reg ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700">
                                  {reg.voto}
                                </span>
                              ) : isVez ? (
                                <span className="text-[11px] font-black text-blue-700">
                                  Votando...
                                </span>
                              ) : (
                                <span className="text-[11px] font-semibold text-slate-400">
                                  Aguardando
                                </span>
                              )}

                              {reg && faseAtual === 'votacao' && (
                                <span
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    executarAcao(
                                      {
                                        acao: 'registrar_voto',
                                        vereadorId: vereador.id,
                                        voto: '',
                                      },
                                      `Voto de ${vereador.nome} removido.`
                                    );
                                  }}
                                  className="p-1 rounded-lg hover:bg-red-100 text-slate-400 hover:text-red-600"
                                  title="Anular voto deste vereador"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Direita: Placar Automático por Ordem de Mais Votado */}
                  <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
                      <div>
                        <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                          <Award className="w-5 h-5 text-amber-500" />
                          <span>Placar Automático — Ordem dos Mais Votados</span>
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          Maioria simples (Art. 21 § 4º) • Votos válidos:{' '}
                          {apuracao.totalVotosValidosChapas}
                        </p>
                      </div>

                      {apuracao.empateNaLideranca && (
                        <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black">
                          ⚖️ Empate na liderança
                        </span>
                      )}
                    </div>

                    <div className="space-y-4">
                      {apuracao.ranking.map((chapa) => (
                        <article
                          key={chapa.id}
                          style={{ viewTransitionName: `ctrl-chapa-${chapa.id}` }}
                          className={`eleicao-sort-item rounded-2xl border-2 p-5 transition-all ${
                            chapa.vencedora
                              ? 'border-emerald-500 bg-emerald-50/60 shadow-md'
                              : chapa.posicaoRanking === 1 && chapa.votosCount > 0
                              ? 'border-amber-400 bg-amber-50/30'
                              : 'border-slate-200 bg-slate-50/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-base tabular-nums shrink-0 shadow-sm"
                                style={{ backgroundColor: chapa.cor }}
                              >
                                {chapa.posicaoRanking}º
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h3 className="text-lg font-extrabold text-slate-900">
                                    {chapa.nome}
                                  </h3>
                                  {chapa.vencedora && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase">
                                      🏆 Eleita
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs font-semibold text-slate-600 truncate">
                                  Pres.: {chapa.presidente || '—'} • Vice:{' '}
                                  {chapa.vicePresidente || '—'} • 1º Sec.:{' '}
                                  {chapa.primeiroSecretario || '—'} • 2º Sec.:{' '}
                                  {chapa.segundoSecretario || '—'}
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <p className="text-3xl font-black text-slate-900 tabular-nums leading-none">
                                {chapa.votosCount}
                              </p>
                              <p className="text-xs font-bold text-slate-500 tabular-nums mt-1">
                                {chapa.percentual}% ({chapa.votosCount === 1 ? 'voto' : 'votos'})
                              </p>
                            </div>
                          </div>

                          <div className="mt-3">
                            <progress
                              aria-label={`Votos de ${chapa.nome}`}
                              max={Math.max(1, apuracao.totalAptos)}
                              value={chapa.votosCount}
                              className="eleicao-progress w-full h-3"
                              style={
                                {
                                  '--progress-bar-fill': chapa.cor,
                                  '--progress-bar-track': '#e2e8f0',
                                } as React.CSSProperties
                              }
                            />
                          </div>

                          {chapa.votantes.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {chapa.votantes.map((vot) => (
                                <span
                                  key={vot.id}
                                  className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-700"
                                >
                                  ✓ {vot.nome}
                                </span>
                              ))}
                            </div>
                          )}
                        </article>
                      ))}
                    </div>

                    {/* Botões finais de fechamento */}
                    <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs font-semibold text-slate-500">
                        Brancos: {apuracao.especiais.brancos.length} • Nulos:{' '}
                        {apuracao.especiais.nulos.length} • Abstenções:{' '}
                        {apuracao.especiais.abstencoes.length} • Ausentes:{' '}
                        {apuracao.especiais.ausentes.length}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {estado.escrutinio < 3 && (
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() =>
                              executarAcao(
                                { acao: 'novo_escrutinio' },
                                `${estado.escrutinio + 1}º Escrutínio iniciado (Art. 25)!`
                              )
                            }
                            className="px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-extrabold cursor-pointer"
                          >
                            Abrir {estado.escrutinio + 1}º Escrutínio (Art. 25)
                          </button>
                        )}
                        {faseAtual === 'votacao' && apuracao.liderChapaId && (
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() =>
                              executarAcao(
                                {
                                  acao: 'proclamar_resultado',
                                  chapaId: apuracao.liderChapaId,
                                },
                                'Resultado oficial proclamado!'
                              )
                            }
                            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer flex items-center gap-1.5"
                          >
                            <Trophy className="w-4 h-4" />
                            <span>Proclamar Vencedora</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Modal Nativo <dialog> de Cadastro/Edição de Chapa */}
      <dialog
        ref={dialogChapaRef}
        aria-labelledby="dialog-chapa-title"
        onClick={(e) => {
          if (e.target === dialogChapaRef.current) dialogChapaRef.current?.close();
        }}
        className="rounded-2xl p-0 backdrop:bg-slate-900/60 shadow-2xl border border-slate-200 w-full max-w-lg m-auto"
      >
        <form onSubmit={salvarChapaSubmit} className="p-6 space-y-4">
          <h3 id="dialog-chapa-title" className="text-lg font-extrabold text-slate-900">
            {chapaEditId ? 'Editar Chapa da Mesa Diretora' : 'Cadastrar Chapa da Mesa'}
          </h3>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Número
              </label>
              <input
                type="number"
                min={1}
                required
                value={chapaNumero}
                onChange={(e) => setChapaNumero(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-sm"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Nome da Chapa
              </label>
              <input
                type="text"
                required
                value={chapaNome}
                onChange={(e) => setChapaNome(e.target.value)}
                placeholder="Ex: Chapa 01 — Renovação e Trabalho"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-sm"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Cor da Chapa no Telão
            </span>
            <div className="flex flex-wrap gap-2">
              {CORES_CHAPA_PREDEFINIDAS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChapaCor(c.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer flex items-center gap-1.5 ${
                    chapaCor === c.id ? 'ring-2 ring-offset-2 ring-slate-900' : 'opacity-75'
                  }`}
                  style={{ backgroundColor: c.id }}
                >
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Presidente
              </label>
              <input
                type="text"
                list="lista-vereadores-itapoa"
                value={chapaPresidente}
                onChange={(e) => setChapaPresidente(e.target.value)}
                placeholder="Nome do candidato"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Vice-Presidente
              </label>
              <input
                type="text"
                list="lista-vereadores-itapoa"
                value={chapaVice}
                onChange={(e) => setChapaVice(e.target.value)}
                placeholder="Nome do candidato"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                1º Secretário
              </label>
              <input
                type="text"
                list="lista-vereadores-itapoa"
                value={chapaPrimSec}
                onChange={(e) => setChapaPrimSec(e.target.value)}
                placeholder="Nome do candidato"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                2º Secretário
              </label>
              <input
                type="text"
                list="lista-vereadores-itapoa"
                value={chapaSegSec}
                onChange={(e) => setChapaSegSec(e.target.value)}
                placeholder="Nome do candidato"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => dialogChapaRef.current?.close()}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
            >
              Salvar Chapa
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
