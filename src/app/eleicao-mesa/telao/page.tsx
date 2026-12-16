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
  Camera,
  CheckCircle2,
  Crown,
  Dices,
  Layers,
  ListOrdered,
  Maximize2,
  Mic,
  Scale,
  Sparkles,
  Trophy,
  Users,
  Video,
  Vote,
} from 'lucide-react';

type ModoQuadroCamera = 'guia' | 'limpo' | 'vazado';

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
  const [modoCamera, setModoCamera] = useState<ModoQuadroCamera>('guia');
  const lastStampRef = useRef<number>(0);

  // Permite definir o modo pela URL do OBS (?camera=vazado | ?camera=limpo | ?camera=guia)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const camParam = params.get('camera');
    if (camParam === 'vazado' || camParam === 'transparente') {
      setModoCamera('vazado');
    } else if (camParam === 'limpo') {
      setModoCamera('limpo');
    } else {
      const salvo = window.localStorage.getItem('eleicao_telao_modo_camera');
      if (salvo === 'guia' || salvo === 'limpo' || salvo === 'vazado') {
        setModoCamera(salvo);
      }
    }
  }, []);

  // Quando em modo "vazado", deixa html/body transparentes para o OBS exibir a câmera por trás da moldura
  useEffect(() => {
    if (typeof document === 'undefined') return;
    try {
      window.localStorage.setItem('eleicao_telao_modo_camera', modoCamera);
    } catch {
      // Ignora
    }
    const html = document.documentElement;
    const body = document.body;
    if (modoCamera === 'vazado') {
      const prevHtml = html.style.background;
      const prevBody = body.style.background;
      html.style.background = 'transparent';
      body.style.background = 'transparent';
      return () => {
        html.style.background = prevHtml;
        body.style.background = prevBody;
      };
    }
  }, [modoCamera]);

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

  const vereadorNaTribuna = useMemo(
    () =>
      vereadores.find((v) => v.id === estado?.vereadorVezId) || null,
    [vereadores, estado?.vereadorVezId]
  );

  const ultimoVotante = useMemo(
    () =>
      vereadores.find((v) => v.id === estado?.ultimoVotoVereadorId) || null,
    [vereadores, estado?.ultimoVotoVereadorId]
  );

  const chapaEleita = useMemo(
    () =>
      apuracao?.ranking.find((c) => c.vencedora) ||
      apuracao?.ranking[0] ||
      null,
    [apuracao]
  );

  function alternarModoCamera() {
    setModoCamera((atual) =>
      atual === 'guia' ? 'limpo' : atual === 'limpo' ? 'vazado' : 'guia'
    );
  }

  function alternarTelaCheia() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  const faseAtual = estado?.fase || 'preparacao';

  return (
    <div
      className={`min-h-screen lg:h-screen w-screen lg:overflow-hidden text-white flex flex-col select-none relative ${
        modoCamera === 'vazado'
          ? 'bg-transparent'
          : 'bg-gradient-to-br from-[#061325] via-[#0A2540] to-[#0F172A]'
      }`}
    >
      {/* Faixa Superior Institucional Broadcast */}
      <header className="relative z-20 px-5 lg:px-8 py-3 bg-[#050E1D]/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-white p-1.5 shadow-lg shrink-0 flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={branding.brasaoUrl}
              alt={`Brasão ${branding.nomeCamara}`}
              fetchPriority="high"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                {branding.nomeCamara} • Transmissão Ao Vivo
              </span>
              {estado && (
                <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-[10px] font-extrabold uppercase">
                  {estado.escrutinio}º Escrutínio • Voto Aberto (Art. 21 § 4º)
                </span>
              )}
            </div>
            <h1 className="text-xl lg:text-2xl font-black tracking-tight text-white leading-tight">
              {estado?.titulo || 'Eleição da Mesa Diretora'}{' '}
              <span className="text-amber-300">
                {estado?.bienio ? `— Biênio ${estado.bienio}` : ''}
              </span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {estado && apuracao && (
            <div className="px-4 py-1.5 rounded-xl bg-white/10 border border-white/15 text-right">
              <p className="text-[10px] font-black uppercase tracking-widest text-blue-200">
                {faseAtual === 'sorteio'
                  ? '1ª Etapa • Sorteio da Ordem'
                  : faseAtual === 'preparacao'
                  ? 'Apresentação das Chapas'
                  : faseAtual === 'resultado'
                  ? 'Proclamação Oficial'
                  : '2ª Etapa • Votação Aberta'}
              </p>
              <p className="text-base lg:text-lg font-black tabular-nums text-white leading-tight">
                {faseAtual === 'sorteio'
                  ? `${apuracao.totalSorteados} / ${apuracao.totalAptos} Sorteados`
                  : faseAtual === 'preparacao'
                  ? `${estado.chapas.length} ${
                      estado.chapas.length === 1 ? 'Chapa Inscrita' : 'Chapas Inscritas'
                    }`
                  : `${apuracao.totalVotosComputados} / ${apuracao.totalAptos} Votos`}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={alternarModoCamera}
            className="px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5"
            title="Alternar modo do espaço da câmera no OBS: Guia de Alinhamento / Quadro Escuro Limpo / Janela Transparente Vazada"
          >
            <Layers className="w-4 h-4 text-amber-300" />
            <span className="hidden xl:inline">
              {modoCamera === 'guia'
                ? 'OBS: Guia 16:9'
                : modoCamera === 'limpo'
                ? 'OBS: Quadro Limpo'
                : 'OBS: Vazado'}
            </span>
          </button>

          <button
            type="button"
            onClick={alternarTelaCheia}
            className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 cursor-pointer transition-all"
            title="Tela Cheia"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* GRADE BROADCAST 16:9 PERMANENTE:
          - Coluna Esquerda (5 cols): Espaço FIXO 16:9 da Filmagem em Tempo Real (nunca muda de lugar nas 4 telas!) + GC/Lista compacta abaixo
          - Coluna Direita (7 cols): Painel Dinâmico das 4 Fases (Chapas -> Sorteio -> Ranking de Votos -> Proclamação) */}
      <main className="flex-1 px-5 lg:px-8 py-4 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-0 relative z-10">
        {/* ================= COLUNA ESQUERDA FIXA: CÂMERA AO VIVO + APOIO ================= */}
        <div className="lg:col-span-5 flex flex-col gap-3.5 min-h-0">
          {/* ESPAÇO FIXO 16:9 PARA SOBREPOR A CÂMERA DO PLENÁRIO NO OBS (IDÊNTICO NAS 4 TELAS) */}
          <section
            aria-label="Espaço 16:9 para sobreposição da câmera ao vivo do Plenário no OBS"
            style={
              modoCamera === 'vazado'
                ? {
                    boxShadow: '0 0 0 9999px #071629',
                  }
                : undefined
            }
            className={`w-full aspect-video rounded-2xl border-2 border-amber-400/60 relative overflow-hidden shrink-0 ${
              modoCamera === 'vazado'
                ? 'bg-transparent'
                : 'bg-[#040912] shadow-2xl'
            }`}
          >
            {/* Selo discreto "AO VIVO" no canto superior esquerdo (pode ser coberto pela câmera se sobrepor por cima) */}
            {modoCamera !== 'vazado' && (
              <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600/90 text-white text-[10px] font-black uppercase tracking-widest shadow">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>Plenário Ao Vivo</span>
              </div>
            )}

            {/* Guias de canto para encaixar a fonte de vídeo no OBS Studio em segundos */}
            {modoCamera === 'guia' && (
              <>
                <div className="absolute top-2.5 left-2.5 w-6 h-6 border-t-2 border-l-2 border-amber-300/70 pointer-events-none" />
                <div className="absolute top-2.5 right-2.5 w-6 h-6 border-t-2 border-r-2 border-amber-300/70 pointer-events-none" />
                <div className="absolute bottom-2.5 left-2.5 w-6 h-6 border-b-2 border-l-2 border-amber-300/70 pointer-events-none" />
                <div className="absolute bottom-2.5 right-2.5 w-6 h-6 border-b-2 border-r-2 border-amber-300/70 pointer-events-none" />

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 text-slate-400 pointer-events-none">
                  <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-2.5">
                    <Video className="w-6 h-6 text-amber-300/80" />
                  </div>
                  <p className="text-xs font-black uppercase tracking-widest text-amber-200/90">
                    Espaço Fixo 16:9 — Câmera do Plenário
                  </p>
                  <p className="text-[11px] font-medium text-slate-400 max-w-xs mt-1">
                    Sobreponha a filmagem ao vivo do OBS neste quadro. Esta posição permanece
                    idêntica nas 4 etapas da eleição.
                  </p>
                </div>
              </>
            )}
          </section>

          {/* TARJA DINÂMICA (GC) LOGO ABAIXO DA CÂMERA — MOSTRA QUEM ESTÁ EM EVIDÊNCIA */}
          <div className="relative z-20 rounded-2xl bg-gradient-to-r from-[#0E2A47] to-[#153961] border border-amber-300/35 px-4 py-2.5 shadow-lg shrink-0 flex items-center justify-between gap-3">
            {faseAtual === 'preparacao' ? (
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                    Plenário em Preparação
                  </p>
                  <p className="text-sm lg:text-base font-extrabold text-white truncate">
                    Apresentação das Chapas Inscritas (Art. 21 § 3º)
                  </p>
                </div>
              </div>
            ) : faseAtual === 'sorteio' ? (
              <div className="flex items-center justify-between gap-3 w-full min-w-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 font-black">
                    <Dices className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                      {ultimoSorteado
                        ? 'Último Número Sorteado na Urna'
                        : 'Sorteio Mecânico da Ordem (Art. 21 § 5º)'}
                    </p>
                    <p className="text-sm lg:text-base font-black text-white truncate">
                      {ultimoSorteado && estado?.ordemSorteio[String(ultimoSorteado.id)]
                        ? `${ultimoSorteado.tratamento} ${ultimoSorteado.nome}`
                        : 'Chamada por ordem alfabética dos Vereadores'}
                    </p>
                  </div>
                </div>
                {ultimoSorteado && estado?.ordemSorteio[String(ultimoSorteado.id)] && (
                  <span className="px-3 py-1 rounded-xl bg-amber-400 text-slate-950 font-black text-base tabular-nums shrink-0">
                    {estado.ordemSorteio[String(ultimoSorteado.id)]}º a votar
                  </span>
                )}
              </div>
            ) : faseAtual === 'votacao' ? (
              <div className="flex items-center justify-between gap-3 w-full min-w-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-400 text-slate-950 flex items-center justify-center shrink-0">
                    <Mic className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                      {vereadorNaTribuna
                        ? `Com a Palavra / Votando Agora (${
                            estado?.ordemSorteio[String(vereadorNaTribuna.id)]
                              ? `${estado.ordemSorteio[String(vereadorNaTribuna.id)]}º da Ordem`
                              : 'Plenário'
                          })`
                        : 'Votação Concluída — Aguardando Proclamação'}
                    </p>
                    <p className="text-sm lg:text-base font-black text-white truncate">
                      {vereadorNaTribuna
                        ? `${vereadorNaTribuna.tratamento} ${vereadorNaTribuna.nome}`
                        : ultimoVotante
                        ? `Último voto: ${ultimoVotante.nome}`
                        : 'Todos os votos computados'}
                    </p>
                  </div>
                </div>
                {vereadorNaTribuna && (
                  <span className="px-2.5 py-1 rounded-lg bg-red-500/90 text-white font-black text-[10px] uppercase tracking-wider shrink-0 animate-pulse">
                    Ao Vivo
                  </span>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 w-full min-w-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                      Resultado Oficial Proclamado
                    </p>
                    <p className="text-sm lg:text-base font-black text-white truncate">
                      {chapaEleita
                        ? `${chapaEleita.nome} — Pres.: ${chapaEleita.presidente || '—'}`
                        : 'Mesa Diretora Eleita'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* PAINEL INFERIOR ESQUERDO COMPACTO (GRADE 2 COLUNAS DOS 9 VEREADORES — SEM ROLAGEM) */}
          <section className="relative z-20 flex-1 bg-[#081A30]/95 border border-white/15 rounded-2xl p-3.5 flex flex-col min-h-0 shadow-xl">
            <div className="flex items-center justify-between mb-2.5 shrink-0">
              <h2 className="text-xs font-black uppercase tracking-wider text-blue-200 flex items-center gap-1.5">
                {faseAtual === 'preparacao' ? (
                  <>
                    <Users className="w-3.5 h-3.5 text-blue-400" />
                    <span>Vereadores Aptos a Votar (Ordem Alfabética)</span>
                  </>
                ) : faseAtual === 'sorteio' ? (
                  <>
                    <Dices className="w-3.5 h-3.5 text-amber-300" />
                    <span>Chamada Alfabética — Sorteio (Art. 21 § 5º)</span>
                  </>
                ) : (
                  <>
                    <Vote className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Sequência Sorteada — Votos Abertos</span>
                  </>
                )}
              </h2>
              {apuracao && (
                <span className="text-[11px] font-bold text-slate-300 tabular-nums">
                  {apuracao.totalAptos} parlamentares
                </span>
              )}
            </div>

            {!estado ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                Sincronizando...
              </div>
            ) : faseAtual === 'preparacao' || faseAtual === 'sorteio' ? (
              <div className="grid grid-cols-2 gap-2 overflow-y-auto pr-0.5 content-start">
                {vereadoresAlfabeticos.map((v, idx) => {
                  const pos = estado.ordemSorteio[String(v.id)] ?? null;
                  const recem =
                    faseAtual === 'sorteio' && estado.ultimoSorteadoId === v.id;
                  return (
                    <div
                      key={v.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-all ${
                        recem
                          ? 'bg-amber-400/25 border-amber-300 text-white shadow'
                          : pos !== null && faseAtual === 'sorteio'
                          ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                          : 'bg-white/5 border-white/10 text-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-black text-slate-400 tabular-nums">
                          {idx + 1}.
                        </span>
                        <span className="font-extrabold truncate text-xs lg:text-sm">
                          {v.nome}
                        </span>
                      </div>
                      {faseAtual === 'sorteio' &&
                        (pos !== null ? (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-400 text-slate-950 font-black text-[11px] tabular-nums shrink-0">
                            {pos}º
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                            Urna
                          </span>
                        ))}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 overflow-y-auto pr-0.5 content-start">
                {vereadoresPorSorteio.map(({ vereador, posicaoSorteada }) => {
                  const reg = estado.votos[String(vereador.id)];
                  const chapaVotada = reg
                    ? estado.chapas.find((c) => c.id === reg.voto)
                    : null;
                  const isVez =
                    faseAtual === 'votacao' && estado.vereadorVezId === vereador.id;

                  return (
                    <div
                      key={vereador.id}
                      className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border transition-all ${
                        isVez
                          ? 'bg-blue-600/40 border-amber-300 ring-1 ring-amber-300 shadow'
                          : reg
                          ? 'bg-white/10 border-white/20'
                          : 'bg-black/25 border-white/10 opacity-75'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-black tabular-nums shrink-0 ${
                            isVez
                              ? 'bg-amber-400 text-slate-950'
                              : reg
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-white/15 text-slate-300'
                          }`}
                        >
                          {posicaoSorteada ? `${posicaoSorteada}º` : '–'}
                        </span>
                        <span className="text-xs lg:text-sm font-extrabold text-white truncate">
                          {vereador.nome}
                        </span>
                      </div>

                      {chapaVotada ? (
                        <span
                          className="px-2 py-0.5 rounded-md text-[10px] font-black text-white shrink-0 truncate max-w-[82px]"
                          style={{ backgroundColor: chapaVotada.cor }}
                        >
                          {chapaVotada.nome}
                        </span>
                      ) : reg ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-600 text-white shrink-0">
                          {reg.voto}
                        </span>
                      ) : isVez ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-400 text-slate-950 shrink-0">
                          Vez
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 shrink-0">…</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* ================= COLUNA DIREITA DINÂMICA: AS 4 TELAS DA ELEIÇÃO ================= */}
        <section className="relative z-20 lg:col-span-7 bg-[#081A30]/95 border border-white/20 rounded-3xl p-5 lg:p-6 flex flex-col min-h-0 shadow-2xl">
          {!estado || !apuracao ? (
            <div className="flex-1 flex items-center justify-center text-slate-300 font-bold text-lg">
              Conectando ao painel de controle do Plenário...
            </div>
          ) : faseAtual === 'preparacao' ? (
            /* TELA 1: CHAPAS INSCRITAS */
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex items-center justify-between gap-3 mb-4 shrink-0">
                <h2 className="text-sm lg:text-base font-black text-amber-300 uppercase tracking-wider flex items-center gap-2">
                  <Sparkles className="w-5 h-5" />
                  <span>Chapas Protocoladas à Mesa Diretora (Art. 21 § 3º)</span>
                </h2>
                <span className="text-xs font-bold text-blue-200">
                  Mandato de 2 anos (Art. 19)
                </span>
              </div>

              <div
                className={`grid gap-4 overflow-y-auto pr-1 flex-1 content-center ${
                  estado.chapas.length > 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {estado.chapas.map((chapa) => (
                  <article
                    key={chapa.id}
                    className="rounded-2xl bg-white/8 border border-white/15 p-5 shadow-xl relative overflow-hidden space-y-3.5"
                  >
                    <div
                      className="w-2.5 absolute left-0 top-0 bottom-0"
                      style={{ backgroundColor: chapa.cor }}
                    />
                    <div className="pl-2 flex items-center justify-between gap-3">
                      <h3 className="text-2xl font-black text-white">{chapa.nome}</h3>
                      <span
                        className="px-3.5 py-1 rounded-xl text-sm font-black text-white shadow"
                        style={{ backgroundColor: chapa.cor }}
                      >
                        Chapa Nº {String(chapa.numero).padStart(2, '0')}
                      </span>
                    </div>

                    <dl className="pl-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                      <div className="bg-black/30 rounded-xl px-4 py-3 border border-amber-300/25">
                        <dt className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                          Presidente
                        </dt>
                        <dd className="text-lg font-extrabold text-white mt-0.5">
                          {chapa.presidente || 'A definir'}
                        </dd>
                      </div>
                      <div className="bg-black/25 rounded-xl px-4 py-3 border border-white/10">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                          Vice-Presidente
                        </dt>
                        <dd className="text-base font-bold text-slate-100 mt-0.5">
                          {chapa.vicePresidente || 'A definir'}
                        </dd>
                      </div>
                      <div className="bg-black/25 rounded-xl px-4 py-2.5 border border-white/10">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                          1º Secretário
                        </dt>
                        <dd className="text-base font-bold text-slate-100 mt-0.5">
                          {chapa.primeiroSecretario || 'A definir'}
                        </dd>
                      </div>
                      <div className="bg-black/25 rounded-xl px-4 py-2.5 border border-white/10">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                          2º Secretário
                        </dt>
                        <dd className="text-base font-bold text-slate-100 mt-0.5">
                          {chapa.segundoSecretario || 'A definir'}
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            </div>
          ) : faseAtual === 'sorteio' ? (
            /* TELA 2: ORDEM DE VOTAÇÃO SENDO FORMADA PELO SORTEIO */
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex items-center justify-between gap-3 mb-4 shrink-0">
                <h2 className="text-sm lg:text-base font-black text-amber-300 uppercase tracking-wider flex items-center gap-2">
                  <ListOrdered className="w-5 h-5" />
                  <span>Ordem Oficial de Votação Formada pelo Sorteio</span>
                </h2>
                <span className="text-xs font-bold text-blue-200 tabular-nums">
                  {apuracao.totalSorteados} de {apuracao.totalAptos} posições definidas
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1 content-start flex-1">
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
                            : 'bg-black/25 border-dashed border-white/15 opacity-60'
                        }`}
                      >
                        <div
                          className={`w-12 h-12 rounded-xl flex items-center justify-center font-black text-lg tabular-nums shrink-0 ${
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
                            {item ? item.vereador.tratamento : `${pos}ª Posição`}
                          </p>
                          <p className="text-lg lg:text-xl font-black text-white truncate">
                            {item ? item.vereador.nome : 'Aguardando sorteio...'}
                          </p>
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          ) : (
            /* TELA 3 & TELA 4: RANKING AUTOMÁTICO DOS MAIS VOTADOS + PROCLAMAÇÃO */
            <div className="flex-1 flex flex-col min-h-0 gap-4">
              {faseAtual === 'resultado' && chapaEleita && (
                <div className="rounded-2xl bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-400 text-slate-950 p-4 lg:p-5 shadow-2xl shrink-0 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Trophy className="w-8 h-8 shrink-0" />
                      <div>
                        <p className="text-[11px] font-black uppercase tracking-widest">
                          Mesa Diretora Eleita — Biênio {estado.bienio} (
                          {estado.escrutinio}º Escrutínio)
                        </p>
                        <h2 className="text-2xl lg:text-3xl font-black leading-tight">
                          {chapaEleita.nome}
                        </h2>
                      </div>
                    </div>
                    <span className="px-4 py-1.5 rounded-xl bg-slate-950 text-amber-300 font-black text-lg tabular-nums shrink-0">
                      {chapaEleita.votosCount}{' '}
                      {chapaEleita.votosCount === 1 ? 'Voto' : 'Votos'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="bg-slate-950/12 rounded-xl px-3 py-2">
                      <span className="block text-[10px] font-black uppercase opacity-75">
                        Presidente
                      </span>
                      <strong className="text-sm font-black">
                        {chapaEleita.presidente || '—'}
                      </strong>
                    </div>
                    <div className="bg-slate-950/10 rounded-xl px-3 py-2">
                      <span className="block text-[10px] font-black uppercase opacity-75">
                        Vice-Presidente
                      </span>
                      <strong className="text-sm font-extrabold">
                        {chapaEleita.vicePresidente || '—'}
                      </strong>
                    </div>
                    <div className="bg-slate-950/10 rounded-xl px-3 py-2">
                      <span className="block text-[10px] font-black uppercase opacity-75">
                        1º Secretário
                      </span>
                      <strong className="text-sm font-extrabold">
                        {chapaEleita.primeiroSecretario || '—'}
                      </strong>
                    </div>
                    <div className="bg-slate-950/10 rounded-xl px-3 py-2">
                      <span className="block text-[10px] font-black uppercase opacity-75">
                        2º Secretário
                      </span>
                      <strong className="text-sm font-extrabold">
                        {chapaEleita.segundoSecretario || '—'}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {faseAtual === 'votacao' &&
                apuracao.empateNaLideranca &&
                apuracao.totalVotosComputados >= apuracao.totalAptos && (
                  <div className="rounded-2xl bg-amber-500/20 border border-amber-300/60 px-4 py-3 flex items-center gap-3 text-amber-200 shrink-0">
                    <Scale className="w-5 h-5 shrink-0" />
                    <span className="text-sm lg:text-base font-extrabold">
                      Empate na liderança (Art. 25 do Regimento Interno — previsto novo
                      escrutínio para desempate).
                    </span>
                  </div>
                )}

              <div className="flex items-center justify-between gap-3 shrink-0">
                <h2 className="text-sm lg:text-base font-black text-amber-300 uppercase tracking-wider flex items-center gap-2">
                  <Award className="w-5 h-5" />
                  <span>Classificação Ao Vivo — Ordem dos Mais Votados</span>
                </h2>
                <span className="text-xs font-bold text-blue-200 tabular-nums">
                  Maioria simples (mín. {apuracao.maioriaSimplesMinima} votos válidos)
                </span>
              </div>

              <div className="space-y-3.5 overflow-y-auto pr-1 flex-1">
                {apuracao.ranking.map((chapa) => (
                  <article
                    key={chapa.id}
                    style={{ viewTransitionName: `telao-chapa-${chapa.id}` }}
                    className={`eleicao-sort-item rounded-2xl border p-4 lg:p-5 transition-all relative overflow-hidden ${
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
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className="w-12 h-12 rounded-2xl flex flex-col items-center justify-center text-white font-black shadow-lg shrink-0"
                          style={{ backgroundColor: chapa.cor }}
                        >
                          <span className="text-lg leading-none tabular-nums">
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
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black uppercase">
                                <Crown className="w-3.5 h-3.5" />
                                <span>Eleita</span>
                              </span>
                            )}
                            {chapa.emEmpate && (
                              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/30 text-amber-200 border border-amber-300/40 text-[11px] font-black">
                                Empatada
                              </span>
                            )}
                          </div>
                          <p className="text-xs lg:text-sm font-semibold text-blue-100 mt-0.5">
                            <strong className="text-amber-300">Pres.:</strong>{' '}
                            {chapa.presidente || '—'} • <strong>Vice:</strong>{' '}
                            {chapa.vicePresidente || '—'} • <strong>1º Sec.:</strong>{' '}
                            {chapa.primeiroSecretario || '—'} • <strong>2º Sec.:</strong>{' '}
                            {chapa.segundoSecretario || '—'}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-4xl lg:text-5xl font-black tabular-nums leading-none text-white">
                          {chapa.votosCount}
                        </div>
                        <div className="text-[11px] font-extrabold text-blue-200 tabular-nums mt-1">
                          {chapa.percentual}% dos votos
                        </div>
                      </div>
                    </div>

                    <div className="pl-2 mt-3.5">
                      <progress
                        aria-label={`Pontuação de ${chapa.nome}`}
                        max={Math.max(1, apuracao.totalAptos)}
                        value={chapa.votosCount}
                        className="eleicao-progress w-full h-3"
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

              {(apuracao.especiais.brancos.length > 0 ||
                apuracao.especiais.nulos.length > 0 ||
                apuracao.especiais.abstencoes.length > 0 ||
                apuracao.especiais.ausentes.length > 0) && (
                <div className="pt-2.5 border-t border-white/15 flex flex-wrap gap-4 text-xs font-bold text-slate-300 shrink-0">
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
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
