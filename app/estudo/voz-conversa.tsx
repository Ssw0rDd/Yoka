"use client";

import { Captions, CaptionsOff, Mic, MicOff, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { api, ErroApi } from "@/lib/cliente/api";
import { assuntoCurto, textoDaFase, textoVisivelDaFase, type AtividadeVisual, type MensagensEspera } from "@/lib/tutor/presenca";
import { CapturaContinua, ligarCaptura } from "@/lib/voz/captura";
import { corteManual, criarDetectorCorte } from "@/lib/voz/corte";
import { criarDetectorFala, SILENCIO_TEMPO_REAL_MS } from "@/lib/voz/detector";
import { blocosDaFala, partesDaLegenda, semExpressoes } from "@/lib/voz/expressao";
import { OrbeLiquida } from "./orbe-liquida";
import type { FaseVoz } from "./orbe-voz";
import css from "./voz.module.css";

type Fase = FaseVoz;

// Volume RMS da janela atual, de 0 a 1. As amostras vêm em bytes com o silêncio em 128.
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

// Grava uma vez da pessoa: termina numa pausa curta. segue() falso encerra sem entregar nada.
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

type Props = {
  interromperAoFalar: boolean;
  mensagensEspera: MensagensEspera;
  atividade: AtividadeVisual;
  avisar: (mensagem: string) => void;
  // Envia a fala transcrita como turno e devolve o texto que a Yoka vai falar.
  responder: (texto: string, cortou: boolean) => Promise<string>;
  parar: () => void;
  fechar: () => void;
};

const CHAVE_LEGENDAS = "yoka-voz-legendas";

function relogio(segundos: number) {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// Conversa em tempo real:
// - o microfone fica aberto o tempo todo; uma pausa curta entrega a sua vez;
// - se você volta a falar enquanto a Yoka pensa, a resposta em curso é cancelada e as suas falas se juntam;
// - a Yoka fala em blocos (o primeiro é curto, os outros já vêm sendo pedidos), e você pode cortá-la falando ou tocando na esfera.
export function ConversaVoz({ interromperAoFalar, mensagensEspera, atividade, avisar, responder, parar, fechar }: Props) {
  const [fase, setFase] = useState<Fase>("ouvindo");
  const [corrigindo, setCorrigindo] = useState(false);
  const [nivel, setNivel] = useState(0);
  const [mudo, setMudo] = useState(false);
  // Legendas lembradas neste navegador; começam ligadas (estudo pede texto para rever).
  const [legendas, setLegendas] = useState(true);
  const [duracao, setDuracao] = useState(0);
  const [dito, setDito] = useState("");
  const [falado, setFalado] = useState("");
  const [erroVoz, setErroVoz] = useState("");
  const [desdePensando, setDesdePensando] = useState(0);
  const [segundos, setSegundos] = useState(0);
  const botaoFechar = useRef<HTMLButtonElement>(null);
  const fluxoAtual = useRef<MediaStream | null>(null);
  const mudoRef = useRef(false);
  const sensivel = useRef(interromperAoFalar);
  const responderRef = useRef(responder);
  const avisarRef = useRef(avisar);
  const fecharRef = useRef(fechar);
  const pararRef = useRef(parar);
  // Ações que o laço da conversa expõe para os botões (tocar na esfera).
  const acoes = useRef<{ interromper: () => void; cancelar: () => void }>({ interromper: () => {}, cancelar: () => {} });

  // O laço da conversa nasce uma vez só (conversar não tem dependências); ele lê props sempre por estes refs.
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
        /* Sem armazenamento: fica o padrão. */
      }
    });
    return () => window.cancelAnimationFrame(quadro);
  }, []);

  // Relógio da chamada.
  useEffect(() => {
    const comeco = Date.now();
    const timer = window.setInterval(() => setDuracao(Math.floor((Date.now() - comeco) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    botaoFechar.current?.focus();
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      evento.preventDefault();
      fecharRef.current();
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, []);

  const conversar = useCallback(() => {
    let vivo = true;
    let fluxo: MediaStream | null = null;
    let contexto: AudioContext | null = null;
    let captura: CapturaContinua | null = null;
    let medidor = 0;
    // Geração da resposta: muda a cada cancelamento; respostas de gerações velhas são descartadas.
    let geracao = 0;
    // A vez da pessoa: transcrições ainda não respondidas (juntam-se se ela continuar falando).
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
    const transcrever = new AbortController();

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

    // Cancela a resposta em curso (a pessoa continuou falando ou tocou na esfera).
    async function cancelarTurno() {
      geracao += 1;
      const atual = turno;
      turno = null;
      if (!atual) return;
      pararRef.current();
      await atual.fim;
    }

    async function tocarBlocos(fala: string, ctx: AudioContext, analise: AnalyserNode, dados: Uint8Array<ArrayBuffer>, id: number) {
      const blocos = blocosDaFala(fala);
      if (!blocos.length || !captura) return;
      const controle = new AbortController();
      const pedidos: Promise<Blob>[] = [];
      const pedir = (indice: number) => (pedidos[indice] ??= api.falar(blocos[indice]!, controle.signal));
      // Pede o áudio dos dois primeiros blocos já; a cada bloco tocado, pede o de dois à frente.
      // O catch vazio só evita rejeição solta: o erro de verdade aparece no await do laço.
      void pedir(0).catch(() => {});
      if (blocos[1]) void pedir(1).catch(() => {});
      cortada = false;
      try {
        for (let indice = 0; indice < blocos.length; indice += 1) {
          const blob = await pedir(indice);
          if (blocos[indice + 2]) void pedir(indice + 2).catch(() => {});
          if (!vivo || id !== geracao || cortada) return;
          setFalado(blocos.slice(0, indice + 1).join(" "));
          // O áudio passa pelo AudioContext para medir o volume da Yoka: a esfera pulsa com ele e o
          // detector de corte separa a voz dela da sua.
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
              if (mudoRef.current) return;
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

    // Responde a vez da pessoa. Pode ser cancelada a qualquer momento por uma fala nova.
    function responderVez(ctx: AudioContext, analise: AnalyserNode, dados: Uint8Array<ArrayBuffer>) {
      const id = ++geracao;
      setFase("pensando");
      setDesdePensando(Date.now());
      setSegundos(0);
      setErroVoz("");
      const fim = (async () => {
        const textos = await Promise.all(transcricoes);
        if (!vivo || id !== geracao) return;
        const texto = textos.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
        if (!texto) {
          transcricoes = [];
          setFase("ouvindo");
          return;
        }
        setDito(texto);
        let fala = "";
        try {
          fala = await responderRef.current(texto, cortou);
        } catch (erro) {
          if (id === geracao && vivo) setErroVoz(erro instanceof Error && erro.message ? erro.message : "A resposta falhou. Pode falar de novo.");
        }
        if (!vivo || id !== geracao) return;
        if (!fala) {
          transcricoes = [];
          setFase("ouvindo");
          return;
        }
        // A vez foi respondida (já está no chat): fala nova daqui em diante é uma nova vez.
        transcricoes = [];
        // Se a pessoa está no meio de uma frase, espera. Se ela concluir, esta resposta não é falada
        // e a próxima sabe que ela falou por cima.
        while (vivo && id === geracao && escuta?.falandoAgora()) await esperar(80);
        if (!vivo) return;
        if (id !== geracao) {
          cortou = true;
          return;
        }
        cortou = false;
        setCorrigindo(false);
        falando = true;
        // A escuta para de gravar antes de a captura passar a guardar a reserva para o corte.
        await escuta?.resultado;
        setFalado("");
        try {
          await tocarBlocos(fala, ctx, analise, dados, id);
        } catch (erro) {
          if (erro instanceof ErroApi && erro.codigo === "BLOQUEIO") {
            liberar();
            return;
          }
          if (vivo && id === geracao) setErroVoz(erro instanceof Error && erro.message ? erro.message : "Não consegui reproduzir a resposta. Pode falar de novo.");
        } finally {
          falando = false;
          fimDaFala?.();
          fimDaFala = null;
          if (vivo) {
            setNivel(0);
            setFase("ouvindo");
          }
        }
      })().finally(() => {
        if (turno?.id === id) turno = null;
      });
      turno = { id, fim };
    }

    acoes.current = {
      // Tocar na esfera enquanto ela fala: corta e já escuta você.
      interromper() {
        if (!falando || !captura) return;
        const corte = corteManual(Date.now());
        cortada = true;
        cortou = true;
        setCorrigindo(true);
        cortarSom();
        captura.interromper(corte.desde);
        preparada = corte.preparada;
        falaDeCorte = corte.falaConfirmada;
      },
      // Tocar na esfera enquanto ela pensa: desiste desta vez.
      cancelar() {
        transcricoes = [];
        cortou = false;
        setCorrigindo(false);
        void cancelarTurno().then(() => {
          if (vivo && !falando) setFase("ouvindo");
        });
      },
    };

    async function ciclo() {
      // Sem ganho automático: os limiares do detector de fala e de corte contam com um volume estável.
      fluxo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
      if (!vivo) {
        fluxo.getTracks().forEach((faixa) => faixa.stop());
        fluxo = null;
        return;
      }
      fluxoAtual.current = fluxo;
      // Microfone mudo: a faixa entrega silêncio, então nada é gravado nem enviado.
      fluxo.getAudioTracks().forEach((faixa) => {
        faixa.enabled = !mudoRef.current;
      });
      const ctx = new AudioContext();
      contexto = ctx;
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
      // Enquanto ela não fala, a esfera mostra a sua voz (inclusive enquanto ela pensa).
      medidor = window.setInterval(() => {
        if (!falando) setNivel(volumeDe(analise, dados));
      }, 70);

      while (vivo) {
        // Enquanto ela fala, o laço dorme até o fim da fala. Encadeia com quem já esperava, sem sobrescrever.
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
        // Depois de um corte, a captura já começou o turno com a reserva (o início da fala que cortou); a escuta só continua.
        const pronta = preparada;
        const confirmada = falaDeCorte;
        preparada = false;
        falaDeCorte = false;
        escuta = escutarUmaVez(ligada, analise, dados, () => vivo && !falando, pronta, confirmada);
        const blob = await escuta.resultado;
        escuta = null;
        if (!vivo || !blob) continue;
        // Uma fala nova: se havia resposta sendo pensada, ela cai e as falas se juntam.
        if (turno) await cancelarTurno();
        const esta = blob;
        transcricoes.push(
          api.transcrever(esta, transcrever.signal).then(
            (resposta) => resposta.texto,
            (erro: unknown) => {
              if (vivo && !(erro instanceof ErroApi && erro.codigo === "CANCELADO")) {
                setErroVoz(erro instanceof Error && erro.message ? erro.message : "A transcrição falhou. Tente falar de novo.");
              }
              return "";
            },
          ),
        );
        responderVez(ctx, analise, dados);
      }
    }

    ciclo().catch(() => {
      if (vivo) {
        avisarRef.current(captura ? "A conversa por voz parou. Tente abrir de novo." : "O navegador não entregou o microfone. Libere o acesso nas permissões do site.");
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
        /* Sem armazenamento: vale só agora. */
      }
      return !atual;
    });
  }

  const parado = atividade.movimento === "sem";
  const frase = mudo && fase === "ouvindo"
    ? "Microfone desligado"
    : textoVisivelDaFase(erroVoz, textoDaFase(fase, segundos, assuntoCurto(dito), mensagensEspera, "", corrigindo));
  const partes = fase === "falando" && falado ? partesDaLegenda(falado) : [];

  return (
    <div className={css.tela} role="dialog" aria-modal="true" aria-label="Conversa por voz" data-fase={fase} data-movimento={atividade.movimento}>
      <header className={css.topo}>
        <span className={css.relogio}>
          <span className="sr-only">Tempo de conversa </span>
          {relogio(duracao)}
        </span>
      </header>

      <div className={css.palco}>
        {fase === "falando" ? (
          <button type="button" className={css.orbeToque} onClick={() => acoes.current.interromper()} aria-label="Interromper a Yoka">
            <OrbeLiquida fase={fase} nivel={nivel} parado={parado} mudo={false} />
          </button>
        ) : fase === "pensando" ? (
          <button type="button" className={css.orbeToque} onClick={() => acoes.current.cancelar()} aria-label="Parar a resposta">
            <OrbeLiquida fase={fase} nivel={mudo ? 0 : nivel} parado={parado} mudo={false} />
          </button>
        ) : (
          <div className={css.orbeToque} aria-hidden="true">
            <OrbeLiquida fase={fase} nivel={nivel} parado={parado} mudo={mudo} />
          </div>
        )}
        <p className={css.estado} aria-live="polite" key={frase}>{frase}</p>
        <p className={css.toque} aria-hidden="true">
          {fase === "falando" ? "Fale ou toque na esfera para interromper" : fase === "pensando" ? "Continue falando para completar, ou toque para parar" : " "}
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
          aria-pressed={mudo}
          aria-label={mudo ? "Ligar o microfone" : "Desligar o microfone"}
          title={mudo ? "Ligar o microfone" : "Desligar o microfone"}
          onClick={alternarMudo}
        >
          {mudo ? <MicOff size={22} aria-hidden="true" /> : <Mic size={22} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className={css.botao}
          aria-pressed={legendas}
          aria-label={legendas ? "Esconder legendas" : "Mostrar legendas"}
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
