"use client";

import { Captions, CaptionsOff, Mic, MicOff, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { api, ErroApi, mensagemDe } from "@/lib/cliente/api";
import { textoDaFase, textoVisivelDaFase, type AtividadeVisual, type MensagensEspera } from "@/lib/tutor/presenca";
import { CapturaContinua, ligarCaptura } from "@/lib/voz/captura";
import { corteManual, criarDetectorCorte } from "@/lib/voz/corte";
import { criarDetectorFala, SILENCIO_TEMPO_REAL_MS } from "@/lib/voz/detector";
import { mensagemDoMicrofone, TAXA_MINIMA_MICROFONE, TaxaBaixa } from "@/lib/voz/erro-microfone";
import { blocosDaFala, partesDaLegenda, semExpressoes } from "@/lib/voz/expressao";
import { formaValida } from "@/lib/voz/formas";
import { prepararForma } from "@/lib/voz/liquido-campo";
import { OrbeLiquida } from "./orbe-liquida";
import type { FaseVoz } from "./orbe-voz";
import css from "./voz.module.css";

type Fase = FaseVoz;

function volumeDe(analise: AnalyserNode, dados: Uint8Array<ArrayBuffer>) {
  analise.getByteTimeDomainData(dados);
  let soma = 0;
  for (const valor of dados) {
    const x = (valor - 128) / 128;
    soma += x * x;
  }
  return Math.sqrt(soma / dados.length);
}

type Escuta = { resultado: Promise<Blob | null>; falandoAgora: () => boolean };

function escutarUmaVez(
  captura: CapturaContinua,
  analise: AnalyserNode,
  dados: Uint8Array<ArrayBuffer>,
  segue: () => boolean,
  preparada: boolean,
  falaConfirmada: boolean,
): Escuta {
  const detector = criarDetectorFala(Date.now(), falaConfirmada, SILENCIO_TEMPO_REAL_MS);
  if (!preparada) captura.escutar();
  const resultado = new Promise<Blob | null>((resolver) => {
    const terminar = () => {
      window.clearInterval(timer);
      void captura.terminar().then(
        (blob) => resolver(segue() && blob.size >= 800 && detector.houveFala() ? blob : null),
        () => resolver(null),
      );
    };
    const timer = window.setInterval(() => {
      if (!segue()) {
        terminar();
        return;
      }
      if (detector.observar(volumeDe(analise, dados), Date.now())) terminar();
    }, 80);
  });
  return { resultado, falandoAgora: detector.falandoAgora };
}

const esperar = (ms: number) => new Promise<void>((resolver) => window.setTimeout(resolver, ms));

export type RespostaVoz = { fala: string; destaque: string; forma: string };

const SEGURA_DESTAQUE_MS = 6_000;

type Props = {
  interromperAoFalar: boolean;
  mensagensEspera: MensagensEspera;
  atividade: AtividadeVisual;
  avisar: (mensagem: string) => void;
  responder: (texto: string, cortou: boolean) => Promise<RespostaVoz>;
  parar: () => void;
  fechar: () => void;
};

const CHAVE_LEGENDAS = "yoka-voz-legendas";

function relogio(segundos: number) {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ConversaVoz({ interromperAoFalar, mensagensEspera, atividade, avisar, responder, parar, fechar }: Props) {
  const [fase, setFase] = useState<Fase>("ouvindo");
  const [corrigindo, setCorrigindo] = useState(false);
  const [nivel, setNivel] = useState(0);
  const [mudo, setMudo] = useState(false);
  const [legendas, setLegendas] = useState(true);
  const [duracao, setDuracao] = useState(0);
  const [dito, setDito] = useState("");
  const [falado, setFalado] = useState("");
  const [destaque, setDestaque] = useState("");
  const [forma, setForma] = useState("");
  const [erroVoz, setErroVoz] = useState("");
  const [nota, setNota] = useState("");
  const [desdePensando, setDesdePensando] = useState(0);
  const [segundos, setSegundos] = useState(0);
  const dialogo = useRef<HTMLDivElement>(null);
  const botaoFechar = useRef<HTMLButtonElement>(null);
  const fluxoAtual = useRef<MediaStream | null>(null);
  const mudoRef = useRef(false);
  const sensivel = useRef(interromperAoFalar);
  const responderRef = useRef(responder);
  const avisarRef = useRef(avisar);
  const fecharRef = useRef(fechar);
  const pararRef = useRef(parar);
  const acoes = useRef<{ interromper: () => void; cancelar: () => void }>({ interromper: () => {}, cancelar: () => {} });

  useEffect(() => {
    sensivel.current = interromperAoFalar;
    responderRef.current = responder;
    avisarRef.current = avisar;
    fecharRef.current = fechar;
    pararRef.current = parar;
  }, [interromperAoFalar, responder, avisar, fechar, parar]);

  useEffect(() => {
    if (fase !== "pensando") return;
    const timer = window.setInterval(() => setSegundos(Math.max(0, Math.round((Date.now() - desdePensando) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, [fase, desdePensando]);

  useEffect(() => {
    const quadro = window.requestAnimationFrame(() => {
      try {
        if (window.localStorage.getItem(CHAVE_LEGENDAS) === "nao") setLegendas(false);
      } catch {
      }
    });
    return () => window.cancelAnimationFrame(quadro);
  }, []);

  useEffect(() => {
    const comeco = Date.now();
    const timer = window.setInterval(() => setDuracao(Math.floor((Date.now() - comeco) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const antes = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    botaoFechar.current?.focus();
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        evento.preventDefault();
        fecharRef.current();
        return;
      }
      const caixa = dialogo.current;
      if (evento.key !== "Tab" || !caixa) return;
      const focaveis = [...caixa.querySelectorAll<HTMLElement>("button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex='-1'])")];
      const primeiro = focaveis[0];
      const ultimo = focaveis.at(-1);
      if (!primeiro || !ultimo) return;
      const atual = document.activeElement;
      const dentro = atual instanceof Node && caixa.contains(atual);
      if (evento.shiftKey ? !dentro || atual === primeiro : !dentro || atual === ultimo) {
        evento.preventDefault();
        (evento.shiftKey ? ultimo : primeiro).focus();
      }
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      if (antes?.isConnected) antes.focus();
      else document.getElementById("compositor-campo")?.focus();
    };
  }, []);

  const conversar = useCallback(() => {
    let vivo = true;
    let fluxo: MediaStream | null = null;
    let contexto: AudioContext | null = null;
    let captura: CapturaContinua | null = null;
    let medidor = 0;
    let geracao = 0;
    let transcricoes: Promise<string>[] = [];
    let cortou = false;
    let turno: { id: number; fim: Promise<void> } | null = null;
    let escuta: Escuta | null = null;
    let falando = false;
    let fimDaFala: (() => void) | null = null;
    let audio: HTMLAudioElement | null = null;
    let cortada = false;
    let preparada = false;
    let falaDeCorte = false;
    let timerDestaque = 0;
    let timerNota = 0;
    let erroDoMicrofone: unknown = null;
    const transcrever = new AbortController();

    function mostrarNota(texto: string, ms: number) {
      window.clearTimeout(timerNota);
      setNota(texto);
      timerNota = window.setTimeout(() => setNota(""), ms);
    }

    function esconderNota() {
      window.clearTimeout(timerNota);
      setNota("");
    }

    function retomarAudio() {
      const ctx = contexto;
      if (!vivo || !ctx || ctx.state === "running" || ctx.state === "closed" || document.visibilityState !== "visible") return;
      void ctx.resume().catch(() => {});
    }

    function microfoneCaiu() {
      if (!vivo) return;
      avisarRef.current("O microfone foi desconectado. Abra a conversa por voz de novo.");
      fecharRef.current();
      liberar();
    }

    function esconderDestaque(depois = 0) {
      window.clearTimeout(timerDestaque);
      const esconder = () => {
        setDestaque("");
        setForma("");
      };
      if (depois > 0) timerDestaque = window.setTimeout(esconder, depois);
      else esconder();
    }

    function cortarSom() {
      const tocando = audio;
      audio = null;
      if (!tocando) return;
      tocando.pause();
      const url = tocando.src;
      tocando.src = "";
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    }

    function liberar() {
      vivo = false;
      geracao += 1;
      window.clearTimeout(timerDestaque);
      window.clearTimeout(timerNota);
      document.removeEventListener("visibilitychange", retomarAudio);
      transcrever.abort();
      window.clearInterval(medidor);
      cortarSom();
      fimDaFala?.();
      captura?.fechar();
      captura = null;
      fluxo?.getTracks().forEach((faixa) => faixa.stop());
      fluxo = null;
      fluxoAtual.current = null;
      if (contexto && contexto.state !== "closed") void contexto.close().catch(() => {});
      contexto = null;
    }

    async function cancelarTurno() {
      geracao += 1;
      const atual = turno;
      turno = null;
      if (!atual) return;
      pararRef.current();
      await atual.fim;
    }

    async function tocarBlocos(fala: string, destaqueDaFala: string, formaDaFala: string, ctx: AudioContext, analise: AnalyserNode, dados: Uint8Array<ArrayBuffer>, id: number) {
      const blocos = blocosDaFala(fala);
      if (!blocos.length || !captura) return;
      const controle = new AbortController();
      const pedidos: Promise<Blob>[] = [];
      const pedir = (indice: number) => (pedidos[indice] ??= api.falar(blocos[indice]!, controle.signal));
      void pedir(0).catch(() => {});
      if (blocos[1]) void pedir(1).catch(() => {});
      cortada = false;
      try {
        for (let indice = 0; indice < blocos.length; indice += 1) {
          const blob = await pedir(indice);
          if (blocos[indice + 2]) void pedir(indice + 2).catch(() => {});
          if (!vivo || id !== geracao || cortada) return;
          setFalado(blocos.slice(0, indice + 1).join(" "));
          const elemento = new Audio(URL.createObjectURL(blob));
          const fonte = ctx.createMediaElementSource(elemento);
          const analiseFala = ctx.createAnalyser();
          analiseFala.fftSize = 512;
          fonte.connect(analiseFala);
          analiseFala.connect(ctx.destination);
          const dadosFala = new Uint8Array(new ArrayBuffer(analiseFala.fftSize));
          if (indice === 0) captura.reservar();
          audio = elemento;
          setFase("falando");
          if (indice === 0 && (destaqueDaFala || formaDaFala)) {
            window.clearTimeout(timerDestaque);
            setDestaque(destaqueDaFala);
            setForma(formaDaFala);
          }
          if (ctx.state === "suspended") await ctx.resume();
          await elemento.play();
          await new Promise<void>((resolver) => {
            let acabou = false;
            const detectorCorte = criarDetectorCorte(Date.now());
            const terminar = () => {
              if (acabou) return;
              acabou = true;
              window.clearInterval(vigia);
              if (audio === elemento) cortarSom();
              try {
                fonte.disconnect();
                analiseFala.disconnect();
              } catch {
              }
              resolver();
            };
            elemento.onended = terminar;
            const vigia = window.setInterval(() => {
              if (!vivo || audio !== elemento || cortada) {
                terminar();
                return;
              }
              const nivelDaIa = volumeDe(analiseFala, dadosFala);
              setNivel(nivelDaIa);
              if (mudoRef.current || !sensivel.current) return;
              const corte = detectorCorte.observar({ agora: Date.now(), nivel: volumeDe(analise, dados), nivelDaIa, sensivel: sensivel.current });
              if (corte.cortar && captura) {
                cortada = true;
                cortou = true;
                setCorrigindo(true);
                captura.interromper(corte.altoDesde);
                preparada = true;
                falaDeCorte = true;
                terminar();
              }
            }, 70);
          });
          if (cortada) return;
        }
      } finally {
        controle.abort();
      }
    }

    function responderVez(ctx: AudioContext, analise: AnalyserNode, dados: Uint8Array<ArrayBuffer>) {
      const id = ++geracao;
      setFase("pensando");
      setDesdePensando(Date.now());
      setSegundos(0);
      setErroVoz("");
      esconderDestaque();
      const fim = (async () => {
        const textos = await Promise.all(transcricoes);
        if (!vivo || id !== geracao) return;
        const texto = textos.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
        if (!texto) {
          transcricoes = [];
          setFase("ouvindo");
          return;
        }
        esconderNota();
        setDito(texto);
        let fala = "";
        let destaqueDaFala = "";
        let formaDaFala = "";
        try {
          const resposta = await responderRef.current(texto, cortou);
          ({ fala, destaque: destaqueDaFala } = resposta);
          formaDaFala = formaValida(resposta.forma) ?? "";
        } catch (erro) {
          if (id === geracao && vivo) setErroVoz(mensagemDe(erro, "A resposta falhou. Pode falar de novo."));
        }
        if (!vivo || id !== geracao) return;
        if (!fala) {
          transcricoes = [];
          setFase("ouvindo");
          return;
        }
        transcricoes = [];
        prepararForma(formaDaFala);
        while (vivo && id === geracao && escuta?.falandoAgora()) await esperar(80);
        if (!vivo) return;
        if (id !== geracao) {
          cortou = true;
          return;
        }
        cortou = false;
        setCorrigindo(false);
        falando = true;
        await escuta?.resultado;
        setFalado("");
        try {
          await tocarBlocos(fala, destaqueDaFala, formaDaFala, ctx, analise, dados, id);
        } catch (erro) {
          if (erro instanceof ErroApi && erro.codigo === "BLOQUEIO") {
            liberar();
            return;
          }
          if (vivo && id === geracao) setErroVoz(mensagemDe(erro, "Não consegui reproduzir a resposta. Pode falar de novo."));
        } finally {
          falando = false;
          fimDaFala?.();
          fimDaFala = null;
          if (vivo) {
            setNivel(0);
            setFase("ouvindo");
            esconderDestaque(cortada ? 0 : SEGURA_DESTAQUE_MS);
          }
        }
      })().finally(() => {
        if (turno?.id === id) turno = null;
      });
      turno = { id, fim };
    }

    acoes.current = {
      interromper() {
        if (!falando || !captura) return;
        const corte = corteManual(Date.now());
        cortada = true;
        cortou = true;
        setCorrigindo(true);
        cortarSom();
        esconderDestaque();
        captura.interromper(corte.desde);
        preparada = corte.preparada;
        falaDeCorte = corte.falaConfirmada;
      },
      cancelar() {
        esconderDestaque();
        transcricoes = [];
        cortou = false;
        setCorrigindo(false);
        void cancelarTurno().then(() => {
          if (vivo && !falando) setFase("ouvindo");
        });
      },
    };

    async function ciclo() {
      try {
        fluxo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
      } catch (erro) {
        erroDoMicrofone = erro;
        throw erro;
      }
      if (!vivo) {
        fluxo.getTracks().forEach((faixa) => faixa.stop());
        fluxo = null;
        return;
      }
      fluxoAtual.current = fluxo;
      fluxo.getAudioTracks().forEach((faixa) => {
        faixa.enabled = !mudoRef.current;
        faixa.addEventListener("ended", microfoneCaiu, { once: true });
      });
      const ctx = new AudioContext();
      contexto = ctx;
      if (ctx.sampleRate < TAXA_MINIMA_MICROFONE) throw new TaxaBaixa();
      ctx.onstatechange = retomarAudio;
      document.addEventListener("visibilitychange", retomarAudio);
      const analise = ctx.createAnalyser();
      analise.fftSize = 512;
      const fonte = ctx.createMediaStreamSource(fluxo);
      fonte.connect(analise);
      const dados = new Uint8Array(new ArrayBuffer(analise.fftSize));
      const ligada = await ligarCaptura(ctx, fonte);
      if (!vivo) {
        ligada.fechar();
        liberar();
        return;
      }
      captura = ligada;
      if (ctx.state === "suspended") await ctx.resume();
      medidor = window.setInterval(() => {
        if (!falando) setNivel(volumeDe(analise, dados));
      }, 70);

      while (vivo) {
        if (falando) {
          await new Promise<void>((resolver) => {
            const antes = fimDaFala;
            fimDaFala = () => {
              antes?.();
              resolver();
            };
          });
          continue;
        }
        const pronta = preparada;
        const confirmada = falaDeCorte;
        preparada = false;
        falaDeCorte = false;
        escuta = escutarUmaVez(ligada, analise, dados, () => vivo && !falando, pronta, confirmada);
        const blob = await escuta.resultado;
        escuta = null;
        if (!vivo || !blob) continue;
        if (turno) await cancelarTurno();
        const esta = blob;
        transcricoes.push(
          api.transcrever(esta, transcrever.signal).then(
            (resposta) => resposta.texto,
            (erro: unknown) => {
              if (!vivo || (erro instanceof ErroApi && erro.codigo === "CANCELADO")) return "";
              if (erro instanceof ErroApi && erro.status === 422) mostrarNota("Não ouvi. Pode falar de novo.", 2_000);
              else if (erro instanceof ErroApi && erro.codigo === "LIMITE") mostrarNota(erro.message || "Espere alguns segundos.", 5_000);
              else setErroVoz(mensagemDe(erro, "A transcrição falhou. Tente falar de novo."));
              return "";
            },
          ),
        );
        responderVez(ctx, analise, dados);
      }
    }

    ciclo().catch((erro: unknown) => {
      if (vivo) {
        avisarRef.current(mensagemDoMicrofone(erroDoMicrofone ?? (erro instanceof TaxaBaixa ? erro : null)));
        fecharRef.current();
      }
      liberar();
    });

    return liberar;
  }, []);

  useEffect(() => {
    const liberar = conversar();
    const aoPausar = () => liberar();
    window.addEventListener("yoka-pausa", aoPausar);
    return () => {
      window.removeEventListener("yoka-pausa", aoPausar);
      liberar();
    };
  }, [conversar]);

  function alternarMudo() {
    const novo = !mudoRef.current;
    mudoRef.current = novo;
    fluxoAtual.current?.getAudioTracks().forEach((faixa) => {
      faixa.enabled = !novo;
    });
    setMudo(novo);
  }

  function alternarLegendas() {
    setLegendas((atual) => {
      try {
        window.localStorage.setItem(CHAVE_LEGENDAS, atual ? "nao" : "sim");
      } catch {
      }
      return !atual;
    });
  }

  const parado = atividade.movimento === "sem";
  const interromperPeloToque = useCallback(() => acoes.current.interromper(), []);
  const cancelarPeloToque = useCallback(() => acoes.current.cancelar(), []);
  const frase = mudo && fase === "ouvindo"
    ? "Microfone desligado"
    : textoVisivelDaFase(erroVoz, textoDaFase(fase, segundos, mensagensEspera, nota, corrigindo, interromperAoFalar));
  const partes = fase === "falando" && falado ? partesDaLegenda(falado) : [];

  return (
    <div ref={dialogo} className={css.tela} role="dialog" aria-modal="true" aria-label="Conversa por voz" data-fase={fase} data-movimento={atividade.movimento}>
      <header className={css.topo}>
        <span className={css.relogio}>
          <span className="sr-only">Tempo de conversa </span>
          {relogio(duracao)}
        </span>
      </header>

      <div className={css.palco}>
        <OrbeLiquida
          fase={fase}
          nivel={fase === "pensando" && mudo ? 0 : nivel}
          parado={parado}
          mudo={fase === "ouvindo" && mudo}
          destaque={destaque}
          forma={forma}
          aoTocar={fase === "falando" ? interromperPeloToque : fase === "pensando" ? cancelarPeloToque : undefined}
          rotuloToque={fase === "falando" ? "Interromper a Yoka" : "Parar a resposta"}
        />
        <p className={css.estado} aria-live="polite">
          <span key={frase}>{frase}</span>
        </p>
        <p className={css.toque} aria-hidden="true">
          {fase === "falando"
            ? `${interromperAoFalar ? "Fale ou toque" : "Toque"} na ${destaque || forma ? "bolinha" : "esfera"} para interromper`
            : fase === "pensando"
              ? "Continue falando para completar, ou toque para parar"
              : " "}
        </p>
      </div>

      <div className={css.legenda} data-ligada={legendas}>
        {legendas ? (
          partes.length > 0 ? (
            <p className={css.fala} data-quem="yoka" key={`y-${falado}`}>
              <span className="sr-only">Yoka: {semExpressoes(falado)}</span>
              <span className={css.palavras} aria-hidden="true">
                {partes.map((parte, indice) => (
                  <span
                    key={indice}
                    data-tom={parte.tom ?? undefined}
                    data-enfase={parte.enfase || undefined}
                    style={{ "--p": Math.min(indice, 160) } as CSSProperties}
                  >
                    {parte.texto}{" "}
                  </span>
                ))}
              </span>
            </p>
          ) : dito ? (
            <p className={css.fala} data-quem="voce" key={`v-${dito}`}>
              <span className={css.quem}>Você</span>
              {dito}
            </p>
          ) : null
        ) : null}
        {erroVoz ? <p className={css.erro} role="alert">{erroVoz}</p> : null}
      </div>

      <div className={css.barra}>
        <button
          type="button"
          className={css.botao}
          data-ligado={!mudo}
          aria-pressed={!mudo}
          aria-label="Microfone"
          title={mudo ? "Ligar o microfone" : "Desligar o microfone"}
          onClick={alternarMudo}
        >
          {mudo ? <MicOff size={22} aria-hidden="true" /> : <Mic size={22} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className={css.botao}
          aria-pressed={legendas}
          aria-label="Legendas"
          title={legendas ? "Esconder legendas" : "Mostrar legendas"}
          onClick={alternarLegendas}
        >
          {legendas ? <Captions size={22} aria-hidden="true" /> : <CaptionsOff size={22} aria-hidden="true" />}
        </button>
        <button ref={botaoFechar} type="button" className={css.botao} data-encerrar="true" aria-label="Encerrar a conversa por voz" title="Encerrar (Esc)" onClick={fechar}>
          <X size={24} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
