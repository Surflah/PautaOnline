'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  EstadoEleicaoMesa,
  ordenarVereadoresAlfabetico,
  ordenarVereadoresPorSorteio,
  ResumoApuracaoMesa,
  VereadorEleicao,
} from '@/core/eleicao-mesa';
import { getTenantBranding, TenantBranding } from '@/core/tenants';
import {
  Award,
  CheckCircle2,
  Crown,
  Dices,
  ListOrdered,
  Maximize2,
  Scale,
  Sparkles,
  Trophy,
  Vote,
} from 'lucide-react';

function transicionarLista(fn: () => void) {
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

export default function TelaoEleicaoMesaPage() {
  const [estado, setEstado] = useState<EstadoEleicaoMesa | null>(null);
  const [vereadores, setVereadores] = useState<VereadorEleicao[]>([]);
  const [apuracao, setApuracao] = useState<ResumoApuracaoMesa | null>(null);
  const [branding, setBranding] = useState<TenantBranding>(() =>
    getTenantBranding('itapoa')
  );
  const lastStampRef = useRef<number>(0);

  function aplicarPayload(data: {
    estado?: EstadoEleicaoMesa;
    vereadores?: VereadorEleicao[];
    apuracao?: ResumoApuracaoMesa;
    branding?: TenantBranding;
  }) {
    if (!data.estado) return;
    const carimbo = Number(data.estado.atualizadoEm || 0);
    if (carimbo && carimbo === lastStampRef.current) return;
    lastStampRef.current = carimbo;

    transicionarLista(() => {
      if (data.estado) setEstado(data.estado);
      if (data.vereadores) setVereadores(data.vereadores);
      if (data.apuracao) setApuracao(data.apuracao);
      if (data.branding) setBranding(data.branding);
    });
  }

  useEffect(() => {
    let ativo = true;

    let bc: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      bc = new BroadcastChannel('eleicao_mesa_sync');
      bc.onmessage = (ev) => {
        if (ativo && ev.data) aplicarPayload(ev.data);
      };
    }

    const buscar = async () => {
      try {
        const res = await fetch('/api/eleicao-mesa/telao?camara=itapoa', {
          cache: 'no-store',
        });
        if (!res.ok || !ativo) return;
        const data = await res.json();
        aplicarPayload(data);
      } catch {
        // Ignora falha transitória de rede
      }
    };

    buscar();
    const timer = setInterval(buscar, 450);

    return () => {
      ativo = false;
      clearInterval(timer);
      bc?.close();
    };
  }, []);

  const vereadoresAlfabeticos = useMemo(
    () => ordenarVereadoresAlfabetico(vereadores),
    [vereadores]
  );

  const vereadoresPorSorteio = useMemo(
    () =>
      estado
        ? ordenarVereadoresPorSorteio(vereadores, estado.ordemSorteio)
        : [],
    [vereadores, estado]
  );

  const ultimoSorteado = useMemo(
    () =>
      vereadores.find((v) => v.id === estado?.ultimoSorteadoId) || null,
    [vereadores, estado?.ultimoSorteadoId]
  );

  const chapaEleita = useMemo(
    () =>
      apuracao?.ranking.find((c) => c.vencedora) ||
      apuracao?.ranking[0] ||
      null,
    [apuracao]
  );

  function alternarTelaCheia() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  return (
    <div className="min-h-screen lg:h-screen w-screen lg:overflow-hidden bg-gradient-to-br from-[#061325] via-[#0A2540] to-[#0F172A] text-white flex flex-col select-none">
      {/* Faixa Superior Institucional Broadcast */}
      <header className="px-6 lg:px-10 py-4 bg-black/25 border-b border-white/10 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white p-1.5 shadow-lg shrink-0 flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={branding.brasaoUrl}
              alt={`Brasão ${branding.nomeCamara}`}
              fetchPriority="high"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-black uppercase tracking-widest text-amber-300">
                {branding.nomeCamara} • Sessão Plenária
              </span>
              {estado && (
                <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-[11px] font-extrabold uppercase">
                  {estado.escrutinio}º Escrutínio • Voto Aberto (Art. 21 § 4º)
                </span>
              )}
            </div>
            <h1 className="text-2xl lg:text-3xl font-black tracking-tight text-white">
              {estado?.titulo || 'Eleição da Mesa Diretora'}{' '}
              <span className="text-amber-300">
                {estado?.bienio ? `— Biênio ${estado.bienio}` : ''}
              </span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {estado && apuracao && (
            <div className="px-4 py-2 rounded-2xl bg-white/10 border border-white/15 text-right">
              <p className="text-[10px] font-black uppercase tracking-widest text-blue-200">
                {estado.fase === 'sorteio'
                  ? 'Sorteio da Ordem (Art. 21 § 5º)'
                  : estado.fase === 'preparacao'
                  ? 'Chapas Protocoladas'
                  : estado.fase === 'resultado'
                  ? 'Resultado Oficial'
                  : 'Apuração ao Vivo'}
              </p>
              <p className="text-lg font-black tabular-nums text-white">
                {estado.fase === 'sorteio'
                  ? `${apuracao.totalSorteados} / ${apuracao.totalAptos} Sorteados`
                  : estado.fase === 'preparacao'
                  ? `${estado.chapas.length} Chapas`
                  : `${apuracao.totalVotosComputados} / ${apuracao.totalAptos} Votos`}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={alternarTelaCheia}
            className="p-3 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 cursor-pointer transition-all"
            title="Tela Cheia"
          >
            <Maximize2 className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Conteúdo Principal 16:9 Adaptativo por Fase */}
      <main className="flex-1 px-6 lg:px-10 py-6 overflow-y-auto lg:overflow-hidden flex flex-col">
        {!estado || !apuracao ? (
          <div className="flex-1 flex items-center justify-center text-slate-300 font-bold text-lg">
            Conectando ao painel de controle do Plenário...
          </div>
        ) : estado.fase === 'preparacao' ? (
          /* FASE 1: EXIBIÇÃO DAS CHAPAS PROTOCOLADAS */
          <div className="flex-1 flex flex-col justify-center gap-6">
            <div className="text-center space-y-1">
              <span className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-extrabold uppercase tracking-widest">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Chapas Inscritas para a Mesa Diretora (Art. 21 § 3º)</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl w-full mx-auto">
              {estado.chapas.map((chapa) => (
                <article
                  key={chapa.id}
                  className="rounded-3xl bg-white/10 backdrop-blur-md border border-white/15 p-6 shadow-2xl relative overflow-hidden space-y-4"
                >
                  <div
                    className="h-2.5 w-full absolute top-0 left-0 right-0"
                    style={{ backgroundColor: chapa.cor }}
                  />
                  <div className="pt-2 flex items-center justify-between">
                    <h2 className="text-2xl font-black text-white">{chapa.nome}</h2>
                    <span
                      className="px-3 py-1 rounded-xl text-sm font-black text-white shadow"
                      style={{ backgroundColor: chapa.cor }}
                    >
                      Nº {String(chapa.numero).padStart(2, '0')}
                    </span>
                  </div>
                  <dl className="space-y-2.5 text-sm">
                    <div className="bg-black/25 rounded-xl px-4 py-2.5 border border-white/10">
                      <dt className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                        Presidente
                      </dt>
                      <dd className="text-lg font-extrabold text-white">
                        {chapa.presidente || 'A definir'}
                      </dd>
                    </div>
                    <div className="bg-black/20 rounded-xl px-4 py-2 border border-white/10">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                        Vice-Presidente
                      </dt>
                      <dd className="font-bold text-slate-100">
                        {chapa.vicePresidente || 'A definir'}
                      </dd>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-black/20 rounded-xl px-3 py-2 border border-white/10">
                        <dt className="text-[10px] font-bold uppercase text-blue-200">
                          1º Secretário
                        </dt>
                        <dd className="font-bold text-slate-100 truncate">
                          {chapa.primeiroSecretario || '—'}
                        </dd>
                      </div>
                      <div className="bg-black/20 rounded-xl px-3 py-2 border border-white/10">
                        <dt className="text-[10px] font-bold uppercase text-blue-200">
                          2º Secretário
                        </dt>
                        <dd className="font-bold text-slate-100 truncate">
                          {chapa.segundoSecretario || '—'}
                        </dd>
                      </div>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          </div>
        ) : estado.fase === 'sorteio' ? (
          /* FASE 2: SORTEIO DA ORDEM DE VOTAÇÃO AO VIVO */
          <div className="flex-1 flex flex-col gap-5 min-h-0">
            {ultimoSorteado && estado.ordemSorteio[String(ultimoSorteado.id)] && (
              <div className="rounded-2xl bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-emerald-500/20 border border-amber-300/50 px-6 py-3.5 flex items-center justify-between gap-4 shadow-lg shrink-0">
                <div className="flex items-center gap-3">
                  <Dices className="w-7 h-7 text-amber-300 shrink-0" />
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-widest text-amber-200">
                      Número Sorteado na Urna
                    </p>
                    <p className="text-xl lg:text-2xl font-black text-white">
                      {ultimoSorteado.tratamento} {ultimoSorteado.nome} votará em{' '}
                      <span className="text-amber-300">
                        {estado.ordemSorteio[String(ultimoSorteado.id)]}º lugar
                      </span>
                    </p>
                  </div>
                </div>
                <span className="px-4 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-black text-xl tabular-nums">
                  {estado.ordemSorteio[String(ultimoSorteado.id)]}º
                </span>
              </div>
            )}

            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0">
              {/* Esquerda: Chamada em Ordem Alfabética (Art. 21 § 5º) */}
              <section className="lg:col-span-5 bg-white/5 border border-white/15 rounded-3xl p-5 flex flex-col min-h-0">
                <h2 className="text-base font-extrabold text-blue-200 uppercase tracking-wider mb-3 flex items-center gap-2 shrink-0">
                  <Dices className="w-5 h-5 text-blue-400" />
                  <span>Chamada Alfabética (Art. 21 § 5º)</span>
                </h2>
                <div className="grid grid-cols-1 gap-2 overflow-y-auto pr-1">
                  {vereadoresAlfabeticos.map((v, idx) => {
                    const pos = estado.ordemSorteio[String(v.id)] ?? null;
                    const recem = estado.ultimoSorteadoId === v.id;
                    return (
                      <div
                        key={v.id}
                        className={`flex items-center justify-between px-4 py-2.5 rounded-xl border transition-all ${
                          recem
                            ? 'bg-amber-400/20 border-amber-300 text-white'
                            : pos !== null
                            ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-100'
                            : 'bg-white/5 border-white/10 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-black text-slate-400 tabular-nums w-5">
                            {idx + 1}.
                          </span>
                          <span className="font-bold text-base">
                            {v.tratamento} {v.nome}
                          </span>
                        </div>
                        {pos !== null ? (
                          <span className="px-3 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-black text-xs tabular-nums">
                            ✓ {pos}º
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-slate-400">
                            Aguardando
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Direita: Ordem Oficial de Votação Formada Dinamicamente (1º ao Nº) */}
              <section className="lg:col-span-7 bg-white/8 border border-white/20 rounded-3xl p-5 flex flex-col min-h-0 shadow-2xl">
                <h2 className="text-base font-extrabold text-amber-300 uppercase tracking-wider mb-3 flex items-center gap-2 shrink-0">
                  <ListOrdered className="w-5 h-5" />
                  <span>Ordem Oficial de Votação Definida</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1">
                  {Array.from({ length: vereadores.length }, (_, i) => i + 1).map(
                    (pos) => {
                      const item = vereadoresPorSorteio.find(
                        (x) => x.posicaoSorteada === pos
                      );
                      const recem =
                        item && estado.ultimoSorteadoId === item.vereador.id;

                      return (
                        <div
                          key={pos}
                          style={{ viewTransitionName: `telao-sort-${pos}` }}
                          className={`eleicao-sort-item flex items-center gap-3.5 px-4 py-3.5 rounded-2xl border transition-all ${
                            recem
                              ? 'bg-gradient-to-r from-amber-400/30 to-emerald-500/20 border-amber-300 shadow-lg'
                              : item
                              ? 'bg-white/12 border-white/25'
                              : 'bg-black/20 border-dashed border-white/15 opacity-60'
                          }`}
                        >
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center font-black text-lg tabular-nums shrink-0 ${
                              recem
                                ? 'bg-amber-400 text-slate-950'
                                : item
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-white/10 text-slate-400'
                            }`}
                          >
                            {pos}º
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                              {item ? item.vereador.tratamento : 'Posição'}
                            </p>
                            <p className="text-lg font-extrabold text-white truncate">
                              {item ? item.vereador.nome : 'Aguardando sorteio...'}
                            </p>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              </section>
            </div>
          </div>
        ) : (
          /* FASE 3 & 4: VOTAÇÃO ABERTA + RANKING AUTOMÁTICO POR MAIS VOTADO */
          <div className="flex-1 flex flex-col gap-5 min-h-0">
            {/* Banner de Chamada Atual ou Resultado Proclamado */}
            {estado.fase === 'resultado' && chapaEleita ? (
              <div className="rounded-2xl bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-400 text-slate-950 px-6 py-4 flex flex-wrap items-center justify-between gap-4 shadow-2xl shrink-0">
                <div className="flex items-center gap-4">
                  <Trophy className="w-10 h-10 shrink-0" />
                  <div>
                    <p className="text-xs font-black uppercase tracking-widest">
                      🏆 Mesa Diretora Eleita — Biênio {estado.bienio} ({estado.escrutinio}º Escrutínio)
                    </p>
                    <p className="text-2xl lg:text-3xl font-black">
                      {chapaEleita.nome} — Presidente Eleito(a):{' '}
                      {chapaEleita.presidente || '—'}
                    </p>
                  </div>
                </div>
                <div className="px-4 py-2 rounded-xl bg-slate-950 text-amber-300 font-black text-xl tabular-nums">
                  {chapaEleita.votosCount}{' '}
                  {chapaEleita.votosCount === 1 ? 'Voto' : 'Votos'}
                </div>
              </div>
            ) : apuracao.empateNaLideranca &&
              apuracao.totalVotosComputados >= apuracao.totalAptos ? (
              <div className="rounded-2xl bg-amber-500/20 border border-amber-300/60 px-6 py-3 flex items-center gap-3 text-amber-200 shrink-0">
                <Scale className="w-6 h-6 shrink-0" />
                <span className="text-lg font-extrabold">
                  Empate registrado na votação (Art. 25 do Regimento Interno —
                  previsto novo escrutínio para desempate).
                </span>
              </div>
            ) : null}

            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0">
              {/* Coluna Esquerda: Sequência Sorteada de Votação + Voto Aberto */}
              <section className="lg:col-span-5 bg-white/6 border border-white/15 rounded-3xl p-5 flex flex-col min-h-0">
                <h2 className="text-sm font-extrabold text-blue-200 uppercase tracking-wider mb-3 flex items-center gap-2 shrink-0">
                  <Vote className="w-4 h-4 text-emerald-400" />
                  <span>Ordem Sorteada — Votos Abertos</span>
                </h2>

                <div className="space-y-2 overflow-y-auto pr-1">
                  {vereadoresPorSorteio.map(({ vereador, posicaoSorteada }) => {
                    const reg = estado.votos[String(vereador.id)];
                    const chapaVotada = reg
                      ? estado.chapas.find((c) => c.id === reg.voto)
                      : null;
                    const isVez =
                      estado.fase === 'votacao' &&
                      estado.vereadorVezId === vereador.id;

                    return (
                      <div
                        key={vereador.id}
                        className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border transition-all ${
                          isVez
                            ? 'bg-blue-600/35 border-blue-400 ring-2 ring-amber-300 shadow-lg'
                            : reg
                            ? 'bg-white/10 border-white/20'
                            : 'bg-black/20 border-white/10 opacity-75'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black tabular-nums shrink-0 ${
                              isVez
                                ? 'bg-amber-400 text-slate-950'
                                : reg
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-white/15 text-slate-300'
                            }`}
                          >
                            {posicaoSorteada ? `${posicaoSorteada}º` : '–'}
                          </span>
                          <div className="min-w-0">
                            <p className="text-base font-extrabold text-white truncate">
                              {vereador.nome}
                            </p>
                            {isVez && (
                              <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                                🗣️ Votando agora
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {chapaVotada ? (
                            <span
                              className="px-3 py-1 rounded-full text-xs font-black text-white shadow-sm"
                              style={{ backgroundColor: chapaVotada.cor }}
                            >
                              {chapaVotada.nome}
                            </span>
                          ) : reg ? (
                            <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-600 text-white">
                              {reg.voto}
                            </span>
                          ) : isVez ? (
                            <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-400 text-slate-950">
                              Na tribuna
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-slate-400">
                              Aguardando
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Coluna Direita: Ranking Automático em Ordem de Mais Votado */}
              <section className="lg:col-span-7 bg-white/8 border border-white/20 rounded-3xl p-5 flex flex-col min-h-0 shadow-2xl">
                <div className="flex items-center justify-between gap-3 mb-4 shrink-0">
                  <h2 className="text-sm font-extrabold text-amber-300 uppercase tracking-wider flex items-center gap-2">
                    <Award className="w-5 h-5" />
                    <span>Classificação Ao Vivo — Ordem dos Mais Votados</span>
                  </h2>
                  <span className="text-xs font-bold text-blue-200 tabular-nums">
                    Maioria simples (mín. {apuracao.maioriaSimplesMinima} votos válidos)
                  </span>
                </div>

                <div className="space-y-4 overflow-y-auto pr-1">
                  {apuracao.ranking.map((chapa) => (
                    <article
                      key={chapa.id}
                      style={{ viewTransitionName: `telao-chapa-${chapa.id}` }}
                      className={`eleicao-sort-item rounded-2xl border p-5 transition-all relative overflow-hidden ${
                        chapa.vencedora
                          ? 'bg-emerald-500/20 border-emerald-400 shadow-2xl'
                          : chapa.posicaoRanking === 1 && chapa.votosCount > 0
                          ? 'bg-white/14 border-amber-300/70 shadow-xl'
                          : 'bg-white/8 border-white/15'
                      }`}
                    >
                      <div
                        className="absolute left-0 top-0 bottom-0 w-2.5"
                        style={{ backgroundColor: chapa.cor }}
                      />

                      <div className="pl-2 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                          <div
                            className="w-13 h-13 rounded-2xl flex flex-col items-center justify-center text-white font-black shadow-lg shrink-0"
                            style={{ backgroundColor: chapa.cor }}
                          >
                            <span className="text-xl leading-none tabular-nums">
                              {chapa.posicaoRanking}º
                            </span>
                            <span className="text-[9px] uppercase tracking-wider opacity-90">
                              Lugar
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-xl lg:text-2xl font-black text-white truncate">
                                {chapa.nome}
                              </h3>
                              {chapa.vencedora && (
                                <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-amber-400 text-slate-950 text-xs font-black uppercase">
                                  <Crown className="w-3.5 h-3.5" />
                                  <span>Eleita</span>
                                </span>
                              )}
                              {chapa.emEmpate && (
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/30 text-amber-200 border border-amber-300/40 text-xs font-black">
                                  Empatada
                                </span>
                              )}
                            </div>
                            <p className="text-xs lg:text-sm font-semibold text-blue-100 mt-0.5">
                              <strong className="text-amber-300">Pres.:</strong>{' '}
                              {chapa.presidente || '—'} •{' '}
                              <strong>Vice:</strong> {chapa.vicePresidente || '—'} •{' '}
                              <strong>1º Sec.:</strong> {chapa.primeiroSecretario || '—'} •{' '}
                              <strong>2º Sec.:</strong> {chapa.segundoSecretario || '—'}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-4xl lg:text-5xl font-black tabular-nums leading-none text-white">
                            {chapa.votosCount}
                          </div>
                          <div className="text-xs font-extrabold text-blue-200 tabular-nums mt-1">
                            {chapa.percentual}% dos votos
                          </div>
                        </div>
                      </div>

                      <div className="pl-2 mt-4">
                        <progress
                          aria-label={`Pontuação de ${chapa.nome}`}
                          max={Math.max(1, apuracao.totalAptos)}
                          value={chapa.votosCount}
                          className="eleicao-progress w-full h-3.5"
                          style={
                            {
                              '--progress-bar-fill': chapa.cor,
                              '--progress-bar-track': 'rgb(255 255 255 / 0.14)',
                            } as React.CSSProperties
                          }
                        />
                      </div>

                      {chapa.votantes.length > 0 && (
                        <div className="pl-2 mt-3 flex flex-wrap gap-1.5">
                          {chapa.votantes.map((v) => (
                            <span
                              key={v.id}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-xs font-bold text-white"
                            >
                              <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                              <span>{v.nome}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>

                {/* Rodapé de Votos Especiais se houver */}
                {(apuracao.especiais.brancos.length > 0 ||
                  apuracao.especiais.nulos.length > 0 ||
                  apuracao.especiais.abstencoes.length > 0 ||
                  apuracao.especiais.ausentes.length > 0) && (
                  <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap gap-4 text-xs font-bold text-slate-300 shrink-0">
                    {apuracao.especiais.brancos.length > 0 && (
                      <span>Brancos: {apuracao.especiais.brancos.length}</span>
                    )}
                    {apuracao.especiais.nulos.length > 0 && (
                      <span>Nulos: {apuracao.especiais.nulos.length}</span>
                    )}
                    {apuracao.especiais.abstencoes.length > 0 && (
                      <span>Abstenções: {apuracao.especiais.abstencoes.length}</span>
                    )}
                    {apuracao.especiais.ausentes.length > 0 && (
                      <span>Ausentes: {apuracao.especiais.ausentes.length}</span>
                    )}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
